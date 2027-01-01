import { validSender } from "./address";

export class EmailTransportConfigurationError extends Error {
  name = "EmailTransportConfigurationError";
}

type FailureCategory = "dns" | "network" | "tls" | "timeout" | "authentication" | "permission"
  | "validation" | "rate-limit" | "unavailable" | "rejected" | "invalid-response";

// Only documented machine codes may cross the transport boundary. Provider
// messages can contain addresses, request data and links.
const providerCodes = new Set([
  "missing_api_key", "restricted_api_key", "invalid_api_key", "suspended_api_key", "email_above_quota",
  "invalid_permission", "validation_error", "invalid_parameter",
  "missing_required_field", "invalid_idempotency_key", "invalid_idempotent_request",
  "concurrent_idempotent_requests", "rate_limit_exceeded", "daily_quota_exceeded",
  "monthly_quota_exceeded", "application_error", "service_unavailable", "dns_lookup_failed",
  "not_found", "method_not_allowed", "missing_required_parameter", "invalid_attachment",
  "resource_in_use", "resource_locked", "return_path_unavailable", "tracking_unavailable",
]);

export type DeliveryDiagnostics = {
  category: FailureCategory;
  correlationId: string;
  status?: number;
  providerCode?: string;
  providerRequestId?: string;
};

export type DeliveryReceipt = { providerId: string; correlationId: string };

export class EmailTransportDeliveryError extends Error {
  name = "EmailTransportDeliveryError";

  constructor(readonly diagnostics: DeliveryDiagnostics) {
    super(`Email delivery failed (${diagnostics.category}).`);
  }
}

function transportFailure(error: unknown): FailureCategory {
  const cause = error instanceof Error ? error.cause : undefined;
  const errors = cause instanceof AggregateError ? cause.errors : [cause, error];
  const codes = errors.map((item) => item && typeof item === "object" && "code" in item && typeof item.code === "string" ? item.code : "");
  if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)
    || codes.some((code) => code === "ETIMEDOUT" || /^UND_ERR_.*TIMEOUT$/.test(code))) return "timeout";
  if (codes.some((code) => ["ENOTFOUND", "EAI_AGAIN", "ENODATA"].includes(code))) return "dns";
  if (codes.some((code) => /^(?:ERR_TLS_|ERR_SSL_|CERT_|UNABLE_TO_|DEPTH_ZERO_|SELF_SIGNED_|ERR_OSSL_)/.test(code))) return "tls";
  return "network";
}

function rejection(status: number): FailureCategory {
  if (status === 401) return "authentication";
  if (status === 403) return "permission";
  if (status === 408) return "timeout";
  if (status === 429) return "rate-limit";
  if (status >= 500) return "unavailable";
  if (status === 400 || status === 422) return "validation";
  return "rejected";
}

function safeIdentifier(value: unknown) {
  return typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value) ? value : undefined;
}

export type ServerEmail = {
  from: string;
  to: string | string[];
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  idempotencyKey?: string;
};

export const escapeEmailHtml = (value: string) => value.replace(/[&<>'"]/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
})[character] as string);

export const preserveEmailLineBreaks = (value: string) => escapeEmailHtml(value).replace(/\r?\n/g, "<br>");

export async function sendEmailWithResend(message: ServerEmail) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new EmailTransportConfigurationError("Email delivery is not configured.");
  if (!validSender(message.from)) throw new EmailTransportConfigurationError("Use a valid sender mailbox on send.boomotech.com.au.");

  const correlationId = crypto.randomUUID();
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from: message.from,
        to: Array.isArray(message.to) ? message.to : [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    throw new EmailTransportDeliveryError({ category: transportFailure(error), correlationId });
  }

  const status = response.status;
  const providerRequestId = safeIdentifier(response.headers.get("x-request-id") ?? response.headers.get("request-id"));
  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    const category = transportFailure(error);
    if (response.ok && !(error instanceof SyntaxError)) throw new EmailTransportDeliveryError({ category, status, correlationId, providerRequestId });
  }
  if (!response.ok) {
    const name = body && typeof body === "object" && "name" in body ? body.name : undefined;
    const providerCode = typeof name === "string" && providerCodes.has(name) ? name : undefined;
    throw new EmailTransportDeliveryError({ category: rejection(status), status, providerCode, providerRequestId, correlationId });
  }
  const providerId = safeIdentifier(body && typeof body === "object" && "id" in body ? body.id : undefined);
  if (!providerId) throw new EmailTransportDeliveryError({ category: "invalid-response", status, correlationId, providerRequestId });
  return { providerId, correlationId };
}
