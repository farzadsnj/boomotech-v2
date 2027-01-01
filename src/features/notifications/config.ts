import { isMailbox, validSender } from "../../lib/email/address";

export type NotificationWorkerConfiguration = {
  resendApiKey: string;
  adminEmail: string;
  fromEmail: string;
  siteUrl: string;
  customerReplyTo?: string;
};

export class NotificationWorkerConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotificationWorkerConfigurationError";
  }
}

type NotificationEnvironment = Record<string, string | undefined>;

function requiredValue(name: string, environment: NotificationEnvironment) {
  const value = environment[name]?.trim();
  if (!value) throw new NotificationWorkerConfigurationError(`Notification worker configuration is missing ${name}.`);
  return value;
}

function validSiteUrl(environment: NotificationEnvironment) {
  const value = requiredValue("SITE_URL", environment);
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
      throw new Error("unsupported protocol");
    }
    return url.origin;
  } catch {
    throw new NotificationWorkerConfigurationError("Notification worker configuration has an invalid SITE_URL.");
  }
}

function optionalReplyTo(environment: NotificationEnvironment) {
  const value = environment.CUSTOMER_REPLY_TO_EMAIL?.trim();
  if (!value) return undefined;
  if (!isMailbox(value)) {
    throw new NotificationWorkerConfigurationError("Notification worker configuration has an invalid CUSTOMER_REPLY_TO_EMAIL.");
  }
  return value;
}

export function validateNotificationWorkerEnvironment(environment: NotificationEnvironment = process.env): NotificationWorkerConfiguration {
  const adminEmail = requiredValue("BOOKING_NOTIFICATION_EMAIL", environment);
  const fromEmail = requiredValue("BOOKING_FROM_EMAIL", environment);
  if (!isMailbox(adminEmail)) throw new NotificationWorkerConfigurationError("Notification worker configuration has an invalid BOOKING_NOTIFICATION_EMAIL.");
  if (!validSender(fromEmail)) throw new NotificationWorkerConfigurationError("BOOKING_FROM_EMAIL requires a sender mailbox on send.boomotech.com.au.");
  return {
    resendApiKey: requiredValue("RESEND_API_KEY", environment),
    adminEmail,
    fromEmail,
    siteUrl: validSiteUrl(environment),
    customerReplyTo: optionalReplyTo(environment),
  };
}

export function validateNotificationWorkerDatabaseEnvironment(environment: NotificationEnvironment = process.env) {
  const value = requiredValue("DATABASE_URL", environment);
  try {
    const url = new URL(value);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) throw new Error("invalid database URL");
  } catch {
    throw new NotificationWorkerConfigurationError("Notification worker configuration has an invalid DATABASE_URL.");
  }
  return value;
}
