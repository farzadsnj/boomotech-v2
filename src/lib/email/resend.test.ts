import { afterEach, describe, expect, it, vi } from "vitest";
import { EmailTransportConfigurationError, preserveEmailLineBreaks, sendEmailWithResend } from "./resend";

const message = {
  from: "BoomoTech <verified@send.boomotech.com.au>",
  to: "customer@example.test",
  subject: "Test message",
  text: "Plain text",
  html: "<p>Plain text</p>",
};

describe("server email transport", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.RESEND_API_KEY;
  });

  it("requires a server-only Resend key", async () => {
    delete process.env.RESEND_API_KEY;
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected provider call"));
    await expect(sendEmailWithResend(message)).rejects.toBeInstanceOf(EmailTransportConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("normalizes recipients and keeps reply-to optional", async () => {
    process.env.RESEND_API_KEY = "test-only";
    const id = crypto.randomUUID();
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ id }));
    await expect(sendEmailWithResend({ ...message, replyTo: "reply@example.test", idempotencyKey: "notification:test" }))
      .resolves.toMatchObject({ providerId: id, correlationId: expect.any(String) });
    const body = JSON.parse(String(fetch.mock.calls[0][1]?.body)) as { to: string[]; reply_to?: string };
    expect(body.to).toEqual(["customer@example.test"]);
    expect(body.reply_to).toBe("reply@example.test");
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get("Idempotency-Key")).toBe("notification:test");
  });

  it("keeps the HTTP status for a non-JSON error and safely preserves formatted text", async () => {
    process.env.RESEND_API_KEY = "test-only";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("private provider response", { status: 500 }));
    await expect(sendEmailWithResend(message)).rejects.toMatchObject({ diagnostics: { status: 500, category: "unavailable" } });
    expect(preserveEmailLineBreaks("first <line>\nsecond")).toBe("first &lt;line&gt;<br>second");
  });

  it.each(["BoomoTech send.boomotech.com.au", "sender@example.test", "x@send.boomotech.com.au\nBcc: bad@example.test"])("blocks a malformed or unapproved sender before fetch: %s", async (from) => {
    process.env.RESEND_API_KEY = "test-only";
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("unexpected call"));
    await expect(sendEmailWithResend({ ...message, from })).rejects.toBeInstanceOf(EmailTransportConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([[401, "authentication"], [403, "permission"], [422, "validation"], [429, "rate-limit"], [503, "unavailable"]])("classifies HTTP %i without retaining provider text", async (status, category) => {
    process.env.RESEND_API_KEY = "test-only";
    const requestId = crypto.randomUUID();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ name: "validation_error", message: "private provider response" }, { status, headers: { "x-request-id": requestId } }));
    const failure = await sendEmailWithResend(message).catch((error: unknown) => error);
    expect(failure).toMatchObject({ diagnostics: { status, category, providerRequestId: requestId, providerCode: "validation_error", correlationId: expect.any(String) } });
    expect(JSON.stringify(failure)).not.toContain("private provider response");
  });

  it("rejects malformed success responses and drops untrusted error fields", async () => {
    process.env.RESEND_API_KEY = "test-only";
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(
      Response.json({ name: "private", message: "private" }, { status: 422, headers: { "x-request-id": "private" } }),
    );
    await expect(sendEmailWithResend(message)).rejects.toMatchObject({ diagnostics: { category: "invalid-response" } });
    await expect(sendEmailWithResend(message)).rejects.toMatchObject({ diagnostics: { category: "validation", providerCode: undefined, providerRequestId: undefined } });
  });

  it.each([["ENOTFOUND", "dns"], ["CERT_HAS_EXPIRED", "tls"], ["ECONNRESET", "network"], ["UND_ERR_CONNECT_TIMEOUT", "timeout"]])("classifies fetch cause %s", async (code, category) => {
    process.env.RESEND_API_KEY = "test-only";
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed", { cause: { code } }));
    await expect(sendEmailWithResend(message)).rejects.toMatchObject({ diagnostics: { category, correlationId: expect.any(String) } });
  });

  it("distinguishes provider timeouts without disclosing request data", async () => {
    process.env.RESEND_API_KEY = "test-only";
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new DOMException("provider detail", "TimeoutError"));
    await expect(sendEmailWithResend(message)).rejects.toMatchObject({ diagnostics: { category: "timeout" } });
  });
});
