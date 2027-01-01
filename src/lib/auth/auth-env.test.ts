import { describe, expect, it } from "vitest";
import { getBetterAuthUrl, requireBetterAuthSecret, usesSecureAuthenticationCookies } from "./auth-env";
import { getDatabaseUrl, validateProductionEnvironment } from "@/lib/config/environment";

describe("authentication environment validation", () => {
  it("rejects an absent or short secret with one actionable error", () => {
    expect(() => requireBetterAuthSecret({ BETTER_AUTH_SECRET: undefined })).toThrow(/set BETTER_AUTH_SECRET/);
    expect(() => requireBetterAuthSecret({ BETTER_AUTH_SECRET: "too-short" })).toThrow(/at least 32/);
  });

  it("accepts an explicitly configured secret", () => {
    expect(requireBetterAuthSecret({ BETTER_AUTH_SECRET: "a-private-test-value-with-32-characters" })).toBe("a-private-test-value-with-32-characters");
  });

  it("requires explicit production database and authentication origins", () => {
    expect(() => getBetterAuthUrl({ NODE_ENV: "production" })).toThrow(/BETTER_AUTH_URL/);
    expect(() => getDatabaseUrl({ NODE_ENV: "production" })).toThrow(/DATABASE_URL/);
    expect(getBetterAuthUrl({ NODE_ENV: "production", BETTER_AUTH_URL: "https://boomotech.com.au" }).origin).toBe("https://boomotech.com.au");
    expect(() => getBetterAuthUrl({ NODE_ENV: "production", SITE_URL: "https://boomotech.com.au", BETTER_AUTH_URL: "http://localhost:3000" })).toThrow(/must match/);
  });

  it("enables secure authentication cookies in production", () => {
    expect(usesSecureAuthenticationCookies({ NODE_ENV: "production" })).toBe(true);
    expect(usesSecureAuthenticationCookies({ NODE_ENV: "development" })).toBe(false);
  });

  it("validates the approved production origin and server email configuration", () => {
    const environment = {
      NODE_ENV: "production", SITE_URL: "https://boomotech.com.au", BETTER_AUTH_URL: "https://boomotech.com.au",
      BETTER_AUTH_SECRET: "a-private-test-value-with-32-characters", DATABASE_URL: "postgresql://app:private@db.internal/boomotech",
      RESEND_API_KEY: "test-key", AUTH_FROM_EMAIL: "BoomoTech <noreply@send.boomotech.com.au>",
      BOOKING_NOTIFICATION_EMAIL: "requests@example.test", BOOKING_FROM_EMAIL: "BoomoTech <noreply@send.boomotech.com.au>",
      BOOKING_TRUST_PROXY: "true",
    };
    expect(validateProductionEnvironment(environment)).toEqual({ authUrl: "https://boomotech.com.au", siteUrl: "https://boomotech.com.au" });
    expect(() => validateProductionEnvironment({ ...environment, AUTH_FROM_EMAIL: "BoomoTech send.boomotech.com.au" })).toThrow(/AUTH_FROM_EMAIL/);
    expect(() => validateProductionEnvironment({ ...environment, BOOKING_FROM_EMAIL: "sender@boomotech.com.au" })).toThrow(/BOOKING_FROM_EMAIL/);
    expect(() => validateProductionEnvironment({ ...environment, BETTER_AUTH_URL: "http://localhost:3000" })).toThrow(/must (?:match the production SITE_URL origin|be https:\/\/boomotech\.com\.au)/);
    expect(() => validateProductionEnvironment({ ...environment, ADMIN_TEMP_PASSWORD: "must-be-removed" })).toThrow(/remove ADMIN_TEMP_PASSWORD/);
    expect(() => validateProductionEnvironment({ ...environment, AUTH_E2E_DATABASE_PATH: ".test-db/production-must-not-use-this" })).toThrow(/test-only AUTH_E2E_DATABASE_PATH/);
    expect(() => validateProductionEnvironment({ ...environment, BOOKING_TRUST_PROXY: "false" })).toThrow(/BOOKING_TRUST_PROXY must be true/);
    expect(validateProductionEnvironment({ ...environment, OPENAI_CHAT_ENABLED: "false" })).toEqual({ authUrl: "https://boomotech.com.au", siteUrl: "https://boomotech.com.au" });
    expect(() => validateProductionEnvironment({ ...environment, OPENAI_CHAT_ENABLED: "true" })).toThrow(/OPENAI_API_KEY/);
    expect(validateProductionEnvironment({ ...environment, OPENAI_CHAT_ENABLED: "true", OPENAI_API_KEY: "server-only-test-key" })).toEqual({ authUrl: "https://boomotech.com.au", siteUrl: "https://boomotech.com.au" });
    expect(() => validateProductionEnvironment({ ...environment, SHOP_ENABLED: "yes" })).toThrow(/SHOP_ENABLED must be true or false/);
    expect(() => validateProductionEnvironment({ ...environment, SITE_INDEXING_ENABLED: "yes" })).toThrow(/SITE_INDEXING_ENABLED must be true or false/);
  });
});
