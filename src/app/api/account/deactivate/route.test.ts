import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ deactivate: vi.fn(), getSession: vi.fn(), verifyPassword: vi.fn(), record: vi.fn() }));

vi.mock("@/lib/auth/auth", () => ({ auth: { api: { getSession: mocks.getSession, verifyPassword: mocks.verifyPassword } } }));
vi.mock("@/lib/security/events", () => ({ recordSecurityEvent: mocks.record }));
vi.mock("@/features/account/repository", () => ({
  AccountSettingsError: class AccountSettingsError extends Error { constructor(public code: string) { super(code); } },
  deactivateOwnCustomerAccount: mocks.deactivate,
}));

import { POST } from "./route";

const customerSession = { user: { id: "customer-id", role: "user", emailVerified: true, twoFactorEnabled: false } };
const adminSession = { user: { id: "admin-id", role: "admin", emailVerified: true, twoFactorEnabled: true } };

function request(body: unknown, origin = "http://localhost:3000", contentType = "application/json") {
  return new Request("http://localhost:3000/api/account/deactivate", { method: "POST", headers: { "content-type": contentType, origin }, body: JSON.stringify(body) });
}

describe("account deactivation API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue(customerSession);
    mocks.verifyPassword.mockResolvedValue({ status: true });
    mocks.deactivate.mockResolvedValue({ id: "customer-id" });
  });

  it("rejects foreign origins, missing sessions, administrators and unsupported content", async () => {
    expect((await POST(request({ currentPassword: "SecurePassword99", confirmation: "DEACTIVATE" }, "https://attacker.example"))).status).toBe(403);
    mocks.getSession.mockResolvedValueOnce(null);
    expect((await POST(request({ currentPassword: "SecurePassword99", confirmation: "DEACTIVATE" }))).status).toBe(401);
    mocks.getSession.mockResolvedValueOnce(adminSession);
    expect((await POST(request({ currentPassword: "SecurePassword99", confirmation: "DEACTIVATE" }))).status).toBe(403);
    expect((await POST(request({ currentPassword: "SecurePassword99", confirmation: "DEACTIVATE" }, "http://localhost:3000", "text/plain"))).status).toBe(415);
    expect(mocks.deactivate).not.toHaveBeenCalled();
  });

  it("requires the exact confirmation and a valid current password", async () => {
    expect((await POST(request({ currentPassword: "SecurePassword99", confirmation: "deactivate" }))).status).toBe(400);
    mocks.verifyPassword.mockRejectedValueOnce(new Error("invalid"));
    const response = await POST(request({ currentPassword: "IncorrectPassword99", confirmation: "DEACTIVATE" }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "The current password could not be verified." });
    expect(mocks.deactivate).not.toHaveBeenCalled();
  });

  it("deactivates only the authenticated customer and records a redacted event", async () => {
    const response = await POST(request({ currentPassword: "SecurePassword99", confirmation: "DEACTIVATE" }));
    expect(response.status).toBe(200);
    expect(mocks.verifyPassword).toHaveBeenCalledWith({ headers: expect.any(Headers), body: { password: "SecurePassword99" } });
    expect(mocks.deactivate).toHaveBeenCalledWith(customerSession.user);
    expect(mocks.record).toHaveBeenCalledWith("account_self_deactivated", { userId: "customer-id" });
  });
});
