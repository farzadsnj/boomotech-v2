import { afterEach, describe, expect, it, vi } from "vitest";
import { deliverPasswordResetEmail, deliverVerificationEmail, VerificationEmailConfigurationError, VerificationEmailDeliveryError } from "./adapter";

const message = { to: "customer@example.test", name: "Taylor <script>", verificationUrl: "https://example.test/verify-email?token=secret", expiresInMinutes: 60 };

describe("verification email adapter", () => {
  afterEach(() => { vi.restoreAllMocks(); delete process.env.RESEND_API_KEY; delete process.env.AUTH_FROM_EMAIL; delete process.env.AUTH_EMAIL_CAPTURE_PATH; });

  it("requires server-side provider configuration", async () => {
    delete process.env.AUTH_EMAIL_CAPTURE_PATH;
    delete process.env.AUTH_FROM_EMAIL;
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected provider call"));
    await expect(deliverVerificationEmail(message)).rejects.toBeInstanceOf(VerificationEmailConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("builds plain-text and escaped branded HTML", async () => {
    process.env.RESEND_API_KEY = "test-only"; process.env.AUTH_FROM_EMAIL = "BoomoTech <verified@send.boomotech.com.au>";
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ id: crypto.randomUUID() }));
    await deliverVerificationEmail(message);
    const body = JSON.parse(String(fetch.mock.calls[0][1]?.body)) as { text: string; html: string };
    expect(body.text).toContain(message.verificationUrl);
    expect(body.html).toContain("Taylor &lt;script&gt;");
    expect(body.html).not.toContain("Taylor <script>");
  });

  it("reports provider rejection without exposing provider content", async () => {
    process.env.RESEND_API_KEY = "test-only"; process.env.AUTH_FROM_EMAIL = "verified@send.boomotech.com.au";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("private provider error", { status: 500 }));
    await expect(deliverVerificationEmail(message)).rejects.toBeInstanceOf(VerificationEmailDeliveryError);
    await expect(deliverVerificationEmail(message)).rejects.toMatchObject({ diagnostics: { category: "unavailable", status: 500 } });
  });

  it("builds a branded password-reset email with a plain fallback URL", async () => {
    process.env.RESEND_API_KEY = "test-only"; process.env.AUTH_FROM_EMAIL = "BoomoTech <verified@send.boomotech.com.au>";
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ id: crypto.randomUUID() }));
    await deliverPasswordResetEmail({ kind: "password-reset", to: "customer@example.test", name: "Taylor <script>", resetUrl: "https://example.test/reset-password?token=secret", expiresInMinutes: 60 });
    const body = JSON.parse(String(fetch.mock.calls[0][1]?.body)) as { subject: string; text: string; html: string };
    expect(body.subject).toContain("Reset");
    expect(body.text).toContain("https://example.test/reset-password?token=secret");
    expect(body.html).toContain("Taylor &lt;script&gt;");
    expect(body.html).toContain("remain unchanged");
  });
});
