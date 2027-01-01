import nextEnv from "@next/env";
import { NotificationWorkerConfigurationError, validateNotificationWorkerDatabaseEnvironment, validateNotificationWorkerEnvironment } from "../src/features/notifications/config";

let closeDatabase: (() => Promise<void>) | undefined;

try {
  if (!process.env.DATABASE_URL && process.env.NODE_ENV !== "production") nextEnv.loadEnvConfig(process.cwd(), true);
  validateNotificationWorkerEnvironment();
  validateNotificationWorkerDatabaseEnvironment();
  const database = await import("../src/db");
  closeDatabase = database.closeDatabase;
  const { processNotificationOutbox } = await import("../src/features/notifications/outbox");
  const result = await processNotificationOutbox();
  console.log(`Notification worker completed: ${result.sent} sent, ${result.failed} scheduled for retry or review.`);
  process.exitCode = result.failed ? 1 : 0;
} catch (error) {
  console.error(error instanceof NotificationWorkerConfigurationError ? error.message : "Notification worker failed. Check database availability and worker preflight.");
  process.exitCode = 1;
} finally {
  await closeDatabase?.();
}
