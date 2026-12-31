# Application security review — 8–9 November 2026

Reviewed checkout: local branch `fix/email-auth-orbit-search`, base commit `bbf99c110bf8dd9a9daee5df548f04486c3fbf93`, compared with `origin/main` `57cdc12d44cbff2b7938afbeed7a4e111aa8e854`. The local checkout also contains uncommitted PTEpath work; this review includes that code without treating it as deployed. The repository is non-shallow. No production database, credential, email provider or server was used.

Status vocabulary: **verified** means supported by current code plus a local test or direct inspection; **fixed** means this review changed a confirmed defect; **unresolved** means a required application control is incomplete; **not applicable** means the feature is absent; **not verified** means production or external evidence was unavailable.

## Authentication finding

Correct existing customer and administrator passwords work in the isolated persistent PostgreSQL-compatible test database. Password and MFA data survive repeat bootstrap, repeat migrations and a process-style module reload. A supported existing short password hash remains usable, and password input containing Unicode and surrounding whitespace is verified exactly. The current create-only bootstrap preserves the credential hash, role, verification state, MFA row, recovery data and sessions.

The reported live failure was not reproducible locally. Therefore no claim is made that the production incident is resolved. Production checks must establish the active database/schema and volume, protected environment source, stable Better Auth secret, exact canonical origin, proxy headers, cookie delivery, lockout state and credential-row integrity. A changed Better Auth secret can invalidate sessions and encrypted MFA data; it does not change the Argon2id password hash.

Confirmed defects fixed in this review:

- the normal application start and reviewed systemd template did not themselves enforce the production preflight;
- a non-production process could retain a cached connection after its database configuration changed;
- failed sign-ins and lockout transitions lacked structured, redacted application events;
- the nested site layout rendered executable JavaScript through a React `script` element;
- authentication email callbacks logged provider failures but swallowed them, allowing registration/resend UI to imply delivery when no message was accepted;
- the public authentication sender subdomain exposed DKIM but no Resend SPF/MX records at the checked return-path names on 9 November 2026; the owner must reconcile the exact domain and records in Resend/Cloudflare;
- the recovery document incorrectly implied that create-only bootstrap could be used for exceptional MFA recovery;
- one Gitleaks finding was a synthetic regression-test password and had no documented fingerprint allowlist.

## 27-control findings

| ID | Requirement | Evidence location | Status | Severity | Fix / finding | Regression test | Remaining operational dependency |
|---:|---|---|---|---|---|---|---|
| 1 | Authentication on private pages | `src/app/(site)/admin`, `src/app/(site)/dashboard`, `src/app/api`, `src/features/pte/server.ts` | verified | critical | Server Components and handlers derive the actor from the Better Auth session; UI visibility is not the authorisation boundary. | access, API route, dashboard and PTE repository tests | Recheck reverse-proxy caching after deployment. |
| 2 | Password hashing | `src/lib/auth/password.ts`, `src/lib/auth/password-protection.ts` | verified | critical | Argon2id (64 MiB, 3 iterations, parallelism 1); creation/change/reset share the same adapter and passwords are not logged. | hash-parameter and existing-hash login integration tests | None in application code. |
| 3 | Session-cookie protection | `src/lib/auth/auth.ts`, `src/lib/auth/auth-env.ts` | verified | high | Database sessions; secure cookies in production; HTTP-only/SameSite flags are provider-managed; no auth token storage in browser storage. | auth integration and production cookie-mode tests | Confirm live `Set-Cookie` through Cloudflare/Nginx without recording its value. |
| 4 | Reset-token safety | `src/lib/auth/auth.ts`, password-reset feature, Better Auth verification table | verified | critical | 60-minute bounded token, hashed provider storage, single use, replay/expiry rejection and session revocation; MFA remains enabled. | reset success, replay and expiry integration/E2E tests | Confirm captured-email mode is absent in production. |
| 5 | Login/signup abuse controls | `src/lib/auth/login-lockout.ts`, Better Auth database rate-limit table | verified | high | Persistent HMAC-keyed 5-attempt lockout plus database rate limits; cleanup is bounded and database errors fail closed. | threshold, expiry, concurrency, unknown-account and restart tests | Cloudflare must remain the only public origin so `CF-Connecting-IP` is trustworthy. |
| 6 | Admin-only routes | `src/lib/auth/access.ts`, `src/lib/auth/admin-mfa.ts`, administrator pages/APIs | verified | critical | Every privileged projection requires role `admin` and completed MFA; password-only sessions are denied. | admin API/page and MFA-pending tests | Administrator recovery/custody procedure still needs owner approval. |
| 7 | Ownership | request, notification, account and PTE repositories | verified | critical | Reads/writes bind to immutable session user ID; guest requests are not claimed by email; internal notes are excluded from customer projections. | two-customer IDOR, notification recipient and PTE cross-user tests | None in application code. |
| 8 | Parameterised queries | Drizzle repositories; bounded analytics/request sort enums | verified | high | Values use Drizzle parameters; dynamic sort/filter identifiers are enum-selected, not concatenated SQL. | filter/sort and repository integration tests | Continue review for every future raw SQL addition. |
| 9 | Server validation | route Zod schemas and `src/lib/security/json-body.ts` | verified | high | Mutations validate content type, stream size, identifiers, lengths and allowlisted fields; actor IDs/roles are not accepted from bodies. | API body-limit, mass-assignment and schema tests | None in application code. |
| 10 | XSS | React text rendering, `src/lib/email/template.ts`, JSON-LD serialization | verified | high | User content is rendered as text; email HTML is escaped; JSON-LD replaces `<`; no educational response is inserted as HTML. | stored script-like request, email escaping and metadata tests | Continue email-client preview review. |
| 11 | CSRF | Better Auth trusted origins; `src/lib/security/origin.ts`; mutation handlers | verified | critical | Cookie-authenticated custom mutations reject missing/unapproved origins in addition to SameSite cookies. | origin rejection across booking, request, account, notification and learning routes | Confirm proxy preserves the real `Origin`. |
| 12 | HTTPS | production origin validators and deployment/proxy documentation | not verified | critical | Application requires the approved HTTPS origin; no infrastructure change was made. | environment-validation tests | Live TLS, redirects, certificate, tunnel and origin reachability require operator evidence. |
| 13 | Security headers | `next.config.ts` | verified | high | CSP, `frame-ancestors`, nosniff, referrer, permissions, DENY framing and one-day non-preload HSTS in production; `unsafe-eval` is development-only. | browser response-header test | Verify effective headers at public and loopback origins; confirm HTTPS before retaining HSTS. |
| 14 | CORS | same-origin API design and exact origin checks | verified | high | No permissive CORS policy or wildcard credential sharing; CORS is not used as authorisation. | foreign-origin negative tests | None unless a future cross-origin API is approved. |
| 15 | Server-only API keys | Resend/OpenAI adapters and server config | verified | critical | Keys are read only in server modules; browser calls BoomoTech endpoints. | client-bundle secret scan | Provider-side scopes/quotas need owner review. |
| 16 | Public environment variables | source search and client-bundle boundary | verified | critical | No `NEXT_PUBLIC_*` credential or server secret reference exists. | `pnpm security:client-bundle` | Re-run for every production build. |
| 17 | Git-history secret scan | `.github/workflows/security.yml`, `.gitleaksignore` | fixed | critical | Gitleaks 8.30.1 scanned the complete current-branch history with redaction. The sole finding was a synthetic test replacement password; its exact fingerprint is documented without a secret value. A repeat scan passes. | local Gitleaks scan and pinned CI action | GitHub secret-scan check must rerun for the eventual PR. |
| 18 | Leaked-key response | history-scan result | not applicable | critical | No credential leak was identified. The synthetic test finding is not a live key and needs no rotation. | Gitleaks result | If a future leak is found, revoke/replace at the provider before history remediation. |
| 19 | Upload safety | route/source inventory | not applicable | high | No public or authenticated upload endpoint exists. | attack-surface/source search | A separate design review is required before uploads are added. |
| 20 | Payment integrity | shop routes and feature configuration | not applicable | critical | Catalogue is advisory; no payment, order, webhook or checkout implementation exists. | shop E2E asserts ordering is unavailable | A hosted provider/server verification design is required before payments. |
| 21 | Production debug exposure | build/start scripts and error boundaries | verified | high | Production build/start does not expose the development overlay; handlers return generic errors and logs use redacted categories. | production build/start E2E and console checks | Check public error pages after deployment. |
| 22 | Public files | `public/`, `.gitignore`, tracked-file inventory | verified | high | Public contains approved media/SVG only; environment, database, dump, key and test-database patterns are ignored. Fictional email previews are repository artifacts, not under `public/`. | tracked/public inventory and client-bundle scan | Review web-server aliases and backup paths on the host. |
| 23 | Vulnerable dependencies | `package.json`, lockfile, security workflow | verified | high | Production audit reports no known vulnerability after current compatible Better Auth/Zod updates. No advisory was suppressed. | `pnpm audit --prod` | Dependabot and scheduled audit remain required. |
| 24 | Unused dependencies | import/script inventory plus Knip production review | verified | low | No production dependency was identified as unused. Knip reports dynamic CLI/test/reference entry points and some exported helpers, not unused packages. Nothing was removed blindly. | build, unit and E2E suites | Reassess when optional shop/AI features are removed or enabled. |
| 25 | Failed-login logging and alerts | `src/lib/security/events.ts`, login lockout and auth route | fixed | high | Failed credentials, lockouts, auth rate limits and dependency failures now emit structured redacted events with random event IDs and no identifiers/secrets. | redaction and lockout integration tests | Central retention, alert destination, thresholds and on-call recipient remain unapproved; no email-per-failure integration was added. |
| 26 | Broader security review | auth/request/notification/PTE/config/deploy code and security docs | verified | high | Reviewed roles, ownership, outbox idempotency, private caches, redirects, PTE saves, scripts and production isolation. | full unit/security/E2E suites | Production configuration and infrastructure still require evidence. |
| 27 | Retest and report | this report and validation log | verified | critical | The complete local suite passed after the authentication-email correction: 321 unit tests, 78 security tests and 88 browser tests. Local success is not production evidence. | required command table below | Production login/email/TLS/proxy/alert evidence remains unavailable locally. |

## Validation log

| Command / review | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Passed with pnpm 11.19.0; lockfile was already current. |
| `pnpm lint` | Passed. |
| `pnpm typecheck` | Passed. |
| `pnpm test` | Passed: 74 files, 321 tests. |
| `pnpm test:security` | Passed: 20 files, 78 tests. |
| `pnpm build` | Passed with Next.js 16.4.1; 89 static pages generated. |
| `pnpm security:client-bundle` | Passed; four configured server-only sentinel values were absent from the client bundle. |
| `pnpm test:e2e` | Passed: 88 Playwright tests. |
| `pnpm audit --prod` | Passed: no known production dependency vulnerabilities. |
| Gitleaks 8.30.1 current-branch history scan | Passed after documenting the exact fingerprint of one synthetic test-only password finding; no live credential finding was identified. |
| Knip 5.70 production dependency review | No unused production dependency identified. |
| `git diff --check` | Passed; Git reported only existing line-ending conversion notices. |

## Read-only production diagnosis

Run these only as the dedicated service operator in an approved window. Do not paste output containing a connection URL or personal data into a ticket.

1. Confirm the service environment source and effective unit with `systemctl cat boomotech.service`; check file paths and variable names, not values.
2. In the same protected environment used by the service, run `psql "$DATABASE_URL" -Atqc 'select current_database(), current_schema();'` and compare the database/schema names with the approved deployment record.
3. Query only the target account ID, role, verification/MFA booleans, credential-row count, session count and active lock expiry. Never select `account.password`, `two_factor.secret`, `two_factor.backup_codes`, session tokens or verification values.
4. Confirm the database volume and migration journal were not recreated; compare backup/restore records and service deployment timestamps.
5. Compare the protected version/fingerprint records for `BETTER_AUTH_SECRET`, `SITE_URL` and `BETTER_AUTH_URL` without echoing values. Verify the public origins match exactly.
6. Perform one fresh login while following the redacted security event ID through logs. Distinguish invalid credentials, verification, rate limit/lockout, MFA, cookie/session and dependency failure.
7. Inspect `Set-Cookie` attribute names/flags only. Do not record or share the cookie value.

If the database identity, credential relationship or MFA state is inconsistent, stop and restore/investigate from the approved backup process. Do not reseed, delete rows, disable MFA or reset a password merely to make the symptom disappear.

## Release recommendation

**DO NOT RELEASE / production fix not verified.** Local evidence can validate code paths but cannot prove the reported live login incident is resolved. Before deployment, review the uncommitted PTE migration, obtain the live read-only evidence above, approve security-log retention/alerting, verify TLS/proxy/header behaviour and review the privacy/retention obligations for learning data.
