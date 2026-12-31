"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PasswordInput } from "@/components/auth/password-input";
import { authClient } from "@/lib/auth/client";
import { accountDeactivationSchema } from "../schemas";

type Errors = Partial<Record<"currentPassword" | "confirmation", string>>;

export function AccountDeactivationForm() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setFormError("");
    const parsed = accountDeactivationSchema.safeParse(Object.fromEntries(new FormData(formElement)));
    if (!parsed.success) {
      const next = Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message])) as Errors;
      setErrors(next);
      const first = Object.keys(next)[0];
      requestAnimationFrame(() => (formElement.elements.namedItem(first) as HTMLElement | null)?.focus());
      return;
    }

    setErrors({});
    setPending(true);
    try {
      const response = await fetch("/api/account/deactivate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "deactivate");
      await authClient.signOut().catch(() => undefined);
      router.replace("/login?deactivated=true");
      router.refresh();
    } catch (error) {
      setFormError(error instanceof Error && error.message !== "deactivate" ? error.message : "The account could not be deactivated. Please try again.");
      setPending(false);
    }
  }

  return <form className="dashboard-settings-form dashboard-settings-deactivation" noValidate onSubmit={submit} ref={form}>
    <p className="dashboard-settings-form__required"><span aria-hidden="true">*</span> Required fields</p>
    <p className="dashboard-settings-deactivation__notice">Deactivation blocks sign-in and signs out every device. Your requests and learning history are retained. Contact BoomoTech if you later need the account reactivated.</p>
    <div className="dashboard-settings-field">
      <label htmlFor="deactivation-password">Current password <span aria-hidden="true">*</span></label>
      <PasswordInput autoComplete="current-password" error={errors.currentPassword} id="deactivation-password" name="currentPassword" onValue={() => { setFormError(""); setErrors((current) => ({ ...current, currentPassword: undefined })); }} />
      {errors.currentPassword ? <p className="dashboard-settings-field__error" id="deactivation-password-error">{errors.currentPassword}</p> : null}
    </div>
    <div className="dashboard-settings-field">
      <label htmlFor="deactivation-confirmation">Type DEACTIVATE to confirm <span aria-hidden="true">*</span></label>
      <input aria-describedby={errors.confirmation ? "deactivation-confirmation-error" : "deactivation-confirmation-help"} aria-invalid={Boolean(errors.confirmation)} autoCapitalize="characters" autoComplete="off" id="deactivation-confirmation" name="confirmation" onChange={() => { setFormError(""); setErrors((current) => ({ ...current, confirmation: undefined })); }} spellCheck={false} type="text" />
      <p className="dashboard-settings-field__hint" id="deactivation-confirmation-help">This additional confirmation helps prevent accidental deactivation.</p>
      {errors.confirmation ? <p className="dashboard-settings-field__error" id="deactivation-confirmation-error">{errors.confirmation}</p> : null}
    </div>
    {formError ? <p className="dashboard-settings-form__error" role="alert">{formError}</p> : null}
    <button className="dashboard-settings-deactivation__button" disabled={pending} type="submit">{pending ? "Deactivating…" : "Deactivate my account"}</button>
  </form>;
}
