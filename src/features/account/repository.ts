import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { session, user } from "@/db/schema";
import { canAccessAdminDashboard, canAccessCustomerDashboard } from "@/lib/auth/access";

export type AccountSettingsActor = {
  id: string;
  role?: string | null;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean | null;
};

export class AccountSettingsError extends Error {
  constructor(public readonly code: "forbidden" | "not-found") {
    super(code);
  }
}

function assertAccountAccess(actor: AccountSettingsActor) {
  const allowed = actor.role === "admin"
    ? canAccessAdminDashboard({ user: actor })
    : canAccessCustomerDashboard({ user: actor });
  if (!allowed) throw new AccountSettingsError("forbidden");
}

export async function updateOwnProfile(actor: AccountSettingsActor, name: string) {
  assertAccountAccess(actor);
  const [updated] = await db.update(user).set({ name, updatedAt: new Date() }).where(eq(user.id, actor.id)).returning({ id: user.id, name: user.name });
  if (!updated) throw new AccountSettingsError("not-found");
  return updated;
}

export async function deactivateOwnCustomerAccount(actor: AccountSettingsActor) {
  assertAccountAccess(actor);
  if (actor.role === "admin") throw new AccountSettingsError("forbidden");

  return db.transaction(async (transaction) => {
    const [updated] = await transaction.update(user).set({
      banned: true,
      banReason: "self-deactivated",
      banExpires: null,
      updatedAt: new Date(),
    }).where(and(eq(user.id, actor.id), eq(user.role, "user"), eq(user.banned, false))).returning({ id: user.id });
    if (!updated) throw new AccountSettingsError("not-found");
    await transaction.delete(session).where(eq(session.userId, actor.id));
    return updated;
  });
}
