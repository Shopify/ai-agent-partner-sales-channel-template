import { beforeEach, describe, expect, it, vi } from "vitest";

const { webhook, deleteRows, where } = vi.hoisted(() => {
  const where = vi.fn().mockResolvedValue(undefined);
  return {
    webhook: vi.fn(),
    deleteRows: vi.fn(() => ({ where })),
    where,
  };
});

vi.mock("app/shopify.server", () => ({ authenticate: { webhook } }));
vi.mock("app/db", () => ({ db: { delete: deleteRows } }));

import { action } from "app/routes/webhooks/app/uninstalled";
import { sessionTable } from "app/db/schema";
import { eq } from "drizzle-orm";

const args = {
  request: new Request("https://example.app/webhooks/app/uninstalled", {
    method: "POST",
  }),
} as Parameters<typeof action>[0];

beforeEach(() => {
  vi.clearAllMocks();
});

describe("uninstall webhook session cleanup", () => {
  it.each([undefined, { id: "offline_test-shop.myshopify.com" }])(
    "deletes by authenticated shop even when session is %j, and tolerates repeated delivery",
    async (session) => {
      const shop = "test-shop.myshopify.com";
      webhook.mockResolvedValue({ shop, session, topic: "APP_UNINSTALLED" });
      expect((await action(args)).status).toBe(200);
      expect((await action(args)).status).toBe(200);
      expect(deleteRows).toHaveBeenCalledWith(sessionTable);
      expect(where).toHaveBeenCalledWith(eq(sessionTable.shop, shop));
      expect(where).toHaveBeenCalledTimes(2);
    },
  );

  it("does not delete when webhook authentication fails", async () => {
    const error = new Response("Unauthorized", { status: 401 });
    webhook.mockRejectedValue(error);
    await expect(action(args)).rejects.toBe(error);
    expect(deleteRows).not.toHaveBeenCalled();
  });

  it("does not acknowledge database failures so Shopify can retry", async () => {
    webhook.mockResolvedValue({
      shop: "test-shop.myshopify.com",
      topic: "APP_UNINSTALLED",
    });
    where.mockRejectedValueOnce(new Error("Database unavailable"));
    await expect(action(args)).rejects.toThrow("Database unavailable");
  });
});
