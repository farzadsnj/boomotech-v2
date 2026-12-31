# REPLACEMENT CODEX PROMPT — Preserve PTEpath, share BoomoTech accounts

This prompt supersedes the earlier BoomoTech_Learning_PTE_Codex_Prompt.md. Stop the earlier implementation direction.

## Outcome and non-negotiable design

The owner wants the ORIGINAL PTEpath application shown at:
https://farzad-pte-path-79.admirableparrot1.chatgpt.site/
served inside BoomoTech at the EXACT route:
/learning/pte-academic

This is a source integration of that app, preserving its distinct template. It must not be a new PTE page built from the BoomoTech marketing/service template, and the requested route must not merely redirect to the external chatgpt.site URL. Do not use an iframe.

Use the attached original PTEpath source reference and the owner's screenshot as the visual source of truth:
- White left sidebar with PTEpath identity.
- My dashboard, Practice studio, Mistake notebook, Grammar & collocations, My progress, My study plan, Study settings, user profile.
- Pale blue canvas, slim top bar, personal greeting.
- Large blue feature panel beside Today's focus.
- Four compact statistic cards, daily practice list and study guidance.
- Original typography, cards, spacing, icons and responsive character.

Preserve this look while improving accessibility and implementation quality. Add a small "By BoomoTech" / "Back to BoomoTech" link without turning the practice app into a marketing page. BoomoTech marketing routes keep their existing appearance.

Complete locally and leave changes uncommitted for owner review. Do not push, deploy, change production data, DNS, domains, tunnel routes, ports or server services. Do not change the existing hosted PTEpath publication as part of this task.

## 1. Inspect and selectively undo the wrong implementation

Read AGENTS.md and current project docs before changing the repository. Inspect git status, working diff and relevant recent commits to identify exactly what the earlier PTE task changed.

Remove or replace only the new PTE marketing-template page, duplicated practice UI and conflicting assumptions introduced by the earlier task. Preserve usable task logic/content/tests where appropriate. Keep the useful Learning menu/hub integration and unrelated user work.

No blanket git reset --hard, git clean, checkout . or broad revert. If the earlier task modified a mixed-purpose file, edit only the relevant hunks. Report what was replaced and retained.

The latest local checkout is authoritative; GitHub main may not contain the ongoing work.

Relevant reviewed BoomoTech architecture:
- Next.js App Router, strict TypeScript, React, shared styles.
- PostgreSQL/Drizzle, Better Auth, verified email, password policy, lockout, admin MFA.
- Root src/app/layout.tsx currently renders SiteHeader, SiteFooter, Chatbot, ScrollToTop, providers and main unconditionally.
- src/components/auth/account-form.tsx currently hardcodes customer login to /dashboard, registration callback to /dashboard?verified=true and registration completion to /check-email.
- Public content is driven by src/content/pages.ts, routes.ts and src/app/[...segments]/page.tsx with dynamicParams=false.
- Existing serviceGroups drive menu and service catalogue; every real service must still appear exactly once.

Inspect auth login/register/check-email/resend/verify-email/email-verification-result/password-recovery/MFA and server access helpers, not just AccountForm.

## 2. Use the provided original source

The source reference folder contains original UI files from the PTEpath source commit:
882065842be02ecbd298fdb9c63266f9c01d5d3a
(publication version 2, reviewed 7 November 2026).

Primary files:
- reference/ptepath-original/app/page.tsx — original UI and interactions.
- reference/ptepath-original/app/globals.css — original visual template.
- reference/ptepath-original/app/content.ts — original task bank and lessons.
- reference/ptepath-original/app/layout.tsx and public/favicon.svg.
- package.reference.json — original dependency information, NOT a replacement package.json.
- legacy-progress-api.reference.ts and legacy-schema.reference.ts — reference only; do not use as account authorization.
- DESIGN_REFERENCE.png — owner-supplied screenshot.

The original UI is a compact client component with view state, any types and broad global CSS. Refactor it into typed feature components while preserving the visual result. Original data has 15 questions and a small lesson bank; expand it below. Do not import the entire starter, node_modules, root configs, Workers runtime, D1 adapter, connector code or deployment manifests into BoomoTech.

The original uses DM Sans body and Manrope headings with a remote Google Fonts CSS import. Preserve the visual typography through the project's self-hosted font approach, with a suitable Persian font/fallback; do not keep a runtime external font import.

Original CSS contains global body, main, nav, button, h1 etc. Isolate PTE styles using CSS modules, a scoped root and intentional tokens. Do not paste those global selectors into BoomoTech globals. Likewise, prevent BoomoTech's marketing CSS from distorting PTEpath.

Restructure App Router layouts so PTEpath uses its own sidebar/topbar shell and does not inherit the marketing header/footer/chatbot. Prefer a minimal shared root with appropriate route-group layouts; route groups must not alter URLs. Do not add a second html/body inside a nested layout or hide the marketing layout after hydration with a pathname effect. Retain provider/auth functionality, metadata, skip links and existing marketing behaviour.

The base path itself opens PTEpath's dashboard/preview, not a separate marketing introduction. Internal views may use nested routes with reload/deep-link support. Fix all original /api/progress, root-relative links, logo links and favicon paths for this integration.

## 3. One BoomoTech account and profile

PTEpath must use the EXISTING BoomoTech identity. No new password store, separate registration, custom SSO tokens or ChatGPT sign-in requirement.

Guest journey:
1. Open /learning/pte-academic and see the original PTEpath shell with honest preview/empty state.
2. "Sign in", "Create account", "Start practice" and saving/personal study actions take guests to the existing BoomoTech /login or /register, carrying a safe return destination.
3. Show a simple message: "Use your BoomoTech account for PTEpath and BoomoTech services."
4. Preserve the PTE return destination through switching login/register, check-email, verification/resend, and any required challenge.
5. Enforce the existing password, email verification, session and applicable MFA requirements.
6. After requirements are met and an authenticated session is established, return to /learning/pte-academic.
7. If the verification step does not create a session, return to login with the destination retained; do not fake a signed-in state.
8. First-time learners complete onboarding. Returning learners resume their saved dashboard.

Already signed-in verified users should enter without another login or duplicated profile. Display name, initials and verified email come from the existing account/session. PTE settings store only learning-specific fields. Link account/profile edits to existing BoomoTech account settings. Provide a PTEpath entry from the BoomoTech customer dashboard and a return link from PTEpath.

Make default BoomoTech login behaviour remain unchanged when there is no PTE return intent. Preserve existing administrator routing and MFA rules; a return parameter must never bypass them or create an elevated role.

Create a central validated return-path helper. Allow only intended local destinations. Reject external origins, protocol-relative URLs, encoded redirect tricks and authentication loops. Revalidate at the final redirect, not just the first link. Prefer approved opaque intent/state where appropriate; store no tokens, email addresses, passwords or full profile objects in query strings or localStorage. Do not trust a URL user ID.

Everything runs on the same BoomoTech origin at this stage, using the existing secure HTTP-only session. Do not introduce cross-domain cookie sharing or redirect visitors back to the hosted chatgpt.site origin to simulate shared login.

## 4. Account-linked durable progress

Replace browser-only identity with learning data owned by the immutable authenticated BoomoTech user ID and stored in PostgreSQL through Drizzle. This supersedes the prior prompt's localStorage-only scope.

Add reviewed additive migrations and a domain/repository boundary for learning profiles/onboarding, plans, attempts, drafts, mistakes/reviews and manually entered score history. Use foreign keys, ownership indexes and appropriate uniqueness/idempotency constraints. Define deletion/reset/export behaviour and document retention implications without inventing legal policy.

Every protected read/write must derive ownership from the verified session on the server. Another user's record ID, supplied userId, email address or legacy pte_learner cookie must never grant access. Validate inputs, body limits, origins and rate limits with existing project patterns. Keep private responses no-store and noindex. Protect exports and deletion equally.

Use separate namespaced learning APIs, not an unscoped global progress endpoint. Avoid a giant last-write-wins full-progress blob that silently overwrites another tab/device. Use granular updates, idempotent attempt submission and explicit conflict handling where needed. Persist real elapsed time and preserve drafts on expiry/navigation/reload.

Show "Saved" only after server acknowledgement, with retry/offline/validation/error states. Preserve unsaved work during recoverable failures without exposing one user's drafts to the next account on that browser. Clear private caches and pending saves on logout/account switch; revalidate identity before writes. A delayed save from user A must never be submitted under user B.

Cross-device resume must work for the same account. Two users on the same browser must see separate data. Learning data must not enter the public search index, service chatbot context, analytics, URLs or logs.

Legacy guest migration, if implemented, must be explicit and confirmed by the signed-in user using a validated export/import. The old cross-origin cookie/database cannot be silently read or reassigned from BoomoTech. Do not import all anonymous records or merge by display name/email.

## 5. First-visit onboarding and flexible plans

Remove the hardcoded 20-day programme throughout visible copy, navigation, defaults, metadata, plan logic and tests. Rename "20-day study plan" to "My study plan". "Day X of Y" uses each learner's real chosen duration.

After verified login, if no completed learning profile exists, present a first-visit onboarding flow inside the PTEpath template:
- Study duration in days, or estimated exam date (including "not booked yet" with a chosen preparation duration).
- Start date.
- Daily available minutes and available study days.
- Preferred study time and timezone.
- Target score, current level or optional previous Reading/Writing scores.
- English/Persian help preference.

Suggested guidance:
"Choose an estimated exam date or preparation period. A clear timeframe helps you stay focused and use your study time well. You can change it later."
Persian:
"یک تاریخ تقریبی برای آزمون یا یک بازه زمانی برای آمادگی انتخاب کن. داشتن زمان مشخص کمک می‌کند متمرکز بمانی و وقتت را بهتر استفاده کنی. بعداً می‌توانی آن را تغییر بدهی."

Do not imply the exam is booked. Do not guarantee 79+ in the chosen time. Avoid forcing a default duration of 20 days or an unchangeable exam date.

Generate a real per-day plan from the selected timeframe, available study days/minutes, assessment results and exercise availability. Include baseline assessment, guided study, timed practice, spaced mistake review and final revision. Use all relevant Reading/Writing tasks, weighted transparently by weaknesses and available time rather than invented official score weights.

Validate positive/rational ranges; support short, long and custom plans without retaining the old arbitrary 5–90-day restriction. Handle future starts, exam-date boundaries, no available study days, missed days, completed/expired plans and timezone-safe date arithmetic. Explain when a timeframe/workload is too tight and suggest changes while letting the learner revise it.

Let settings update future workload without deleting past attempts, drafts or completed work. Replanning must not mark old work incomplete or pretend repeated exercises are new. Ask onboarding only until it is successfully saved; interrupted onboarding resumes and does not create duplicate plans.

## 6. Turn every PTEpath menu into substantial working content

Audit every original sidebar view, practice card, lesson link, notebook action, score entry, plan/settings control, source link and profile link. Use real routes/actions and meaningful loading, empty, success and error states. No dead links, "#" placeholders or cosmetic buttons.

Build a self-contained Reading/Writing preparation workspace. Retain all original features and expand them meaningfully:
- Fill in the Blanks (Dropdown), with familiar Reading & Writing FIB label as an alias where useful.
- Fill in the Blanks (Drag and Drop), with accessible select/keyboard alternative.
- Reorder Paragraph.
- Reading Multiple Choice, Single Answer.
- Reading Multiple Choice, Multiple Answers.
- Summarise Written Text.
- Write Essay.

Verify exact current task names, skill contributions, time/word limits, negative marking and scoring instructions from the latest official Pearson format pages and score guide. Do not assume older preparation names imply current skill contributions. Practice time limits are labelled app defaults when Pearson uses a section clock.

Start official source research with:
https://www.pearsonpte.com/pte-academic/test-format/reading/
https://www.pearsonpte.com/pte-academic/test-format/speaking-writing/
Then follow current official score-guide links. Add source URL and last-reviewed date to the learning content model. If sources disagree, flag the exact issue instead of inventing a resolution.

Minimum usable original content for this milestone:
- At least 10 exercises per task type above: 70 total, including at least 10 SWT and 10 essay prompts.
- Every reading exercise has a checked key, rationale for correct and incorrect options where applicable, difficulty, tags and relevant lesson links.
- Every SWT has key ideas, a complete form-compliant model response and a plain-English explanation; include helpful Persian explanations.
- Every essay has planning guidance, a complete model essay within the verified form limits, a structural breakdown and a self-review checklist. An outline alone is not a model essay.
- Label short skill drills separately from full-length task practice.
- At least 24 concise grammar/cohesion lessons with examples, common errors, mini exercises, feedback and Persian explanations.
- At least 150 contextual academic collocations grouped by topic/pattern, with Persian meanings, example sentences and linked practice.
- Reading strategy guides for all five Reading task types; SWT and essay guides with worked examples and revision exercises.

Grammar coverage: parts of speech/word families; sentence structure; subject–verb agreement; articles; countability; prepositions; tenses; passive; relative clauses; gerunds/infinitives; conjunctions; punctuation; parallel structure; reference words; paragraph cohesion; academic word choice/collocations.

Mistake notebook should link an error to its explanation, related lesson and retry exercise. Review recommendations and plan adjustments must use actual performance. No artificial streaks/history. Track accuracy separately by task and distinguish writing form checks, self-review and any manually entered official/mock scores. Do not mix these in one misleading percentage chart.

Preserve timers and drafts, improve accuracy after backgrounding/reload, prevent duplicate submissions and explain pause/untimed behaviour. Provide accessible modals with focus management and reorder controls operable without dragging.

Do not market the site as guaranteeing complete preparation or a result. The practical goal is to minimise the need to search elsewhere for Reading/Writing study. Explain honestly that integrated PTE skills can affect results. Speaking/Listening practice is coming later; do not pretend those portals already exist or that writing/reading-only drills replace every source of those skill scores.

No fabricated automated PTE score or paid grading dependency. Form checks are heuristics; content/grammar/vocabulary self-review must be labelled. Automated AI grading is outside this request unless separately scoped and authorised. Use original exercises and model answers, not scraped copyrighted question banks or recalled live exam questions.

## 7. Replace the blue 79+ hero with a feature slideshow

Use the existing blue panel's dimensions, round corners, typography and visual language. Keep the adjacent Today's focus card.

Create slides for:
1. Personal target and study plan — use the saved target, with 79+ only as the guest example.
2. Reading practice — blanks, paragraph order and comprehension.
3. Writing practice — summaries, essays and guided revision.
4. Learn from mistakes — notebook, grammar and collocations.
5. "Speaking and Listening practice — coming soon."

Use clear relevant CTAs. The coming-soon slide must not navigate to a fake active portal or promise an unapproved launch date.

Provide previous/next controls, labelled position indicators and pause/play if auto-advancing. If automatic, use a calm interval (around 7 seconds), pause on hover/focus and after manual interaction, and disable auto-play for reduced motion. Do not steal focus, announce every automatic transition, or move the primary CTA while someone is interacting. Support keyboard, touch and small screens. Keep accessible inactive slides out of the tab order and reserve stable height to avoid layout shifts.

## 8. Learning discovery and route integrity

Keep Learning under BoomoTech Services, the /learning hub, relevant /resources and footer links. They should open /learning/pte-academic directly into the distinct app. Do not remove unrelated services or weaken the shared catalogue's completeness/uniqueness checks.

Keep public search limited to learning descriptions/guides, never personal data. Do not add learning to the paid booking catalogue just to display it in navigation.

Remove conflicting catch-all/static route records for any explicit routes. Ensure direct visits, reloads, browser back/forward and nested links all work. Give the PTE app appropriate titles, favicon and canonical URLs. Keep personalised pages and APIs noindex/no-store; respect the project's existing indexing flags without changing launch configuration.

## 9. Tests and delivery requirements

Use meaningful unit, integration and Playwright tests. Verify:
- Original design fidelity against the reference screenshot at desktop size and sensible mobile adaptation.
- BoomoTech marketing routes retain their header/footer/styles and function normally.
- /learning/pte-academic has the PTEpath shell, not the marketing shell.
- Guests reach existing login/register with safe return intent.
- Registration, email verification/resend, expired/reused verification links, login and required challenges preserve a legitimate PTE destination.
- External/malformed return URLs and auth loops fail safely.
- Default non-PTE login and administrator MFA flows still work.
- Same account resumes data in another browser; two accounts cannot read/update each other's learning records.
- Logout/account switching with queued autosaves cannot leak or misassign drafts.
- First login onboarding, subsequent resume and interrupted onboarding work.
- Plans for multiple durations/timezones and edited exam dates retain prior completed work.
- Carousel controls/pause/reduced motion/keyboard access work.
- Every sidebar view, exercise type, lesson, notebook retry and profile link works.
- Exercise keys/model-answer form, schema validity, required content counts, source records and link integrity are checked.
- Timers, draft recovery, duplicate submit/idempotency, save failures, export/reset and data conflicts work.

Run current required repository checks, including lint, typecheck, tests, security tests, build, client-bundle secret scan and critical end-to-end flows. Use isolated local databases and test email capture; no production credentials or migrations. Add generated migration SQL for review, not production execution.

Update documentation to explicitly supersede the earlier marketing-template/browser-only/20-day decisions. Document the route layout, shared auth redirect flow, learning schema/migrations, source provenance, content audit, score limitations, onboarding/planning, deletion/export and tests.

Deliver:
1. Summary of selectively removed/replaced earlier changes.
2. Visual comparison evidence and local review routes.
3. Shared-account auth/onboarding explanation and migration requirements.
4. Content inventory by task and lesson/collocation totals with rule-source review dates.
5. Test results, remaining limitations and any blocked items.

Do not claim completion if auth, actual original template, data isolation or required content remains unfinished. Leave all work local and uncommitted; domain/production rollout is a later task.

