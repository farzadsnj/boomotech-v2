import { NextResponse } from "next/server";
import { AccountSettingsError, deactivateOwnCustomerAccount } from "@/features/account/repository";
import { accountDeactivationSchema } from "@/features/account/schemas";
import { auth } from "@/lib/auth/auth";
import { recordSecurityEvent } from "@/lib/security/events";
import { readLimitedJson, RequestBodyError } from "@/lib/security/json-body";
import { hasApprovedMutationOrigin } from "@/lib/security/origin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!hasApprovedMutationOrigin(request)) {
    recordSecurityEvent("origin_rejected", { route: "/api/account/deactivate" });
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (session.user.role === "admin") return NextResponse.json({ error: "Administrator accounts cannot be deactivated here." }, { status: 403 });

  let input: unknown;
  try {
    input = await readLimitedJson(request, 2_000);
  } catch (error) {
    const status = error instanceof RequestBodyError ? error.status : 400;
    return NextResponse.json({ error: status === 413 ? "Request is too large." : status === 415 ? "Unsupported request content type." : "Invalid request." }, { status });
  }

  const parsed = accountDeactivationSchema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Check the highlighted confirmation details.", issues: parsed.error.flatten().fieldErrors }, { status: 400 });

  try {
    await auth.api.verifyPassword({ headers: request.headers, body: { password: parsed.data.currentPassword } });
  } catch {
    return NextResponse.json({ error: "The current password could not be verified." }, { status: 400 });
  }

  try {
    await deactivateOwnCustomerAccount({
      id: session.user.id,
      role: session.user.role,
      emailVerified: session.user.emailVerified,
      twoFactorEnabled: session.user.twoFactorEnabled,
    });
    recordSecurityEvent("account_self_deactivated", { userId: session.user.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AccountSettingsError) {
      return NextResponse.json({ error: error.code === "not-found" ? "The account could not be deactivated." : "Account access denied." }, { status: error.code === "not-found" ? 409 : 403 });
    }
    return NextResponse.json({ error: "The account could not be deactivated. Please try again." }, { status: 500 });
  }
}
