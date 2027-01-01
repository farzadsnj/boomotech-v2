import { describe, expect, it, vi } from "vitest";
import { requireAuthenticationEmailDelivery } from "./email-delivery";
import { EmailTransportDeliveryError } from "../email/resend";

describe("authentication email delivery enforcement", () => {
  it("does not report success when the provider rejects delivery", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const correlationId = "12345678-1234-4abc-8123-000000000001";
    const providerFailure = new EmailTransportDeliveryError({ category: "validation", status: 422, providerCode: "validation_error", correlationId });

    await expect(requireAuthenticationEmailDelivery("verification", async () => {
      throw providerFailure;
    })).rejects.toBe(providerFailure);

    const event = String(warning.mock.calls[0]?.[0]);
    expect(JSON.parse(event)).toMatchObject({
      event: "security_dependency_unavailable",
      dependency: "authentication_email",
      operation: "verification",
      reason: "validation",
      errorType: "EmailTransportDeliveryError",
      status: 422, providerCode: "validation_error", correlationId,
    });
    warning.mockRestore();
  });

  it("omits exception names, payloads and raw messages from unexpected background failures", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const failure = Object.assign(new Error("synthetic provider response"), { name: "private@example.test", token: "synthetic-token" });
      await expect(requireAuthenticationEmailDelivery("password-reset", async () => { throw failure; })).rejects.toBe(failure);
      const event = String(warning.mock.calls[0]?.[0]);
      expect(JSON.parse(event)).toMatchObject({ operation: "password-reset", errorType: "unknown", reason: "delivery" });
      expect(event).not.toMatch(/synthetic provider response|private@example.test|synthetic-token/);
    } finally {
      warning.mockRestore();
    }
  });

  it("completes only after the delivery operation succeeds", async () => {
    const delivery = vi.fn().mockResolvedValue(undefined);
    await expect(requireAuthenticationEmailDelivery("password-reset", delivery)).resolves.toBeUndefined();
    expect(delivery).toHaveBeenCalledOnce();
  });
});
