"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState } from "react";
import type { ZodError } from "zod";
import { authClient } from "@/lib/auth/client";
import { adminLoginSchema, loginSchema, registrationSchema } from "@/lib/auth/schemas";
import { authenticationErrorCategory } from "@/lib/auth/client-error";
import { authHref, validatedReturnPath } from "@/lib/auth/return-path";
import { PasswordInput, PasswordRequirements } from "./password-input";

type Mode = "register" | "login" | "admin";
type Errors = Record<string, string>;

function errorsFrom(error: ZodError): Errors {
  return Object.fromEntries(error.issues.map((issue) => [String(issue.path[0] ?? "form"), issue.message]));
}

export function AccountForm({ mode, returnTo, notice }: { mode: Mode; returnTo?: string; notice?: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const safeReturn = validatedReturnPath(returnTo);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const validation = mode === "register" ? registrationSchema.safeParse(values) : mode === "admin" ? adminLoginSchema.safeParse(values) : loginSchema.safeParse(values);
    if (!validation.success) {
      const nextErrors = errorsFrom(validation.error);
      setErrors(nextErrors);
      const first = Object.keys(nextErrors)[0];
      requestAnimationFrame(() => (form.elements.namedItem(first) as HTMLElement | null)?.focus());
      return;
    }
    setErrors({});
    setPending(true);
    try {
      if (mode === "register") {
        const parsed = registrationSchema.parse(values);
        const result = await authClient.signUp.email({ name: parsed.name, email: parsed.email, password: parsed.password, callbackURL: safeReturn ?? "/dashboard?verified=true" });
        if (result.error) throw new Error("registration");
        router.push(authHref("/check-email", safeReturn));
      } else if (mode === "admin") {
        const parsed = adminLoginSchema.parse(values);
        const result = await authClient.signIn.username({ username: parsed.username, password: parsed.password });
        if (result.error) {
          const category = authenticationErrorCategory(result.error);
          if (category === "verification-required") {
            router.push("/check-email");
            return;
          }
          if (category === "rate-limited") { setFormError("Too many sign-in attempts. Wait before trying again."); return; }
          if (category === "unavailable") { setFormError("Sign in is temporarily unavailable. Try again later."); return; }
          throw new Error("login");
        }
        if (result.data && "twoFactorRedirect" in result.data && result.data.twoFactorRedirect) {
          router.push("/admin/mfa");
          return;
        }
        router.push("/admin");
      } else {
        const parsed = loginSchema.parse(values);
        const result = await authClient.signIn.email({ email: parsed.email, password: parsed.password });
        if (result.error) {
          const category = authenticationErrorCategory(result.error);
          if (category === "verification-required") { router.push(authHref("/check-email", safeReturn)); return; }
          if (category === "rate-limited") { setFormError("Too many sign-in attempts. Wait before trying again."); return; }
          if (category === "unavailable") { setFormError("Sign in is temporarily unavailable. Try again later."); return; }
          throw new Error("login");
        }
        if (result.data && "twoFactorRedirect" in result.data && result.data.twoFactorRedirect) {
          router.push("/admin/mfa");
          return;
        }
        router.push(result.data?.user.role === "admin" ? "/admin" : safeReturn ?? "/dashboard");
      }
      router.refresh();
    } catch {
      setFormError(mode === "register" ? "We could not create the account. Check the details or try again later." : "The sign-in details could not be verified.");
    } finally {
      setPending(false);
    }
  }

  function clearFieldError(name: string, value: string) {
    if (formError) setFormError("");
    if (!errors[name]) return;
    const form = formRef.current;
    if (!form) return;
    const values = Object.fromEntries(new FormData(form));
    values[name] = value;
    const schema = mode === "register" ? registrationSchema : mode === "admin" ? adminLoginSchema : loginSchema;
    const parsed = schema.safeParse(values);
    const stillInvalid = !parsed.success && parsed.error.issues.some((issue) => issue.path[0] === name);
    if (!stillInvalid) setErrors((current) => { const next = { ...current }; delete next[name]; return next; });
  }

  const field = (name: string, label: string, type: string, autoComplete: string) => <div className="auth-field">
    <label htmlFor={`${mode}-${name}`}>{label} <span aria-hidden="true">*</span></label>
    {type === "password" ? <PasswordInput autoComplete={autoComplete} error={errors[name]} id={`${mode}-${name}`} name={name} onValue={(value) => { clearFieldError(name, value); if (name === "password") setPassword(value); else setConfirmation(value); }} /> : <input aria-describedby={errors[name] ? `${mode}-${name}-error` : undefined} aria-invalid={Boolean(errors[name])} autoComplete={autoComplete} id={`${mode}-${name}`} name={name} onChange={(event) => clearFieldError(name, event.currentTarget.value)} required type={type} />}
    {errors[name] ? <p className="auth-field__error" id={`${mode}-${name}-error`}>{errors[name]}</p> : null}
  </div>;

  return <form className="auth-form" noValidate onSubmit={submit} ref={formRef}>
    {notice ? <p className="auth-form__notice" role="status">{notice}</p> : null}
    <p className="auth-form__required"><span aria-hidden="true">*</span> Required fields</p>
    {mode === "register" ? field("name", "Full name", "text", "name") : null}
    {mode === "admin" ? field("username", "Administrator username", "text", "username") : field("email", "Email address", "email", "email")}
    {field("password", "Password", "password", mode === "register" ? "new-password" : "current-password")}
    {mode === "register" ? field("confirmPassword", "Confirm password", "password", "new-password") : null}
    {mode === "register" ? <><PasswordRequirements confirmation={confirmation} password={password} /><p className="auth-form__hint">By creating an account, you acknowledge the <Link href="/privacy">Privacy Policy</Link> and <Link href="/cookies">Cookies & browser storage</Link>.</p></> : null}
    {formError ? <p className="auth-form__error" role="alert">{formError}</p> : null}
    <button className="auth-submit" disabled={pending} type="submit">{pending ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}</button>
    {mode === "register" ? <p className="auth-form__alternate">Already registered? <Link href={authHref("/login", safeReturn)}>Sign in</Link></p> : mode === "login" ? <><p className="auth-form__alternate"><Link href={authHref("/forgot-password", safeReturn)}>Forgot your password?</Link></p><p className="auth-form__alternate">New customer? <Link href={authHref("/register", safeReturn)}>Create an account</Link></p></> : <p className="auth-form__alternate"><Link href="/forgot-password">Forgot the administrator password?</Link> Resetting the password does not disable MFA.</p>}
  </form>;
}
