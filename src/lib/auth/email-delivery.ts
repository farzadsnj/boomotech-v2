import { recordSecurityEvent } from "@/lib/security/events";
import { EmailTransportConfigurationError, EmailTransportDeliveryError, type DeliveryReceipt } from "@/lib/email/resend";

type AuthenticationEmailOperation = "password-reset" | "verification";

export async function requireAuthenticationEmailDelivery(
  operation: AuthenticationEmailOperation,
  delivery: () => Promise<void | DeliveryReceipt>,
) {
  try {
    const receipt = await delivery();
    if (receipt) console.info(JSON.stringify({ event: "auth_mail_accepted", operation, ...receipt }));
  } catch (error) {
    const details = error instanceof EmailTransportDeliveryError ? error.diagnostics : undefined;
    const reason = details?.category ?? (error instanceof EmailTransportConfigurationError ? "configuration" : "delivery");
    recordSecurityEvent("security_dependency_unavailable", {
      dependency: "authentication_email",
      operation,
      reason,
      errorType: error instanceof EmailTransportDeliveryError || error instanceof EmailTransportConfigurationError ? error.name : "unknown",
      ...details,
      correlationId: details?.correlationId ?? crypto.randomUUID(),
    });
    throw error;
  }
}

// Better Auth awaits explicit resends but can background signup and reset.
// A failed delivery must not reveal account existence or leak an exception to its logger.
export async function handleAuthenticationEmail(...args: Parameters<typeof requireAuthenticationEmailDelivery>) {
  try {
    await requireAuthenticationEmailDelivery(...args);
  } catch {
    // The redacted event above records the failure. Keep the public response generic.
    return;
  }
}
