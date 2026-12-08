import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { shopifyApp } = vi.hoisted(() => ({
  shopifyApp: vi.fn((_config: unknown) => ({
    authenticate: {},
    unauthenticated: {},
    login: vi.fn(),
    addDocumentResponseHeaders: vi.fn(),
    registerWebhooks: vi.fn(),
    sessionStorage: {},
  })),
}));

vi.mock("@shopify/shopify-app-react-router/server", () => ({
  shopifyApp,
  ApiVersion: { April26: "2026-04" },
}));
vi.mock("@shopify/shopify-app-session-storage-drizzle", () => ({
  DrizzleSessionStorageSQLite: class {},
}));
vi.mock("app/db", () => ({ db: {} }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("SHOP_CUSTOM_DOMAIN", "");
});
afterEach(() => vi.unstubAllEnvs());

async function getConfig() {
  await import("app/shopify.server");
  return shopifyApp.mock.calls[0][0] as unknown as {
    customShopDomains?: string[];
    domainTransformations?: {
      match: RegExp;
      transform: string;
      includeHost: boolean;
    }[];
  };
}

describe("Shopify custom-domain configuration migration", () => {
  it("does not add custom-domain trust when the environment variable is unset", async () => {
    expect((await getConfig()).domainTransformations).toBeUndefined();
  });

  it("keeps single-label shops on the literal suffix without expanding embedded-host trust", async () => {
    vi.stubEnv("SHOP_CUSTOM_DOMAIN", "custom.example.com");
    const config = await getConfig();
    expect(config.customShopDomains).toBeUndefined();
    const rule = config.domainTransformations?.[0];
    expect(rule?.transform).toBe("$0");
    expect(rule?.includeHost).toBe(false);
    expect(rule?.match.test("test-shop.custom.example.com")).toBe(true);
    for (const invalid of [
      "custom.example.com",
      "nested.test-shop.custom.example.com",
      "test-shop.customXexampleXcom",
      "test-shop.custom.example.com.attacker.com",
      "https://test-shop.custom.example.com",
    ]) {
      expect(rule?.match.test(invalid)).toBe(false);
    }
  });
});
