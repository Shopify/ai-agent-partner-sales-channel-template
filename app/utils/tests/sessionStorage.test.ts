import "@shopify/shopify-app-react-router/adapters/node";
import { afterEach, describe, expect, it } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { Session } from "@shopify/shopify-app-react-router/server";
import { DrizzleSessionStorageSQLite } from "@shopify/shopify-app-session-storage-drizzle";
import { sessionTable } from "app/db/schema";

const clients: Client[] = [];
const tempDirs: string[] = [];
const shop = "test-shop.myshopify.com";

function createStorage() {
  const client = createClient({ url: ":memory:" });
  clients.push(client);
  const db = drizzle(client);
  return {
    client,
    db,
    storage: new DrizzleSessionStorageSQLite(db, sessionTable),
  };
}

afterEach(() => {
  for (const client of clients.splice(0)) client.close();
  for (const dir of tempDirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

describe("session schema migration and adapter", () => {
  it("upgrades a populated legacy database without losing rows or changing blob/date formats", async () => {
    const { client, db, storage } = createStorage();
    const legacyFolder = mkdtempSync(join(tmpdir(), "legacy-sessions-"));
    tempDirs.push(legacyFolder);
    mkdirSync(join(legacyFolder, "meta"));
    const journal = JSON.parse(
      readFileSync("drizzle/meta/_journal.json", "utf8"),
    );
    journal.entries = journal.entries.slice(0, 1);
    writeFileSync(
      join(legacyFolder, "meta/_journal.json"),
      JSON.stringify(journal),
    );
    copyFileSync(
      "drizzle/0000_odd_scarlet_spider.sql",
      join(legacyFolder, "0000_odd_scarlet_spider.sql"),
    );
    await migrate(db, { migrationsFolder: legacyFolder });

    const expires = "2030-01-01T00:00:00.000Z";
    await client.execute({
      sql: 'INSERT INTO "Session" (id, shop, state, isOnline, accessToken, expires, userId) VALUES (?, ?, ?, ?, ?, ?, ?)',
      args: [
        "legacy",
        shop,
        "state",
        1,
        "legacy-token",
        expires,
        new TextEncoder().encode("42"),
      ],
    });
    await client.execute({
      sql: 'INSERT INTO "Session" (id, shop, state, accessToken) VALUES (?, ?, ?, ?)',
      args: ["missing-token", shop, "state", null],
    });

    await migrate(db, { migrationsFolder: "./drizzle" });
    await migrate(db, { migrationsFolder: "./drizzle" });
    const legacy = await storage.loadSession("legacy");
    expect(legacy?.accessToken).toBe("legacy-token");
    expect(legacy?.expires?.toISOString()).toBe(expires);
    expect(legacy?.onlineAccessInfo?.associated_user.id).toBe(42);
    const rows = await db.select().from(sessionTable);
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === "legacy")).toMatchObject({
      userId: 42n,
      refreshToken: null,
      refreshTokenExpires: null,
    });
    expect(rows.find((row) => row.id === "missing-token")?.accessToken).toBe(
      "",
    );
    await expect(
      client.execute({
        sql: 'INSERT INTO "Session" (id, shop, state, accessToken) VALUES (?, ?, ?, ?)',
        args: ["invalid", shop, "state", null],
      }),
    ).rejects.toThrow(/NOT NULL/);
  });

  it("migrates a fresh database and roundtrips and rotates expiring offline credentials", async () => {
    const { db, storage } = createStorage();
    await migrate(db, { migrationsFolder: "./drizzle" });
    const session = new Session({
      id: `offline_${shop}`,
      shop,
      state: "",
      isOnline: false,
      scope: "read_products",
      accessToken: "old-access-token",
      expires: new Date("2030-01-01T00:00:00.000Z"),
      refreshToken: "old-refresh-token",
      refreshTokenExpires: new Date("2030-04-01T00:00:00.000Z"),
    });
    expect(await storage.storeSession(session)).toBe(true);
    expect((await storage.loadSession(session.id))?.toObject()).toEqual(
      session.toObject(),
    );

    session.accessToken = "rotated-access-token";
    session.refreshToken = "rotated-refresh-token";
    session.expires = new Date("2030-01-02T00:00:00.000Z");
    session.refreshTokenExpires = new Date("2030-04-02T00:00:00.000Z");
    expect(await storage.storeSession(session)).toBe(true);
    expect((await storage.loadSession(session.id))?.toObject()).toEqual(
      session.toObject(),
    );
    expect(await db.select().from(sessionTable)).toHaveLength(1);
  });

  it("preserves online user metadata, including false boolean values", async () => {
    const { db, storage } = createStorage();
    await migrate(db, { migrationsFolder: "./drizzle" });
    const session = new Session({
      id: `${shop}_42`,
      shop,
      state: "state",
      isOnline: true,
      accessToken: "online-token",
      onlineAccessInfo: {
        expires_in: 3600,
        associated_user_scope: "read_products",
        associated_user: {
          id: 42,
          first_name: "Test",
          last_name: "User",
          email: "test@example.com",
          account_owner: false,
          locale: "fr",
          collaborator: false,
          email_verified: false,
        },
      },
    });
    await storage.storeSession(session);
    const loaded = await storage.loadSession(session.id);
    expect(loaded?.onlineAccessInfo?.associated_user).toEqual(
      session.onlineAccessInfo?.associated_user,
    );
    expect(loaded?.accessToken).toBe("online-token");
    expect(await storage.findSessionsByShop(shop)).toHaveLength(1);
    expect(await storage.deleteSession(session.id)).toBe(true);
    expect(await storage.loadSession(session.id)).toBeUndefined();
  });
});
