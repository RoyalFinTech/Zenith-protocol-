## 2026-12-04 continuation — PR #59 deployed to production; runtime smoke-test limitations recorded

- PR #59, “Improve matrix readability and wallet branding”, was merged into `main` as exact commit `aaf035b2bb73654279bf960afd1e6cc68d70e362` at 2026-12-04 18:13:47 UTC. Main-branch GitHub Actions run #47395471852 passed for frontend and backend.
- The Render Royal Workspace API service `srv-dajmafdg1s2s73ba8k5g` initially did not receive an automatic build/deploy event for this main commit. Investigation confirmed the previous live release was still on `1f62af401783489cd027e8444daaff8f2189239b`; no matching failed or ignored build event for the new commit was present. The exact underlying GitHub-to-Render event-delivery cause is not proven.
- A controlled recovery deployment was triggered without clearing the build cache. Render deployment `dep-dc9gj829lscs739bqbag`, build `bld-dc9gj829lscs739bqbc0`, checked out the exact `aaf035b2bb73654279bf960afd1e6cc68d70e362` commit from `main`, completed its build successfully, started `npm start`, logged `Zenit API listening on 0.0.0.0:10000`, and reached Render status `live` at 2026-12-04 18:44:39 UTC. Render emitted successful `build_ended` and `deploy_ended` events.
- Production service configuration was re-read after deployment: correct repository, branch `main`, root directory `backend`, build command `npm ci && npm run build`, start command `npm start`, auto-deploy on commit enabled, one instance, not suspended. No environment variables, secrets, or unrelated service settings were changed.
- PR #59 frontend changes are now in the production bundle: clearer/larger matrix nodes and numbers, active-position gold highlight tied to backend assignment, cooler matrix contrast, clearer member placement guidance, scoped wallet branding marks, responsive styling, and regression coverage. The release also fixes the matrix renderer syntax and avoids broad wallet-card CSS selectors.
- Render build warnings: npm audit reported 11 dependency findings (3 moderate, 5 high, 3 critical); Vite reported generated chunks above 500 kB. No `npm audit fix`, forced upgrades, dependency changes, or unrelated code changes were made during recovery.
- Runtime HTTP verification remains **unconfirmed**. Direct probes of `/`, `/health`, and `/config/public` could not resolve the public hostname from this execution environment; Render HTTP metrics returned no datapoints for the sampled interval. Do not state that the public endpoints, visual UI, or authenticated flows were HTTP/browser-verified based only on the successful Render deploy.
- Repository `render.yaml` specifies `healthCheckPath: /health`; the live Render service still reports a blank health-check path. Source confirms `GET /health` exists and calls the database healthcheck, but this connection exposes no Render service-update action and public HTTP verification is unavailable here. Leave the setting unchanged until it can be applied and safely verified; do not imply the drift is fixed.
- Real-device acceptance is still required for desktop QR wallet connection → ownership signature → PIN verification → dashboard hydration, plus mobile wallet handoff/QR behavior. User must enter PIN/OTP privately; never request either in chat. Also verify push notification delivery on an actual phone, sender-domain verification with an operator-controlled domain, and the public WhatsApp recovery configuration/delivery before marking those gates complete.
- No production member, wallet, PIN, session, challenge, admin, package, ledger, withdrawal, or financial records were changed by this deployment recovery.
- Next engineering sequence: (1) obtain a browser/device HTTP-capable acceptance environment and test production root, `/health`, `/config/public`; (2) perform real user-controlled wallet+PIN and mobile acceptance; (3) inspect the missed auto-deploy integration path and restore reliable commit-triggered deployment without changing the known-good service config; (4) reconcile Render health-check drift only after verifying behavior; (5) continue page-by-page frontend interaction/responsive QA; (6) address npm vulnerabilities in a separate reviewed dependency PR; (7) update engineering/deployment docs after each verified gate.

---

## 2026-11-28 continuation — Supabase resumed, PIN negative-path test merged, latest Render deploy live

- Continuation follows the user's report that the Supabase project had been resumed. Fresh Supabase management checks confirm project `fukvhfrqafudqwnnuimq` in `eu-west-1` is `ACTIVE_HEALTHY` (PostgreSQL 17.6). No restore/pause call was made in this continuation.
- Read-only inspection re-confirmed the auth tables `app_users`, `wallet_accounts`, `user_sessions`, `pin_challenges`, and `pin_reset_challenges`, with RLS enabled. Migration history remains present through `20261008165004_whatsapp_identity_pin_recovery`.
- Read-only member preflight for `royalfintech` confirms role `Member`, configured PIN, zero failed PIN attempts, no active PIN lock, one verified primary BNB Smart Chain wallet (chain ID 56), with the verified wallet address matching the account's wallet address, zero active sessions, and zero active unused PIN challenges. A WhatsApp number is registered (only a boolean was checked). No phone number, wallet address, or PIN hash was selected or exposed.
- A first preflight query referenced the non-existent `pending_registrations.wallet_address` column and returned PostgreSQL SQLSTATE 42703. The read-only query was corrected and succeeded. No data was changed by the failed or successful reads.
- PR #48, [test(auth): cover wrong-PIN session rejection](https://github.com/RoyalFinTech/Zenith-protocol-/pull/48), was squash-merged into `main` as `9cb8a0be828ae89cf63bb939641148d0e94e9f4e`. It changes only `backend/tests/production.integration.test.ts`. The added isolated PostgreSQL integration assertion verifies an incorrect four-digit PIN returns HTTP 401 without a token or new session and leaves the PIN challenge unused/retryable; the subsequent correct-PIN path still succeeds.
- GitHub Actions main run #1272 passed on exact main SHA `9cb8a0be828ae89cf63bb939641148d0e94e9f4e`: backend lint, admin-provision guard, full production build, migration checks, unit tests, PostgreSQL integration tests, frontend build, login wiring, and trust UI checks all succeeded. Run: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/46128861694.
- Render Royal Workspace service `srv-dajmafdg1s2s73ba8k5g` automatically built and deployed this main commit. Deploy `dep-dc59iu0jo6nc73cibhig` reached `live` at 2026-11-28 09:07:58 UTC; Render recorded successful build and deploy events, and the new instance logged `Zenit API listening on 0.0.0.0:10000`. The previously deployed auth fix at `d2ad0a3b1d59450c6b77cbaf3809afd21b845efe` remains part of this main history; the additional change in `9cb8a0b` is test-only.
- Authentication contract remains unchanged: an existing member's signed-wallet verification creates a one-time PIN challenge without issuing a session; the browser displays the 4-digit PIN and calls `POST /api/auth/pin/verify`; only backend acceptance creates the session and releases dashboard access. A wrong PIN must not create a session; the challenge remains retryable until expired/consumed. Forgot PIN is available on the returning-member PIN screen and uses the existing WhatsApp recovery route; cancellation restores the originating login state.
- **Still outstanding:** real desktop/device acceptance using the user's own QR wallet: registered wallet connection → ownership signature → PIN field → user enters their PIN privately → dashboard data hydrates. This requires the user's browser/wallet interaction; no PIN or OTP is to be requested or shared in chat. CI, source inspection, DB preflight and Render startup are not proof that the real wallet relay and browser interaction succeeded.
- The member's WhatsApp number exists in the database, but the active MailerSend WhatsApp runtime configuration (`MAILERSEND_API_KEY`, `MAILERSEND_WHATSAPP_FROM`, `MAILERSEND_WHATSAPP_PIN_RESET_TEMPLATE_ID`) and real OTP delivery have not been independently verified. No recovery message was triggered. Check the public `whatsappPinRecoveryEnabled` boolean through `/config/public` when HTTP access is available, then verify a real delivery only through a user-initiated recovery test.
- Public HTTP probes to `/health` and `/config/public` could not be resolved from this environment; Render HTTP metrics returned no request datapoints for the sampled window. Do not claim either endpoint was HTTP-verified. Render `healthCheckPath` remains blank although repository `render.yaml` expects `/health`; no unrelated Render setting was changed.
- No production member/account/wallet/PIN/session/challenge, schema/migration, admin, ledger, package, or financial data was mutated. The only database operations were read-only account/schema/migration checks; CI migrations/tests used an isolated CI PostgreSQL database.
- Render's build still reports 9 dependency audit findings (3 moderate, 3 high, 3 critical) and a Vite chunk-size warning above 500 kB. No forced dependency upgrades were applied; track these separately from auth acceptance.
- This section supersedes earlier 2026-11-28 checkpoint statements that PR #48 was unmerged or the `9cb8a0b` Render deployment was still in progress. Lower sections remain as historical audit entries.

---

## 2026-11-28 — PR #47 merged and authentication fix deployed

- PR #47, `fix(auth): keep returning wallet login on PIN handoff`, was squash-merged into `main` as `d2ad0a3b1d59450c6b77cbaf3809afd21b845efe`.
- GitHub Actions passed on the exact PR head `2ed118c0496430e150c1c192e953ef61bf33020d`: push run #1265 and pull-request run #1266 both completed successfully (frontend build/login/trust UI tests and backend lint, production build, migrations, unit and PostgreSQL integration tests).
- Render Royal Workspace service `srv-dajmafdg1s2s73ba8k5g` deployed that merge commit successfully. Deploy `dep-dc59eb0473hc73afrdk0` reached status `live` on 2026-11-28 08:58:28 UTC. Render recorded `build_ended` with `buildStatus=succeeded`, `deploy_ended` with `deployStatus=succeeded`, and the new instance logged `Zenit API listening on 0.0.0.0:10000`.
- Production still uses the existing service configuration: branch `main`, root directory `backend`, build `npm ci && npm run build`, start `npm start`, auto-deploy on commit. No Render environment variables/secrets or unrelated settings were changed.
- Supabase project `fukvhfrqafudqwnnuimq` is `ACTIVE_HEALTHY`. Read-only preflight confirmed the target member has role `Member`, a PIN configured, zero failed PIN attempts, no current PIN lock, one verified BNB Smart Chain wallet (chain ID 56), no active session and no active PIN challenge. The PIN hash and wallet address were not read.
- Source/backend contract: for an existing member the signed-wallet endpoint produces a PIN challenge without issuing a session; the front-end then shows the four-digit PIN entry and posts to `/api/auth/pin/verify`. Only an accepted PIN creates the authenticated session and opens the dashboard. The PIN-screen Forgot PIN link reuses the existing WhatsApp recovery flow; cancel restores the screen/challenge that initiated recovery. First-time PIN setup does not show Forgot PIN.
- **Still outstanding:** actual user-device acceptance of desktop QR wallet connection → ownership signature → PIN field → valid PIN → dashboard hydration. CI, DB preflight and Render startup are green, but they do not prove the browser-wallet interaction or actual WhatsApp OTP delivery. The user's PIN/recovery code must never be shared in chat.
- External HTTP probes of `/health` and `/config/public` could not resolve the Render hostname from this environment. Do not claim those endpoints were HTTP-verified. Render's health-check path remains blank although the repo has a `/health` endpoint; no unrelated service-setting change was made.
- The Render build repeated an existing dependency audit result of 9 npm vulnerabilities (3 moderate, 3 high, 3 critical) and a Vite large-chunk warning (>500 kB). No forced dependency upgrades were applied in this auth release.
- This section supersedes earlier statements below that PR #47 was draft/unmerged or that the feature deployment was pending. Historical entries are retained as an audit trail.

---

## 2026-11-28 database-ready checkpoint — read-only checks passed; device acceptance pending

- Supabase project `fukvhfrqafudqwnnuimq` transitioned through `INACTIVE`, `COMING_UP`, and `RESTORING`, and now reports `ACTIVE_HEALTHY` in the latest check on 2026-11-28.
- Read-only schema inspection confirms the current `app_users`, `wallet_accounts`, `user_sessions`, `pin_challenges`, and `pin_reset_challenges` structures required by the deployed auth routes. Supabase migration history is present through `20261008165004_whatsapp_identity_pin_recovery`.
- The target member's read-only eligibility summary is: role `Member`; PIN configured; zero failed PIN attempts; no current PIN lock; one verified BNB Smart Chain (chain ID 56) wallet; zero active sessions; zero unexpired/unused PIN challenges. The raw PIN hash and wallet address were not selected or exposed.
- These checks confirm the DB-side account state is eligible for the returning-wallet PIN flow. They do **not** prove that a real browser/QR wallet can sign, that the PIN request succeeds over the live Render API, or that the dashboard hydrates; the real desktop acceptance test remains outstanding.
- No SQL writes, migrations, table changes, account updates, wallet rebindings, PIN resets, session creation, challenge creation, or financial/admin record changes were made during these checks.
- Latest code-bearing commit is `2cb826d35907aa71b47f86345a2440a58a0f1568`; documentation follow-up branch head before this checkpoint is `b1742203124689847bb7ccdb45bc80d3fc2cfccf`. PR #47 remains draft/open/unmerged. Code CI run #1262 passed; documentation follow-up run #1264 is being checked.
- Next gate: complete the user's real desktop QR-wallet → signature → PIN → dashboard test on the deployed app after this change reaches production. Never request the member's PIN or recovery OTP in chat.

---

## 2026-11-28 continuation — returning-wallet PIN routing and recovery (PR #47; NOT DEPLOYED)

- Latest source branch: `fix/returning-wallet-pin-route-modal-cancel-20261104`, head `2cb826d35907aa71b47f86345a2440a58a0f1568`. PR #47 remains open and draft: https://github.com/RoyalFinTech/Zenith-protocol-/pull/47. It is not merged and is not in production.
- PR #47 preserves startup routing until the app can distinguish a valid session, a current first-registration handoff, a restored returning wallet, and genuinely first-time onboarding. A returning wallet must not fall back to the onboarding screen while AppKit opens or while signature verification is pending. Wallet polling stops as soon as the backend returns a PIN challenge.
- Returning-user authentication contract reviewed in source: `POST /api/auth/verify` validates the wallet nonce/signature and returns a PIN challenge without an application token/session for an existing member. The browser displays the four-digit PIN form and submits to `POST /api/auth/pin/verify`. Only the successful PIN-verification response supplies the token; the frontend then hydrates backend state and dispatches the authenticated handoff that opens the dashboard. First-time accounts without a PIN receive the separate PIN-setup prompt; they do not receive the Forgot PIN link.
- Added `FORGOT YOUR PIN? GET ACCESS HELP` to the PIN challenge screen for returning accounts with an existing PIN. It reuses the existing registered-WhatsApp recovery flow. Cancelling recovery restores the original PIN challenge; cancelling recovery from the pre-challenge returning-member page restores that page. The top-right cancel on the returning-member panel is not a way to dismiss a required PIN challenge. Restart-wallet-verification remains available; no cancel path grants a session.
- The initial returning-member screen in the user's screenshot is pre-signature. The PIN input is intentionally shown only after the connected registered wallet successfully signs and the backend issues the challenge; do not put a PIN field ahead of wallet ownership verification.
- Latest branch-head GitHub Actions PR run #1262 passed on the code head above: frontend build, login-wiring, trust UI, backend lint, full production bundle/build guard, migrations, unit tests and PostgreSQL integration tests all passed. Run: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/46127604130. This is CI verification, not a real-device or production-database acceptance test.
- Current Supabase project `fukvhfrqafudqwnnuimq` reported `COMING_UP` on 2026-11-28 after previously reporting `INACTIVE`. The database is not considered ready until `ACTIVE_HEALTHY`; no production SQL/table/account query has been run during this status. Do not rely on 2026-11-04 account/PIN-hash/session observations as current facts until the database is healthy and rechecked read-only.
- Render Royal Workspace service `srv-dajmafdg1s2s73ba8k5g` continues to track `main` (root directory `backend`, build `npm ci && npm run build`, start `npm start`, auto-deploy on commit). Latest recorded live deploy is `dep-dbll4hflk1mc73ce0fe0`, runtime SHA `a3a302b78433bbd3c40e5fbb3ca7abb51b4cf5a0`; no PR #47 deploy exists. App logs show a process restart on 2026-11-27 and the API listening on `0.0.0.0:10000`, but this does not prove database-backed auth works. HTTP probes of the public app endpoints were not confirmed.
- Render health-check path remains blank although the repo provides `/health`; this unrelated service-setting drift was not changed. No Render environment variables, secrets, root directory, health-check configuration or production deploy settings were changed.
- No Supabase restore/pause, schema/migration, account, wallet, PIN, session, membership, financial, ledger, or admin data mutation was issued by this continuation. No PIN or recovery OTP was requested from or disclosed by the user.
- Release gate remains open: wait for Supabase `ACTIVE_HEALTHY`; inspect current schema and the registered member account read-only; test desktop QR-wallet reconnect on BNB Smart Chain through signature → challenge → valid PIN → token/session → dashboard; verify wrong-PIN handling does not create a session; test Forgot PIN/WhatsApp delivery only if runtime configuration is enabled and confirmed; test cancel/restart behavior. Then merge PR #47 only after all acceptance gates are satisfied, monitor the Render deploy to `live`, and verify public health/config endpoints plus runtime logs.
- Older November 4 sections below are historical snapshots. This 2026-11-28 section supersedes their statements about current Supabase status and current PR/deployment state.

---

## 2026-11-04 release — PIN-only returning login and registration without email verification (MERGED)

- User-authorized PR #46 was squash-merged into `main`. Merge commit: `283bc07517a75a08b9e7cb915e3177a43f061730`.
- Production Render service `srv-dajmafdg1s2s73ba8k5g` (Royal Workspace) is now live on commit `a3a302b78433bbd3c40e5fbb3ca7abb51b4cf5a0`, deploy `dep-dbll4hflk1mc73ce0fe0`. The process started and logged `Zenit API listening on 0.0.0.0:10000`. A first deployment attempt failed because `backend/scripts/build.mjs` still required removed pre-PIN UI phrases; those checks were updated to match the new PIN-only/restored-wallet contract. The corrected build then succeeded and Render marked the new deploy live.
- CI run #1239 passed on the PIN-only/email-free code commit; CI run #1241 passed on the production build-contract fix. Run #1241 now executes the complete production `npm run build` in backend CI (not only `node --check`), then runs migrations, unit tests and PostgreSQL integration tests. Frontend build/login/trust UI tests also passed.
- Returning wallet behavior: after validating any saved session, splash resumes only a current, explicitly timestamped first-registration handoff. Stale/legacy handoff tokens are cleared. With a restored wallet and no active PIN challenge, the app routes to the branded returning-member page and PIN flow instead of presenting new-user onboarding. A new member with a valid recent handoff resumes the registration wallet-connection step.
- PIN is the only active member sign-in factor. Biometric/passkey UI and post-login prompts were removed; backend `/api/auth/webauthn/*` endpoints return HTTP 410 while this feature is paused. Returning-member session creation is still gated by backend PIN verification. A wallet-only challenge cannot replace an existing PIN.
- Registration no longer requires email confirmation. The email field remains part of the member profile, subject to syntax and duplicate checks, but it is not a verification gate. Removed the unused email-verification sender implementation/tests and stale resend middleware. Registration completes on the signed wallet handoff; an integration test verifies `/api/me` works while `pending_registrations.verified_at` remains NULL. A best-effort welcome email remains asynchronous and cannot block registration.
- WhatsApp forgotten-PIN recovery remains implemented through MailerSend's WhatsApp API: E.164 phone normalization, one-time six-digit code, ten-minute expiry, attempt limits, PIN hash replacement after a valid code, old-session revocation and new-session creation. The public config exposes only `whatsappPinRecoveryEnabled` (boolean). It is enabled only when all three runtime settings are present: `MAILERSEND_API_KEY`, `MAILERSEND_WHATSAPP_FROM`, and `MAILERSEND_WHATSAPP_PIN_RESET_TEMPLATE_ID`. Unit tests cover the provider payload and unconfigured-provider behavior. **Live WhatsApp OTP delivery has not yet been demonstrated**; the deployed `/config/public` endpoint could not be reached from this session because external DNS resolution for the Render hostname failed. Do not assume delivery until the user tests “Forgot your PIN?” on the registered phone or runtime config is independently checked.
- Supabase project `fukvhfrqafudqwnnuimq` was ACTIVE_HEALTHY when checked. The member `royalfintech` is a `Member` with a verified BNB Smart Chain wallet binding, stored PIN hash in the expected scrypt format, zero failed PIN attempts and no active PIN lock. There was no active session or unexpired PIN challenge. No PIN/account/member/wallet/session/financial records were changed.
- Render health-check path remains blank (repository health endpoint is `/health`). An external HTTP probe of `/health` and `/config/public` could not be completed from this session due DNS resolution failure; the deploy record and Render startup logs were verified instead. Do not describe HTTP health probing as successful.
- Render's dependency-install log reported 9 npm audit findings (3 moderate, 3 high, 3 critical). No forced dependency upgrade was applied in this authentication release; track this as a separate dependency-security review.
- The user confirmed they do not control `zenitprotocol.com`; no DNS or Resend domain changes were made. No production financial, member, PIN, wallet or administrator records were edited.

---

## 2026-11-04 PIN validator defect corrected — CI green

- During development of this branch, the new branded PIN form's four-digit regex was initially double-escaped, which would have rejected normal PINs before calling `POST /api/auth/pin/verify`. This branch-only regression was caught and corrected before deployment; comparison confirms production `main` at SHA `d290b18be0523b48056184e764bc66a1f2367bcb` has the correctly escaped validator. An exact-source regression assertion now guards the new branch.
- Updated stale legacy assertions in `frontend/tests/trust-ui.test.mjs` that still required the old PIN recovery wording and passkey enrollment configuration. The current test suite now asserts the branded PIN-only UI instead.
- Source/test checkpoint `69dab1bcfde41d1a8d94d132394314dc83c4bfba` passed GitHub Actions run #1221: frontend build, login wiring, and trust/UI tests passed; backend lint, migrations, unit tests, and integration tests passed. Run: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/41845445798.
- The branch PIN form now validates a normal four-digit PIN client-side before calling the existing backend verifier. This corrects a branch-only regression, not a proven explanation for the earlier production symptom. The actual user's PIN cannot be tested without the secret, which must not be disclosed. Database stored-hash format and account lock state were checked read-only; the missing recent PIN challenge means the earlier production failure still needs device-level tracing.
- PR #46 remains draft/open/unmerged and is not deployed. Production still runs SHA `d290b18be0523b48056184e764bc66a1f2367bcb`. User must authorize merging to `main` before the fix reaches the live app.

---

## 2026-11-04 read-only account and live-path findings

- Supabase project `fukvhfrqafudqwnnuimq` now reports `ACTIVE_HEALTHY` (eu-west-1, PostgreSQL 17.6). Read-only table and account queries succeeded.
- The only row in `public.app_users` is username `royalfintech`, role `Member`, wallet label `0xeDFe…aAe5`. It has a verified primary `wallet_accounts` row on chain ID 56 (BNB Smart Chain), a non-null PIN hash in the expected application scrypt format, zero PIN failures, and no current PIN lock. We did not read the hash itself or attempt to infer the PIN.
- There are two historical session rows but no currently active session. This is consistent with needing a new wallet-signature + PIN login, not with an already-authenticated dashboard session.
- There are zero unexpired/unused PIN challenges for this account. Its latest challenge was created 2026-10-14 21:34 UTC; none was created in the last 24 hours and failed-attempt count remains zero. The recent login attempt therefore has not been observed reaching challenge creation in this database. Possible causes include the production frontend/build/API path or wallet signature step not reaching this backend; a device-level trace is still required to isolate which.
- The matching `pending_registrations` record is consumed and expired, including its 10-minute wallet handoff. It is old registration history and does not block returning-user authentication.
- The member is eligible for the standard authenticated member dashboard after a fresh valid wallet signature and successful PIN verification. The database row has no separate suspended/disabled status field. However, the account has zero `matrix_memberships` and zero `package_purchases`, so matrix/program/package sections will remain empty until the member separately activates a package. Dashboard account existence is distinct from program participation.
- Supabase security advisor currently reports 27 public tables with RLS enabled but no policies (INFO-level `rls_enabled_no_policy` findings). No RLS or schema changes were made; the application currently uses the backend service/database path. Review this against the intended server-only access model before altering policies.
- Render service `srv-dajmafdg1s2s73ba8k5g` is still on branch `main`, deployment SHA `d290b18be0523b48056184e764bc66a1f2367bcb`. Its health-check path remains blank (expected repository endpoint: `/health`). Latest accessible app logs show startup on 2026-11-03; the queried request-log page returned no request rows, so logs did not provide a trace of the user's PIN attempts. No Render settings or production records were changed.
- PIN-only frontend/backend changes remain on draft PR #46 and are not live. Latest source/test commit before this documentation update was `3cbe6bd2203a4b9c70e5e1413c12d9e921948619`; CI runs #41844604276 and #41844617548 were still in progress when the account findings were recorded. Previous CI failures were caused by stale frontend assertions in `trust-ui.test.mjs`; they were updated to the new branded PIN-only UI. Do not mark CI green until the next run completes.
- Operator confirmed they do not own/control `zenitprotocol.com`; no DNS, Resend domain, or sender settings were touched. No PIN reset, wallet rebinding, session creation, account changes, or financial-data changes were performed.

---

## 2026-11-04 continuation — PIN-only returning login and onboarding QA (NOT DEPLOYED)

- Work continues on PR #46: https://github.com/RoyalFinTech/Zenith-protocol-/pull/46, branch `fix/pin-setup-bypass-guard-2026-10-30`. The branch remains draft/open/unmerged. The latest source/test commit at this update is `f6326422da940f9a86454466cb3363940c0f944f`; frontend/backend CI reruns #41843038668 and #41843047105 were still running/queued when recorded. Earlier test attempts failed in the frontend test step due to a malformed regex in the new test file; the latest test file was simplified and rerun. Do not record the new CI as green until these current runs complete.
- Returning-member UI now has a dedicated full-screen branded access page using the existing official asset `/zenit-logo.png`, with “ZENIT PROTOCOL · POWERED BY ROYAL FINTECH” branding. It probes the already-connected wallet first and avoids opening a second wallet selector when a connection is restored. The successful wallet signature opens the required PIN screen; it does not issue a returning-member session.
- PIN is now the only active sign-in verification method. The front end no longer contains biometric/passkey UI, WebAuthn calls, enrollment code, or post-login biometric prompts. The backend intercepts every `/api/auth/webauthn/*` request and returns HTTP 410 Gone. WebAuthn handlers, schema, and stored credentials are retained but unreachable so they can be deliberately restored later.
- A misleading Profile PIN panel was corrected: it previously described PIN as optional and said dashboard access did not depend on it, contradicting the backend. The panel, PIN-save confirmation, and return-user page now state that wallet ownership plus the four-digit PIN is required. Profile PIN change still uses an authenticated session and `POST /api/auth/pin/change`.
- Authentication contract reviewed in source: `/api/auth/verify` validates the wallet signature; a returning member receives a `pin_challenges` row and no token; `POST /api/auth/pin/verify` (or `/pin/setup` only when the account has no PIN) creates the session. New registration saves a PIN hash with a short-lived wallet handoff; a valid registration handoff creates the member account and initial session. Unrecognized wallets without a valid registration handoff remain rejected.
- Existing PIN setup hardening remains in place: `/api/auth/pin/setup` locks the challenge and user rows and returns 409 if a PIN already exists, preventing a wallet-only challenge from replacing an existing PIN.
- Supabase project `fukvhfrqafudqwnnuimq` remains `INACTIVE`. Database/table access has not been restored, so the specific account's wallet binding, PIN hash presence, role/status, package/membership prerequisites, and dashboard eligibility cannot yet be verified. No account reset, PIN reset, or data modification was attempted. Operator confirmed they do not own/control `zenitprotocol.com`; no DNS/Resend changes were made.
- Production remains on Render deployment SHA `d290b18be0523b48056184e764bc66a1f2367bcb`. PR #46 changes are not live. No database rows, sessions, wallet bindings, financial records, provider secrets, or Render settings were modified.
- Remaining acceptance gates: latest CI green; real-device returning-wallet → signature → PIN → dashboard test; new registration → wallet handoff → account/dashboard test; verify the user's specific Supabase account after DB reactivation; inspect any PIN hash mismatch or account state read-only before changing anything; responsive visual QA. Keep passkeys frozen until deliberately reopened.

---

## PIN setup bypass hardening — implementation complete, review pending — 2026-10-30

- PR #46: https://github.com/RoyalFinTech/Zenith-protocol-/pull/46. Clean branch from current `main`; 2 source/test commits, 2 files changed. CI runs #1167 and #1168 passed (backend + frontend); run #1168: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/41007462715.
- Security change: `/api/auth/pin/setup` locks both the unused challenge row and member row (`FOR UPDATE OF c,u`), rejects with HTTP 409 when `app_users.pin_hash` is already populated, and therefore cannot reset a returning member's PIN from wallet signature alone. The integration test verifies HTTP 409 and unchanged PIN hash.
- Review confirmed returning-member `/api/auth/verify` returns a challenge without a token/profile; `/api/auth/pin/verify` issues session only after PIN; PIN setup is for accounts with no existing PIN. PIN modal restart obtains a fresh challenge. Biometrics/passkeys remain optional.
- PR #46 remains draft, open, unmerged and undeployed. Latest observed CI is green and GitHub reports mergeable. Do not merge/deploy until operator authorizes release because Render auto-deploys commits to `main`.
- Push infrastructure is present: service worker, authenticated subscription endpoints, VAPID-based Web Push, and delivery calls for package purchase/activation and withdrawal request/status/completion. Actual delivery on the operator's phone remains unverified; device permission must be granted by the browser/OS, and iOS requires Home Screen installation.
- Render service remains live on `d290b18` in Royal Workspace; `/health` setting is blank while repo `render.yaml` expects `/health`. Available Render tools can inspect but not update this service field. No Render settings were changed.
- Resend currently lists `zenitprotocol.com` as `failed`; DKIM, SPF MX/TXT and return-path CNAME records are all reported failed. Do not assume the operator controls this domain or change DNS. A domain the operator controls must be confirmed before sender-domain remediation.
- Supabase project ref `fukvhfrqafudqwnnuimq` is listed as `INACTIVE`; read-only table/advisor retrieval failed with `Database is possibly not accessible at the moment`. No production financial/member integrity findings can be claimed from this session.
- Direct public HTTP smoke checks could not be run from this environment (DNS resolution unavailable). Real-device wallet → PIN → dashboard, push delivery, and responsive visual acceptance remain manual gates.
- No production database rows, member accounts, wallet bindings, financial records, admin state, provider secrets, or Render settings were modified.

---

## Returning-member PIN gate and splash repair — merged and deployed — 2026-10-29

- **PR #43:** https://github.com/RoyalFinTech/Zenith-protocol-/pull/43 — squash-merged.
- **Production commit:** `d290b18be0523b48056184e764bc66a1f2367bcb`.
- **Render deployment:** `dep-dbhrkj7avr4c73and4vg` — status `live`; build succeeded at 2026-10-29 21:28:57 UTC and the service reported live at 21:29:49 UTC. Runtime logs reported `Zenit API listening on 0.0.0.0:10000`.
- **CI:** run #1143 passed frontend build, login-wiring and trust-UI tests; backend lint, admin provisioning guard, bundle syntax guard, migrations, unit tests and integration tests all passed on source/test checkpoint `1b9c4c8c58bfd69862a3d34bec3245b4790e8119`. Later changes in the PR before merge were documentation-only.
- **Authentication behavior changed:** returning wallet signatures now create a one-time PIN/setup challenge without an application token or private profile payload. Session issuance happens only after PIN verification/setup. Unknown wallets without a valid registration handoff no longer silently create accounts. PIN cannot be skipped or dismissed; an explicit restart option can obtain a new challenge. Passkeys/biometrics remain optional.
- **Startup behavior changed:** splash readiness is persisted and handled idempotently; the wallet bridge pauses signature retries while PIN is pending and marks the app handoff complete after authenticated state is restored.
- **Onboarding:** the woman-focused remote image references were replaced by `frontend/public/zenit-financial-workspace.svg`, an original local vector financial-workspace illustration. The decorative star badge now uses the repository's existing `/zenit-logo.png` asset. The illustration is not a photograph; mobile/desktop visual acceptance is still pending.
- **Production smoke-test limitation:** the Render API confirms the deployed commit is live, but the available web-fetch route could not open `https://zenith-protocol-qvfe.onrender.com/` or `/health`. Therefore an independent HTTP response/body check and the real-wallet/PIN dashboard journey are **not verified**. Do not report the user journey as fixed until tested on the operator's phone.
- **Outstanding Render drift:** live service `srv-dajmafdg1s2s73ba8k5g` remains on branch `main`, root directory `backend`, build `npm ci && npm run build`, start `npm start`, and **blank health-check path**; repository `render.yaml` specifies `/health`. The available Render tools can read service settings but do not expose an update-service action to change this field. No unrelated settings were changed.
- **Build/security follow-up:** Render's `npm ci` reported 9 dependency vulnerabilities (3 moderate, 3 high, 3 critical). They were not auto-fixed during this auth deployment; perform a separate dependency audit and compatibility-reviewed remediation.
- **No production account, wallet, session, financial/ledger, membership, admin, or Supabase record was intentionally modified.** The prior read-only Supabase table listing failed with a database-access error, so no fresh row counts are claimed.
- **Next work:** run operator real-device acceptance for returning wallet → required PIN → dashboard; verify mobile/desktop artwork; fix the health-check setting through an authorized Render dashboard/operator path; implement the shared branded status-card improvements; complete real-phone push notification acceptance and the read-only financial/membership integrity audit.


---

## Returning login wallet auto-resume — CI green, merged and deployed — 2026-10-09 12:13 UTC

- **PR #41:** https://github.com/RoyalFinTech/Zenith-protocol-/pull/41 — merged as `a4cf6e71a8f5d8c5f79e6757b904083972da5fdc`.
- **Automated QA:** CI run #1055 passed both frontend and backend jobs, including TypeScript/frontend build, the focused login wiring regression suite, trust UI tests, backend lint, unit tests, integration tests, and the production build guard: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/37928249965.
- **Render deployment:** Royal Workspace service `srv-dajmafdg1s2s73ba8k5g` is live on merged SHA `a4cf6e71a8f5d8c5f79e6757b904083972da5fdc`. Deployment `dep-db4djq740ujc73ed2hq0` completed successfully at 2026-10-09 12:13:10 UTC. Live app: https://zenith-protocol-qvfe.onrender.com.
- **Root cause:** The previous returning-login flow opened AppKit even when a wallet connection already existed, and the polling loop could stop when it saw a connected address before session authentication/dashboard hydration had completed. A same-address/token fast path could also return before this tab completed the dashboard handoff. Provider initialization could transiently publish a disconnected state and clear an otherwise valid browser session.
- **Wallet route fix:** The bridge checks an existing connection first and does not reopen the selector for a connected wallet. When AppKit reports connected before the Wagmi signing connector is ready, it waits for provider hydration. A valid backend session is restored and the profile/dashboard is loaded; otherwise the user must approve the backend wallet-signature challenge. Polling only completes when `appHandoffComplete` is true, not when an address merely appears.
- **Login UX:** The returning-member dialog checks the wallet immediately, closes and proceeds to the dashboard when sign-in completes, offers a retry for an already-connected wallet if the signature was cancelled/provider is still syncing, and opens the wallet selector only when no wallet connection is found. Saved passkey is still an optional alternative; PIN/passkey setup is not a mandatory gate.
- **Session safety:** A transient missing provider account no longer deletes a valid app session. The explicit Disconnect action still clears local session state and best-effort logs out.
- **Data safety:** No production member, financial, package-settlement, matrix-placement, ledger, withdrawal or admin records were changed.
- **Remaining acceptance:** Code review, automated CI and the live Render deployment are confirmed. A real browser/device acceptance is still required to verify the operator's own returning wallet and profile dashboard in the actual browser; we have not used or impersonated the user's wallet.

## Returning-wallet → dashboard; optional PIN/passkey setup — QA green and deployed — 2026-10-09 11:34 UTC

- **User-reported behavior:** After registration, signing in with a returning wallet could leave the app on the Connect Wallet screen because backend wallet verification returned a PIN challenge but no session token. Closing the biometric/passkey prompt also lacked a prominent skip action.
- **Root cause confirmed in source:** backend/src/routes/auth.ts POST /api/auth/verify short-circuited returning accounts before inserting a usable session and issuing a token. frontend/src/wallet-bridge.ts immediately returned on a PIN challenge and separately refused to resync while a stale zenitPinChallenge key remained. A post-authentication event then displayed biometric enrollment without a clear “Skip for now” option, and Profile lacked a persistent enrollment route.
- **Backend change:** PR #38 (https://github.com/RoyalFinTech/Zenith-protocol-/pull/38) changes successful wallet-signature verification to create the session and issue the auth token for returning members, while including PIN verification/setup as an optional challenge. Signature verification and BNB Smart Chain checks remain required. The registration handoff behavior remains intact.
- **Wallet bridge change:** Session restoration now also emits the authenticated event after backend profile/dashboard hydration. Successful wallet auth awaits the backend data loader before revealing the app, then opens the dashboard and presents PIN only as an optional extra. Old API responses that have a PIN challenge but no token retain a compatibility fallback; a valid token is never blocked. Disconnect/session cleanup removes stale PIN challenge state.
- **Interface change:** The PIN prompt explains that the dashboard is already available and includes an explicit “SKIP FOR NOW · OPEN DASHBOARD” button plus a close control. The optional passkey prompt includes “SKIP FOR NOW” and an X/cancel control. Profile now includes “SET UP PASSKEY / BIOMETRICS”; the real existing WebAuthn enrollment endpoints are used, rather than a mock.
- **Regression protection:** frontend/tests/login-wiring.test.mjs asserts the new controls, token/optional-challenge behavior, and route wiring. backend/scripts/build.mjs blocks the production frontend build if the skip buttons, Profile action, or optional-auth contract is missing.
- **QA:** Final PR-head CI run #1011 completed with both frontend and backend jobs successful: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/37923921296. Frontend TypeScript/build, login-wiring and trust UI tests, backend lint, production bundle syntax guard, unit/integration test workflow all passed. The CI integration test environment is governed by its configured test-database setup; no destructive QA was run against production data.
- **Current status:** PR #38 is merged at `9028275736aa7a4fd538600901e7bc52723094ec`. Royal Workspace Render service `srv-dajmafdg1s2s73ba8k5g` reports deployment `dep-db4d07hsrm7s738i29og` **LIVE** on that exact commit; build finished at 2026-10-09 11:30:40 UTC and the API started listening at 11:31:22 UTC. Live app: https://zenith-protocol-qvfe.onrender.com. Direct access to its health URL was unavailable from this environment, so this confirms Render’s deployment/runtime logs, not a full browser acceptance. The real phone biometric sheet and live WalletConnect signature were not exercised here; browser/device acceptance still needs login, skip-PIN, skip-passkey, Profile enrollment/cancel, disconnect/reconnect and backend-profile refresh testing.
- **Data safety:** No production user, wallet, PIN, passkey credential, ledger, purchase, earnings, withdrawal or financial record was modified manually for QA. The new backend route behavior takes effect only for future authenticated wallet sign-ins.

## Create Account → Connect Wallet handoff — fixed, CI-green, and deployed — 2026-10-09 10:52 UTC

- **User report:** The registration “Create Account” button appeared unresponsive and did not reliably advance to the Connect Wallet step/dashboard onboarding.
- **Source findings:** Registration was rendered as a generic `div` and depended on a separate delegated global click dispatcher. The optional-WhatsApp path also opened a reminder modal before submitting, creating a second, easy-to-miss action before registration could proceed. The wallet action used optional chaining, which could silently do nothing while the wallet bridge was still loading.
- **Fix in PR #36:** https://github.com/RoyalFinTech/Zenith-protocol-/pull/36, merged as `eb3b4df4ff49557e26f539062fed045c2a926013`. Converted the identity area to a real `form`, made Create Account a submit button, and wired one dedicated submit handler for mouse/touch and Enter-key submission. Removed the additional WhatsApp reminder gate because WhatsApp is optional. Expanded the submit try/catch to reset the button and surface validation/network errors. Made the dynamically created Connect Wallet button explicitly `type="button"` and show a clear message if the wallet bridge is not ready.
- **Build/deploy guard in PR #37:** https://github.com/RoyalFinTech/Zenith-protocol-/pull/37, merged as `99fc2d61e3918e81a59b5a0e09a671e52f7caa50`. Because the only frontend files in PR #36 did not trigger the existing Render service (the service's `rootDir` is `backend`), a contract assertion was added to `backend/scripts/build.mjs`. A production build now fails if the form/submit handler, Connect Wallet button, wallet-ready feedback, or no-reminder behavior is missing. This guard change caused the intended rebuild of the bundled frontend on the existing service.
- **Source-control/CI verification:** PR #36 head run #991 passed frontend build, login-wiring, trust-UI, backend lint, no-auto-admin guard, migrations, unit and integration tests. Post-merge main run #993 passed all jobs. PR #37 run #995 and post-merge main run #997 both passed frontend build/login/trust checks and backend lint, admin-provision guard, migrations, unit/integration tests.
- **Render live deployment confirmed:** Royal Workspace `tea-dadvf02d0e5s73eha320`, existing service `srv-dajmafdg1s2s73ba8k5g`, URL https://zenith-protocol-qvfe.onrender.com, deployment `dep-db4cdd6q1p3s739to8ug`, exact runtime commit `99fc2d61e3918e81a59b5a0e09a671e52f7caa50`, status `live`, completed `2026-10-09T10:51:26.130093Z`. Render recorded a successful build and deployment, and runtime logs report `Zenit API listening on 0.0.0.0:10000`.
- **Behavioral contract:** User identity submission calls `POST /api/auth/register/request`; a successful response stores the one-time `walletHandoffToken` and sets `zenitAuthMode=onboarding`, replaces identity form content with Connect Wallet, and preserves the existing wallet-signature + PIN-authentication route into the authenticated dashboard. Backend auth, session/JWT, and ledger logic were not changed.
- **Data safety:** No production accounts, pending registrations, wallet bindings, financial transactions, memberships, balances, or ledger rows were created/deleted/rewritten as part of this work.
- **Remaining acceptance gate:** Automated build + source contract and backend integration tests pass, and the exact merge SHA is live. A real operator-device browser click through wallet approval and dashboard entry was not independently executed here because it requires the user's browser and actual wallet session. Ask the operator to hard-refresh the live URL (Ctrl+Shift+R), fill the registration form, leave WhatsApp blank to confirm it is optional, click Create Account once, confirm the Connect Wallet step appears, connect/sign with their intended wallet, complete the PIN prompt if shown, and confirm the dashboard opens. Do not enter or generate production credentials on the operator's behalf. If it still fails, record exact UTC time, the visible toast, and the browser Network result for `POST /api/auth/register/request` before further changes.

---

## Registration failure incident — fixed and deployed — 2026-10-09 00:48 UTC

- **User-visible symptom:** the registration UI displayed `Registration failed` after the user confirmed the country picker and WhatsApp logo were fixed.
- **Production evidence:** Render application logs recorded `ZENIT registration request failed could not determine data type of parameter $3` twice at `2026-10-09T00:40:28.296926395Z` and `2026-10-09T00:40:44.664724086Z`. The failure occurred in `POST /api/auth/register/request` before a pending registration was inserted.
- **Source root cause:** `backend/src/routes/auth.ts` used optional parameter `$3` in `($3 is not null and whatsapp_number=$3)` in both the existing-account duplicate check and the pending-registration cleanup query. PostgreSQL could not infer the parameter's type for the statement.
- **Fix merged in PR #35:** https://github.com/RoyalFinTech/Zenith-protocol-/pull/35. Both predicates now explicitly cast the optional parameter to text: `($3::text is not null and whatsapp_number=$3::text)`. Optional WhatsApp stays optional; this does not alter email policy, PIN hashing, wallet-signature authentication, handoff/JWT handling, or session authorization.
- **Regression test:** added a PostgreSQL-backed integration test that submits `/api/auth/register/request` with `whatsappNumber: null`; asserts HTTP 202, email and wallet handoff fields, a persisted pending-registration row, scrypt PIN hash, hashed wallet-handoff token, and test-row cleanup in `finally`.
- **CI:** PR run #980 and post-merge main run **#982** passed (https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/37866445086). Frontend build/login/trust tests passed; backend lint, admin-provision safety guard, migration validation, unit tests, and PostgreSQL integration suite passed.
- **Render live verification:** Royal's Workspace (`tea-dadvf02d0e5s73eha320`), existing service `srv-dajmafdg1s2s73ba8k5g`, deployment `dep-db43ikf40ujc73e32vqg`, status `live`, runtime SHA `efce47fe85114c4b07b9e5e9ab5429f829b3c32c`, finished `2026-10-09T00:48:01.226686Z`. Build succeeded and logs report `Zenit API listening on 0.0.0.0:10000`; URL remains https://zenith-protocol-qvfe.onrender.com.
- **Current read-only production counts after deployment:** `app_users=0`, `pending_registrations=0`, `user_sessions=0`, `auth_nonces=0`, `wallet_accounts=0`. This confirms the failing attempts left no partial application-registration rows. No production account or financial/membership data was created, deleted, or rewritten.
- **Remaining acceptance gate:** ask the user to retry Create Account once against the live URL. Do not submit a test account or delete production rows. If it fails again, capture the exact visible error, corresponding UTC time, browser Network response from `POST /api/auth/register/request`, and fresh Render error logs before any additional change.
- **Other known infrastructure drift remains untouched:** Render root directory is still `backend` and service health-check path is blank; `render.yaml` expects `/health`. The registration fix does not change these settings. A direct external `/health` response body was not independently read through the connected web fetch, so do not claim that specific HTTP probe succeeded based only on startup logs.

---

## Verified WhatsApp picker + glyph release — 2026-10-09 00:21 UTC

- **PR #34 merged:** https://github.com/RoyalFinTech/Zenith-protocol-/pull/34. Production `main` release commit `78455dd0fb942bb12e4744e7a45ad9f7a45e1ca2` (`fix(frontend): harden WhatsApp country picker and glyph`).
- **CI passed:** PR run **#976** passed frontend and backend jobs for PR head `e8a538e35d1e5e8fc6ab49b8ba772c11b6ec41a2`; post-merge main run **#977** also passed both jobs for release commit `78455dd0fb942bb12e4744e7a45ad9f7a45e1ca2`. Frontend production build, login regression and trust-UI regression passed. Backend lint, automatic-admin provisioning guard, migrations, unit tests, and integration tests passed.
- **Render verified live:** Royal's Workspace (`tea-dadvf02d0e5s73eha320`), existing service `srv-dajmafdg1s2s73ba8k5g`, deployment `dep-db435srbc2fs73bbmuhg`, status `live`, runtime SHA `78455dd0fb942bb12e4744e7a45ad9f7a45e1ca2`; finished `2026-10-09T00:20:50.301804Z`. Render logs confirm successful build and `Zenit API listening on 0.0.0.0:10000`; production URL remains https://zenith-protocol-qvfe.onrender.com.
- **Root cause found from screenshot + source:** JavaScript contained 211 country records, but the registration HTML initially had only the static Pakistan option and relied on later inline JavaScript to populate the list. That leaves a Pakistan-only dropdown when the main initializer doesn't complete. The WhatsApp brand marks also depended on fetching `/whatsapp.svg`, consistent with the reported green-square-only rendering.
- **Focused fix now deployed:** all **211 country options** are delivered directly in the registration select, with per-option dial-code metadata; Pakistan remains selected by default (+92). A separate small fallback updates the displayed dial code and flag on change. The WhatsApp glyph is inlined as SVG in the five brand placements so the glyph no longer relies on the separate SVG request.
- **Regression protection:** `frontend/tests/trust-ui.test.mjs` asserts the static country-option count, Pakistan default, fallback handler and inline WhatsApp glyph. `backend/scripts/build.mjs` now fails a production build if the static HTML has fewer than 200 country options or the inline fallback/glyph contract is missing. This matters because the live Render service still uses `rootDir=backend`.
- **Browser acceptance is still pending:** the tool integration could verify the live deployment SHA/build/runtime logs but could not independently inspect the rendered page in the user's browser. Ask the operator to hard-refresh and verify the open picker contains all countries, the Pakistan flag appears, selecting Gambia or another country updates flag + dial code, and the WhatsApp glyph renders clearly. If either symptom persists, capture browser console/network/served markup before further changes.
- Render settings remain otherwise unchanged: root directory `backend`, build `npm ci && npm run build`, start `npm start`, health-check path blank. `render.yaml` still declares `rootDir: backend` and `healthCheckPath: /health`; permanent root-directory cleanup + health-path correction remain pending as an operator/dashboard gate.
- No production user/account, database, wallet/session, admin, financial, package, withdrawal, ledger or membership data was changed. Do not perform a test registration or data reset without operator intent.

---

## Current continuation verification — 2026-10-09 00:05 UTC

- Re-resolved GitHub `main` as `6d7ebbe6816d162bf67f05818795121eaf54d580`. GitHub Actions CI run **#970** (run ID `37862430654`) completed successfully at 2026-10-09 00:00:22 UTC for that exact commit; both `backend` and `frontend` jobs succeeded. This is verified CI for the parent commit, not automatically for this later documentation commit.
- Re-queried Render in **Royal's Workspace** (`tea-dadvf02d0e5s73eha320`). Existing service `Zenith-protocol-` (`srv-dajmafdg1s2s73ba8k5g`) remains on `main`, auto-deploy enabled, URL `https://zenith-protocol-qvfe.onrender.com`.
- Latest listed deployment remains `dep-db42kho473hc7382h9j0`, status `live`, runtime SHA `924a18099ce402c87ac276362f5140d4626b0a85`, finished `2026-10-08T23:43:50.537827Z`. It is the PR #33 WhatsApp country-picker release; newer main commits are documentation-only.
- Live Render service settings remain: root directory `backend`; build `npm ci && npm run build`; start `npm start`; health-check path blank. The current repository `render.yaml` also declares `rootDir: backend` and `healthCheckPath: /health`. For permanent root-directory cleanup, reconcile the service settings **and** `render.yaml` together: repository-root service directory with `cd backend && npm ci && npm run build` and `cd backend && npm start`, while setting health check to `/health`. The available Render connector exposes read operations but no service root-directory/health-path update operation; no settings were changed.
- **Earliest unresolved acceptance gate remains real-browser confirmation** of the country dropdown after hard refresh: full list, Pakistan default/flag, flag + dial-code changes for another country, clear WhatsApp glyph, and registration UI behavior. PR #32/#33 must not be repeated without new browser/served-bundle evidence. Source tests and a live deployment do not substitute for this acceptance.
- Real-device push delivery, operator-controlled MailerSend WhatsApp sender/templates/token scope, broader mobile/splash/returning-wallet acceptance, and the read-only financial/data-integrity audit remain open.
- This verification did not mutate application source, Render settings or environment variables, provider credentials, production database rows, wallet/session state, admin provisioning, or financial/membership records. Last-known clean-slate table counts were not re-queried and must not be treated as current. Do read-only counts before any test cleanup.
- Interactive browser/device acceptance and a live HTTP response-body probe could not be independently performed from this tool surface. Report those gates as pending until evidence is obtained.

---

# 2026-10-08 23:57 UTC — Requested handoff refresh; production state rechecked

- Re-read the root handoff and the leading engineering/deployment notes, then re-queried GitHub and Render. Repository: `RoyalFinTech/Zenith-protocol-`; default branch: `main`. Main tip immediately before this refresh was `a4db4bf41380667263de1d68ff73fffe46c6bccf` (documentation-only status-link commit). The commits immediately before it were `1fdac8d...` (handoff file) and `d30d98b...` (this file's earlier handoff link); these superseded `b24844e...`. The current refresh updates Markdown only.
- **Runtime stays on PR #33 commit `924a18099ce402c87ac276362f5140d4626b0a85`**: Render deployment `dep-db42kho473hc7382h9j0` was still the latest deployment found, status `live`, completed at `2026-10-08T23:43:50.537827Z`. Do not represent the newer documentation commits as runtime deployments.
- Re-verified Royal's Workspace (`tea-dadvf02d0e5s73eha320`) service `Zenith-protocol-` (`srv-dajmafdg1s2s73ba8k5g`), URL `https://zenith-protocol-qvfe.onrender.com`, branch `main`, auto-deploy `yes`, root directory `backend`, build `npm ci && npm run build`, start `npm start`, health-check path blank. Drift remains versus repository `render.yaml` (`/health`) and backend `GET /health`.
- The previous handover reports CI PR run #961, main run #962 and latest main run #964 passed before its documentation update. No new CI/build/device acceptance was run by this documentation-only refresh.
- The 2026-10-08 clean-slate checkpoint previously recorded zero rows in key app/auth/wallet/push/financial tables. This refresh did not re-query Supabase and made no database changes; those counts must be treated as **last recorded**, not guaranteed current values. Before future cleanup, use read-only verification first and do not repeat destructive changes without explicit operator intent.
- Immediate ordered gates: (1) obtain user's live-browser confirmation of the WhatsApp dropdown/flag/dial-code/glyph after hard refresh; if still wrong, inspect console and the served bundle; (2) fix Render root-directory and health-check drift in the dashboard/operator UI, then verify a deployment at the same URL; (3) accept push only after a real-device native notification arrives; (4) configure a legitimate MailerSend WhatsApp sender, approved templates and required token scope, then test recovery safely; (5) continue mobile/splash/returning-wallet flow acceptance and read-only financial/ledger/withdrawal audit. Keep first-admin provisioning operator-controlled.
- Detailed continuity brief: [`HANDOFF_NEXT_CHAT_2026-10-08.md`](HANDOFF_NEXT_CHAT_2026-10-08.md). No application source, credentials, deployment settings, or production rows were changed in this pass.

---

# 2026-10-08 23:52 UTC — Next-chat handover published

- Added `HANDOFF_NEXT_CHAT_2026-10-08.md` at the repository root. It records the current runtime SHA/deployment, the three-part WhatsApp-picker incident, verified CI, registration/authentication behavior, database safety baseline, provider setup requirements, Render root-directory/health-check drift, push acceptance gate, and an ordered next-work checklist.
- Current runtime release remains PR #33 commit `924a18099ce402c87ac276362f5140d4626b0a85`, verified `live` on Render deploy `dep-db42kho473hc7382h9j0` in Royal's Workspace. Latest main CI at handover before this documentation update was run #964 and passed; documentation-only changes after the live release are not runtime changes.
- Next Chat must read the handoff plus this file and `DEPLOYMENT_STATE.md` before making changes; avoid repeating PR #32/#33, verify the user's real browser state after hard refresh, then prioritize Render root-directory/health-path cleanup and device/provider acceptance.

---

# 2026-10-08 — WhatsApp picker production follow-up: root cause + live deployment

- User's follow-up screenshot still showed a Pakistan-only selector and text-style country mark because Render was serving the older frontend bundle. Verified the live Render service was still on commit `8904345f6cde5e5211a23832d4c1d2f0e56de4d6` even after frontend-only commits were merged.
- Root cause: Render service `srv-dajmafdg1s2s73ba8k5g` is configured with `rootDir=backend`. Render auto-deploy rules ignore commits that only affect files outside the root directory. The prior picker fix changed only `frontend/` and documentation, so it was not deployed.
- Corrected the dynamic country option generator to emit valid option markup, maintained Pakistan as the default and the 211-entry country list, and retained image-based country flags plus the official WhatsApp glyph asset.
- Added a fail-closed frontend bundle contract in `backend/scripts/build.mjs`: production build verifies country-list size, picker helper/binding order, image flag helper, and WhatsApp SVG. Added CI assertion for valid country option markup and CI syntax-check for the build script.
- PR #33 merged as `924a18099ce402c87ac276362f5140d4626b0a85`. CI run #961 passed frontend build/login/trust-UI tests and backend lint/migration/unit/integration/syntax checks; main CI run #962 passed.
- Render **Royal's Workspace** deployment `dep-db42kho473hc7382h9j0` is confirmed `live` on commit `924a18099ce402c87ac276362f5140d4626b0a85`, finished at 2026-10-08 23:43:50 UTC. Build logs confirmed frontend bundling and the API started normally.
- No authentication, wallet, member, package, withdrawal, ledger, admin, or production database state was changed by this UI fix.
- **Infrastructure follow-up remains:** to stop this recurring auto-deploy gap permanently, Render's service root directory should be moved from `backend` to the repository root, with build/start commands updated to `cd backend && npm ci && npm run build` and `cd backend && npm start`. The connected Render action surface can read service settings but does not expose a root-directory update action, so this settings change remains an operator/dashboard task. Until then, any frontend-only production change must include a meaningful file change under `backend/` to trigger Render.

---

# 2026-10-08 — WhatsApp country picker / flag rendering correction

- Root cause confirmed in the frontend source: the registration WhatsApp picker was bound before the `WHATSAPP_COUNTRIES` const was initialized. Because the data is a `const`, this triggered a temporal-dead-zone `ReferenceError` during page initialization. The selector therefore remained on its fallback Pakistan option and later inline event-handler registration could be interrupted.
- Corrected by moving the registration picker binding below the country data and helper declarations rather than adding a superficial click workaround.
- Kept Pakistan as the first/default country and retained the broad country list; the visible selected-country flag now uses an actual flag image instead of relying on Windows/Chrome emoji rendering.
- Replaced the previous custom WhatsApp SVG mark with the maintained WhatsApp brand glyph and rendered it visibly as the white WhatsApp mark on WhatsApp green.
- Added regression coverage for picker initialization order, country-list breadth, flag image rendering, and the WhatsApp SVG asset. PR #32 passed frontend build/login/trust-UI and backend lint/migration/unit/integration CI, then was squash-merged to `main` as `9840698902798c7566634ef69bbed0b2dcd640f4`.
- Render **Royal's Workspace** service `Zenith-protocol-` remains configured for `main` with auto-deploy enabled. At the checkpoint, Render had not yet created a deployment for merge commit `9840698902798c7566634ef69bbed0b2dcd640f4`; the last confirmed live deployment remained `dep-db3t05p42hec73ev2c70` from `8904345f6cde5e5211a23832d4c1d2f0e56de4d6`.
- No manual Render deploy was triggered because auto-deploy is enabled. No authentication, wallet, financial, package, withdrawal, ledger, membership, or admin behavior was changed by this correction.

---

# 2026-10-03 — Engineering hygiene + production-gate checkpoint

- Re-verified the production Render service in **Royal's workspace** (`tea-dadvf02d0e5s73eha320`): `Zenith-protocol-` tracks `main`, auto-deploy is enabled for commits, and the current live deployment is `dep-db06mk5ckfvc73chhkj0` from commit `d243938a4e196556f1822244df80e5237504056d`.
- Current GitHub `main` has advanced to `90e341197d72469226c6d80c4a0431288df866f7`; CI run #727 completed successfully.
- No open pull requests remain. Historical PRs #15, #17, and #18 were closed as superseded/stale with comments; no code from those PRs was promoted by this cleanup.
- Render configuration drift remains unresolved: the live service still reports a blank health-check path while repository `render.yaml` declares `/health`, and the backend exposes `GET /health`. The available Render action surface still does not expose a service health-path update operation, so no unrelated production setting was changed.
- Push infrastructure remains source-complete: `frontend/public/sw.js`, authenticated subscription registration, and the member **Test** action are present. Production read-only counts remain 3 application users, 0 admins, 0 push subscriptions, 0 active pending wallet handoffs, and 0 notifications at this checkpoint.
- Real-device push acceptance is still open. No request traffic was observed on the Render service during 2026-10-03 02:40–02:55 UTC, so no device test has been demonstrated through the service logs.
- No production financial, membership, package, withdrawal, ledger, or admin records were modified during this engineering phase.

---

# 2026-10-03 — Push-device self-test release gate

- PR #23 (`feat: add authenticated push device self-test`) merged successfully into `main` as `d243938a4e196556f1822244df80e5237504056d` after GitHub Actions run #719 passed both backend and frontend jobs.
- Render **Royal's workspace** service `Zenith-protocol-` deployed the merge commit as deployment `dep-db06mk5ckfvc73chhkj0`, now `live`.
- The live build completed successfully and the service started normally at `https://zenith-protocol-qvfe.onrender.com`.
- The member notification panel now exposes an authenticated **Test** action after a device has subscribed to push notifications. The test route only targets the logged-in user's own subscriptions and does not create package, withdrawal, or financial records.
- Production Supabase remains read-only for this gate: 3 application users, 0 admin users, 0 push subscriptions, and 0 active pending wallet handoffs at the time of verification.
- Real-device push acceptance is still pending because no production device subscription exists yet. Acceptance requires enabling notifications on a real supported device and receiving the native test notification.

---

# Current verified release checkpoint — 2026-10-03 02:35 UTC

- Repository default branch `main` is at merge commit `96a53c2865c44c5b0f27045e436cc7e148ecac39`, the merged PR #21 frontend mobile markup/splash repair.
- Render **Royal's workspace** service `Zenith-protocol-` (`srv-dajmafdg1s2s73ba8k5g`) is confirmed to track `main` with auto-deploy enabled.
- Render deployment `dep-datu5r2d0e5s73dho0s0` was deployed from commit `96a53c2865c44c5b0f27045e436cc7e148ecac39` and is confirmed `live` as of 2026-09-29 16:12 UTC.
- GitHub Actions CI run #707 completed successfully for the current `main` commit.
- Render configuration drift remains: the live service reports a blank health-check path while repository `render.yaml` specifies `/health`. The application exposes `GET /health`; no production health-path mutation was made because the available Render action surface does not expose a service-config update operation.
- Current read-only Supabase counts: 3 application users, 0 admin users, 0 push subscriptions, and 0 active pending wallet handoffs. No production financial/member records were modified during this checkpoint.
- The real-device push gate is therefore still open: the code path and service worker are present, but no device subscription exists in production yet, so actual phone-delivery acceptance has not been demonstrated.
- Email release remains gated on an operator-controlled, Resend-verified sender domain and a real mailbox delivery test.

---

## Release gate audit — 2026-09-28 — post-PR #11 release gate audit

- PR #11 was merged into `main` as `26eea6edf4a5a7a1ee489bd86a96cfb06b3409c0`; GitHub Actions CI #629 passed.
- Supabase production function `public.prevent_package_purchase_snapshot_mutation()` now has `search_path = ''`; the prior mutable-search-path WARN is cleared.
- Production security advisors now show only the established 26 RLS-without-policy INFO findings; no new function-search-path warning remains.
- Read-only production financial audit: 2 `package_purchases` (both pending), 0 withdrawals, 0 ledger transactions, 0 matrix memberships, 156 matrix nodes, 0 admins, 0 push subscriptions, 0 notifications, and 0 active pending registrations.
- Both historical pending purchases still carry their original 10 USDT amount while the current 2x6 Starter catalog price is 30 USDT; they were not rewritten and are intentionally treated as historical pending records.
- Snapshot completeness is 100% for existing purchases, and the snapshot immutability trigger is present.
- Render live service still reports a blank health-check path while repository `render.yaml` declares `/health`. The available Render MCP surface has no update operation for this field; no unrelated production settings were changed.
- Real-device Web Push acceptance remains unverified; production `push_subscriptions` remains at 0. Source `frontend/public/sw.js` is present and handles push display, click routing, and subscription-change signaling.
- Resend currently exposes one failed/unverified sender-domain configuration; no operator-controlled sender domain has been independently verified, so mailbox delivery certification remains gated.
- First-admin provisioning remains intentionally operator-controlled.
# Zenith Protocol — Engineering Progress

Last updated: 2026-09-28 (continued)
Active validation branch: `feature/admin-control-center-and-package-lifecycle`

## Completed

### Authentication / session integrity
- Authentication middleware now distinguishes invalid credentials (401) from backend/session-store failures (503), avoiding misleading authentication errors during infrastructure outages.
- WebAuthn registration is now insert-only for credential IDs, preventing an existing credential from being overwritten.
- WebAuthn registration challenges are atomically claimed before credential creation.
- WebAuthn registration challenge consumption and credential insertion now commit or roll back together.
- WebAuthn login challenge consumption, credential counter advancement, and session creation now commit or roll back together with row locking.
- Successful PIN login challenge consumption, lockout reset, and session creation now commit or roll back together.
- Wallet nonce verification and session issuance hardened with transactional row locking.
- PIN challenge consumption made atomic.
- PIN setup moved into a transaction with challenge row locking and rollback handling.
- WebAuthn login challenge consumption made atomic.
- WebAuthn credential sign-count update guarded against replay/non-monotonic counters.
- JWT middleware validates the backing session and revocation/expiry state.

### Package purchase / settlement
- Capacity preflight now applies only to creation of a new purchase intent; existing pending purchases can still be completed if capacity changed afterward.
- Re-submitting confirmation for the same already-confirmed transaction is now idempotent; a different transaction remains rejected.
- Added package-creation capacity preflight so users are blocked when no matrix position remains.
- Authenticated purchase creation and settlement flow reviewed.
- Exact USDT transfer verification added: sender, receiver, token contract, amount, chain, receipt success, and confirmation count.
- Settlement runs atomically with purchase row locking and matrix-node locking.
- Membership creation protected by database uniqueness constraints.
- Deposit ledger references are idempotent.
- Direct and matrix earnings use PostgreSQL numeric arithmetic rather than JavaScript Number.
- Package settlement validation errors are persisted in `package_purchases.settlement_error` while keeping retryable purchases pending.
- Package payment transaction hash is uniquely protected.
- Only one pending purchase per user/package is uniquely protected.
- Concurrent duplicate-purchase and duplicate-payment races return controlled 409 responses.
- Package status API and frontend status card implemented with polling and settlement-error display.
- Package/withdrawal status cards were visually stacked to avoid overlap.

### Withdrawals / ledger reservations
- Withdrawal creation validates positive decimal amounts and EVM destination addresses.
- User row is locked during balance check and reservation creation.
- Available balance calculation includes pending/completed withdrawal reservations.
- A pending withdrawal ledger reservation is created atomically with the withdrawal request.
- Admin withdrawal transitions are controlled by explicit state rules.
- Rejection/failure requires a reason and releases/fails the pending reservation.
- Withdrawal payout transaction hash uniqueness is protected.
- Added an admin completion endpoint that verifies the payout on BNB Smart Chain before marking the withdrawal completed.
- Payout completion requires configured treasury sender, correct chain/token, successful receipt, confirmations, exact destination, and exact token-unit amount.
- Completion requires the corresponding pending reservation ledger entry and finalizes that entry atomically.
- Duplicate payout transaction races return controlled 409 responses.

### Regression coverage
- Added shared financial transition/unique-constraint helpers.
- Added Vitest coverage for withdrawal state transitions and PostgreSQL unique-constraint classification.
- Admin withdrawal transitions now consume the shared state-machine invariant.

### Source-control / deployment integrity
- Settlement idempotency constraints are now represented in a source-controlled Supabase migration:
  `supabase/migrations/20260926163000_settlement_idempotency_constraints.sql`
- Latest verified CI run for commit `51be4a908c82afdfa7a10ab8d857f6ba08aa0d94`: Zenit CI run #226 — success.

### Frontend login regression
- Fixed the onboarding `CONNECT WALLET / LOGIN` click path by removing competing event handling, adding a wallet fallback, and raising the modal layer above onboarding.
- Fix commit: `e89d9d9`.
- Render deployment `dep-das19ifavr4c738jo2qg` is live on that commit.

## Current production observations

- `package_purchases`: 2 rows, both currently `pending`.
- Duplicate pending user/package groups: 0.
- `withdrawal_requests`: no rows currently returned by the status-count check.
- Settlement-error count previously verified: 0.
- Confirmed purchases with settlement errors previously verified: 0.

These production counts are observations only; no records were changed as part of this log update.

### Testability
- Added direct regression coverage for the admin-role authorization boundary.
- Made \`createApp()\` available without automatically opening a listener on module import, enabling real endpoint integration tests.

- Continue backend financial-integrity review for remaining ledger invariants and edge cases.
- The capacity-preflight/admin-test/WebAuthn hardening set was verified by CI before merge.
- Review admin/audit behavior around payout reconciliation and operational visibility.
- Reconcile repository migration history/name drift with Supabase's applied migration history before any production migration cleanup.
- Verify the newest commits with CI before treating each change as fully validated.

### Build architecture
- Added `BUILD_CONCEPT.md` as the consolidated source of truth for frontend/backend/database/blockchain responsibilities, authentication, package settlement, withdrawals, deployment boundaries, invariants, and engineering workflow.
- Updated `README.md` to point to the current architecture/migration guidance instead of the obsolete single-migration instructions.

### Database security / performance
- Confirmed `anon`/`authenticated`/`public` have no table grants on the core backend-owned tables; RLS-without-policy advisories are therefore consistent with the backend-only access model.
- Added the missing partial index for active WebAuthn challenges by user/kind/expiry; applied to production and mirrored in repository migrations.

### Migration reconciliation
- Reintroduced repository migration files matching the two production-applied migration versions for package settlement and withdrawal payout idempotency. These are no-op/idempotent DDL because the indexes already exist in production.

## Pending / intentionally not implemented
- CI PostgreSQL integration environment completed: GitHub Actions starts disposable PostgreSQL 16, bootstraps Supabase-compatible roles, applies every repository migration, and runs authenticated endpoint integration tests using a disposable database user/session. CI #329 verified 8/8 integration tests executed and passed; the suite contains no skips.

### Treasury signing / automatic payouts
- No private key is stored or used by the backend.
- No automatic payout signer/worker has been introduced.
- Actual treasury payout execution remains an operational step outside this API.
- The secure completion endpoint only verifies an already-broadcast payout transaction.

### Production deployment
- Security hardening PR #7 was merged to `main` on 2026-09-26 after CI verification.
- Render auto-deploys from `main`; the merged release was deployed successfully.

### Render configuration
- Render service configuration still has a health-check drift: live service reports an empty health-check path while repository `render.yaml` declares `/health`.
- No unsupported claim is made that the live Render health-check configuration is already fixed.

### Test coverage
- Initial focused regression coverage is now implemented.
- CI exposed and the constraint-classifier test fixture mismatch was corrected; latest fix is awaiting CI.
- Still pending: endpoint-level integration tests around real database transactions and on-chain payout verification.

## Recent commits

- `496e7e3` — Persist package settlement validation errors
- `ec645c5` — Show package settlement errors in frontend
- `7a0644c` — Fix package settlement error scope
- `a87b96f` — Stack package and withdrawal status cards
- `244ce5b` — Handle duplicate package payment race cleanly
- `eb095c3` — Add explicit payout sender configuration
- `1dd63a7` — Verify withdrawals on-chain before completion
- `3384c3c` — Use token units for payout verification
- `0a92b0f` — Handle duplicate payout transaction races
- `e573946` — Track settlement idempotency constraints in migrations
- `449d305` — Handle concurrent package purchase creation
- `51be4a9` — Require withdrawal reservation before completion
- `70c76b8` — Add financial transition invariants
- `93aaa3b` — Add financial state regression tests
- `a995e92` — Use shared financial invariants in admin routes
- `bfb3e01` — Fix PostgreSQL constraint classification on security branch
- `74ab6d9` — Preflight package matrix capacity
- `348e47d` — Make server app import-safe for integration tests
- `c14b13b` — Add admin authorization regression tests
- `39f19d7` — Allow existing pending purchases through capacity checks
- `54b6d3d` — Harden WebAuthn credential registration
- `91acb27` — Make WebAuthn registration atomic
- `d46714e` — Make WebAuthn login atomic
- `212ef81` — Make PIN login atomic
- `5268b9d` — Make repeated package confirmation idempotent
- `0658d84` — Distinguish auth failures from session store outages
- `cdec042` — Reconcile package settlement migration history
- `12e68c9` — Reconcile withdrawal payout migration history
- `a4f4c23` — Index active WebAuthn challenges by user
- `1940ef9` — Align WebAuthn migration version with production
- `38c0192f` — Normalize package payment unique-constraint races
- `3031cf3d` — Require withdrawal reservation before processing
- `7ae27fcb` — Fail fast on unsafe production configuration
- `771b97a3` — Track live deployment versus security branch
- `c9b6953` — Document complete build concept
- `1883f08` — Update README architecture/migration guidance

## Dual-program Starter activation and withdrawal eligibility — 2026-09-26

### Completed
- Enabled **2x4 Starter** package purchase at **10 USDT**.
- Enabled **2x6 Starter** package purchase at **30 USDT**.
- Kept Growth and Elite packages unpriced so only Starter packages can activate a matrix position.
- Backend package purchase now explicitly rejects non-Starter tiers before creating a purchase intent.
- Frontend package purchase now lets the authenticated member choose **2x4 or 2x6** and displays the corresponding Starter price.
- Confirmed settlement continues to allocate the purchased position from the selected program's available matrix node; the existing row lock prevents concurrent double placement.
- Added active-membership eligibility to withdrawal requests: a member must have an active matrix membership before a withdrawal reservation can be created.
- Production package configuration was applied and verified: 2x4 Starter = 10 USDT; 2x6 Starter = 30 USDT; Growth/Elite remain unpriced.
- Added source migration: `20260926210000_enable_dual_starter_matrix_packages.sql`.

### Economics note
- Both Starter packages use the established **20% direct / 70% matrix / 10% admin** allocation model.
- The 2x6 Starter retains its existing six-level distribution.
- The 2x4 Starter **level-by-level matrix distribution is intentionally not invented** because no approved split was supplied. The package can be purchased and the matrix position activated; matrix-level earning allocation for 2x4 remains pending an explicit approved distribution.

### Verification
- Source-level frontend verification caught and fixed an Admin withdrawal-rendering parser defect and an async delegated-action-listener defect; all six inline script blocks now parse successfully at the current feature head.
- The frontend trust regression suite now asserts the delegated action listener is async so protected admin operations using `await` remain valid.

- Production currently has 30 available 2x4 positions and 126 available 2x6 positions.
- Production currently has zero memberships and zero active nodes in either program, so no existing member position was altered by this change.
- Production migration history now includes `enable_dual_starter_matrix_packages`.
- Backend source and frontend purchase flow were updated on `main`; automated CI verification is still pending for the new commits.

### Pending
- Add/verify integration coverage for the new active-membership withdrawal gate and both Starter package codes.
- Define the approved 2x4 level distribution before crediting 2x4 matrix-level earnings.


## Frontend visual trust / official-brand redesign — 2026-09-28

### Completed
- Reworked the authenticated Dashboard toward the approved premium reference layout while keeping backend-sourced member state and package data.
- Standardized the member workspace around the official ZENIT gold visual language rather than introducing a separate blue primary brand.
- Kept green reserved for real positive/connected status indicators.
- Shared the visual treatment across Dashboard, Programs, Matrix, Team, Wallet, Profile, Earnings, Transactions, Security and Help.
- Kept the official logo source as `frontend/public/zenit-logo.png`; no substitute logo asset was introduced.
- Added gold 3D-style visual treatments for the Dashboard hero, settlement flow, onboarding finance visualization, Matrix preview and Profile identity surface.
- Added backend-driven package cards and removed frontend purchase-price fallback values.
- Removed hardcoded Starter pricing and distribution calculations from the Matrix page; it now reads the selected program package catalog and `matrix_distribution` returned by the backend.
- Removed legacy stock/Unsplash imagery from branded frontend surfaces.
- Removed static claims that a separate ZENIT smart contract is deployed or that projected earnings are live activity.
- Wallet UI masks the full address and provides a copy action; connection/network state is shown separately.
- Username UX visibly supplies the `@` prefix and normalizes the stored username to lowercase letters, numbers and underscores.
- Profile photo upload now persists through the authenticated backend `avatar_url` field rather than device-only storage.
- Fixed the mobile hamburger breakpoint so the navigation control is visible on screens at or below 820px; Escape and outside-click close behavior remains wired.
- Preserved the existing day/night preference with an explicit light-mode treatment for the new gold visual system.
- Expanded frontend regression checks for the official logo, dynamic package economics, Matrix catalog sourcing, masked wallet behavior, mobile navigation, frontend action handlers and the new Matrix pricing guard.
- Escaped backend-provided member content in Programs and Team before inserting it into the UI.

### Verification
- CI run #568: success — Matrix UI hardcoded-pricing removal.
- CI run #569: success — shared official-brand visual system across member pages.
- CI run #570: success — real program active state in program cards.
- CI run #571: success — Matrix UI regression guard against hardcoded package economics.
- CI run #572: success — gold-compatible light-mode treatment.
- CI run #573: success — backend member-content escaping in Programs and Team.
- Newer commits after #573 are undergoing current-head CI validation; they are not treated as fully validated until that run succeeds.

### Final gold palette pass
- Updated the PWA manifest `theme_color` and `background_color` to the ZENIT dark-gold shell while retaining `frontend/public/zenit-logo.png` as the only app icon.
- Final brand pass: converted remaining literal blue admin chart/tab accents to the ZENIT gold family; semantic green/red status colors remain intentionally unchanged.
### Current release boundary
- All work in this section remains on `feature/admin-control-center-and-package-lifecycle`.
- No merge into `main`.
- No production deployment.
- Production database remains untouched by these frontend changes.


## Frontend endpoint / runtime consistency checkpoint — 2026-09-28

- Audited frontend `backendFetch()` paths against the actual Express route registrations on the feature branch; the Dashboard, Matrix, Leaderboard, Referrals, Member Profile, Notifications, Preferences, Push Subscriptions, Package Catalog, Transactions and Withdrawals calls all map to existing backend routes.
- Added frontend regression coverage for the expected backend route inventory.
- Added inline-frontend-script syntax validation to the trust UI regression suite.
- Fixed the Admin withdrawal renderer's nested action expression so the page parses cleanly.
- Fixed the delegated frontend action listener to be asynchronous because protected admin actions use awaited backend calls.
- Independently re-ran a full inline-script syntax check after those fixes; all six application script blocks now parse successfully.
- Current feature-head CI validation is green through **CI #595** after the runtime-safety fixes.
- CI #596 exposed an over-escaped regular expression in the new inline-script regression test; the frontend production build and login regression still passed. The test harness was corrected in commit `766c706123f1b602c0860fa4fcb3f22896c0da01` and is being revalidated by CI #600.
- No production deployment, production database mutation, or merge into `main` was performed.


## Shared gold visual stage / chart continuation — 2026-09-28

- Added a consistent premium gold 3D-style visual stage behind page headers so Programs, Matrix, Team, Earnings, Transactions, Wallet, Profile, Security, Help and related member pages share the same visual language as the Dashboard.
- Converted shared earnings/ledger chart lines, fills and bar treatments to the ZENIT gold family; green remains reserved for semantic status states.
- Kept light mode functional with matching light page-stage treatment.
- No backend behavior or production data was changed by this visual-only continuation.


## Premium withdrawal UX continuation — 2026-09-28

- Replaced the Wallet withdrawal browser `prompt()` flow with a branded ZENIT modal.
- The modal previews the currently loaded available earnings and whether an active matrix membership is detected before the request is submitted.
- Client validation mirrors the backend request constraints: positive decimal amount with up to 8 decimal places, amount cannot exceed currently available earnings, and destination must be a valid EVM address.
- Submission still goes through the backend `POST /api/transactions/withdrawals`, where the authoritative active-membership, balance, reservation and audit checks remain enforced.
- Added regression coverage preventing the old prompt-based withdrawal flow from returning.
- CI #602/#603 exposed malformed HTML from the initial string-based modal implementation; that was replaced with a template literal.
- Current source-level validation confirms all six inline frontend script blocks parse successfully and no legacy withdrawal prompts remain.
- CI #604 exposed the then-current withdrawal-prompt regression assertion against a branch snapshot that still contained the legacy prompt handler; later cleanup removed that stale path.
- CI #605 exposed the malformed withdrawal modal HTML in that same intermediate snapshot; the modal was rewritten as a template literal.
- CI #606 exposed the trust-test matcher issue from the earlier snapshot; the inline-script extractor was simplified to a parser-safe regex.
- CI #607 passed the stale-handler cleanup with backend and frontend jobs green.
- CI #608 passed the premium withdrawal UX/parser-hardening checkpoint with backend and frontend jobs green.

- No production data or deployment configuration was changed.


## Premium Wallet / endpoint audit continuation — 2026-09-28

- Added a gold 3D Wallet command-center surface using the official ZENIT PNG logo and the same gold-first visual language as Dashboard, onboarding and Profile.
- Wallet status, network, asset, masked address and earnings values remain sourced from authenticated frontend state/backend data; the 3D card is decorative only.
- Audited every `backendFetch()` path in the frontend against the actual Express route registrations on the feature branch. The expected member routes are present for Dashboard, Matrix, Leaderboard, Referrals, Profile, Notifications, Preferences, Push, Packages, Transactions and Withdrawals.
- Repository-wide frontend scan found no remaining hardcoded package-price strings, static 20/70/10 allocation text, Unsplash references, full wallet-address rendering template, or legacy blue hex accents in the main application HTML.
- The latest successful CI before the current Wallet visual cycle is #609. CI #610–#612 are validating the Wallet visual, styling and regression-test updates; they are not treated as complete until GitHub reports a final conclusion.


## Gold lifecycle / wallet continuation — 2026-09-28

- Added a premium gold 3D Wallet command-center surface using the official ZENIT PNG logo.
- Preserved clear separation between wallet connection state, account identity and masked wallet-address presentation.
- Confirmed the package-review modal reads current package prices/codes from the authenticated backend catalog and enforces Starter → Growth → Elite lifecycle messaging in the UI.
- Aligned real-time withdrawal and package-payment status docks with the gold-first brand system; green remains reserved for completed/positive states and red for failure/rejection.
- Performed a current-head source scan: all six inline frontend script blocks parse; the main application HTML contains no hardcoded package prices, no static 20/70/10 allocation copy, no Unsplash/stock imagery, no full wallet-address template, and no legacy blue accent hex values.
- CI #610, #611 and #612 passed for the Wallet implementation/styling/regression checks. The newest documentation and lifecycle-accent commits are still subject to their current-head CI result.

## Engineering rule going forward

Every substantive change should be recorded here under Completed, In Progress, or Pending/Intentionally not implemented, with verification status noted separately from implementation status.


### Withdrawal reservation enforcement
- Admin transitions to `approved` or `processing` now require the matching pending withdrawal reservation ledger row under the same database transaction. This prevents advancing legacy/incomplete withdrawals into active payout states without a financial reservation.

### Package settlement race handling
- Production `package_purchases` has both the existing unique `payment_tx_hash` constraint and the newer partial uniqueness index. The package API now recognizes both constraint names and returns a controlled conflict instead of leaking a database error during concurrent duplicate settlement attempts.

### Production configuration hardening
- Production startup now fails fast for weak/unsafe authentication and deployment configuration: JWT secret length, HTTPS app/API URLs, HTTPS CORS origins, BNB chain ID, confirmation count, session TTL, and nonce TTL are validated explicitly.
- Development defaults remain available for local development; production no longer silently accepts localhost/HTTP security settings.

### Deployment state tracking
- Added `DEPLOYMENT_STATE.md` to record the live Render commit, deployment source branch, health-check configuration drift, production migration state, security-branch head, and explicit release gates.
- Current live Render deployment is `70c76b8` from `main`; the security branch is separate and has not been manually deployed.

## Current verification gate
- Release branch: `main`
- PR #7: merged
- Latest tracked change: `e89d9d9`
- CI for the release candidate passed: Zenit CI #285 (backend lint/tests + frontend build).
- Production migration history is reconciled through `20260926174932_webauthn_challenge_user_index`.
- Production financial integrity checks performed during this cycle remain clean.


## Admin Control Center and package lifecycle — 2026-09-27

### Completed
- Added migration 20260927110000_upgrade_package_lifecycle_and_admin.sql for package tiers, matrix parent tracking, purchase accounting fields, platform revenue ledger, and staff admin sessions.
- Implemented separate staff email/password authentication with scrypt, timing-safe verification, five-failure/10-minute lockout, server-side sessions, JWT session binding, and credential-change session revocation.
- Added protected admin portal login, session, credential, analytics, revenue, withdrawal, matrix, and audit endpoints.
- Added live Admin Control Center UI with staff-only language, KPI cards, charts, tables, accounting views, matrix/audit views, lock/refresh controls, and credential security.
- Replaced stale package pricing/economics UI with the approved six-package catalog and current member tier state.
- Added matrix metadata to member state and UI: package tier and explicit explanation of sponsor/referrer versus matrix parent.
- Corrected admin package-mix SQL and hardened matrix placement so available nodes require valid active binary parents.
- Rotated the seeded admin credential to a newly generated scrypt hash; plaintext is not stored in source.
- Added integration coverage for member/admin authentication separation, admin login, wrong-password handling, lockout, credential change, session revocation, and admin overview access.

### Verification
- Supabase production schema inspection confirms matrix level convention: 2x4 positions 1–2 / 3–6 / 7–14 / 15–30 and 2x6 positions 1–2 / 3–6 / 7–14 / 15–30 / 31–62 / 63–126.
- Supabase security advisor currently reports the existing backend-only RLS-without-policy informational findings; no public table grants are being added.
- CI run #373 passed before the latest branch commits. CI run #377 is the current validation run for the latest branch head and must pass before PR creation.

### Remaining release gates
- Confirm current-head CI run #377 succeeds.
- Review final PR diff.
- Create PR from feature/admin-control-center-and-package-lifecycle to main.
- Do not claim production deployment until Render reports the new commit live.


## Lifecycle / frontend state continuation — 2026-09-27 12:12 UTC

### Completed in this continuation
- Repository documentation is now being treated as the engineering checkpoint/source of truth rather than relying on conversation history.
- Feature branch was refreshed to the latest main commit before continuing inspection.
- Removed the obsolete duplicate manual matrix-placement endpoint from backend/src/routes/mutations.ts; package confirmation remains the authoritative lifecycle path for paid package activation and placement.
- Added authenticated notification APIs: GET /api/me/notifications, PATCH /api/me/notifications/:id/read, and PATCH /api/me/notifications/read-all.
- Replaced the frontend's hard-coded notification list/badge with backend-backed notification state, unread count, individual read handling, and mark-all-read handling.
- Dashboard balance state now consumes the backend withdrawal reservation amount so the displayed available balance does not ignore funds already reserved by pending/completed withdrawal requests.
- Production inspection confirmed the notification table exists with id, user_id, title, message, created_at, and nullable read_at fields.

### Production observations recorded during this continuation
- notifications: 0 rows; unread notifications: 0.
- activity_events: 0 rows.
- package_purchases: 2 rows; confirmed purchases: 0.
- withdrawal_requests: 0 rows; open withdrawals: 0.
- platform_revenue_ledger: 0 rows.
- admin_users: 0 rows. Admin provisioning remains intentionally pending.

### Pending / intentionally incomplete
- Admin Security / first administrator provisioning: intentionally pending until the operator is ready to provision the administrator. No claim of completed admin access is made.
- Admin bootstrap must remain an operator-controlled credential-provisioning step; no plaintext password is committed to the repository.
- Current frontend/backend notification and balance changes are awaiting current-head CI verification.
- Continue review of withdrawal drawer/status behavior, accounting/ledger presentation, package lifecycle edge cases, and frontend state synchronization after CI returns.

### Current verification
- CI for current continuation head 0aaf4fd9ddc18d15758a58469f3325679369f982 is currently IN PROGRESS for both backend and frontend jobs.
- Production database inspection was read-only for this continuation; no production rows were modified.

### Engineering checkpoint
- Completed: lifecycle/admin implementation, package tier state, matrix parent metadata, accounting fields, protected admin APIs/UI, backend notification read APIs, backend-backed notification UI, reservation-aware balance display, duplicate placement endpoint removal.
- Pending: administrator provisioning/security handoff, CI validation of current continuation, final withdrawal/accounting/frontend-state review, final release/deployment decision.


## Engineering continuation checkpoint — 2026-09-27 12:41 UTC

### Validation completed
- Current continuation CI run **passed**: backend lint, migration application, unit tests, integration tests, frontend build, and frontend login test all succeeded.
- Package lifecycle preflight was tightened so Starter purchases only proceed when an available node has either a valid root position or an active binary parent, matching the settlement-time placement invariant.
- Withdrawal lifecycle code was reviewed end-to-end: pending → approved → processing → completed, with rejection/failure reservation release, on-chain payout verification, confirmation checks, treasury sender checks, exact USDT destination/amount matching, duplicate transaction protection, and audit logging.
- Frontend withdrawal lifecycle UI already represents pending/approved/processing/completed/rejected/failed states and explains reservation release on rejection/failure.
- Frontend accounting state now includes the backend reservation value when calculating available balance.
- No production database mutation was performed during this continuation.

### Current production observations
- Production currently has zero open withdrawals and zero admin users, so withdrawal/admin state could only be validated structurally rather than through live records.
- Admin Security / first administrator provisioning remains **PENDING** by explicit decision.

### Remaining review gates
- Continue checking frontend accounting labels and withdrawal history against backend state fields.
- Continue package lifecycle edge-case review, especially upgrade idempotency and settlement retry behavior.
- Reconcile stale deployment/documentation timestamps and release-gate references before the next promotion decision.
- Do not mark Admin Security complete until the operator explicitly authorizes the administrator handoff.


## Engineering continuation checkpoint — 2026-09-27 12:43 UTC

### Completed
- Reviewed package settlement idempotency constraints: unique payment transaction hash and one pending purchase per user/package are source-controlled; matrix earnings and ledger writes use idempotent references.
- Tightened package capacity preflight to require a structurally eligible available node with a root or active parent.
- Identified and closed the Admin Control Center withdrawal operations gap: the queue was previously read-only.
- Added protected admin withdrawal transitions for approved, processing, rejected, and failed states, including required rejection/failure reasons and reservation checks.
- Added protected admin withdrawal completion with exact on-chain USDT payout verification: configured treasury sender, correct chain/token, successful receipt, required confirmations, exact destination and amount, and duplicate transaction protection.
- Added audit records for staff withdrawal operations.
- Added regression coverage for authenticated notifications and admin withdrawal transition guards.
- Refreshed `docs/api.md` to document notification APIs and the protected admin portal endpoints, and removed the obsolete manual matrix-placement endpoint from the API contract.

### Pending / release gates
- Current code changes require CI validation before being called complete.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.
- Production deployment of this continuation is not claimed; Render deploys from `main`.
- Continue checking accounting/ledger presentation, upgrade idempotency, settlement retries, and frontend state refresh after CI.


## Engineering continuation checkpoint — 2026-09-27 12:48 UTC

### Completed
- Settlement allocation now uses the actual `package_purchases.amount` that the member's confirmed payment was verified against, instead of re-reading `package_economics.entry_amount` during settlement. This prevents catalog-price changes between purchase creation and confirmation from changing the financial split.
- Direct, matrix, and admin allocation calculations still use the configured 20/70/10 percentages and PostgreSQL numeric arithmetic.
- Withdrawal transition/completion logic was consolidated into `backend/src/services/admin-withdrawals.ts` so the separate staff portal and legacy admin authorization path share the same transition and payout-verification rules.
- Legacy app-user admin routes now reuse the shared withdrawal service instead of maintaining a second copy of payout logic.
- Extended integration coverage for notification read behavior and both blocked/valid admin withdrawal transitions.
- Fixed the frontend delegated action handler so Admin withdrawal controls have a defined event target.

### Validation state
- Prior continuation CI passed completely before this accounting/consolidation pass.
- Current latest CI run #415 is queued/in progress for the newest test cleanup commit; this commit must pass before these newest changes are marked validated.
- Production inspection remains read-only; no financial or admin production rows were created.

### Pending
- Admin Security / first administrator provisioning remains intentionally **PENDING**.
- Final current-head CI validation for the accounting/admin-route consolidation.
- Continue frontend accounting/history review and settlement retry edge-case review after CI.


## Engineering continuation checkpoint — 2026-09-27 12:50 UTC

### Completed
- Confirmed the previous accounting/consolidation changes are under CI validation.
- Fixed dashboard pending-balance semantics so only `earned` ledger entries with `pending` status contribute to pending earnings; withdrawal reservations no longer inflate the member's pending earnings display.
- Added integration coverage asserting that creating a pending withdrawal does not increase pending earnings.
- Shared admin withdrawal service and legacy admin route consolidation remain in the current feature branch.

### Validation
- Latest CI runs are still processing the newest commits; do not mark the current head fully validated until the corresponding run completes successfully.
- Production database remains read-only during this engineering continuation.

### Pending
- Admin Security / first administrator provisioning remains intentionally **PENDING**.
- Continue final settlement retry/upgrade review and frontend state reconciliation after CI.


## Engineering continuation checkpoint — 2026-09-27 12:52 UTC

### Completed
- Added a shared transactional user-notification helper.
- Package lifecycle now emits notifications when a new purchase is created and when a confirmed package activates a matrix position.
- Withdrawal submission now emits a member notification.
- Staff withdrawal approval/processing/rejection/failure/completion now emits member-facing status notifications.
- Notification read APIs and the frontend notification center now have real lifecycle events feeding them rather than static placeholder content.

### Validation state
- CI runs are being triggered for the notification changes; the latest run for the current head is still in progress.
- No production rows were created or changed by this continuation.

### Pending
- Confirm current-head CI success after the notification event changes.
- Continue final frontend/accounting synchronization review.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Engineering continuation checkpoint — 2026-09-27 13:10 UTC

### Completed
- Added server-backed browser/device push subscriptions in `push_subscriptions`, with per-user ownership, endpoint uniqueness, delivery timestamps, failure counters, RLS enabled, and public/anonymous Data API access revoked.
- Added native Web Push `aes128gcm` encryption and VAPID authorization without introducing a third-party push dependency.
- Added authenticated push subscription registration/removal endpoints.
- Added post-commit push dispatch for package purchase creation, package activation, withdrawal submission, withdrawal status changes, and withdrawal completion.
- Added a root service worker, installable web-app manifest, phone-notification permission flow, push status controls in Notifications/Profile, notification deep links, foreground refresh, and push cleanup on wallet logout.
- Fixed an existing frontend notification-state destructuring defect so backend notifications are loaded into the correct state slot.

### Production verification
- Supabase push subscription migration was applied successfully to production and verified: expected columns exist, RLS is enabled, and no `anon`/`authenticated` table grants were found.
- Supabase security advisor now shows the expected backend-owned `push_subscriptions` RLS/no-policy informational finding; no elevated security finding was reported for the new table.
- VAPID credentials have not been placed in source control and must be provisioned as Render environment secrets before production device delivery can be enabled.

### Pending / release gates
- Run and pass current-head backend/frontend CI after the push changes.
- Perform one real device acceptance test on HTTPS: grant notification permission, register a phone subscription, trigger a lifecycle notification, receive it with the app backgrounded, and tap it to return to the member workspace.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.
- Continue the remaining accounting/history and settlement retry review after CI.


## Engineering continuation checkpoint — 2026-09-27 13:14 UTC

### New correction
- Fixed member available-balance accounting so withdrawal reservations remain reserved through `pending`, `approved`, `processing`, and `completed` states.
- This prevents a member from submitting another withdrawal against funds already approved or being paid out.
- Added regression coverage proving an approved withdrawal remains present in the dashboard `earnings.reserved` amount.

### Validation
- Previous push/device and withdrawal-history CI head passed.
- New current-head CI run #454 is in progress for the reservation correction.
- Render `main` is live on commit `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`; the feature branch is not yet live.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Engineering continuation checkpoint — 2026-09-27 13:16 UTC

### Lifecycle correction
- Withdrawal reservations now remain counted in available-balance calculations through `pending`, `approved`, `processing`, and `completed` states.
- Added an API-level regression showing a second withdrawal is rejected when an already-approved reservation would consume the requested funds.
- Package lifecycle now enforces forward-only tier progression: Starter → Growth → Elite. Same-tier purchases and lower-tier downgrades are blocked during purchase preflight and rechecked while settling the on-chain payment.
- Added package-tier progression unit coverage.

### Validation
- Current feature head: `68f5225ec2470230ec901dbec0c2d10e47926504` before the latest double-spend regression commit.
- CI run #460 is in progress for the tier/reservation changes; the later double-spend regression will trigger a subsequent CI run.
- Production Render `main` remains live on commit `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Engineering continuation checkpoint — 2026-09-27 13:17 UTC

### Frontend state correction
- Replaced the member Earnings page's fixed example chart and fixed activity bars with values derived from the authenticated backend ledger response.
- Historical earnings now use completed `earned` ledger entries from the last seven calendar days.
- Activity mix now reflects completed ledger values for earnings, withdrawals, and deposits.
- Empty accounts explicitly show that no completed earnings have been recorded instead of displaying fabricated performance.

### Release state
- Feature branch is 72 commits ahead of `main` with no commits behind.
- Latest feature-head CI run #464 is in progress after the ledger-driven Earnings correction; do not mark the current head validated until it completes successfully.
- Render `main` remains live on commit `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Engineering continuation checkpoint — 2026-09-27 13:25 UTC

### CI regression fix
- The approved-withdrawal reservation regression test was made independent of earlier suite state by capturing the member's reserved balance before creating its test withdrawals and asserting the 0.75 USDT reservation increase after approval.
- This corrects the CI failure that began at run #455; later frontend and documentation commits were reporting the same backend test failure because the failing integration test remained in the suite.
- The package purchase creation response was also corrected to return the locked `package_purchases.amount` when reusing a pending purchase, rather than the current catalog price.

### Validation state
- Current feature head: `383a8cce1e3cdc035caf84a001658ee3610ea5b5`.
- Feature branch is 78 commits ahead of `main`, 0 behind.
- CI run #470 is in progress and is the current validation gate.
- Render `main` remains live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`; the feature branch is not deployed.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Engineering continuation checkpoint — 2026-09-27 13:28 UTC

### Validation complete
- Fixed the final CI regression in the withdrawal reservation integration test: the double-spend request now spreads the authenticated header object so the test reaches the authorization-protected withdrawal endpoint correctly.
- CI run #473 passed end-to-end on feature head `7c9ba098b183b574ad4e61c789a74a63c2eed959`.
- Backend lint, all backend unit tests, all integration tests, database migration application, frontend build, and frontend login tests are green.
- Pending package purchase responses now return the purchase's locked `amount`, preventing catalog-price drift while a pending purchase is reused.

### Release state
- Feature branch is validated but not deployed.
- Render `main` remains live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Real-device Web Push acceptance remains required before production phone delivery can be called validated.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Engineering continuation checkpoint — 2026-09-27 13:41 UTC

### Settlement consistency hardening
- Added `supabase/migrations/20260927134000_snapshot_package_economics.sql`.
- New package purchases snapshot the package tier, direct/matrix/admin allocation percentages, and matrix distribution rules at creation time.
- Confirmation now settles from the purchase snapshot instead of re-reading mutable `package_economics` and `matrix_distribution_rules`.
- Existing purchases are backfilled from the configured economics where present; the member's stored purchase `amount` remains authoritative.
- Production inspection confirmed the two current pending purchases are 10.00000000 USDT 2×6 Starter purchases while current catalog economics have a 30.00000000 entry amount; no production rows were changed.

### Validation
- CI run #481 passed all backend and frontend checks, including database migration application and the integration suite.
- Feature head at this validation point: `d6e618ca360559a166ff85f750c7be250005ad30`.
- A temporary local clone was not possible because the execution environment cannot resolve github.com; CI is the authoritative validation for the branch.
- Feature branch remains un-deployed.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Engineering continuation checkpoint — 2026-09-27 14:04 UTC

### Purchase settlement snapshot hardening
- Made new package purchase snapshot creation atomic at the SQL statement level: package price, package tier, allocation percentages, and matrix distribution rules are captured together from the same database statement.
- If package pricing/tier changes between preflight and insert, or settlement economics are missing, purchase creation now fails safely instead of creating a partially or inconsistently snapshotted purchase.
- Strengthened the snapshot migration so existing purchases must be fully backfilled before the snapshot columns become NOT NULL; the migration now fails closed rather than leaving a purchase that cannot be settled from a complete snapshot.
- Corrected the migration's anonymous-block delimiter before final validation.

### Validation / release state
- Current validated feature head: `c344de45d2fea27f85fb35eb26f890254c765cad`.
- CI run #488 passed end-to-end: backend lint, database migrations, backend unit/integration tests, frontend build, and frontend login tests.
- Production Supabase inspection remains read-only. The two pending 2×6 Starter purchases remain 10.00000000 USDT while current package economics show a 30.00000000 entry amount; no production purchase rows were changed.
- Feature branch remains un-deployed; Render `main` remains live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Render service configuration was rechecked: the live Health Check Path remains blank while repository `render.yaml` declares `/health`; this is still a separate infrastructure-drift item.
- Real-device Web Push acceptance remains a release gate.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Engineering continuation checkpoint — 2026-09-27 14:19 UTC

### Settlement retry/idempotency hardening
- Tightened package confirmation retry handling so a request that reaches a row already confirmed with a different transaction hash now returns HTTP 409 instead of reporting a generic confirmed response.
- Added an integration regression that verifies the recorded transaction hash is idempotent while a different hash is rejected for the same confirmed purchase.

### Validation / release state
- Current validated feature head: `19f6a13089a488d41ddd60680cd0e1fd41c60375`.
- CI run #491 passed end-to-end: backend lint, migration application, unit tests, integration tests, frontend build, and frontend login tests.
- Production Supabase remains unchanged. The live `package_purchases` table still does not contain the new economics-snapshot columns; the feature migration remains unpromoted.
- The two existing pending 2×6 Starter purchases remain 10.00000000 USDT while current package economics show a 30.00000000 entry amount; no production purchase rows were changed.
- Feature branch remains un-deployed; Render `main` remains live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Live Render Health Check Path remains blank while repository `render.yaml` declares `/health`; the live health URL could not be verified through the available web retrieval channel.
- Real-device Web Push acceptance remains a release gate.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Engineering continuation checkpoint — 2026-09-27 14:23 UTC

### Snapshot immutability hardening
- Added a database trigger that makes the purchase-time settlement economics snapshot immutable after creation/backfill.
- Snapshot mutation attempts now fail at the database layer for package tier, direct/matrix/admin percentages, and matrix distribution rules.
- The trigger function is explicitly revoked from `public`, `anon`, and `authenticated` execution because it is trigger-only infrastructure and not an application RPC.
- Added an integration regression that attempts to mutate a stored snapshot and requires the database to reject the change.

### Validation / release state
- Current validated feature head: `6cce8f5bbe2987447315ccc36f836397b9522319`.
- CI run #496 passed end-to-end: backend lint, migration application, unit tests, integration tests, frontend build, and frontend login tests.
- Production Supabase remains unchanged. The live `package_purchases` table still does not contain the five economics-snapshot columns, so the snapshot/immutability migrations remain feature-only.
- The two existing pending 2×6 Starter purchases remain 10.00000000 USDT while current package economics show a 30.00000000 entry amount; no production financial rows were changed.
- Feature branch remains un-deployed; Render `main` remains live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Render live Health Check Path remains blank while repository `render.yaml` declares `/health`; the live health URL could not be verified through the available retrieval channel.
- Real-device Web Push acceptance remains a release gate.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## 2026-09-27 14:38 UTC — Purchase integrity + admin provisioning gate
- Confirmed CI #497 passed for the prior snapshot-immutability documentation checkpoint.
- Hardened package_purchases immutability: settlement-critical user_id, package_id, amount, and asset are now frozen alongside the purchase-time economics snapshot fields.
- Added an integration regression proving a purchase amount mutation is rejected by the database trigger; CI #499 passed fully (backend lint, migrations, unit/integration tests, frontend build/login).
- Removed the historical seeded admin@zenitprotocol.com bootstrap via an idempotent, hash-specific cleanup migration; administrator provisioning remains an explicit operator-controlled step.
- Added an integration regression asserting the default administrator email is absent after migrations; CI #501 passed fully.
- Production Supabase remains unchanged by these feature migrations. Current production read-only check reports admin_users=0 and no historical seed email.
- Real-device Web Push acceptance remains pending; live Render main still does not contain the feature branch push implementation.
- Render health-check configuration drift (render.yaml /health vs live blank path) remains pending and was not changed.
- Admin Security / first administrator provisioning remains intentionally pending.
- Feature branch remains unmerged and not deployed to production.


## 2026-09-27 15:35 UTC — Full email/onboarding/security audit checkpoint
- Audited the registration, email verification, wallet handoff, Resend, Render, Supabase RLS/grants, public functions, production data state, and CI pipeline.
- Resend production email infrastructure was provisioned: verified-domain record set created for zenitprotocol.com, least-privileged sending credential stored in Render, and branded Welcome + Verify Email templates published.
- The production sending domain remains pending DNS verification. No email delivery test can honestly be called complete until those DNS records are present.
- The application already used the official repository PNG logo; no SVG was generated. Branded verification emails point to the official PNG asset and successful verification redirects to the wallet-connect step.
- Hardened verification failure UX: invalid/expired links now redirect to the branded registration surface instead of exposing a raw API error.
- Hardened Resend delivery calls with a 10-second timeout and welcome-email idempotency.
- Identified and fixed a security weakness in the post-verification wallet handoff: the old reusable registration UUID was replaced with a short-lived, hashed, one-time wallet handoff secret. The raw registration identifier is no longer returned to the browser.
- Added migration and regression coverage for the one-time wallet handoff.
- Supabase security advisor review: 26 public tables have RLS enabled with no anon/authenticated table privileges; the only public function is the read-only package economics quote function. Advisor RLS-without-policy findings are consistent with the backend-owned database access model.
- Production read-only state: 2 pending package purchases, 0 confirmed, 0 admin users, 0 push subscriptions, and 0 active pending registrations. No production purchase rows were altered.
- Render production environment now contains the least-privileged Resend sender configuration and the resulting environment deployment is live on the existing main commit.
- Real-device Web Push remains the only physical-device acceptance item; the implementation is complete but cannot be truthfully certified without a browser/device test.
- Admin provisioning remains intentionally operator-controlled and was not performed.
- Feature branch remains unmerged; feature code was not deployed to production.


## 2026-09-28 15:30 UTC — Correct production app origin / email-domain correction
- Confirmed the live Render application URL is `https://zenith-protocol-qvfe.onrender.com`; this URL is the application origin and the appropriate base for verification-link redirects and wallet handoff navigation.
- Updated Render production environment values for `APP_ORIGIN`, `CORS_ORIGINS`, and `WALLETCONNECT_METADATA_URL` to the live Render URL. Render automatically triggered deploy `dep-dat8glu0tbcc73aaefr0` on the existing `main` commit; at checkpoint time it was still `build_in_progress`.
- Corrected an earlier engineering assumption: `zenitprotocol.com` was not provided by the operator as an owned domain. It must not be treated as the production email domain, and no DNS changes should be requested for it.
- Resend domain `zenitprotocol.com` remains an isolated/unverified configuration and has not been used as evidence of production domain ownership. No domain removal was performed because Resend removal is irreversible and requires explicit operator confirmation.
- The Render `onrender.com` application URL can be used for web links/origin, but it is not a domain controlled by the operator and therefore is not being treated as the sender domain for production email verification.
- Production email remains gated on a sender domain that the operator actually controls and can verify in Resend. Resend's current Free tier supports 3 verified domains at no monthly cost; no paid upgrade is required for verification itself.
- Official logo usage remains unchanged; no SVG or replacement logo has been introduced.
- All future environment/domain records must distinguish **application origin** from **email sending domain** before configuration is applied.


## 2026-09-28 15:40 UTC — Transactional email branding continuation
- Confirmed the live Render application origin is `https://zenith-protocol-qvfe.onrender.com`; it is used for verification redirects and for the official `/zenit-logo.png` asset URL.
- Corrected the transactional email implementation so both Verification and Welcome emails render the official repository PNG logo rather than relying on text-only branding.
- No SVG, generated logo, or replacement artwork was introduced.
- The Resend configuration for `zenitprotocol.com` remains isolated and unverified; it is not treated as an operator-owned sender domain.
- Current feature-head CI run #518 is in progress for this change. Previous origin/domain-correction run #517 passed successfully.
- Feature branch remains unmerged and not deployed to production.
- Remaining email release gate: an operator-owned sender domain must be verified in Resend before arbitrary member mailbox delivery can be certified.


## 2026-09-28 15:45 UTC — Wallet handoff URL hardening
- Hardened the email-confirmation browser flow so the short-lived wallet handoff token is copied into local storage and immediately removed from the browser query string.
- The `email_verified` marker is also removed with `history.replaceState`, reducing exposure through browser history, screenshots, copied URLs, and referrer propagation.
- Added a frontend regression assertion covering token storage and query-string scrubbing.
- CI run #518 passed for the official-logo email change; the new security/test commits are awaiting their current-head CI result.
- Feature branch remains unmerged and not deployed to production.


## 2026-09-28 16:55 UTC — Full audit continuation / security and configuration hardening
- Revalidated the active feature branch at `92f58496d2fdbf254a1423018a7075d9dd715afc`; the branch remains unmerged and is not deployed to production.
- GitHub Actions CI run #527 passed both backend and frontend jobs, including lint, migration application, unit tests, integration tests, frontend build, frontend login tests, and the new automatic-admin provisioning guard. Earlier runs #525/#526 failed before the final migration edit; the current head is green.
- Removed the automatic `admin_users` seed insert from `20260927110000_upgrade_package_lifecycle_and_admin.sql`. Administrator provisioning remains operator-controlled.
- Added a CI gate that rejects future migration files containing an `INSERT` into `admin_users`.
- Hardened production configuration defaults: `API_PUBLIC_URL` now falls back to `APP_ORIGIN`; production rejects partially configured Resend credentials; and `RESEND_FROM` no longer defaults to an unowned/fake sender domain.
- The feature environment example no longer names `zenitprotocol.com` as a sender domain.
- Production Render remains on main commit `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`. The live service is healthy and listening on port 10000; the configured Render health-check path is still blank while repository `render.yaml` declares `/health`. No production health-check mutation was performed.
- Production Supabase remains unchanged. Current migration history ends at `20260927130737`; the four feature-only migrations `20260927134000`, `20260927140500`, `20260927143000`, and `20260927150000` are still not applied. Read-only production state is 2 pending purchases, 0 confirmed purchases, 0 admin users, 0 push subscriptions, and 0 active pending registrations.
- Production schema confirms the pre-snapshot purchase/economics fields exist, while the new purchase-time snapshot fields and wallet-handoff fields are not yet present.
- Resend currently has two published templates, but both template sender metadata still references the pending/unverified `zenitprotocol.com` domain. The application runtime currently sends its own HTML and does not consume those published templates. No Resend emails are recorded, and no real delivery test was performed.
- The remaining email release gate is an operator-owned sender domain verified in Resend; a real mailbox address is also required for the final external delivery test.
- Supabase currently reports PostgreSQL 17.6.1. Supabase announced PostgreSQL 17.11 on 2026-09-25 with security fixes; upgrading production is an operator maintenance action and was not performed during this feature audit.


## 2026-09-28 16:57 UTC — Audit validation finalized
- Current feature branch head is `e7aeed9491266793390ed35691b6e681cdee2895`; it remains unmerged and undeployed.
- CI run #529 passed on the current documentation-inclusive head. The immediately preceding feature-code validation run #527 also passed all backend and frontend gates.
- No production mutation, feature deployment, merge, admin provisioning, or irreversible Resend deletion was performed during this continuation.


## 2026-09-28 — Canonical package pricing and economics checkpoint

### Operator-confirmed source of truth
The canonical package catalog is now documented in `docs/PACKAGE_ECONOMICS.md` and is the value future engineering work must preserve unless the operator explicitly approves a price change:

- 2x4 Starter: **10 USDT**
- 2x4 Growth: **25 USDT**
- 2x4 Elite: **50 USDT**
- 2x6 Starter: **30 USDT**
- 2x6 Growth: **60 USDT**
- 2x6 Elite: **120 USDT**

Every confirmed purchase uses **20% direct / 70% matrix / 10% platform administration**.

Matrix distribution:
- 2x4: **30% / 25% / 25% / 20%** across levels 1–4.
- 2x6: **30% / 20% / 15% / 10% / 10% / 15%** across levels 1–6.

### Production verification
Read-only production checks on 2026-09-28 confirmed that `program_packages.price` and `package_economics.entry_amount` currently match the canonical six-package catalog, with 20/70/10 economics configured for all six packages and the expected matrix-level rules present.

Two historical pending 2x6 Starter purchase intents remain at **10 USDT**. They were not modified. They are historical pending records and must not be used as evidence that the current 2x6 Starter price is 10 USDT.

### Code hardening
- New purchase intent creation now requires `package_economics.entry_amount = program_packages.price` in the atomic insert guard.
- A stale pending purchase whose recorded amount differs from the current package catalog price is no longer silently reused; the API returns HTTP 409 and leaves the historical pending purchase unchanged.
- Added regression coverage locking the six-package catalog, price/economics equality, 20/70/10 allocation, and both matrix distribution patterns.

### Validation / release impact
- Changes are confined to the feature branch.
- No production rows were modified.
- The production catalog itself was verified read-only; no price correction was required.
- Current feature head before this checkpoint: `630da77f375edce7134eb8136c13e2926804a907`.
- New CI must pass before this checkpoint is treated as validated.

### Historical migration note
An older migration named `20260917195000_configure_2x6_ten_usdt_economics.sql` contains the historical 2x6 Starter 10 USDT configuration. It is intentionally preserved as migration history. It is superseded by `20260926210000_enable_dual_starter_matrix_packages.sql` and the later package-lifecycle catalog reconciliation. Future work must use `docs/PACKAGE_ECONOMICS.md` plus the current catalog, not the historical migration value.


## 2026-09-28 — Pricing hardening validation completed
- Commit `46e67f1117e5d221b317a338088ea5dfb44932ec` completed GitHub Actions CI #532 successfully.
- Backend: lint, disposable PostgreSQL migration application, unit tests, integration tests, and automatic-admin provisioning guard all passed.
- Frontend: production build and login regression test passed.
- The canonical six-package pricing/economics regression passed, including price/economics equality, 20/70/10 allocation, and both matrix distribution patterns.
- Feature branch remains unmerged and was not deployed to production.

## Cross-device onboarding / wallet QA — 2026-09-29

- Audited the production frontend source after the onboarding/wallet repair deployment.
- Fixed the onboarding layout so phones use a single-column, viewport-sized composition with independently scrollable copy rather than retaining the desktop two-column layout.
- Added small-phone and short-viewport breakpoints for the onboarding art, badges, network-flow card, actions, and pager.
- Reduced the splash maximum wait from 8 seconds to 3.6 seconds and made it finish after the app signals readiness, with the maximum remaining as a failure-safe.
- Added an explicit zenit:app-ready readiness signal after the inline application boot path completes.
- Hardened wallet opening to use AppKit's standard open() connection entry point, added visible OPENING WALLET… button state, and kept the backend authentication path unchanged.
- Added regression assertions covering responsive onboarding, adaptive splash readiness, and wallet-open behavior.
- No financial/member records, package economics, authentication endpoints, or settlement logic were changed by this UI/wallet QA pass.

## Returning-member wallet gateway — 2026-09-29

- Traced the original onboarding repair commits and confirmed the intended returning-member flow: CONNECT WALLET / LOGIN → returning-member modal → phone biometrics or wallet + PIN.
- Found the remaining routing defect: the main [data-action] router called an openExistingWalletLogin function that lived only inside the separate onboarding bootstrap scope. That left the route dependent on an out-of-scope function instead of the already-published window.zenitOpenReturningLogin gateway.
- Removed the duplicate/dead onboarding gateway and routed existing-wallet-login directly to the single published returning-member gateway.
- Kept registration wallet authentication separate: verified-email onboarding continues directly to wallet authentication, while returning members get the biometric/wallet choice first.
- Added regression coverage preventing the duplicate gateway from returning and requiring both biometric and wallet+PIN choices in the returning-member modal.


---

# 2026-10-05 — Current engineering continuation checkpoint

- Repository main is at merge commit 07182fe12f7030617df2e1187ad491ba11b727a1, produced by merged PR #26 (test: harden push self-test authentication).
- GitHub Actions run #736 passed both backend and frontend jobs. Backend completed lint, automatic-admin provisioning guard, disposable database migration application, unit tests, and integration tests. Frontend completed build, login regression tests, and trust-UI tests.
- Render Royal's workspace (tea-dadvf02d0e5s73eha320) is confirmed to own the production service Zenith-protocol- (srv-dajmafdg1s2s73ba8k5g). The service tracks main, has commit auto-deploy enabled, and is connected to RoyalFinTech/Zenith-protocol-.
- Render deployment dep-db1bn2mq1p3s73f5iilg from commit 07182fe12f7030617df2e1187ad491ba11b727a1 is live and finished at 2026-10-04 20:50:02 UTC.
- PR #26 adds an integration regression assertion that unauthenticated POST /api/me/push/test is rejected with HTTP 401. It does not change production financial, membership, withdrawal, ledger, package, or admin records.
- Real-device Web Push acceptance remains open. Source implementation and the authenticated Test action are live, but actual native phone delivery has not been demonstrated. Do not mark this gate passed until a supported device subscribes and receives the test notification.
- Render health-check configuration drift remains open: the live service reports a blank health-check path while repository render.yaml declares /health and the backend exposes GET /health. No unsupported production mutation has been made because the available Render action surface does not expose a service health-path update operation.
- Production email acceptance remains gated on an operator-controlled, Resend-verified sender domain and a real mailbox delivery test. The Render application URL is not treated as an email sender domain.
- First-admin provisioning remains intentionally operator-controlled.
- No production financial, membership, package, withdrawal, ledger, or admin rows were modified during this continuation.


## 2026-10-05 — Onboarding visual + returning-member authentication hardening

- Feature branch: `fix/onboarding-real-images-returning-auth-20261005`.
- Reworked the full onboarding art surface so the onboarding hero no longer displays the official ZENIT logo as the main artwork. It now uses real office/financial photography with dark-gold overlays; the second onboarding step uses a real market-chart photograph.
- Removed the legacy onboarding image rule that forced the hero into a contained logo treatment and introduced a blue visual filter. The hero image now fills its frame with responsive `object-fit: cover` behavior on desktop and mobile.
- Onboarding action buttons are hard-locked to the ZENIT gold treatment with `!important` on border/background/text/shadow so an unrelated shared button rule cannot turn them blue.
- Returning sessions now validate the stored ZENIT session against `GET /api/me` immediately after the splash. A valid session bypasses onboarding and opens the dashboard directly; an invalid session is cleared and the normal onboarding/registration route resumes.
- Returning-member wallet login remains centralized through the existing returning-member modal. Wallet + 4-digit PIN continues to dispatch the authenticated route directly to the dashboard.
- Phone biometric registration no longer depends on `AuthenticatorAttestationResponse.getPublicKey()`; the backend already parses the attestation object, so the frontend now sends only the standard WebAuthn client-data and attestation payload. Registration is restricted to the backend-supported ES256 credential algorithm.
- Successful biometric login explicitly synchronizes the returned account wallet address into the frontend state before opening the authenticated dashboard.
- Added frontend regression assertions for real onboarding photography, removal of the onboarding logo image, gold action enforcement, stored-session resume, and the WebAuthn registration changes.
- No production financial, membership, package, withdrawal, ledger, or admin database rows were changed by this branch.
- CI remains the release gate before merge/deployment.


# 2026-10-05 — Onboarding gold + returning authentication checkpoint

- Verified that `main` had advanced beyond PR #28 and that the current production deploy was still the PR #28 commit; the repository contained PR #29/PR #30 work not yet represented in the live Render deployment.
- PR #30 was reviewed and merged after fixing its frontend regression-test assertion. Final CI run #778 passed both frontend and backend jobs.
- Onboarding now has explicit gold action styling for both primary and existing-member action groups, including hover states that previously could inherit blue/ghost styling.
- Onboarding hero visuals now use realistic financial/professional photography rather than the removed decorative coin/logo overlay stack. The official ZENIT logo remains available for branding and splash use.
- Returning-member phone login now validates the WebAuthn challenge response more defensively, uses required user verification with a bounded timeout, gives clearer cancellation/device-credential errors, restores the authenticated backend state, closes the login modal, and calls the existing dashboard startup path directly.
- No authentication architecture was replaced: wallet signature auth, backend JWT sessions, WebAuthn/passkeys, and PostgreSQL remain authoritative.
- Render deployment `dep-db1ml6h42hec73dddpkg` was triggered after CI because the service root is `backend` and production serves the frontend bundled by `backend/scripts/build.mjs`. Deployment verification is still pending while Render reports `build_in_progress`.
- Remaining acceptance: verify the live deployment serves the merged commit, inspect the actual onboarding HTML/CSS for gold actions and photography, and perform real-device WebAuthn acceptance. A successful CI run is not treated as proof of device biometric success.


# 2026-10-05 — Continued engineering checkpoint

- Confirmed PR #30's Render deployment is live before making the next repository cleanup.
- Audited the current onboarding source and removed an obsolete duplicate onboarding controller so only the active flow remains authoritative.
- Audited the returning WebAuthn architecture; it remains browser/platform WebAuthn with backend challenge verification and direct dashboard restoration. No private-key extraction or fake biometric layer exists.
- Audited Resend: configured `zenitprotocol.com` is present but verification is failed for DKIM and SPF records. No sender-domain changes were made without verified operator control.
- Triggered Render deployment `dep-db21aiss728c73an544g` for the cleanup commit. It remains `build_in_progress`; live verification is pending.

# 2026-10-05 — MailerSend free-domain email-provider checkpoint

- Added a provider-selectable transactional email path without changing ZENIT registration, email-verification token, wallet handoff, wallet authentication, or database architecture.
- backend/src/services/email.ts now supports both the existing Resend API and MailerSend's Email API, selected by EMAIL_PROVIDER.
- MailerSend sends to POST https://api.mailersend.com/v1/email and uses the provider's verified/trial-domain sender. The integration includes both HTML and plain-text bodies for verification and welcome messages.
- backend/src/routes/auth.ts now returns a controlled 503 configuration response when the selected email provider is not configured, instead of exposing provider-specific implementation errors.
- backend/.env.example documents EMAIL_PROVIDER, MAILERSEND_API_KEY, MAILERSEND_FROM, and MAILERSEND_FROM_NAME. No real API key or secret was committed.
- Added backend/tests/email.test.ts covering the MailerSend endpoint, authorization header, sender/recipient payload, verification subject/text, tags, and provider selection.
- MailerSend's current Sandbox mode provides a trial domain and supports testing without the operator owning a separate sending domain; account approval is needed to lift the Sandbox recipient restriction beyond the initial two recipients. The current free plan is 500 emails/month after approval.
- No MailerSend account was created or connected from the engineering environment, and no provider credential was added to Render. Production email therefore remains on the existing Resend configuration until the operator creates/approves the MailerSend account and supplies the API token and trial-domain sender.
- No production database rows or financial/member/admin records were changed.
- Next operator action for this branch: create/sign into MailerSend using the existing mailbox, copy the MailerSend trial-domain sender address, create an API token, then configure Render with EMAIL_PROVIDER=mailersend, MAILERSEND_API_KEY, MAILERSEND_FROM, and MAILERSEND_FROM_NAME=ZENIT Protocol. The existing Gmail address can remain the recipient for a real registration verification test.
- Release status: feature branch only; no merge or production deployment claimed at this checkpoint.

# 2026-10-05 — Email-provider regression checkpoint

- CI exposed a stale frontend trust assertion that still expected an onboarding image URL removed by the current approved onboarding imagery.
- Updated frontend/tests/trust-ui.test.mjs to assert the four current onboarding image sources used by the active zenitOnboardingBootstrap instead of the obsolete source.
- Preserved the trust-test purpose: the test still proves that onboarding contains the intended real imagery rather than removing the imagery assertion.
- Added email template regression coverage in backend/tests/email.test.ts confirming the verification payload contains the official ZENIT logo URL, official logo alt text, custom confirmation button markup, and MailerSend delivery endpoint when MailerSend is selected.
- Latest branch head is cfbd93b16b1709a05a70e715f7329c5ea8b4c2dc.
- CI run #798 is executing against that latest head; no green result is claimed until the run completes.
- No production deployment, production email-provider switch, production database mutation, or secret change occurred.

# 2026-10-05 — MailerSend SMTP relay integration checkpoint

- Added direct MailerSend SMTP relay support to the existing transactional email adapter.
- MailerSend transport now supports STARTTLS over port 587, TLS 1.2 minimum, bounded SMTP connection pooling, and connection/greeting/socket timeouts.
- The existing custom ZENIT HTML and plain-text templates are unchanged, including the official ZENIT logo URL, verification button, branding, and verification wording.
- MailerSend SMTP authentication uses dedicated Render environment variables:
  - MAILERSEND_SMTP_HOST
  - MAILERSEND_SMTP_PORT
  - MAILERSEND_SMTP_USER
  - MAILERSEND_SMTP_PASSWORD
  - MAILERSEND_FROM
  - MAILERSEND_FROM_NAME
- MAILERSEND_SMTP_PASSWORD is not committed to GitHub, logs, tests, or documentation.
- The SMTP username/password supplied during this engineering session was not written into the repository or Render environment. MailerSend's security guidance recommends resetting SMTP credentials when they have been shared in plain text; a fresh SMTP password should therefore be generated before production configuration.
- MailerSend requires the From address to match the verified/trial sending domain; the SMTP username itself is not the From address.
- Added Nodemailer 10.0.13 as the SMTP transport library. Nodemailer currently supports Node.js 20+, matching the backend runtime requirement.
- Added regression coverage for SMTP transport creation and the custom ZENIT template, including the official logo URL and Message-ID behavior.
- No production deployment, production email-provider switch, production database mutation, or secret update was performed.
- Latest implementation remains isolated in draft PR #31.


# 2026-10-05 — MailerSend SMTP CI correction checkpoint

- GitHub Actions run #815 exposed a TypeScript lint failure in `backend/src/services/email.ts`: `createHash` was used for the deterministic SMTP `Message-ID` but was not imported.
- Corrected the source by importing `createHash` from `node:crypto`; no authentication, database, provider-selection, or email-template behavior was otherwise changed.
- Frontend CI for the affected PR was already green in run #815; backend failed only at TypeScript lint before unit/integration stages could run.
- Fix commit: `d080938f7dc2fb7a5d6532ce2bfd36bc425d3599`.
- PR #31 remains open, draft, unmerged, and not deployed to Render production. No production environment variables, database rows, or email-provider settings were changed.
- The MailerSend API credential shared in chat is not present in repository files or Render configuration. It should be revoked/rotated before any use because it was exposed in chat.


# 2026-10-05 — MailerSend SMTP CI green checkpoint

- GitHub Actions **Zenit CI run #820** completed successfully on feature head `f0d0bdf95b706e6ff6db91d8700a89a8c0e95497`.
- Backend lint, admin-provisioning guard, migration application, unit tests, and the remaining backend gates completed successfully after the `createHash` import fix; frontend build, login regression, and trust-UI regression also passed.
- PR #31 remains draft, open, mergeable, and unmerged. It has not been deployed to Render production.
- No production database records, Render environment variables, email-provider settings, or production credentials were changed.
- The API token shared in chat remains intentionally unused; because it was exposed, it should be revoked/rotated before any future use.


# 2026-10-05 — CI/install parity checkpoint

- Changed the GitHub Actions backend dependency installation from `npm install` to `npm ci` so CI validates the backend lockfile using the same clean-install mode used by the Render production service. The frontend workflow remains on its existing `npm install` path because its lockfile currently has unrelated drift.
- Added regression coverage for all three email-provider paths now supported by the adapter: MailerSend SMTP, MailerSend API, and the existing Resend API.
- Removed an internal citation marker from repository documentation; source docs contain no chat-only citation syntax.
- No production deployment, Render environment change, database mutation, or secret update occurred.


# 2026-10-05 — CI lockfile drift checkpoint

- Backend `npm ci` passed on the MailerSend branch, confirming the backend lockfile is compatible with the new Nodemailer dependency.
- Frontend `npm ci` exposed pre-existing package-lock drift involving the existing Reown/WalletConnect dependency tree; this is unrelated to the MailerSend provider implementation.
- Restored the frontend CI install command to `npm install` to avoid expanding this feature into an unrelated frontend dependency refresh.
- Backend CI remains on `npm ci` to mirror Render's production install behavior.
- No production deployment, Render environment change, database mutation, or secret update occurred.


# 2026-10-05 — MailerSend release-gate validation checkpoint

- GitHub Actions **Zenit CI run #835** completed successfully on the latest feature head ac9d50e44c41296d15eb462671b1a8e01ddb7d8c.
- Backend validation passed with clean npm ci, TypeScript lint, automatic-admin provisioning guard, all migrations, unit tests, and integration tests.
- Frontend validation passed with its existing npm install, production build, login regression, and trust-UI regression.
- Email regression coverage now exercises MailerSend SMTP, MailerSend API, and the existing Resend API path.
- PR #31 remains draft/open/unmerged and has not been deployed to Render. Production remains on the existing live deployment in Royal's Workspace.
- No production environment variables, email-provider settings, secrets, database rows, or financial/member/admin records were changed.


# 2026-10-05 — Registration confirmation + WhatsApp PIN recovery checkpoint

- Registration now captures a normalized international WhatsApp number and an explicit preference for important ZENIT account/security updates. The number is persisted through pending registration and wallet handoff into the member profile.
- Registration submission now shows a dedicated confirmation modal with the destination email and a 30-second resend countdown. Resend uses a dedicated server endpoint and does not require the PIN to be retained in browser storage.
- Returning-member login now exposes **FORGOT PIN / ACCESS HELP**. Recovery requires the registered WhatsApp number, a one-time 6-digit code, and creation of a new 4-digit PIN. Recovery challenges are short-lived, attempt-limited, one-time, and recovery revokes existing active sessions before issuing a fresh session.
- PIN recovery attempts are audited as account-security events. Recovery requests and verification are independently rate-limited.
- MailerSend WhatsApp delivery is implemented against its WhatsApp API. Production sending requires an enabled WhatsApp add-on, connected WhatsApp sender, approved template(s), and an API token with the `whatsapp_full` scope. The sender/template identifiers remain environment-configured and are not invented in source.
- A real WhatsApp brand SVG is included at `frontend/public/whatsapp.svg` and used in registration/profile/recovery UI.
- Important provider boundary: MailerSend cannot create the WhatsApp sender or approved templates through the current API. Those are operator-managed in the MailerSend dashboard.
- Current Render production has not been switched to MailerSend/WhatsApp because no fresh rotated credential, connected sender identifier, or approved template IDs have been configured. No production database records were changed.
- A test-file mistake briefly caused two automatic main-branch Render deploys; the file was immediately removed and the reverted main commit is the intended pre-feature source state. The feature itself remains on draft PR #31 only.


# 2026-10-05 — Final UX/auth hardening checkpoint

- Registration no longer persists a draft copy of the PIN in browser storage; resend uses the server-side pending registration and email address only.
- Legacy members without a registered WhatsApp number are prompted to complete recovery/update setup from the profile flow.
- Successful PIN recovery now refreshes the wallet bridge's in-memory auth token from local storage so subsequent wallet operations use the new session.
- MailerSend WhatsApp sender configuration documentation now accepts either the connected phone-number identifier or MailerSend sender ID, matching the provider API.
- No production database, Render environment, or provider credential changes were made.


# 2026-10-06 — Optional WhatsApp registration security checkpoint

- Registration WhatsApp is now explicitly optional: users may complete registration without a WhatsApp number.
- If a user leaves WhatsApp blank, the registration flow presents a security reminder explaining that WhatsApp provides the PIN-recovery route, offers Add WhatsApp or Continue without WhatsApp, and allows the number to be added later from Profile.
- Backend registration now accepts a null WhatsApp number and only checks WhatsApp uniqueness when a number is supplied.
- PIN recovery remains strictly account-bound: recovery requires the WhatsApp number already stored on the target member account; an arbitrary/unrecognized number cannot be used to reset another user's PIN.
- Added frontend trust-test coverage for the optional label and reminder language.
- No production deployment or production database mutation was performed in this checkpoint.


# 2026-10-08 — Remove email verification gate / production-first checkpoint

- Registration no longer requires email verification. The email field remains mandatory and is stored as part of the member identity.
- New registration now creates a short-lived server-side pending-registration record and returns a one-time wallet handoff token directly. The wallet signature remains the authentication boundary; no email link is required.
- The existing WhatsApp registration field remains optional. The security reminder remains in the registration flow, and the backend only accepts a WhatsApp PIN recovery request when the submitted number matches an existing account's stored WhatsApp number.
- MailerSend/Resend transactional email adapter code is retained for future account messaging, but email-provider configuration is no longer a production startup or registration release gate.
- Retired the registration email-resend and email-verification HTTP routes and removed their frontend callers/UI.
- The existing MailerSend WhatsApp PIN recovery implementation remains in the branch and is ready to use once the operator configures a connected sender, approved template, and fresh API credential. No credentials are committed or deployed.
- No production database mutation occurred in this source-control checkpoint. The production database still needs the additive WhatsApp/PIN recovery migration after the release code is ready.
- Release intent: merge this production-first authentication change, deploy through Royal Workspace, apply the additive WhatsApp identity/PIN recovery migration, and verify the live service before declaring the feature live.


# 2026-10-08 — Registration Create Account / WhatsApp UX incident checkpoint

- Production feedback identified that the Create Account action appeared unresponsive when a WhatsApp number was entered.
- Root cause was confirmed in the merged production frontend: requestRegistration() called internationalWhatsAppValid(), but that helper was not defined anywhere in the frontend source. The resulting ReferenceError aborted the registration path before the wallet handoff step.
- Replaced the fragile direct button binding with document-level action delegation using a type="button" registration action. The submit path is now available even if the registration panel is dynamically replaced.
- Registration submission remains mandatory-email / optional-WhatsApp. The availability check is still server-backed and no PIN is stored in browser storage.
- Added a country-code picker with flags, Pakistan (+92) first/default, and a broad country/territory list. The registration input now uses a Pakistan-local-number placeholder rather than the previous Gambian-format placeholder.
- Added shared E.164 composition/validation and reused it for registration, Profile, and WhatsApp PIN recovery.
- Replaced the low-contrast transparent WhatsApp asset with a visible green circular WhatsApp mark and white glyph.
- Frontend regression tests now assert the registration action wiring, WhatsApp validation helper, Pakistan-first selector, country flags, and removal of the Gambian placeholder.
- No financial/member/admin records were modified by this source change.


# 2026-10-08 — Create Account reliability hardening follow-up

- After the initial production Create Account fix, the remaining registration reliability risk was found in the client-side availability preflight. The UI treated the asynchronous username/email/display-name availability indicators as a hard prerequisite even though the backend is authoritative for uniqueness.
- Create Account now performs local format validation and submits directly to `/api/auth/register/request`. Availability checks remain advisory for user feedback and no longer make the primary action appear dead when that background request is delayed or unavailable.
- The registration action remains delegated through the document click handler and the button is explicitly `type="button"`.
- This is a source-only reliability correction; no member, financial, ledger, withdrawal, or admin records were changed.

## 2026-11-28 — Splash routing deployment gate

- Merged PR #49 at `686d38eb9e4051b0f3b843e2fb13769ac8aa4046` adds a readiness wait for the returning-member login controller and a visible startup fallback, preventing a blank screen if the controller does not initialise.
- The first post-merge Render check confirmed the production service still serves `9cb8a0be828ae89cf63bb939641148d0e94e9f4e`. Render service rootDir is `backend`; PR #49 changed only `frontend/index.html` and its regression test, so the service's root-directory auto-deploy filter did not start a build.
- Updated `backend/scripts/build.mjs` deployment contract to require the new returning-login readiness guard, app-ready signal, fallback, and direct controller invocation. This backend-root change is intended to trigger Render's normal auto-deploy and ensures the build rejects stale frontend routing.
- Do not ask operator to test until Render deploy SHA equals the latest main SHA and the production health endpoint is confirmed. Then perform real-device QR wallet + ownership signature + PIN challenge + backend PIN verification + dashboard acceptance. Never bypass PIN or alter production member/financial records during QA.


## 2026-11-28 — Returning-login build deployed and static QA

- Commit `47c571fe479caa290d4d3fd0e32a4bed293646d2` updated the backend production build contract to enforce the splash/returning-login readiness guard and visible fallback. Render deployment `dep-dc5giu8473hc73angrpg` completed successfully and is LIVE on this exact SHA.
- GitHub Actions run `46168463147` completed successfully: frontend and backend jobs both passed. Frontend login/trust UI tests, backend lint/build/tests, integration tests, and database migration job all passed.
- Render build logs show the frontend bundle completed and the backend started successfully (`Zenit API listening on 0.0.0.0:10000`); Render emitted the live event. No application error appeared in the captured startup logs.
- Source QA confirms returning login renders a 4-digit PIN input, PIN verification button, Forgot PIN access-help action, restart-wallet-verification action, and cancellable modal. PIN recovery frontend calls `/api/auth/pin/reset/request` and `/api/auth/pin/reset/verify`; matching backend routes and rate limits exist. Wallet ownership still requires a signed nonce, then a backend PIN challenge; `/api/auth/pin/verify` rejects an incorrect PIN with 401 and does not grant a session.
- Production `/health` could not be externally fetched from this execution environment because outbound DNS resolution failed. Render service configuration still has an empty `healthCheckPath`, although backend `/health` route exists. Do not claim an external health response was verified; configure Render health path `/health` in the dashboard/API when supported, without changing unrelated settings.
- Real-device QR scan, wallet signature approval, PIN entry, and dashboard arrival remain operator acceptance tests. No production member, wallet, financial, ledger, withdrawal, or admin records were changed during this verification.
- Build output also reports existing dependency audit findings (3 moderate, 3 high, 3 critical) and large frontend chunk warnings. Track these separately; do not run an unreviewed breaking `npm audit fix` during auth stabilization.


## 2026-11-28 18:14 UTC — Latest startup recovery + PWA release confirmed

- Latest `main` SHA is `4f321a09547535d74c4723dbd51a3a16c917f74b`. Render deployment `dep-dc5gnhqrlj7c73eg7erg` is `live` on its production bundle commit `d02426bfd39aa9ae4ced533c6921533216105dc9` (the backend-root build-trigger commit; it includes the latest main frontend, manifest, and build-contract changes).
- GitHub Actions run `46169513031` completed successfully on main SHA `4f321a09547535d74c4723dbd51a3a16c917f74b`: frontend build/login/trust UI tests passed; backend lint, production bundle build, admin-provision guard, migration job, unit tests, and integration tests all passed.
- Latest Render logs confirm `Zenit API listening on 0.0.0.0:10000` and `Your service is live` at 17:17:21 UTC. Render's deployment-ended event reports success.
- Splash failure recovery is now self-contained and catches async startup-router errors, hides the splash, restores the welcome/onboarding view, and keeps registration/dashboard hidden unless their respective flows are explicitly activated. This is a safe visible fallback, not proof that every root cause of the user's blank screen has been eliminated; the actual browser runtime path still requires a user-side visual check.
- Branded browser favicon and Apple touch icon now reference `/zenit-logo.png`; the PWA manifest uses `Zenith Protocol` / `Zenith`, standalone display, and the same raster PNG. Build script asserts the PNG and manifest exist and contain the expected brand configuration. The binary PNG could not be directly inspected through the text-only GitHub file fetch, so visual correctness of the exact red 3D artwork remains to be confirmed in the browser/install preview.
- The live service has no startup errors in captured logs. External HTTP checks for `/` and `/health` could not be completed from this environment (the web fetch endpoint rejected the host); Render `healthCheckPath` is still empty. Keep `/health` configuration as an open operational item.
- User's screenshot still showed a blank screen before this release. Do not call the issue resolved until a hard-refreshed live browser visibly renders the welcome screen after splash. After that, user can proceed with QR wallet/signature/PIN-to-dashboard acceptance. No production account or financial data was changed.


## 2026-11-28 21:35 UTC — Independent splash recovery correction

- Re-inspection of the live `b7144e6` release found a shared-failure dependency: the splash bootstrap hid the splash, then read `localStorage`, and only afterwards dispatched `zenit:splash-ready`. If storage access threw, the router never received its event. The watchdog also armed its timeout only after that same event, so it could remain dormant.
- Corrected the order: the splash now dispatches route readiness immediately after marking itself complete and does not perform an unnecessary storage read.
- The independent watchdog now arms a 20-second failsafe immediately when its own script executes, then resets to 15 seconds after splash readiness. A `pageshow` safety arm covers restored browser pages. Existing route-visible/modal guards remain intact.
- Added regression assertions and production build-contract checks for the independent timer and storage-independent splash signal.
- This is a code-level root-cause correction, not yet proof of visual recovery. Production deployment, live HTTP checks, and a real browser render must still be verified before the user is asked to test wallet login.


## 2026-11-28 21:39 UTC — Progressive welcome-screen rendering

- Added a second, stronger safeguard for the blank-after-splash report: the onboarding/welcome screen is now rendered in the initial HTML beneath the splash instead of being hidden until JavaScript routing succeeds. The splash remains the top layer during normal startup; once it finishes, a usable welcome screen is already present even if later scripts or route handlers fail.
- Updated watchdog handling so an already-rendered welcome screen causes the splash to be dismissed, not incorrectly treated as a reason to leave the splash visible.
- Added regression and production-build assertions for progressive rendering. Returning-member login remains an overlay on top of the welcome page and still requires wallet signature followed by backend PIN verification.
- This change is intended to eliminate a blank page caused by failed client-side routing. It still requires a successful Render release and an actual browser render check; automated CI/build success alone is insufficient.


## 2026-11-28 21:47 UTC — Production release verification

- Confirmed Render deployment `dep-dc5kjagfa9lc73bdvd4g` is `live` on commit `d6341c5414156666b7a860764d5777809ce59d10`. Render service is active, branch `main`, root directory `backend`, automatic deploy enabled.
- Render build logs confirm the frontend bundle was built and uploaded to `backend/frontend-dist`; backend app logs confirm `Zenit API listening on 0.0.0.0:10000` and Render emitted `Your service is live`. No application error/exception/crash lines appeared in the inspected startup log window.
- GitHub Actions run `46192668902` for main commit `1f10f44797d465e66b79d5f33b8a3623bd7b97af` completed successfully. Frontend build, login wiring tests, trust UI tests, backend lint, admin-provision check, and complete production build passed. The current main commit after the deployed code only changes `frontend/tests/login-wiring.test.mjs`; the deployed production app source is included in `d6341c5`.
- Verified source configuration for browser/PWA branding: document favicon and Apple touch icon both reference `/zenit-logo.png`; manifest declares Zenith Protocol as the app name, standalone display, and the same PNG as its maskable app icon. The asset exists at `frontend/public/zenit-logo.png` (raster PNG, not SVG).
- Returning-member login source and regression tests assert registered-wallet verification, PIN challenge UI, PIN verify/setup endpoints, forgot-PIN recovery flow, and that dashboard access is only released after PIN acceptance. This is source/test verification, not a real-device wallet transaction acceptance test.
- Limitation: external HTTP/browser access from this engineering session failed at DNS resolution, and the web fetch endpoint could not access the Render hostname. Therefore the public page's actual rendered pixels, browser console, `/health` response, and downloaded icon response were not independently inspected here. Render has no configured health-check path (`healthCheckPath` is blank), so do not describe the HTTP health endpoint as verified.
- User may now perform the real browser smoke test against the live release. Use a hard refresh or private window to avoid stale cached assets/service-worker content. Verify the welcome screen appears after splash, then returning wallet → ownership signature → PIN → dashboard. Do not share PINs. If blank persists, capture browser console errors and the Network tab's failed document/script requests; do not reset user accounts or production data.


## 2026-12-03 16:25 UTC — Returning-wallet QR handoff hardening

- User reproduced a returning-member login failure on desktop after selecting MetaMask, scanning the WalletConnect QR code, and approving the connection on the phone. The app returned to the returning-member form with a generic incomplete-connection status; a subsequent click remained on “CONTINUING…”.
- Source audit found that `openWallet()` awaited the AppKit modal lifecycle promise before beginning its wallet-state polling. This could leave the login handler waiting on modal lifecycle behaviour instead of observing the phone-approved connection. The AppKit account subscription also made a one-shot Wagmi sync attempt even though AppKit can publish the connected address before Wagmi hydrates the signing connector.
- Updated `frontend/src/wallet-bridge.ts`: invoke AppKit open synchronously from the click but do not await its modal lifecycle promise; poll the account/authentication handoff independently for up to 30 seconds; reconcile AppKit's connected address with Wagmi until the matching signing connector is ready (bounded 20-second wait); provide a specific diagnostic when AppKit sees the connection but the browser signing provider does not become ready.
- Security invariant preserved: no dashboard session is issued from wallet connection alone. Existing-member login still requires the backend nonce/signature verification and the separate backend PIN challenge/verification. No account, PIN, wallet record, or financial data was reset or modified by this work.
- Added frontend regression assertions for the non-blocking AppKit open, AppKit-to-Wagmi reconciliation, connector readiness, and bounded handoff wait. Updated `backend/scripts/build.mjs` so production builds fail if these wallet-handoff safeguards regress.
- GitHub Actions for commit `0c806ed066988093bd9d3a5224ce6f6ad8000eb6` completed with frontend and backend jobs successful; frontend build, login wiring tests, trust UI tests, backend lint, production bundle build, and backend test suite passed.
- Render deployment `dep-dc8peobtqb8s73cd5ptg` is live on commit `0c806ed066988093bd9d3a5224ce6f6ad8000eb6`. Render build logs confirm the frontend bundle was built and uploaded; new instance logs confirm `Zenit API listening on 0.0.0.0:10000`.
- Acceptance limitation: this release has not yet been exercised with the user's physical MetaMask/WalletConnect QR approval or the user's PIN. External browser fetch from this environment still cannot load the public Render hostname, and Render request logs returned no request entries for the user's earlier attempt. Therefore this is a source/build/CI/deployment-verified correction, not a claim that the end-to-end phone-to-dashboard journey has passed. User must perform the real-device acceptance test after hard refresh; capture browser Console and Network evidence if it still fails.


## 2026-12-03 16:25 UTC — Returning-wallet QR handoff hardening

- User reproduced a returning-member login failure on desktop after selecting MetaMask, scanning the WalletConnect QR code, and approving the connection on the phone. The app returned to the returning-member form with a generic incomplete-connection status; a subsequent click remained on “CONTINUING…”.
- Source audit found that openWallet() awaited the AppKit modal lifecycle promise before beginning its wallet-state polling. This could leave the login handler waiting on modal lifecycle behaviour instead of observing the phone-approved connection. The AppKit account subscription also made a one-shot Wagmi sync attempt even though AppKit can publish the connected address before Wagmi hydrates the signing connector.
- Updated frontend/src/wallet-bridge.ts: invoke AppKit open synchronously from the click but do not await its modal lifecycle promise; poll the account/authentication handoff independently for up to 30 seconds; reconcile AppKit's connected address with Wagmi until the matching signing connector is ready (bounded 20-second wait); provide a specific diagnostic when AppKit sees the connection but the browser signing provider does not become ready.
- Security invariant preserved: no dashboard session is issued from wallet connection alone. Existing-member login still requires the backend nonce/signature verification and the separate backend PIN challenge/verification. No account, PIN, wallet record, or financial data was reset or modified by this work.
- Added frontend regression assertions for the non-blocking AppKit open, AppKit-to-Wagmi reconciliation, connector readiness, and bounded handoff wait. Updated backend/scripts/build.mjs so production builds fail if these wallet-handoff safeguards regress.
- GitHub Actions for commit 0c806ed066988093bd9d3a5224ce6f6ad8000eb6 completed with frontend and backend jobs successful; frontend build, login wiring tests, trust UI tests, backend lint, production bundle build, and backend test suite passed.
- Render deployment dep-dc8peobtqb8s73cd5ptg is live on commit 0c806ed066988093bd9d3a5224ce6f6ad8000eb6. Render build logs confirm the frontend bundle was built and uploaded; new instance logs confirm Zenit API listening on 0.0.0.0:10000.
- Acceptance limitation: this release has not yet been exercised with the user's physical MetaMask/WalletConnect QR approval or the user's PIN. External browser fetch from this environment still cannot load the public Render hostname, and Render request logs returned no request entries for the user's earlier attempt. Therefore this is a source/build/CI/deployment-verified correction, not a claim that the end-to-end phone-to-dashboard journey has passed. User must perform the real-device acceptance test after hard refresh; capture browser Console and Network evidence if it still fails.


## 2026-12-03 18:34 UTC — Render failed-build investigation and recovery

- User received Render build-failure email after the passive-wallet-detection release work. Render events/logs show two failed builds: commits be56d3fcaaba0c0f804aac45fa538cf7a5166628 and 4c3d04e415dd6d32394859a8e210ff920a4485ee.
- Exact compiler failure in both attempts: TypeScript TS2304, Cannot find name 'setupWatchers', in frontend/src/wallet-bridge.ts at lines 710 and 819. The refactor removed the legacy watcher implementation but stale call sites remained, so frontend TypeScript compilation exited non-zero. This was not a Render outage or a backend/Supabase failure.
- Corrective commit 193ea38b7f0bb8f0a852b74a9f65dee9a3872f49 removed the stale call in the package purchase path and the stale init().then(setupWatchers) startup hook. The follow-up release commit a40b27ecc62efbea85c9aadfdd4cac97be764c85 added a production-build guard rejecting any remaining setupWatchers() call.
- Verified latest GitHub Actions run 47174471882 completed successfully for a40b27e; both frontend and backend jobs passed. Frontend login-wiring assertions include passive detection being read-only, no signature from the passive probe, finite 14-second UI probe timeout, and wallet/PIN/dashboard handoff checks.
- Verified Render's failed build events were followed by successful build and deployment: deployment dep-dc8raa0u01pc73e6lsa0, commit a40b27ecc62efbea85c9aadfdd4cac97be764c85, status live. Build completed at 18:30:59 UTC; deployment ended successfully at 18:31:52 UTC. New instance started and logged Zenit API listening on 0.0.0.0:10000; Render logged Your service is live.
- Current main branch points to a40b27e. Source no longer contains setupWatchers. The live release includes read-only passive wallet detection: it observes AppKit/Wagmi connection state but does not request a signature or create a PIN challenge until the user explicitly starts login.
- Remaining acceptance limitation: no actual browser/MetaMask QR/signature/PIN journey was performed by this engineering session. Public page HTTP rendering remains unavailable to the session's browser fetch. Do not claim end-to-end login passed until user confirms real-device acceptance.


## 2026-12-03 18:49 UTC — Returning-wallet login recovery release

- User reported that after connecting MetaMask through WalletConnect QR and approving on the phone, the desktop returned to the returning-member login form instead of presenting PIN. On a subsequent attempt the button remained on a continuing/checking state indefinitely.
- Source review found two reliability gaps: wallet signing/backend/profile handoff operations had no common finite deadline, and the returning-login button's finally/recovery logic depended on the login backdrop remaining open. The wallet selector hides that backdrop during handoff, so the guard could leave the button disabled after an incomplete attempt.
- Changes on main in commit 5ca40832bfe1ede0639c9fdc74ce1adda3753df2: added a reusable finite-timeout wrapper around the nonce request, wallet signature, backend verification, wallet binding, profile load, and overall syncCurrentAccount() handoff; added actionable timeout errors; made the returning-login button recover even if its modal was hidden; and added regression assertions plus production build-contract validation.
- CI run 47177575371 for 5ca40832 completed successfully: backend and frontend jobs passed.
- Earlier intermediate commits bc8021b, d0abd9c, and 700ceaa had failed Render builds due to build-contract source-variable issues. Those were corrected in 5ca40832; do not treat those failed deployments as current.
- Render deployment dep-dc8ri0cipgvc739mfp40 for 5ca40832 is confirmed live. Build event succeeded at 18:47:27 UTC; new app instance logged Zenit API listening on 0.0.0.0:10000 at 18:48:02 UTC; Render logged Your service is live at 18:48:04 UTC. Frontend bundle build log confirms Frontend bundled into backend/frontend-dist.
- This release makes failed/hung operations time out and allows retry; it does not prove the QR/signature/PIN journey succeeds with a real phone wallet. Wallet signature and PIN remain required; wallet connection alone never grants dashboard access.
- Public HTTP/browser rendering could not be independently checked: opening https://zenith-protocol-qvfe.onrender.com/ through the available web fetch returned inaccessible/Internal Error. Render healthCheckPath remains blank; no /health response is claimed. Next acceptance gate: user hard-refreshes and performs one MetaMask QR connection, approves the ZENIT ownership signature, confirms the PIN UI appears, and enters PIN. If it times out, capture exact on-screen timeout and browser Console/Network evidence; never share PIN or seed phrase.


## 2026-12-03 20:13 UTC — Duplicate PIN challenge modal recovery deployed

- The latest reported failure was a blank screen after the QR wallet selector returned and the connected wallet tile appeared. Source inspection found that the same server-issued PIN challenge could be redispatched while the existing PIN input remained mounted but its modal backdrop had been closed. The duplicate-challenge guard returned without reopening the modal.
- Commit `ab69347` contains the frontend recovery change and login-wiring regression assertion; production build-contract commit `2f91138fb347e836c3b962974bac17048d11e486` requires the duplicate-challenge guard to reopen the modal and hide onboarding/registration screens.
- GitHub Actions run `47191687454` completed successfully: backend and frontend jobs both passed. Backend lint, admin-provision guard, complete production build, migrations, unit tests and integration tests passed; frontend build, login regression and trust UI tests passed.
- Render Royal Workspace deployment `dep-dc8slsks728c73fgigeg` reached `live` on exact main SHA `2f91138fb347e836c3b962974bac17048d11e486` at 2026-12-03 20:04:59 UTC. Build and deploy events both succeeded. Runtime log confirms `Zenit API listening on 0.0.0.0:10000` and Render emitted `Your service is live`.
- At the moment of release verification, GitHub `main` matched the deployed application SHA `2f91138...`. Two subsequent documentation-only commits updated `ENGINEERING_PROGRESS.md` and `DEPLOYMENT_STATE.md`; they do not change the deployed application bundle and are outside Render's `backend` root build inputs.
- **Still outstanding:** real browser/device acceptance of desktop QR wallet connection → wallet ownership signature → PIN challenge visible after QR return → user privately enters valid PIN → dashboard data loads. CI, static source checks and Render startup do not prove the actual browser/modal rendering or wallet relay. If the blank screen persists, capture browser Console errors and failed Network requests with secrets, PINs, seed phrases and tokens redacted. Never request or share the user's PIN or recovery code.
- No production member, wallet, PIN, session, challenge, financial, ledger, package or administrator records were changed. No Render secrets or unrelated service settings were changed. Public HTTP/browser rendering and `/health` were not independently verified in this session.


## 2026-12-03 20:30 UTC — Returning-member route and wallet identity UI deployed

- User reported the returning-wallet flow still rendered a blank screen after wallet connection and requested that registered members no longer see first-time onboarding. The returning route was hardened across both the main startup router and the independent startup watchdog: when `zenitAuthMode=existing` or a pending PIN challenge is present, startup hides onboarding/registration and restores a returning-login recovery surface instead of revealing first-time onboarding.
- Opening returning login now explicitly hides splash, onboarding, registration and app-shell layers. Cancelling/restarting the returning login preserves the existing-member route rather than navigating back to first-time onboarding.
- Returning login wallet card now reflects provider connection state, shows a shortened EVM address (first 8 characters + ellipsis + last 4), and uses a pulsing green active indicator. The wallet bridge exposes the currently restored connected address so the UI does not depend on a missed earlier provider event.
- The server-issued PIN verification screen also displays the verified wallet identity with the same shortened address and green indicator when a valid address accompanies the PIN challenge. PIN challenge remains gated by the backend-verified wallet ownership signature; wallet connection alone does not authenticate or open the dashboard. A valid PIN is still required before dashboard access.
- Final application SHA `cdcd4edceb84d723ba58eeb636a54cfaf9ff7f54` deployed to Render Royal Workspace service `srv-dajmafdg1s2s73ba8k5g` as deployment `dep-dc8t1astif2c73cg5bt0`. Render build succeeded; deploy-ended event reports succeeded at 2026-12-03 20:30:27 UTC. Runtime instance `srv-dajmafdg1s2s73ba8k5g-h565k` logged `Zenit API listening on 0.0.0.0:10000` at 20:30:24 UTC and Render marked the deployment live.
- GitHub Actions run `47196123514` completed successfully: backend and frontend jobs passed. Frontend build, login-wiring regression tests (including no-onboarding recovery, connected wallet address, PIN-screen identity), and trust UI tests passed. Backend lint, admin-provision guard, full production build, migration, unit tests and integration tests passed.
- **Still requires real-device acceptance:** the user must test desktop QR scan on the phone, approve the ownership signature, confirm the PIN page appears with the matching shortened address/green light, enter the PIN privately, and confirm dashboard hydration. CI and Render startup do not prove the real wallet relay/browser rendering. If blank screen persists, capture browser Console errors and failed Network requests with tokens, PINs, seed phrases and recovery codes redacted.
- No production member/account, wallet binding, PIN, session, challenge, financial, ledger, package or administrator records were changed. No secrets or unrelated Render settings were changed. Public browser rendering and a dedicated health-check URL were not independently verified.


## 2026-12-03 20:30 UTC — Returning-member no-onboarding + wallet identity release

- Production application commit: `cdcd4edceb84d723ba58eeb636a54cfaf9ff7f54`; Render deployment `dep-dc8t1astif2c73cg5bt0` is `live` on Royal Workspace service `srv-dajmafdg1s2s73ba8k5g`. The deployed `frontend/index.html` blob was checked against GitHub `main` and is identical (`ceebf33e8ec88fcf100e59437eee0a18a884574c`).
- GitHub Actions run `47196743493` completed successfully for the current `main` head `5731da93448024dfd94e5b3fd9e748233f75af40`: frontend build, login-wiring tests, trust UI tests, backend lint, admin-provision guard, full production build, migrations, unit and integration tests passed. The head commit after app deployment is documentation-only.
- Returning-member startup/fallbacks hide onboarding and registration. Login presents the returning-member wallet state; a connected wallet is shown as a shortened address with a green active indicator. Wallet bridge exposes the currently connected/restored address to the login UI, and the PIN verification view carries the wallet identity.
- Security invariant unchanged: wallet connection is not authentication. The ownership signature must be verified by the backend before the PIN challenge; only successful server-side PIN verification grants the authenticated dashboard session.
- **Real-device acceptance remains outstanding:** verify desktop QR → phone wallet approval → ownership signature → visible PIN screen with shortened address/green indicator → PIN verification → dashboard. Render startup and CI do not prove browser rendering, QR relay or successful wallet authentication. If still blank, capture browser Console and failed Network requests with secrets/tokens redacted; never share PIN, seed phrase or recovery code.
- No production member/account, wallet binding, PIN, session/challenge, financial, ledger, package or admin records changed. No Render secrets or unrelated settings changed. Browser-level public page rendering was not independently inspected.


## 2026-12-03 — Returning-member blank-screen recovery hardening

- User reported that the page still became blank immediately after the splash screen.
- Root cause found in the independent startup watchdog: when a persisted `zenitPinChallenge` existed, it dispatched `zenit:pin-required` and immediately marked routing as resolved without confirming that the main PIN listener existed or that a PIN form was actually rendered. If the monolithic application controller failed before registering that listener, onboarding and the app shell remained hidden and the user saw a blank screen.
- Fixed `frontend/index.html`: returning-member watchdog now hides first-time onboarding, dispatches the saved server-issued PIN challenge or opens returning login, then verifies that the modal is open and contains either `#loginPin` or `.returning-auth-panel`. If no real login UI appears, it renders an independent, visible secure-login recovery screen with a reload action. It no longer treats event dispatch alone as successful routing.
- Added regression assertions in `frontend/tests/login-wiring.test.mjs` and production build-contract checks in `backend/scripts/build.mjs` so the missing-event-listener/blank-screen path cannot silently regress.
- GitHub Actions CI run `47201254376` completed successfully on `main` SHA `3eb966c07fca8684ef0675d430062907e45c6e27`; frontend build, login wiring tests and trust UI tests passed, and the backend job completed successfully.
- Render Royal Workspace service `srv-dajmafdg1s2s73ba8k5g` deployment `dep-dc8tep0jo6nc73eu5c20` is **live**, application commit `3484415320a5753b2f41a67d217fe7525240cb80`. Render build completed and the service logged `Zenit API listening on 0.0.0.0:10000` followed by `Your service is live`.
- This verifies source tests, production build and deployment health; it does **not** prove the user's real browser has completed splash → wallet → ownership signature → PIN → dashboard. That device acceptance remains open. No user accounts, wallet bindings, PINs, financial rows, ledger entries or admin records were changed.


## 2026-12-03 — Frontend startup fault instrumentation release

- Follow-up to the user's persistent post-splash blank-screen report: added pre-application runtime instrumentation in `frontend/index.html` before the wallet module and main application controller execute.
- Instrumentation captures the first uncaught JavaScript error, failed script/link resource load, unhandled promise rejection, and whether a `zenit:pin-required` event was received/rendered. The returning-login recovery panel now prints a compact diagnostic summary including app-controller readiness, wallet-bridge readiness, stored PIN-challenge presence, PIN event/render status, and the first captured runtime fault. This avoids requiring DevTools just to identify the first failure.
- Added production build contract checks for diagnostic coverage; CI run `47220415435` passed on main SHA `5b6da8a169217d10d0ae11d870dcda0816b0c745`.
- Render Royal Workspace deployment `dep-dc8v198u01pc739uap0g` is live on application commit `75af0974b6e4f296ed478d588b65c1e57d8169ea`. Verified deployed and current-main `frontend/index.html` Git blob SHA match (`9633565721eeb633bc2ea4b136771d4af4545a75`).
- The screenshot received at 22:42 UTC predates this diagnostic deployment (live at 22:45 UTC); it therefore cannot show the new diagnostic details. Public-site fetch from this environment is unavailable due DNS resolution failure, so actual browser rendering remains unverified.
- Next acceptance step: user hard-refreshes the live page and reports the full diagnostic text shown in the recovery card. Use that evidence to locate and fix the first runtime failure. No authentication checks were weakened and no production member, wallet, PIN, ledger, or financial data was changed.


## 2026-12-03 — Post-splash selector crash correction

- User supplied the full returning-login diagnostic showing: app controller NOT READY; wallet bridge NOT READY; PIN challenge PRESENT; PIN event RECEIVED BUT NOT RENDERED; first captured fault `Uncaught TypeError: $(...).forEach is not a function` at `frontend/index.html:1684:20`.
- Root cause confirmed in the main application initialization: `$()` is the single-element selector helper, but the navigation-link binding called `.forEach()` on its result. Changed the collection binding to `$$()` (the multi-element selector helper).
- Added a frontend login-wiring regression assertion and a production build contract to reject this exact misuse. Scanned the current frontend HTML for other `$().forEach()` calls; the matching collection bindings use `$$()`.
- PR #50 merged into `main`; fix commit `694c786c66293294b87f1e9abfa0f043d354c510`. Follow-up build-contract wording commit `fdeebe728c87bd2d8ee37bbb7c82ee6cbe9e5eff` is current `main`.
- GitHub Actions runs `47228014708` (fix commit) and `47228111447` (follow-up commit) both completed successfully; frontend and backend jobs passed.
- Render Royal Workspace service `srv-dajmafdg1s2s73ba8k5g` deployment `dep-dc8vnjb5qnhc73afura0` is **live**, commit `fdeebe728c87bd2d8ee37bbb7c82ee6cbe9e5eff`. The earlier fix-only deployment was superseded by this live deployment.
- Source correction, CI, and Render deployment are verified. Browser rendering and real-device wallet ownership signature → PIN → dashboard acceptance remain unverified; public-site page inspection is unavailable from this environment. User must hard-refresh the live site and report whether the returning-login/PIN screen now appears. If a new diagnostic fault appears, capture it before further changes.
- No wallet authentication, ownership signature, PIN, session, account, ledger, financial, or admin provisioning logic/data was changed.


## 2026-12-04 — Royal FinTech links, matrix expansion and standalone admin portal (PR #58)

- Confirmed the existing Royal FinTech public website is a separate Render static-site service in Royal Workspace: `srv-dc87cfuc6qcc73960250`, URL `https://royalfintechwebsite.onrender.com/`. Added clickable links to the registration footer, returning-member PIN/login branding, Help contact card and authenticated workspace footer.
- Removed the Admin Control Center item from the member workspace navigation. The backend's existing `/api/admin-portal` endpoints remain protected by staff login/session middleware; wallet/member authentication does not authorize staff access.
- Expanded the member matrix visual area to full workspace width, with package distribution, level payout and selected-node detail cards below the diagram. Existing program selector currently exposes 2×4 and 2×6; verify backend catalog before introducing any additional matrix program.
- Added a standalone `admin-portal/index.html` application for the existing protected staff endpoints: overview/charts, member directory, purchases, revenue, withdrawals, matrix records, audit history and staff credential changes. Token is held in sessionStorage, rendered backend values are escaped, and no database/service-role credentials are shipped to the browser.
- Backend CORS now accepts one explicit `ADMIN_PORTAL_ORIGIN` in addition to existing `CORS_ORIGINS`, avoiding a wildcard origin. After merge, create a separate Render static site publishing `admin-portal/`, then set this variable on API service `srv-dajmafdg1s2s73ba8k5g` to the exact generated site origin.
- PR #58 branch `feat/royalfintech-links-matrix-expansion-admin-separation`; latest commit at documentation update: `7b5a1e8c85c5e89dc0b968142a16e01ad179b8cc`. The first frontend CI attempt exposed an overly strict test assertion (the HTML correctly defines an `esc` arrow function); assertion corrected. Latest frontend/backend checks are still running. Do not merge or deploy until both pass.
- No new Render admin service has been created yet. No admin credentials, production member data, wallet bindings, PINs, package economics, payments, ledger entries or financial records were changed.


### Matrix diagram renderer discovery and correction (PR #58 follow-up)

- A source-level check found `renderPage()` invoked `renderNodePanel()` and `drawMatrix()`, but neither function existed in the current `frontend/index.html`. The Matrix SVG element was therefore an empty shell; CSS expansion alone could not produce the requested diagram.
- Added `drawMatrix()` to render the virtual YOU root, all backend-returned positions, level labels, parent-child SVG paths, node status styling, zoom, filters, accessible node selection and position details. No synthetic member data is introduced.
- Matrix node rendering uses the authenticated `/api/dashboard/matrix/:programCode` response. Parent edges resolve `matrix_memberships.parent_node_id` against the returned `matrix_nodes.id`; binary position hierarchy is the fallback for unassigned slots. Sponsor/referrer is explicitly distinguished from actual matrix parent in the detail panel.
- Added regression checks requiring both renderer functions, virtual YOU root, and parent-node ID resolution. Existing 2×4 and 2×6 capacities/levels remain backend-sourced. The historical reference text confirms 2×4 has 30 positions/4 levels and 2×6 has 126 positions/6 levels; no third active program was found in the current frontend loader.
- CI is running against the updated PR head; do not merge until frontend and backend jobs pass.


## 2026-12-04 — PR #58 deployed: Royal FinTech links, matrix renderer and separate staff portal

- PR #58 merged to `main`; merge SHA `1f62af401783489cd027e8444daaff8f2189239b`. Frontend and backend CI passed, including production build, lint, admin provisioning guard, migrations, unit tests, integration tests, login regression tests and trust UI tests.
- Royal FinTech brand references in member registration, returning login/PIN, Help and authenticated workspace footer now link to `https://royalfintechwebsite.onrender.com/` in a new tab with safe rel attributes.
- Member workspace navigation no longer exposes the Admin Control Center item. Admin remains a distinct staff-only email/password session through `/api/admin-portal/*`.
- The Matrix page now has a real backend-driven SVG renderer (the previous source called missing `drawMatrix()` and `renderNodePanel()` functions). It renders the virtual YOU root, returned matrix nodes, level bands, parent-child edges using actual parent_node_id when present, state styling, filters, zoom and selectable position details. Matrix layout expands to the full content width with detail/distribution cards below. Sponsor/referrer is labelled separately from matrix parent. The existing backend loader exposes 2×4 and 2×6; no third active program was added or invented.
- Dedicated Render static site created in Royal Workspace: `zenit-protocol-admin`, service `srv-dc9faed9fdbs73849omg`, URL `https://zenit-protocol-admin.onrender.com`, branch `main`, publish path `admin-portal`. Initial deploy `dep-dc9fael9fdbs73849pi0` is live.
- Set API service environment variable `ADMIN_PORTAL_ORIGIN=https://zenit-protocol-admin.onrender.com`. API redeploy `dep-dc9fajbrjlhs7382gu90` is live after successful build/deploy event. The main API service is `srv-dajmafdg1s2s73ba8k5g` in Royal Workspace.
- Admin portal provides overview KPIs, daily confirmed volume and package mix charts, members, purchases, revenue, withdrawals, matrix, audit and credential-change views. It uses the protected admin API; no database/service-role credentials are embedded in the static client. Withdrawal status changes use existing backend validation; completion still requires an exact on-chain USDT transfer and configured treasury sender.
- No admin user or credential was provisioned. The staff login screen is deployed, but an authorized admin account must exist before successful sign-in; first-admin provisioning remains operator-controlled.
- Render project listing shows only existing project `My project` with the API environment. The newly created static site currently has no project/environment association. The available Render integration exposes project listing but no project create/attach operation; do not claim the site is grouped under the existing project.
- Verification boundary: Render reports both services live and CI green. Public browser fetches from this environment failed DNS resolution, and Render request-log retrieval was unavailable; therefore actual browser rendering, CORS preflight, staff login and admin data loading still require a live browser acceptance check. No production financial, member, wallet, PIN, ledger or admin-user records were modified.


## PR #61 — Accessible matrix guidance release (2026-12-04)
- PR #61 (`fix/matrix-guidance-accessibility`) was squash-merged to `main` as `456fda4082f4db23616e2e4cb5e58014c4235e2b` (`fix(frontend): preserve accessible matrix guidance text`).
- Main-branch GitHub Actions run `47405722670` completed successfully; frontend and backend jobs both passed.
- The change removes CSS-generated replacement copy that hid real matrix guidance text (`font-size: 0` plus `:after` content). Guidance remains real, selectable DOM text for assistive technology, translation, copy/paste and responsive styling; regression coverage asserts the real text and absence of the hiding hack.
- Render service `srv-dajmafdg1s2s73ba8k5g` deployed this exact SHA in deployment `dep-dc9h2i2fngtc73f6taa0`. Render events show build and deploy succeeded at 2026-12-04 19:17:31 UTC; startup log confirms `Zenit API listening on 0.0.0.0:10000` and Render marked the service live. Deployment used the existing build cache (`clearCache:false`).
- Render automatic deployment did not create an event for this main push; a controlled deployment was triggered only after confirming CI success and no automatic deployment had started. Root cause of missed GitHub-to-Render event delivery remains unknown; do not infer a webhook cause.
- Verification boundary: Render build/deploy/startup are verified, but public `/` and `/health` URLs could not be fetched from this session (web fetch returned inaccessible URL). No live browser visual check, API health response, CORS check or real-device flow is claimed. Service `healthCheckPath` remains blank despite `render.yaml` declaring `/health`; configuration drift is open and was not changed.
- Build still emits the existing Vite large-chunk warning (including chunks above 500 kB). Treat bundle splitting/performance work as a separate, measured follow-up; do not silence the warning by merely raising the limit.
- No production member, financial, wallet, PIN, session, ledger, staff or admin records were changed.


## 2026-12-04 — PR #63 and PR #64: API base normalization and returning-login cancellation

- PR #63 (fix/frontend-api-base-normalization) was merged to main as commit 2191bce1ab15bb60dc4e283d82145059f0ed6579. Both frontend and backend PR checks passed. It normalizes the configured API base URL so callers that append /api/... do not accidentally form /api/api/...; wallet public-configuration lookup also uses the normalized API origin.
- PR #64 (fix/returning-login-cancel-route) was merged to main as commit 85ef0d3d33f7f91e6c1ab80696725746508e20ed. Both frontend and backend PR checks passed before merge. It replaces the returning-login Cancel reload loop with an explicit accessible “Sign-in paused” state and a retry control. A pending server-issued PIN challenge still prevents cancellation from bypassing required verification. The cancellation does not disconnect the wallet or clear a server-authenticated session.
- Post-merge GitHub Actions run 47422793302 was still running at the time of this note: frontend job passed; backend job was building the complete production backend/frontend bundle after lint and the admin-provisioning guard check had passed. Recheck the final backend result before deployment.
- Render backend service srv-dajmafdg1s2s73ba8k5g in Royal Workspace remains configured for main, auto-deploy enabled, Free plan, root directory backend. The latest observed live deploy is still commit 456fda4082f4db23616e2e4cb5e58014c4235e2b (PR #61), deployment dep-dc9h2i2fngtc73f6taa0. Render event history contained no build/deploy event for PR #63 or #64 commits as of 2026-12-04 20:55 UTC. Do not claim either change is live. Investigate the recurring missing auto-deploy event; only use a controlled manual deployment after post-merge CI is fully green and confirming no auto deploy is underway.
- Static frontend structural QA on current main: 121 button elements, 42 literal data-action values, no button lacking an explicit type inside a form, no image lacking an alt attribute, and no iframe lacking a title. Two dynamically rendered read-only referral fields have explicit accessible labels. This is source-level inspection only, not a browser interaction test.
- Still not verified: public / or /health HTTP response from this session, browser visual/interaction test, CORS preflight, desktop QR wallet signature, mobile wallet handoff, PIN verification on a real device, or push delivery to a physical phone.
- Existing follow-ups remain: Render healthCheckPath blank despite render.yaml specifying /health; Vite emits large chunks above 500 kB; admin account count remains zero until first-admin provisioning is completed safely; sender-domain/email provider setup needs a domain and credentials the operator controls.
- No production member, financial, wallet, PIN, session, ledger, staff or admin records were changed.


## 2026-12-04 — PR #66 responsive layout and PR #68 branded referral sharing

- PR #66 (site-wide responsive text/card layout safeguards) merged to main as `6f8436384be1e50d0c895cd28692ff997c795ff2`. Frontend and backend PR checks passed. Render deployment `dep-dc9ilmutlv9c73c1c38g` built and deployed that exact SHA successfully; Render marked it live at 2026-12-04 21:06:28 UTC. The fix addresses Matrix breakdown cards forced into narrow columns and adds shared CSS safeguards for grid/flex shrink, long-value wrapping, image/control sizing, table-local overflow, and responsive split/form/grid reflow. Matrix tree remains independently scrollable when wider than viewport.
- PR #68 (official branded referral share previews) merged to main as `49659ac666e4d1555490e95d02c6eb689c5a7e12`. Frontend and backend CI checks both passed. Render deployment `dep-dc9j8v7b9u1s739n9dp0` built and started successfully; Render marked that exact SHA live at 2026-12-04 21:47:50 UTC. The API now serves `/r/:code` server-rendered HTML with Open Graph/Twitter metadata, the existing official `frontend/public/zenit-logo.png`, ZENIT Protocol description, invitation code, and a continue link to the existing app with `?ref=CODE`. Member referral share URLs now use `/r/CODE`; share text is branded. The referral helper rejects malformed codes and uses configured application origin.
- No referral ownership, placement, reward/payout, ledger, wallet, PIN, authentication, or member records were changed. The landing page carries the existing referral code into the registration URL; end-to-end attribution still needs a browser/device acceptance test using a real referral code.
- Render build emitted the known Vite chunk-size warning (chunks include approximately 693 kB, 728 kB and 1.16 MB uncompressed); do not silence it by increasing the warning threshold. Review measured code-splitting separately.
- Verification boundary: CI and Render build/startup/live state are verified for both releases. This session's web fetch could not access the public Render URLs, so it did not verify the actual browser-rendered responsive layout, social-platform preview cache/unfurl, CTA click, referral attribution through registration, or mobile rendering. Do not claim those visual/device acceptance gates complete. The user should test the Matrix page at desktop and phone widths and share a real referral link in WhatsApp or another platform after preview caches refresh.
- Existing open gates remain: real desktop QR wallet → signature → PIN → dashboard and mobile wallet handoff; physical phone push notification delivery; Render healthCheckPath drift (/health declared in render.yaml but service setting blank); first-admin secure one-time bootstrap (no admin provisioned; user will set password privately, no paid Shell); sender-domain verification requires a domain the operator controls; dependency audit findings require controlled review.
- No production financial, member, wallet, PIN, session, ledger, staff or admin records were modified.


## 2026-12-04 — PR #70 legacy referral preview compatibility

- PR #70 merged to main as `9f7735e4a25ea8c43f525b8002f5057887b1b7d0`. Frontend and backend CI passed on the PR and main merge commit.
- Render API deployment `dep-dc9jer49v7es73dle860` confirmed **live** on exact main SHA `9f7735e4a25ea8c43f525b8002f5057887b1b7d0` at 2026-12-04 21:59:58 UTC. Build succeeded and application log reported `Zenit API listening on 0.0.0.0:10000`.
- Existing legacy `/?ref=CODE` referral URLs now receive the same server-rendered official ZENIT logo invitation preview as new `/r/CODE` links. Preview CTA now uses `/?ref=CODE&continue=1` so the backend preview handler is bypassed on click and the existing SPA receives/persists the original referral code for registration. HTML attribute correctly encodes the query separator as `&amp;`.
- PR #70 first CI attempt caught a test assertion expecting raw `&` in HTML. The assertion was corrected to expect standards-compliant `&amp;`; both frontend and backend checks then passed. This was a test expectation correction, not a runtime code rollback.
- Referral helper validates code shape and renders configured app-origin URLs. No referral ownership, placement, reward, payout, ledger, wallet, PIN, authentication, or member records were changed.
- Referral route implementation is deployed, but public-browser visual acceptance, social-platform unfurl cache refresh, CTA click-through and complete registration attribution have not been tested from a real device in this session. User acceptance still required for WhatsApp/social preview appearance.
- Responsive CSS release PR #66 remains live from `6f8436384be1e50d0c895cd28692ff997c795ff2`; static regression assertions cover non-collapsing Matrix breakdown cards, global shell min-width/wrapping, table-local overflow and breakpoints. No cross-device visual browser test is claimed because public-site/browser automation was unavailable in this session.
- Push implementation audit: web push service worker and VAPID send path exist; package routes and withdrawal route call `sendUserPushNotification` after persisting notifications. Actual physical phone receipt and permission acceptance are still unverified; do not claim push acceptance complete.
- Remaining gates: desktop QR wallet → signature → PIN → dashboard and mobile wallet handoff; physical phone push test; Render healthCheckPath drift (`/health` declared in render.yaml but service setting blank); safe one-time first-admin bootstrap (zero admins; no paid Shell); sender-domain verification on an operator-controlled domain; measured Vite chunk review and dependency audit. No production financial/member/wallet/PIN/session/ledger/staff/admin records were modified.

## 2026-12-04 — Member dashboard readability and wallet brand asset repair

- PR #76 merged as `6ac7d936de6f08f6ed8b2a5e1aac5978ca1af401`: adds dashboard typography minimums, better wrapping for package/trust rows, and phone-specific spacing. This is a source-level responsive improvement; desktop/tablet/phone browser visual acceptance remains outstanding.
- PR #77 merged as `f1174e604c910cf7a3ee9620efc90a5280bf7975`: replaces the broken external MetaMask and Trust Wallet image CDN URLs on the Wallet page with locally hosted SVG paths `/wallet-icons/metamask.svg` and `/wallet-icons/trustwallet.svg`; adjusts mark sizing and narrow-screen wallet-card layout; updates regression assertions.
- PR #77 frontend and backend CI both passed. Render API service deployment `dep-dc9knfom7kps73aeg22g` is confirmed `live` on exact commit `f1174e604c910cf7a3ee9620efc90a5280bf7975` (started 23:24:47Z; finished 23:26:54Z).
- Repository verification confirms both local SVG assets exist and Wallet page markup references them; old MetaMask/Trust Wallet CDN references are absent from that markup. Public asset HTTP retrieval and actual visual rendering in a browser/device could not be verified in this session; user should refresh/reopen Wallet page and report any remaining issue.
- The local vector marks are self-hosted replacement artwork, not official brand-pack downloads. Do not describe them as official assets.
- No member, wallet, PIN, session, financial, ledger, withdrawal, referral ownership/reward, staff, or admin records were changed.
- Outstanding QA remains: visual browser checks across desktop/tablet/mobile for all member pages; wallet QR/mobile handoff and wallet ownership signature → mandatory PIN → dashboard; real-device push receipt; healthCheckPath drift; secure first-admin setup without paid Render Shell; sender-domain verification; Vite chunk and dependency audit.


---

## 2026-12-05 — WalletConnect local asset CI repair and decentralization roadmap

### WalletConnect logo PR status

- PR #80, `fix(wallet): self-host WalletConnect logo`, was squash-merged into `main` as `07a3ffbc107c13b9073eb7b377240f95e639aa5c`.
- The PR adds `frontend/public/wallet-icons/walletconnect.svg`, changes the Wallet page to use `/wallet-icons/walletconnect.svg`, and adds local-asset regression coverage. It does not change wallet connection/authentication behavior.
- Initial PR head `befb72665750ede7484a2cf9c8c0dd7696c21349` ran GitHub Actions workflow #1673 (run ID `47451460909`). Backend checks passed; frontend build and login checks passed; frontend `test:trust-ui` failed because an older assertion still required the removed WalletConnect CDN URL.
- Corrected the stale assertion in `frontend/tests/trust-ui.test.mjs` to require the local WalletConnect asset. Fix commit: `5320cb84e9e46131eae62968bd5792f604310018`.
- GitHub Actions workflow #1674 (run ID `47452863751`) completed successfully for the fix commit: frontend build, login tests and trust/UI tests passed; backend lint, build, migration checks, unit tests and integration tests passed. PR #80 was merged only after both jobs were green.
- PR #79 was closed as a duplicate after PR #80 passed CI and merged. The closing comment records PR #80 as the retained implementation.
- Render service `srv-dajmafdg1s2s73ba8k5g` in Royal Workspace has `autoDeploy=yes` on `main`, but the latest deployment page still showed live SHA `f1174e604c910cf7a3ee9620efc90a5280bf7975` (`dep-dc9knfom7kps73aeg22g`) after the merge. The new merge SHA `07a3ffbc107c13b9073eb7b377240f95e639aa5c` was not yet observed as live. Do not manually trigger a deploy while auto-deploy is enabled; recheck Render and confirm the exact live SHA first. Public asset HTTP and browser visual checks remain outstanding.

### Decentralization architecture direction

- Operator direction: progressively develop ZENIT into a genuinely verifiable and more decentralized blockchain ecosystem, rather than relying only on Web3 branding.
- Current accurate description: hybrid Web3 application connected to BNB Smart Chain (chain ID 56). Relevant USDT transfers are verified on-chain; the backend and Supabase still own important authentication, PIN, program, matrix, ledger, withdrawal-review, notification and staff functions.
- Current repository review has not verified a deployed ZENIT-owned Solidity/Vyper/Move contract, contract address or independent smart-contract audit. Do not claim a fully on-chain or fully decentralized application.
- `BUILD_CONCEPT.md` now records a staged roadmap: (0) architecture inventory/threat model; (1) reorg-aware, idempotent chain evidence and reconciliation; (2) isolated Solidity proof of concept; (3) independent audit, testnet, multisig and controlled migration; (4) progressive decentralization and carefully scoped governance.
- Keep PINs, credentials, personal/member information and session secrets off-chain. Do not route production funds through a new contract until explicit approval, testnet validation, independent audit and a documented migration/reconciliation plan are complete.
- This roadmap change is documentation only. No contract was deployed, no production settings were changed and no production member, wallet, PIN, financial, ledger or withdrawal records were modified.

### Next engineering sequence

1. Recheck Render auto-deploy for main commit `07a3ffbc107c13b9073eb7b377240f95e639aa5c`; do not manually trigger while auto-deploy remains enabled.
2. Verify production deployment SHA and all three local wallet asset URLs, then perform a browser visual check.
3. Continue desktop/tablet/mobile browser QA; then test returning-wallet ownership signature → mandatory PIN → dashboard on desktop QR and mobile wallet handoff.
5. Perform physical-device push permission and delivery acceptance; do not infer phone receipt from server-side send success.
6. Continue existing infrastructure gates: Render `healthCheckPath` drift, safe first-admin provisioning, operator-controlled sender domain, measured Vite chunk review and dependency audit.
7. Implement the decentralization Phase 0 inventory/threat model before writing production smart contracts.



## 2026-12-05 — Render monorepo auto-deploy filter diagnosis

- PR #82, `docs: record decentralized architecture roadmap and wallet release`, was squash-merged to `main` as `ae92c7cc3f7f64039f0f485ab947f6ef8e17bad3`. PR workflow #1688 (run ID `47453296787`) completed successfully; both frontend and backend jobs passed, including build, login/trust UI, lint, admin-provision guard, migrations, unit tests and integration tests.
- The PR #80 WalletConnect local asset change remains merged to `main` as `07a3ffbc107c13b9073eb7b377240f95e639aa5c`, but Render still reports live SHA `f1174e604c910cf7a3ee9620efc90a5280bf7975` (`dep-dc9knfom7kps73aeg22g`). The three public wallet asset URLs could not be fetched from this execution environment; production asset delivery and browser appearance are not verified.
- Root cause for missed frontend autodeploy: the Render service root directory is `backend`, while wallet UI/assets are changed under `frontend/`. Render's monorepo behavior does not trigger autodeploy for changes outside the configured root directory unless build filters explicitly include those paths. The backend build script does intentionally read and bundle the sibling `frontend/` directory, so the service needs both paths in its deploy trigger configuration.
- This PR adds `buildFilter.paths` for `backend/**` and `frontend/**` to `render.yaml`. This is repository-side infrastructure-as-code only. The live Render service settings have not been changed by this PR; confirm whether the service is Blueprint-managed and sync the setting, or apply the same two included paths in the Render Dashboard (Settings → Build & Deploy → Build Filters). Do not claim the live trigger is fixed until Render's service configuration confirms it.
- The live service still reports blank `healthCheckPath`, although `render.yaml` declares `/health`. Do not change that unrelated setting as part of the build-filter fix.
- Public URLs `/`, `/health`, and all three wallet SVGs remain inaccessible to this session's web fetch. No live browser or real-device acceptance is claimed. No production member, wallet, PIN, session, financial, ledger, withdrawal, staff or admin records were changed.


## 2026-12-05 — Render build filter merged; Phase 0 decentralization inventory drafted

- PR #83 (`fix(render): include frontend changes in auto-deploy filters`) was merged to `main` as `26e5046646406920c624b6a13d943394761d36b5`. It adds `backend/**` and `frontend/**` to `render.yaml` build filters while preserving rootDir `backend` and the existing build/start commands.
- Merge workflow #1696 / run `47455052606`: frontend job passed build, login tests and trust UI tests. Backend lint and admin-provision checks passed; the complete production bundle build was still running at the time of this record. Do not record overall CI as passed until the backend job and workflow conclude successfully.
- Render service inspection after the merge still reports rootDir `backend`, autoDeploy enabled, blank healthCheckPath, and no applied build-filter fields in the live service details. Latest confirmed live deployment remains `f1174e604c910cf7a3ee9620efc90a5280bf7975`; WalletConnect commit `07a3ffbc107c13b9073eb7b377240f95e639aa5c` is not yet verified live. The repository-side build-filter change has not been confirmed synced to the existing Render service. Apply/sync via its existing Blueprint or the Render Dashboard, then verify service configuration and the next deployed SHA.
- Began Phase 0 static architecture inventory in `docs/DECENTRALIZATION_INVENTORY_2026-12-05.md`. Findings: package payment uses a BNB Chain RPC client and exact USDT Transfer event checks; purchase/ledger/matrix/economics outcomes remain in PostgreSQL/backend. Settlement currently stores tx hash, block number and confirmations, but not a full evidence tuple (block hash, transaction/log index, chain/token/raw amount structured fields). A canonical-chain/reorg reconciliation workflow was not observed in the inspected source. This is not a live production audit or proof that no external operator process exists.
- No Solidity/Vyper/Move project, deployed ZENIT contract address or independent contract audit was verified in the inspected repository checkpoint. No financial behavior or production records were changed.


## 2026-12-05 — Phase 1 settlement evidence foundation opened

- Main post-merge workflow #1704 / run `47455605236` completed successfully: frontend build/login/trust-UI tests and backend lint/admin-provision checks, production bundle build, disposable database migrations, unit tests, and integration tests all passed.
- Began Phase 1 on branch `feat/phase1-settlement-evidence-schema` from `a445fe9f484a44fb7288a5556553c26f732de863`. Added an additive migration creating `public.chain_settlement_evidence` with chain ID, tx/block hashes, transaction/log indices, token/sender/receiver, raw amount/decimals, receipt status, confirmations, provider identifier, timestamps and canonicality marker. Unique constraints enforce one record per purchase and one chain/tx/log event.
- Added `docs/PHASE1_SETTLEMENT_EVIDENCE_2026-12-05.md` to define the shadow-only safety boundary and next implementation gates. No application code writes this table; no backfill, ledger change, financial mutation, indexer, worker, contract or production deployment is included.
- Migration uses the existing backend-only access model: RLS enabled and privileges revoked from `anon` and `authenticated`. CI must validate migration compatibility before merge; production migration status is not inferred from CI.
- Render remains an independent release blocker: service `srv-dajmafdg1s2s73ba8k5g` still reports `autoDeploy=yes`, branch `main`, rootDir `backend`, blank healthCheckPath, and no visible applied buildFilter. Latest confirmed live SHA remains `f1174e604c910cf7a3ee9620efc90a5280bf7975`; PR #80 WalletConnect commit `07a3ffbc107c13b9073eb7b377240f95e639aa5c` is not verified live. Do not manually trigger a deploy while autoDeploy is enabled.
- No production member, wallet, PIN, session, balance, ledger, withdrawal, referral, staff or admin records were changed.


## 2026-12-05 — Render filter sync and Phase 1 schema merge

- Operator applied Render Build Filters; direct service read confirms included `backend/**` and `frontend/**`, ignored paths empty. Existing rootDir/build/start commands unchanged; auto-deploy remains enabled on `main`.
- PR #85 schema foundation merged to `main` as `3960573e9a364de5dc3fd4c5d0d6e4dc0d127405` after PR CI run `47456797425` passed frontend/backend. Added migration `20261205010000_chain_settlement_evidence.sql`, design note and integration assertions for columns, RLS, role privileges, constraints and no public policies.
- Main push CI run `47458760209` was still running at last check. Render automatically began deploy `dep-dc9m5lm7bikc73907i4g` for the merge SHA; last status `build_in_progress`. Verify terminal CI and live deployment SHA before release acceptance.
- The migration was validated in CI's disposable PostgreSQL database only. Production DB migration status is not yet verified. No app runtime writes to this evidence table; no backfill, indexer, canonicality watcher, reorg reconciliation or financial mutation has been introduced.
- Next: finish CI/deploy verification; verify production schema rollout through the approved Supabase migration process; verify MetaMask, Trust Wallet and WalletConnect local SVGs on live site; then implement typed shadow-only evidence ingestion and independent canonical block/RPC reconciliation tests. Keep shadow evidence isolated from all financial/accounting state.
- Separate healthCheckPath discrepancy remains unresolved. No production member or financial records changed.


## 2026-12-05 — Release verified; production evidence schema applied; shadow writer in review

- Render Build Filters are now confirmed applied on the live service: `backend/**`, `frontend/**`, no ignored paths. Auto-deploy remains enabled on `main`; rootDir and commands were preserved.
- PR #85 merged as `3960573e9a364de5dc3fd4c5d0d6e4dc0d127405`; post-merge workflow #1704 / run `47458760209` passed frontend and backend in full. Render deploy `dep-dc9m5lm7bikc73907i4g` is live at that exact SHA.
- Production Supabase migration applied and verified: table exists; RLS enabled; anon/authenticated have no SELECT or INSERT privileges; both unique constraints exist; evidence table row count is zero. Supabase records version `20261205010644`.
- Follow-up branch `feat/phase1-shadow-settlement-ingestion` adds a typed best-effort writer for receipt and matched Transfer log evidence, called only after existing financial settlement commits. It records exact block/transaction/log coordinates and transfer details, uses conflict-ignore idempotency, and catches failures so it cannot block or roll back financial settlement. Unit tests cover parameter mapping and failure isolation.
- The follow-up branch renames the migration file to the production-recorded timestamp to keep future CLI migration history aligned. It also documents a known gap: no automatic retry on evidence-write failure, no historical backfill, no independent RPC verification, canonicality watcher, reorg handling or read-only reconciliation report yet.
- Next gates: inspect and pass CI for the shadow writer; merge only if frontend/backend suites pass; then design independent RPC canonical block hash checks, provider disagreement/reorg states and a read-only reconciliation/replay process. Do not mutate accounting from shadow evidence.
- Wallet icon browser-level verification is still outstanding because outbound DNS was unavailable from this execution environment. Render healthCheckPath discrepancy also remains separate. No production financial/member data changed.


## 2026-12-05 — Admin control-centre upgrade started (feature branch only)

- Verified `feat/admin-control-center` initially pointed to the same SHA as `main` (`2ff5284ff290b3793f1385719ec0470218ed3397`). No admin-upgrade implementation was present before this continuation.
- Two feature-branch-only commits now update `admin-portal/index.html`: `d1cdef0cb0ad61338ec482bca2cae51c95dfe724` (Zenith Protocol Admin login branding, Admin email label, responsive hamburger navigation) and `79960e365602a130b99472ff96348f98050d346a` (additional ledger-category and withdrawal-pipeline analytics panels).
- New charts consume existing `/charts` API response fields `ledger` and `withdrawals`. They distinguish completed member-ledger flows from company/admin revenue; confirmed package volume remains separately labelled. No synthetic data was introduced.
- Source audit found the current portal middleware authenticates active admin sessions but returns only admin ID/email. There is no staff role/permission model in `admin_users` or the portal request context, and the portal has no staff-management, member-suspension, or dedicated chain-evidence endpoints. Do not add sensitive buttons until server-side role enforcement, schema migration, validation, and audit logging exist.
- `/charts` returns only the existing 30-day daily package totals plus ledger and withdrawal aggregates; it does not yet provide arbitrary date-range filters, time-series revenue analysis, or a chain-monitor API. Avoid presenting package volume, member earnings, liabilities, or withdrawal flows as company revenue.
- Verification boundary: GitHub compare reports the branch 2 commits ahead of `main` and 0 behind. The workflow-run lookup returned no runs and combined commit status returned no statuses for the latest direct Contents-API commit; therefore CI and browser/runtime checks are **not verified**. No PR, merge, or deployment was performed.
- Next: implement a database-backed admin role/permission model and staff lifecycle APIs with Super Admin-only staff management; then member detail/status controls, chain-evidence read-only monitoring, analytics range filters and regression tests. Reconcile all high-risk actions with append-only audit records. Preserve existing financial/member records and production auth.


## 2026-12-05 — Read-only blockchain monitor added to feature branch

- Added protected `GET /api/admin-portal/chain-evidence` to `backend/src/routes/admin-portal.ts`. It is behind the existing `requireAdminPortal` session middleware and selects only from the verified `public.chain_settlement_evidence` columns. It is read-only; no chain or settlement records are changed.
- Added a Blockchain monitor section to the admin portal showing observed timestamp, purchase ID, chain ID, transaction hash, block, raw token amount/decimals, receipt status, observed confirmations, canonicality and verified timestamp.
- Verified all selected column names against the live production information_schema output. The route returns `mode: 'read-only'` and does not expose a mutation control.
- Latest feature commit: `c3ca87674d4ef9cf80b50772d576c2d545249ba0`. GitHub workflow lookup returned no push runs and combined commit status returned no statuses. Runtime tests and visual browser QA remain unverified.
- Remaining critical work: staff roles/permissions and management APIs, member detail/status actions, date-range analytics, investigation workflows, and automated tests. Existing admin access remains broad until role enforcement is implemented; do not create staff accounts or expose staff-management controls yet.


## 2026-12-05 — Admin RBAC foundation added to feature branch (CI running)

- Continued from `feat/admin-control-center`; branch is based on main commit `2ff5284ff290b3793f1385719ec0470218ed3397`, currently 14 commits ahead and 0 behind.
- Added additive migration `20261205012000_admin_role_based_access_control.sql`. It adds `admin_users.role` with six constrained values: `super_admin`, `admin`, `finance`, `support`, `compliance`, and `operations`. New accounts default to least-privilege `support`.
- Migration promotes the existing admin only when exactly one admin row exists. If multiple admin rows exist it raises an exception instead of guessing which account should be Super Admin. This migration is committed to the feature branch only; it has NOT been applied to production.
- Admin login and session lookup now return the database-backed role. The admin router middleware applies a default-deny route-to-permission map server-side. Withdrawal status and completion routes require `withdrawals.manage`; credential changes require `security.manage`; unknown routes are denied.
- Initial role matrix: Super Admin has all current permissions; Admin is read-only across operational areas; Finance can read finance/evidence and perform withdrawal transitions; Support can read member and purchase records; Compliance has broad read-only audit access; Operations can read operational, matrix and blockchain views. This is a foundation only; staff lifecycle APIs and UI are not yet implemented.
- Added unit coverage for Super Admin, Support, Finance, Compliance, unknown-route denial, withdrawal mutation protection and credential-change restrictions.
- GitHub Actions run #1759 (`47503861823`) was observed in progress for commit `a526e60bf8e73f8b14afae08f4b83bb2203c0c8f`; backend and frontend jobs had started, but no terminal conclusion was available at the time of this note. Do not call CI green until it completes.
- Production Supabase schema/data, admin account/session, member/financial records, Render configuration and deployments were not changed. No staff account was created.
- Next: resolve CI findings, then add Super Admin-only staff lifecycle APIs with transactional audit records and session revocation; test disabled-user/session behavior and migration behavior against zero/one/multiple admin fixtures; only after that add the staff UI. Browser/device QA remains outstanding.

- Follow-up bootstrap alignment: the existing operator-gated `provision-admin.mjs` now explicitly creates the first provisioned administrator as `super_admin`. This preserves the explicit production provisioning guard and does not run automatically. The latest script-only commit did not yet have a separately returned workflow run when checked; its syntax/guard must be covered by the next terminal CI result.


## 2026-12-05 — Admin staff lifecycle foundation

- Added a dedicated `admin_audit_logs` table, separate from member `audit_logs`, recording the staff actor, target staff account, action, metadata, and timestamp. RLS is enabled and direct anon/authenticated access is revoked.
- Added Super Admin-only staff listing and staff role/active-status update APIs. The only assignable staff roles through this API are Admin, Finance, Support, Compliance, and Operations; it does not permit creating or transferring the Super Admin role.
- Staff role changes and suspension/reactivation revoke all active sessions for the target account.
- Prevented self-suspension and prevented demotion/suspension of the last active Super Admin.
- Every staff update is written to the separate staff audit table in the same database transaction as the change.
- Added RBAC route tests for staff listing, staff updates, and staff audit reads.
- The staff UI and invitation flow remain intentionally deferred until the backend lifecycle APIs pass CI and receive further security review. No production migration has been applied.


## 2026-12-05 — Staff management UI and concurrency hardening

- Added a responsive Staff management screen to the feature-branch admin portal, visible only when the authenticated `/me` session identifies the user as `super_admin`. The backend remains authoritative and denies staff routes to all other roles.
- The screen lists staff accounts, allows changing non-root roles and suspending/reactivating accounts, and displays the separate staff audit history. The Super Admin role is visible but disabled in the role selector; the API independently rejects attempts to assign it.
- Staff lifecycle changes now take a transaction-scoped PostgreSQL advisory lock before checking the last-active-Super-Admin invariant, serializing concurrent staff updates.
- CI exposed an invalidly escaped staff route regex in the middleware. It has been corrected; the follow-up workflow run includes that correction and the UI. CI is still pending at this documentation point; do not treat the new staff UI/API as approved until all checks pass.
- No production migration, staff account change, financial/member record change, merge, or deployment has occurred. Browser/device QA and a reviewed staff-invitation process remain outstanding.


## 2026-12-05 — Admin RBAC and staff portal CI verified

- CI run `47506131089` completed successfully for commit `bb0ae1279e322c1d141452069b740103065e9ec5`; backend and frontend jobs both passed, including lint, production bundle build, migration/integration test workflow, and role-permission tests.
- Staff management API and Super Admin-only staff UI are now covered by automated build checks. Additional frontend assertions for staff controls and role-aware navigation were added afterward in commit `06770c4`; that commit's own CI result is pending and must be checked before calling the latest branch fully green.
- Reviewed staff role enforcement: the backend denies unknown routes by default; staff APIs require `staff.read`/`staff.manage`; only Super Admin has those permissions. The UI hides disallowed navigation but is not treated as the security boundary.
- Staff invitations/account creation are intentionally not implemented yet. The current email sender-domain verification gate remains unresolved, and no insecure temporary-password or plaintext invite flow will be introduced. A dedicated invitation design and migration must be reviewed and tested before adding it.
- Production remains unchanged: no production migration, staff/account/financial/member data changes, merge, or deployment.


## 2026-12-05 — Admin staff controls and integration-test isolation verified

- Latest feature branch tip at this checkpoint: `f34d089628ef388f0b46c05ce0a99408d7f663f5`.
- GitHub Actions run `47509334947` completed successfully for that exact commit. Both backend and frontend jobs passed. The backend workflow includes lint, admin-provision guard checks, production bundle build, disposable database migrations, unit tests and integration tests.
- The preceding integration run exposed shared in-memory admin-login rate-limit state between test scenarios. Fixed only the integration test fixtures: each scenario now supplies its own test client IP via `X-Forwarded-For`, while requests within the lockout scenario continue to share one IP. Production rate-limit configuration and behavior were not changed.
- The latest successful run includes the staff lifecycle assertions: Super Admin-only directory access, rejection of root-role assignment, last-active-root protection, role-change session revocation and staff audit history. The frontend tests include role-aware navigation, staff controls, disabled root-role selector and confirmation before suspension.
- The feature remains unmerged and undeployed. Both admin migrations remain unapplied to production. No production admin/staff account, session, member record, financial record, Render setting or live deployment was changed.
- Remaining before a production rollout: complete independent security review of RBAC and staff lifecycle, perform browser/device QA of the admin portal at desktop/tablet/mobile sizes, verify live Render workspace/service settings and deployment SHA, and obtain explicit approval before creating a PR/merging/deploying or applying migrations. Staff invitations remain deferred pending a reviewed one-time activation design and verified sender domain.


## 2026-12-05 — Analytics range regression resolved; RBAC route-surface audit

- Feature branch tip verified: `18557fe15eed9daa009ee98a79e313135962ba15`.
- GitHub Actions run `47511631670` completed successfully for the feature branch; frontend and backend jobs both passed.
- Follow-up route-surface review confirms server-side role-to-permission checks are applied centrally to authenticated admin portal routes. Unmapped routes are denied by default. Super Admin retains all declared permissions; staff roles receive explicit allow-lists.
- Important remaining functional gaps confirmed by route inventory: member directory is read-only (no member suspend/reactivate endpoint exists yet); staff directory and staff role updates exist, but staff creation/invitation is not implemented; blockchain monitoring is currently a read-only chain-evidence view, not live RPC/network health monitoring.
- Analytics period selector supports 7/30/90/365 days for time-filtered purchase/withdrawal data. Ledger aggregation currently remains all-time because the ledger table does not expose the assumed `created_at` field; UI must label this clearly or a verified timestamp source must be designed before claiming period-filtered ledger trends.
- No merge, deployment, production migration, or production data change. Next engineering gates: explicitly label all-time ledger series, add schema-backed member suspension/reactivation with reason and audit record, design safe staff invitation/activation, and define independently verified RPC monitoring. Run security and responsive browser QA before rollout.



## 2026-12-05 — Member access controls and live blockchain health added (feature branch only)

- Feature branch code checkpoint: `36994517b3d34e7dc6cfc05b51a086982375ba11`.
- Added additive migration `20261205014000_member_access_controls.sql`. Existing members default to `active`; it adds account status, suspension timestamp/reason and a supporting index. It does not rewrite member balances, purchases, matrix placements, ledger entries or withdrawals.
- Added a Super Admin-only `PATCH /api/admin-portal/users/:userId/access` endpoint. Suspension requires a reason, revokes active member sessions in the same transaction, and writes an admin audit event. Reactivation clears the suspension metadata but does not revive old sessions.
- Member status is enforced at the authentication boundary: existing API sessions are denied when the member is suspended, and wallet verification, PIN verification and PIN setup refuse suspended accounts. The Members screen displays status and exposes Suspend/Reactivate only to Super Admin.
- Member access events are visible in both the staff audit history and the main platform audit endpoint. RBAC unit tests cover the Super Admin-only permission; integration coverage exercises suspension, session revocation, audit visibility and reactivation.
- Added protected read-only `GET /api/admin-portal/chain-health` using the configured BNB Smart Chain RPC. The monitor reports expected/observed chain ID, latest block, gas price, latency and probe time. It performs read-only RPC calls and does not submit transactions or mutate settlement evidence.
- Analytics range selector and existing package/withdrawal charts remain in place; ledger totals are explicitly labelled all-time. Blockchain settlement evidence remains observational, not a finality guarantee.
- Latest CI run `47515406226` for the code checkpoint is still running at this documentation point. Backend lint and admin-provision guard passed; frontend build/login/trust UI checks passed. The complete backend bundle build, migrations and test suites have not yet reached a terminal result. Do not call the latest branch green until a run for the final branch tip completes successfully.
- Production remains unchanged: the new member-access migration has not been applied to production; no PR merge, Render deployment, production admin/member/financial record mutation or configuration change was made.
- Remaining gates: finish and verify CI; independently review the member suspension transaction and RPC monitor; perform browser/device QA at desktop, tablet and mobile sizes; confirm Render Royal Workspace service/deployment state before any rollout. Staff creation/invitations remain deferred until a reviewed one-time activation design and verified sender domain are available.



## 2026-12-05 — Member detail, revenue trend and admin portal QA verified

- Latest code checkpoint: `c900688f14b44cbe12147ef196f5459189a9c7fb`.
- GitHub Actions run `47515936986` passed for this exact branch tip. Backend and frontend jobs both completed successfully, including TypeScript lint, full production bundle build, disposable PostgreSQL migration application, unit tests, integration tests, frontend build, login/trust UI checks, and the admin portal static-script syntax test.
- Added protected read-only `GET /api/admin-portal/users/:userId` behind `members.read`. It returns the member profile, ledger summary, recent ledger transactions, package purchases, matrix memberships, activity events and withdrawal history. The UI exposes a View details action for staff with member-read permission. Ledger totals are not presented as a live wallet balance.
- Added a period-filtered accrued platform admin revenue trend to `GET /charts` and the Overview dashboard. It uses the verified `platform_revenue_ledger.created_at` field and selected 7/30/90/365-day period. Accrued admin revenue is separated from unallocated matrix/direct amounts; member-ledger flows remain all-time and separately labelled.
- Added an admin portal static-script syntax test and UI contract assertions for member detail, member access controls, revenue chart, responsive navigation and read-only blockchain monitoring.
- CI integration tests verify member detail reads, Super Admin-only suspension/reactivation, session revocation, audit visibility, reactivation, and the existing Super Admin staff lifecycle safeguards.
- The current feature branch remains unmerged and undeployed. Migration `20261205014000_member_access_controls.sql` has only been applied in CI's disposable PostgreSQL database; it has NOT been applied to production. No production admin/member/financial records, Render settings or deployments were changed.
- Remaining rollout gates: independent security review, live browser/device QA at desktop/tablet/mobile sizes, verify Royal Workspace service settings and current production deployment SHA, then obtain explicit approval before opening/merging a release PR or applying migrations. Staff creation/invitations remain deferred until a reviewed one-time activation flow and verified sender domain are available.


## 2026-12-05 — In-app admin alerts and operations centre (feature branch)

Implemented on `feat/admin-control-center` (work in progress; do not deploy until the final code CI run is green and production schema prerequisites are applied):
- Added a staff-only `admin_alerts` table with severity, category, open/acknowledged/resolved lifecycle, deduplication key, occurrence count, first/last seen timestamps, acknowledgement/resolution actors, and operational metadata. RLS is enabled and anon/authenticated table access is revoked.
- Added protected `GET /api/admin-portal/alerts` and `PATCH /api/admin-portal/alerts/:alertId` endpoints. RBAC distinguishes alert reading from acknowledgement/resolution; all alert lifecycle changes create staff audit entries.
- API 5xx responses create grouped critical API incidents without storing exception messages, credentials, tokens, request bodies, or member balances. Failed admin sign-ins create warning incidents using a hashed source fingerprint.
- Read-only BNB Smart Chain RPC health probes create critical alerts for provider unavailability or chain-ID mismatch, and automatically resolve those alerts after a successful matching-chain probe.
- The alert inbox derives an operations alert when withdrawals remain pending/approved/processing for more than 24 hours. Repeated event updates are grouped in five-minute windows to avoid alert flooding.
- Admin portal adds an in-app alert badge and inbox with acknowledgement/resolution actions. The browser refreshes alert counts and probes chain health while an authorised staff session is open. No email, SMS, web push, or member-facing notification delivery is used.
- Automated RBAC and static portal tests were extended. A first CI run caught a malformed route regex and another caught an operations-role expectation mismatch; both were corrected. Final full CI is still pending.

Production schema audit against Supabase project `fukvhfrqafudqwnnuimq` found exactly one admin account and confirmed that `admin_users.role`, `admin_audit_logs`, `app_users.account_status`, and `admin_alerts` are not yet present. Required additive migrations are `20261205012000_admin_role_based_access_control.sql`, `20261205013000_admin_staff_audit.sql`, `20261205014000_member_access_controls.sql`, and `20261205015000_admin_in_app_alerts.sql`. Apply them in order only after final CI passes and before merging/deploying the dependent code. No production migration or member/financial data mutation has been performed in this checkpoint.


## 2026-12-05 — Final in-app alert centre verification and production schema application

Latest code head before this documentation update: `51c0728c208d5c3019174824ed6bf785d72085a4`. PR #87 is open against `main`. GitHub Actions run `47518357438` completed successfully: backend lint, admin-provision safety check, full production build, all migrations on disposable PostgreSQL, unit tests and integration tests passed; frontend build and login/trust UI checks passed.

Final alert coverage on the branch:
- API 5xx incidents, with route paths normalized and no exception bodies, tokens, credentials, or member identifiers persisted.
- Failed admin sign-ins and repeated auth/registration/PIN rate-limit events, using hashed source fingerprints rather than raw IP addresses.
- BNB Smart Chain RPC unavailable and chain-ID mismatch incidents; successful matching-chain probes automatically resolve these alerts.
- Disputed/orphaned chain settlement evidence incidents; the monitor reports evidence already marked anomalous and does not claim to independently verify chain canonicality.
- Withdrawals still pending/approved/processing after 24 hours, with a critical severity when 10 or more are overdue.
- Internal admin inbox with open/acknowledged/resolved states, severity, occurrence grouping, staff acknowledgement/resolution and audit history. Badge polling and chain health probes run while an authorised admin session is active. No email, SMS, browser push or member-facing delivery is used.

Production schema was applied additively to the linked Zenith Supabase project after CI passed, in this order: `admin_role_based_access_control`, `admin_staff_audit`, `member_access_controls`, `admin_in_app_alerts`. Post-migration verification confirmed one existing admin user, one active Super Admin, and presence of `admin_users.role`, `admin_audit_logs`, `app_users.account_status`, and `admin_alerts`. The new alert table contains zero rows. No member or financial records were modified. The code has not yet been merged or deployed; PR #87 and Render release verification remain outstanding.


## 2026-12-05 — Admin alerts deployed to production

PR #87 was merged to `main` as `3a5aee65ffcffacc62d2b3a174322bd9061b516f`. Render deployment verification:
- Main API service `srv-dajmafdg1s2s73ba8k5g`: deploy `dep-dca012rbc2fs73dun6v0` is `live`; build succeeded and the new instance logged `Zenit API listening on 0.0.0.0:10000`.
- Admin static service `srv-dc9faed9fdbs73849omg`: deploy `dep-dca012rbc2fs73dun7d0` is `live`.
- Production Supabase migrations for RBAC, staff audit, member access controls and admin alerts were applied and verified before merge. Existing single admin is active `super_admin`; new alert table currently has zero rows.

In-app admin alerts are now deployed: API 5xx, failed admin sign-ins, repeated auth rate limits, BSC RPC unavailable/wrong-chain, disputed/orphaned settlement evidence, and withdrawals pending over 24 hours. Staff can acknowledge and resolve alerts in the admin portal; actions are audited. Alert polling and chain health probing run while an authorised admin session is open. No email, SMS, browser push or member-facing notifications are used.

**Production build security follow-up:** Render's `npm ci` output reported 11 dependency vulnerabilities (3 moderate, 5 high, 3 critical). The output did not identify package names in the summary. Do not run `npm audit fix --force` blindly. Next security task: run a detailed `npm audit --json` against the backend lockfile, identify affected direct/transitive dependencies and reachable code paths, patch compatible versions, then rerun full CI and deploy through a separate reviewed PR. The frontend build also emitted a large-chunk warning (largest emitted chunk approximately 1.16 MB before gzip); consider code-splitting in a separate performance task.

Remaining acceptance: sign in to the live admin portal and manually confirm the Alerts tab, badge polling, acknowledgement/resolution, RPC status, and responsive layout on desktop/tablet/mobile. CI and Render deployment are verified; a credentialed browser session was not available for this final manual interaction test.


Security follow-up tracked in GitHub issue [#88 — production npm audit findings](https://github.com/RoyalFinTech/Zenith-protocol-/issues/88). This is separate from the successful admin-alert deployment; do not apply force upgrades without package/advisory review.


## 2026-12-05 — Dependency audit and safe remediation split

The production build's original npm audit warning was investigated with full `npm audit --json` reports from GitHub Actions, separately for backend and frontend.

- Original backend: 11 findings (3 moderate, 5 high, 3 critical); six were production dependencies.
- Original frontend: 18 findings (14 high, 4 moderate); 16 were production dependencies.
- Backend remediation is isolated in PR #90 (`security/backend-dependency-remediation`): nodemailer, viem and Vitest updated; lockfile refreshed. The full and production-only backend audits now report **zero vulnerabilities**. PR CI is pending at this checkpoint.
- Frontend wallet dependency remediation is tracked in PR #89 (`security/dependency-remediation`): AppKit/Wagmi adapter 1.8.24, WalletConnect universal provider 2.26.1, viem 2.58.10 and Vite 6.4.6; lockfile synchronized. Frontend findings reduced to **nine high** vulnerabilities, all in Reown AppKit 1.x and its nested Zod 3.22.4 dependency. There are no remaining frontend critical or moderate findings.
- AppKit 2.0.0 was tested as a potential upstream fix but not adopted because its adapter requires an exact Wagmi core peer version that cannot be resolved with the available stable dependency set. No force/legacy peer install was used. Keep AppKit 1.8.24 until Reown publishes a compatible patched package or a separately tested upgrade path is available.

Full CI on the frontend/backend remediation branch passed (backend lint, provisioning safety, build, disposable PostgreSQL migrations, unit/integration tests; frontend build/login/trust UI tests). PR #90 is the backend-only release candidate and must pass its own PR checks before merge/deploy. PR #89 remains the frontend follow-up and must not be merged until the remaining AppKit/Zod findings have an accepted mitigation or an explicitly reviewed risk decision. No production database records or secrets were changed by dependency remediation.


## 2026-12-05 — Backend dependency remediation deployed

PR #90 merged to `main` as `ab96a74a605e91e289f3af74d47bc903b0833e26`. Render API deploy `dep-dca0kj0ae00c73dfj7o0` is **live**; startup logs confirm `Zenit API listening on 0.0.0.0:10000`. The admin static service also completed its automatic deploy `dep-dca0kj0ae00c73dfj860` to **live**. Render's production API `npm ci` output explicitly reports **found 0 vulnerabilities**. Full PR CI run `47522234860` passed backend and frontend jobs, including migrations on disposable PostgreSQL, unit/integration tests, production build and login/trust UI tests.

The broader frontend remediation has been isolated into PR #91. Its compatible WalletConnect/viem/Vite/AppKit patch updates reduce the frontend audit to nine high findings in Reown AppKit 1.x / nested Zod 3.22.4; no critical or moderate findings remain. PR #91 is not merged or deployed. AppKit 2.0.0 was not adopted due to the unresolved Wagmi core peer mismatch. PR #89 was closed as superseded by #90 and #91.


## 2026-12-05 — Wallet signature hand-off reliability fix deployed

The client-reported issue is being treated as a possible gap between AppKit's connected-account signal and Wagmi's ready-to-sign connector, not as a reason to remove wallet ownership verification or PIN protection.

- PR #92, [fix(wallet): improve mobile signing connector handoff](https://github.com/RoyalFinTech/Zenith-protocol-/pull/92), merged to `main` as `6686bbd55837bced8b38b653681a41c59d731880`.
- Changed `waitForConnectorReady(address)` from a 6-second to a 20-second readiness window. AppKit may expose the connected address before the mobile injected/WalletConnect signing connector is hydrated; the longer bounded wait lets the connector settle before `signMessage` is called.
- Added a regression assertion to the frontend login-wiring tests for the 20-second connector wait.
- CI run `47528681815`: backend and frontend jobs both **passed**.
- Render Royal Workspace API service `srv-dajmafdg1s2s73ba8k5g`, deploy `dep-dca1q88u01pc73blpfqg`: **live** at 2026-12-05 14:20:09 UTC on the exact merged commit. Build succeeded; startup log confirms `Zenit API listening on 0.0.0.0:10000`.
- The commit did not trigger an automatic API build despite the service's auto-deploy setting; a controlled deploy was triggered after confirming no deployment existed for the merged commit. No service settings or environment variables were changed.

Authentication invariants remain unchanged: BNB Smart Chain (chain ID 56), one-time server-issued wallet challenge, explicit EVM message signature, backend signature verification, then a separate PIN challenge for returning users. A connected address alone never creates a session; signature rejection/timeout cannot bypass PIN. No transaction, token approval, gas payment, production migration, member record, wallet record, session, PIN or financial record was changed by this fix.

**Acceptance still required:** real MetaMask mobile/desktop, Trust Wallet app and dApp browser, WalletConnect desktop-to-phone QR, and another BNB-compatible injected wallet. In particular verify app-switch return, signature prompt delivery, PIN display, and dashboard access after the user privately enters their PIN. The longer wait improves a suspected connector-hydration race; it does not prove every wallet/provider combination works. Recommend wallet-native dApp browser as a customer workaround where available, while retaining the desktop QR path.

The separate frontend dependency review in PR #91 remains a distinct outstanding security item; this wallet reliability patch did not upgrade the AppKit dependency tree or claim to resolve its remaining audit findings.


## 2026-12-05 — Admin alert assignment and recurrence tracking deployed

- PR #93 merged to `main` as `a7de28bb4daef1a055caa1d3a5e147c4d6d40f8d`. Final CI run `47536680629` passed backend lint, production build, all migrations on disposable PostgreSQL, unit tests and integration tests; frontend build and login/trust UI checks also passed.
- Added alert assignment/unassignment to the admin inbox. Assignment targets must be active staff; every assignment change is written to `admin_audit_logs`; resolved alerts cannot be reassigned. Staff-directory access is restricted to roles with `alerts.manage`. Finance/support retain read-only alert access and see only a generic assigned-staff label, not staff email addresses.
- Fixed the recurrence counter so the five-minute occurrence threshold uses `last_counted_at`, not `last_seen_at`. Routine 30-second dashboard polling can no longer reset the counter before it increments.
- Production migration `20261205153102_admin_alert_assignment_and_occurrence_count` was applied to Zenith Supabase project `fukvhfrqafudqwnnuimq` before deployment. Verified columns `assigned_to`, `assigned_at`, `last_counted_at`, foreign key to `admin_users`, and index `idx_admin_alerts_assigned_to_status`. The existing alert row count remained 1; no row had a null `last_counted_at`. No member or financial records were changed.
- Render API deploy `dep-dca2tge7bikc739cs4n0` is Live on the merged commit; admin static deploy `dep-dca2tge7bikc739cs4ig` is Live on the same commit. API build logs reported `found 0 vulnerabilities`; runtime logged `Zenit API listening on 0.0.0.0:10000`.
- Alerts remain strictly in-app. No email, SMS, browser push or member-facing notification was introduced.
- Remaining verification: perform an authenticated Super Admin browser test of assigning, unassigning, acknowledging and resolving an alert. Actual wallet acceptance on customer devices remains outstanding. Independent background monitoring is also not yet implemented: operational checks are still triggered by authenticated admin API activity, so this remains a follow-up before calling alert coverage complete.
- PR #91 frontend dependency remediation remains open and undeployed because nine high-severity AppKit 1.x dependency findings remain unresolved. Do not merge it without a reproducible lockfile, passing CI and a reviewed security decision.


## 2026-12-05 — Independent operational alert monitor deployed

- PR #94 merged to `main` as `2c3fd1d2f7a7386da4416c08620c0e13c44cd9a9`. Final CI run `47537455851` passed backend lint, production bundle build, admin-provisioning guard, disposable PostgreSQL migrations, unit tests and integration tests; frontend build and login/trust UI tests passed.
- Added a production API monitor that runs every 60 seconds while the API process is awake. It checks withdrawal requests pending/approved/processing for more than 24 hours, disputed/orphaned settlement evidence, and the configured BNB RPC's chain ID and block-number response. RPC requests are read-only and time-bounded to five seconds.
- A transaction-scoped PostgreSQL advisory lock prevents multiple API instances from running the same monitor cycle simultaneously. Alert rows remain deduplicated and resolve when the corresponding condition clears.
- Operational checks no longer run as a side effect of listing alerts. The admin alert badge now reads persisted alerts; the blockchain tab retains its on-demand diagnostic. The monitor starts from the API production startup path.
- Render API deploy `dep-dca31bc9v7es73fbib6g` is Live on the merged commit; admin static deploy `dep-dca31bc9v7es73fbib30` is Live. API runtime logged `Zenit API listening on 0.0.0.0:10000`. Backend dependency installation reported zero vulnerabilities.
- No new database migration, environment variable, secret, service plan or notification channel was added. No member or financial records were modified.
- **Availability limitation:** the API is on Render's Free web-service plan. Render spins down a Free web service after 15 minutes without inbound traffic, so this in-process monitor pauses while the service is asleep and starts again when the API wakes. It is independent of an admin login while the API is awake, but it is not an always-on uptime monitor. A paid always-on service or a separate scheduled health-check/monitor is still needed for continuous coverage. No paid-plan change was made.
- Remaining verification: perform an authenticated Super Admin browser test of alert assignment/unassignment, acknowledge/resolve and inspect the audit trail. Real-device wallet acceptance remains outstanding. PR #91 frontend dependency remediation remains open/undeployed pending resolution of nine high-severity AppKit 1.x findings and a reproducible lockfile.


## 2026-12-05 21:55 UTC — PR #99 blockchain settlement verification and monitor history deployed

- PR #99, [feat(blockchain): verify settlement evidence and add monitor history](https://github.com/RoyalFinTech/Zenith-protocol-/pull/99), was merged to `main` as `a7842b3e0a7e77de56e46dd7246534e471c9fbd8`. The PR's frontend and backend CI checks passed before merge.
- Production Supabase migration `20261205213000_blockchain_monitor_telemetry` was applied and verified in project `fukvhfrqafudqwnnuimq`. It adds the restricted, RLS-enabled `public.chain_monitor_samples` telemetry table. The migration does not alter member, wallet, package, ledger, withdrawal, balance or other financial records.
- Render Royal Workspace API service `srv-dajmafdg1s2s73ba8k5g` deployed exact commit `a7842b3e0a7e77de56e46dd7246534e471c9fbd8` using deploy `dep-dca8dcgae00c73dp528g`. Build and deploy events succeeded; Render reports status `live` (finished 2026-12-05 21:50:16 UTC). The new instance logged `Zenit API listening on 0.0.0.0:10000` at 21:50:14 UTC. The admin static service was already confirmed live on the merged commit in the deployment check.
- The new blockchain monitor stores read-only BNB RPC health samples and rechecks eligible settlement evidence for canonicality. It avoids false orphaning when an RPC is merely behind, and only marks evidence orphaned/disputed under the implemented block-hash/receipt checks. Admin history is protected by `blockchain.read`; the UI includes health history and latency information. This is not a guarantee of blockchain finality.
- **HTTP endpoint smoke test remains unverified:** both the direct runtime probe and the web retrieval environment could not resolve/access the public Render hostname. Render startup/live status is verified, but do not claim `/health`, `/chain-health`, or authenticated `/chain-monitor/history` was successfully exercised over HTTP. A credentialed Super Admin browser acceptance test is also outstanding.
- The API remains on Render Free, so its in-process operational monitor pauses when the service sleeps. No independent always-on worker or cron service was created; no paid plan was selected.
- The frontend build emitted the existing large-chunk warning; no unrelated bundle or dependency changes were made. PR #91's frontend dependency remediation remains a separate unresolved security item.
- No production member, wallet, PIN, session, admin, package, ledger, withdrawal, balance or financial records were modified by this release. No Render secrets, environment variables or unrelated service settings were changed.
- Next gates: verify public health and chain endpoints from a network-capable environment; test authenticated blockchain history and permission denial for a role without `blockchain.read`; perform signed-in admin UI acceptance; continue real-device wallet acceptance and address the Free-plan monitor availability limitation without incurring cost absent operator approval.


## 2026-12-05 22:47 UTC — Blockchain monitor stale-provider detection deployed

- PR #104 merged to `main` as `6cd830d509b0d45aa5a8aad9e32ba251ed29e60a`. PR CI run `47578489476` passed backend and frontend; main-branch CI run `47578647478` also completed successfully.
- Added a three-minute observation-window check for a BNB RPC that responds but does not advance its reported block height. It raises the dedicated critical alert `blockchain:primary-rpc-stale` and automatically resolves it when block height advances.
- Regression tests cover stale detection and recovery. The check uses read-only RPC calls and telemetry; it does not alter settlement, purchase, ledger, balance or withdrawal records.
- Render Royal Workspace API service `srv-dajmafdg1s2s73ba8k5g`: deploy `dep-dca97urbc2fs73e9o2d0`, exact SHA `6cd830d509b0d45aa5a8aad9e32ba251ed29e60a`, status **live** at 2026-12-05 22:47:15 UTC. Build succeeded and runtime log confirms `Zenit API listening on 0.0.0.0:10000`.
- The Render service still has an empty `healthCheckPath`; no change was made. HTTP retrieval of `/health` remains unverified because the available request path could not access the public hostname. Do not treat Render deploy-live or process startup as endpoint smoke-test success.
- A further evidence-monitoring gap was found and isolated in PR #105: per-record canonical block/receipt check failures had been swallowed. PR #105 adds sanitized critical alerts, preserves retry eligibility, and resolves the alert after a successful recheck. It remains open and must pass full CI before merge.
- No production member, wallet, PIN, session, admin, package, ledger, withdrawal, balance or financial records were modified. No Render secrets, environment variables, service plan or unrelated settings were changed.


## 2026-12-05 23:01 UTC — Settlement evidence recheck failure alerts released

- PR #105 merged to `main` as `ad04f16cc0a349152e8dac6a4cc02abff901b06a`.
- PR validation run `47578831943` completed successfully for backend and frontend. Main-branch CI run `47579899062` completed successfully for both jobs.
- Render Royal Workspace service `srv-dajmafdg1s2s73ba8k5g`: deploy `dep-dca9eesipgvc73a5ti5g`, exact SHA `ad04f16cc0a349152e8dac6a4cc02abff901b06a`, status **live** at 2026-12-05 23:01:00 UTC. Render build succeeded and runtime log confirms `Zenit API listening on 0.0.0.0:10000`.
- The monitor now raises a deduplicated critical alert when a settlement-evidence canonical block or receipt recheck fails; logs only evidence ID, stage, and a sanitized error code; leaves the record eligible for retry; and resolves the alert after a later successful recheck. A missing canonical block is treated as a failed check instead of silently advancing its check timestamp.
- No purchase, settlement, ledger, balance, withdrawal, wallet, member, PIN, session, or admin-user records were changed. Only monitoring/alert state is written by these checks.
- PR #106 is open for an admin-portal frontend improvement that displays active blockchain alerts in the Blockchain monitor tab. Its CI and release are not yet complete.
- Render `healthCheckPath` remains blank; the `/health` endpoint is implemented in the API but public HTTP smoke verification is still outstanding. No Render service settings were changed.


## 2026-12-05 23:02 UTC — Admin blockchain alert visibility released

- PR #106 merged to `main` as `dacfe5e7796c51aa9e68c4280a4896e8d732bf68`.
- Both PR validation runs `47580002847` and `47580010328` passed backend and frontend jobs.
- The admin portal Blockchain monitor tab now loads the authenticated, role-protected alerts feed and displays all unresolved blockchain alerts, including stale-primary-RPC and per-evidence-recheck failures, with severity, status, message, and last-seen time.
- Render static admin portal service `srv-dc9faed9fdbs73849omg` deployed commit `dacfe5e7796c51aa9e68c4280a4896e8d732bf68`; deploy `dep-dca9fsu8bjmc7392dtkg` is **live** at 2026-12-05 23:02:19 UTC.
- This is a display-only frontend change using the existing `GET /api/admin-portal/alerts` permission-checked API. No backend permissions or financial/member records were changed.
- Main-branch CI run `47580197425` was still in progress at the time of this entry; continue checking it before treating the merge gate as fully closed.
- Public browser retrieval of the admin portal and backend health endpoint is unavailable through the current verification path. Render reports the static site live, but do not claim a user-session browser acceptance test. Backend Render `healthCheckPath` remains blank and `/health` HTTP smoke verification remains outstanding.


## 2026-12-06 16:10 UTC — Wallet-first onboarding and referral flow released

- PR #108 merged to `main` as `7612a0523fde8a785048c40b7918974b2de970d2`.
- PR validation run `47670973803` passed; main-branch CI run `47671166946` passed for backend and frontend.
- Supabase production migration `20261206160550_wallet_first_member_identity` was applied and verified. It makes `app_users.username` and `display_name` nullable, adds optional `full_name`, and creates the isolated `member_referrals` attribution table. No existing member rows, wallet identities, PIN hashes, sessions, matrix memberships, purchases, ledger entries, balances, or withdrawals were rewritten.
- The splash now leads to one wallet-first welcome screen. Legacy onboarding/registration screens remain in the repository but are no longer part of the member entry route.
- First-time wallet sign-in creates an `app_users` member row after a server-verified wallet signature; username, display name, full name, email, and WhatsApp contact are optional. Existing wallet members receive a session directly after wallet signature verification. The old login PIN challenge and login PIN screen were retired.
- Existing PIN hashes are preserved. A transaction PIN is checked only for withdrawals. If no PIN exists, the withdrawal API returns `PIN_SETUP_REQUIRED`; the frontend presents a separate create-and-confirm withdrawal PIN screen. Membership and available-balance checks run before asking for PIN setup.
- Referral links support the canonical 12-character hexadecimal code on both `/r/:code` and the app query handoff. New wallet signups store the first referrer in `member_referrals`; the referrer team/referral and leaderboard counts include wallet signups before matrix placement. Invalid optional referral codes do not block wallet access.
- Integration coverage includes concurrent first-time sign-ins for the same wallet, immediate returning-wallet sessions with an existing PIN hash, optional profile fields, referral attribution/team visibility, and first-withdrawal PIN setup plus wrong-PIN rejection.
- Render Royal Workspace API service `srv-dajmafdg1s2s73ba8k5g`: deploy `dep-dcaogrss728c7397cg70`, exact SHA `7612a0523fde8a785048c40b7918974b2de970d2`, status **live** at 2026-12-06 16:10:08 UTC. Runtime log confirms `Zenit API listening on 0.0.0.0:10000`.
- The client's referral code `7F3DD7B3ED52` was confirmed active in production. Render request logs showed no matching request around the client's reported QUIC failure; the browser's `ERR_QUIC_PROTOCOL_ERROR` remains a separate transport/device-network issue, not an invalid referral code. Public HTTP retrieval of `/health` and `/r/7F3DD7B3ED52` remains unavailable through the current verification path, and real-device/client retest is still required.
- Render service `healthCheckPath` remains blank; no unrelated Render settings were changed. Do not claim browser acceptance or direct HTTP smoke verification from the Render live status alone.


## 2026-12-06 17:16 UTC — Wallet-first startup recovery merged; deployment and monitor runtime gates

- PR #109 merged to main as 80a528af518ccd37f8d11b320e0b0b91a202f0cf. Main-branch CI run 47678034318 completed successfully for frontend and backend. Frontend build, login wiring, trust UI, backend lint, admin-provisioning checks, build, migrations, unit tests, and integration tests passed.
- PR #109 removes the obsolete returning-member PIN branch from the independent startup watchdog. A failed/timeout startup now returns both new and returning members to the wallet-first welcome route unless the dashboard or an active wallet/auth modal is already visible. Wallet retry copy no longer directs members to the retired PIN action. Regression assertions prevent old PIN-login markers from returning to startup recovery.
- Render Royal Workspace API service srv-dajmafdg1s2s73ba8k5g is configured for main with auto-deploy enabled, but the latest verified Render deployment remains PR #108 SHA 7612a0523fde8a785048c40b7918974b2de970d2 (deploy dep-dcaogrss728c7397cg70, live). No Render deploy event for 80a528af... was visible at this checkpoint. Therefore PR #109 is merged and CI-green but is not yet verified live; do not claim its production deployment until Render reports the exact SHA live.
- Blockchain monitoring implementation is present in the backend: production API startup launches an independent 60-second monitor loop; a PostgreSQL transaction advisory lock prevents overlapping cycles; checks cover BNB RPC chain ID/height, stale block-height detection against a prior sample, one-minute telemetry, and rechecks of up to 100 observed/canonical settlement evidence rows per cycle. Evidence is marked canonical only after the stored block hash matches, the configured confirmation threshold is met, and a successful receipt matches the stored block hash. Hash mismatch becomes orphaned; receipt mismatch becomes disputed; RPC/database recheck failures raise deduplicated critical alerts and remain retryable. Monitoring never submits transactions or mutates ledger, purchase, balance, or withdrawal records.
- The admin portal has a Blockchain monitor tab with live RPC health, persisted monitoring history/latency, settlement evidence, and unresolved blockchain alerts. Its API reads are authenticated and permission-gated.
- Operational reliability gate: Render API service is currently on the Free plan. The 60-second in-process monitor only runs while the web service process is awake; free-service suspension/idle spin-down can interrupt continuous monitoring. A dedicated always-on worker or scheduled monitor execution is not configured or verified. This requires an explicit infrastructure/cost decision before calling blockchain monitoring continuously available.
- Render healthCheckPath is still blank. Public /health smoke check, live admin-session browser acceptance, real-wallet device acceptance, and continuous monitor uptime are still outstanding. No financial/member records or Render secrets/settings were changed during this checkpoint.

## 2026-12-06 21:42 UTC — Wallet-only Plan B hardened and deployed

- PR #111 merged to `main` as commit `51b747b70cce713868eae688868f328bcb0849e4`. Pull-request CI run `47705088637` and push CI run `47705083274` both completed successfully. Frontend production build, wallet-login wiring tests, trust-UI tests, backend lint, admin-provisioning guard, full build, migration validation, unit tests, and PostgreSQL integration tests passed.
- Member identity is the connected wallet address. A new member is created by the existing server-verified wallet-signature flow; a returning wallet receives its member session and goes to the dashboard. The ordinary login path does not require username, email, full name, display name, WhatsApp, registration, or a PIN.
- Legacy registration and PIN challenge login/setup endpoints now return HTTP 410. The old registration/onboarding code and profile columns are retained rather than deleted; the active user journey remains the wallet-first welcome screen after splash.
- Existing profile fields and records remain optional and editable. Wallet identity remains the authentication and record-ownership key; optional profile data is descriptive metadata and does not gate dashboard access, referrals, positions, purchases, or notifications.
- PIN is reserved for withdrawal authorization. Existing PIN hashes are preserved. Members without a PIN are prompted to create and confirm one during their first eligible withdrawal; authenticated PIN changes remain available. WhatsApp PIN recovery now changes only the withdrawal PIN and cannot create or revoke a wallet login session. Recovery hash comparison was corrected to compare fixed-length digest bytes.
- The welcome screen displays the incoming referral URL when opened through a valid `/r/{code}` or `?ref={code}` invitation. The referral code continues to be attached to first-time wallet signup; the member's own referral link remains available in the dashboard.
- Corrected withdrawal form validation so positive decimal USDT amounts and exactly four PIN digits are validated correctly. Added frontend regression assertions for these checks and the referral welcome display.
- Render Royal Workspace API service `srv-dajmafdg1s2s73ba8k5g`: deploy `dep-dcatcarbc2fs73eupqbg`, exact SHA `51b747b70cce713868eae688868f328bcb0849e4`, status **live** at 2026-12-06 21:42:06 UTC. Auto-deploy from `main` operated normally; no manual deployment or service-setting changes were made.
- This release required no production schema migration and changed no member, referral, ledger, package, purchase, matrix, balance, withdrawal, or other financial production records. No secrets were changed.
- Remaining acceptance gates: verify the exact public `/health` response through an accessible HTTP path; test new and returning wallet flows and referral attribution on real mobile wallets/devices; test first-withdrawal PIN creation and an existing-PIN withdrawal in a live authenticated browser. Render `healthCheckPath` remains blank. The blockchain monitor remains an in-process 60-second loop on the Free web service, so uninterrupted monitoring is not guaranteed while the service sleeps; an always-on worker still requires an explicit cost/infrastructure decision.


## 2026-12-06 21:56 UTC — Legacy registration frozen; wallet welcome is live

- PR #113, [fix(frontend): freeze legacy registration and keep wallet welcome](https://github.com/RoyalFinTech/Zenith-protocol-/pull/113), was squash-merged to `main` as `ad9dce4eb6fabe50fa68296c4048430802fccbf7`. PR validation run `47706583233` and branch push run `47706579603` passed; main push run `47706778514` also completed successfully. Frontend build, login wiring, trust UI, backend lint, admin-provisioning guard, complete production bundle/build contracts, migration checks, unit tests, and PostgreSQL integration tests passed.
- The legacy registration screen and its historical code remain in the repository, as requested, but the screen is now `inert`, hidden from assistive technology, and forced to `display:none`. A capture-phase guard blocks legacy registration form submissions and registration actions. The registration endpoint and old PIN-login/setup endpoints remain retired; the active unauthenticated route is the single wallet welcome screen after splash.
- The wallet welcome is labelled `WELCOME · CONNECT WALLET`; the old multi-step onboarding pager remains hidden. No profile fields, wallet identity, referral data, or PIN tables were deleted. Optional profile fields remain available after wallet sign-in.
- The release build contract in `backend/scripts/build.mjs` was updated to assert the current wallet welcome label instead of the retired onboarding title. This was necessary because the production build correctly rejected the stale label contract on the first CI attempt; the updated full build and integration run passed before merge.
- Render Royal Workspace API service `srv-dajmafdg1s2s73ba8k5g` automatically built and deployed exact main SHA `ad9dce4eb6fabe50fa68296c4048430802fccbf7`. Build `bld-dcatj740916s73e432t0` succeeded; deploy `dep-dcatj740916s73e432sg` reached status **live** at 2026-12-06 21:56:40 UTC. Render recorded successful `build_ended` and `deploy_ended` events. The new instance logged `Zenit API listening on 0.0.0.0:10000`, and Render announced the service live at the primary URL.
- This was a frontend/build-contract change only. It introduced no database migration and changed no production member, wallet, profile, referral, PIN, session, package, purchase, matrix, ledger, balance, withdrawal, or other financial records. No secrets or Render service settings were changed.
- Runtime verification limitation remains: the public Render URL could not be opened from this execution environment, so do not claim browser-level HTTP verification of `/`, `/health`, `/config/public`, or the actual wallet modal. Render `healthCheckPath` remains blank. The real-device acceptance gates remain: first-time and returning wallet connect/signature → dashboard; referral link → welcome display → wallet signup attribution; first eligible withdrawal → create/confirm PIN → protected withdrawal; existing PIN withdrawal. User must enter any wallet approval or transaction PIN privately in their own device; never share it in chat.
- Blockchain monitor status is unchanged: its 60-second monitor runs in the API process and is not guaranteed to run continuously while the Render Free service sleeps. A dedicated always-on worker or scheduled monitor still needs an explicit cost/infrastructure decision. No continuous-uptime claim is made.


## 2026-12-08 18:40 UTC — Referral splash ordering deployed; main-thread-independent splash recovery prepared

- PR #115 merged to `main` as `62bc5ae109a3d17164703ad26b2bd58a09946c7c`; main CI run `47870255474` completed successfully. Render API service `srv-dajmafdg1s2s73ba8k5g` deploy `dep-dcbe523m8hqs73cb2ffg` reached **live** on the exact same SHA at 2026-12-07 16:46:59 UTC.
- `/r/:code` now redirects valid canonical referral codes into `/?ref=CODE&continue=1`; the separate server-rendered invitation page no longer appears ahead of the app splash. The incoming referral code remains in the URL for wallet attribution. Invalid referral codes return 404. Integration tests cover the redirect, no-store cache header, preserved referral code, and malformed-code rejection.
- The browser screenshot supplied on 2026-12-07 showed the splash loader stalled at 41%. Source review found that the splash's completion and recovery deadlines were all JavaScript timers. A blocked JavaScript main thread can stall those timers, leaving the splash visible indefinitely. A follow-up CSS compositor-driven emergency fade-out is being prepared in PR #116, with a 10-second failsafe and regression assertions. This is a fallback, not a claim that the actual device-side cause has been conclusively reproduced.
- Production browser access remains unavailable from the execution environment; real referral URL, splash-to-welcome, wallet modal, and dashboard acceptance on the user's device is still required. Do not claim the splash issue fully resolved until this is verified.
- No member, referral, wallet, PIN, session, or financial records were modified by PR #115 or the planned CSS-only failsafe.


## 2026-12-26 engineering update

- PR #157 (`87daac20715d70cc02a281a4ef2b8fec0c3ee049`) completed the comprehensive daylight theme correction. Render backend deployment `dep-dco39tkipgvc73e5u0r0` was verified live; the owner has confirmed light mode now works.
- PR #158 (`020d3e4f8b86fd8ca52a3f59014d7c844aed5ace`) added read-only BNB Smart Chain transaction-hash lookup and consolidated platform transaction history (member ledger, package payments, withdrawal payouts). Backend deployment `dep-dco3jmk9v7es73d1j91g` verified live; admin static deployment also verified live. The hash lookup requires a known transaction hash; this is not a global chain indexer.
- PR #160 (`74d71a20b1096db4fb5b268736bfa735cb8e7c9d`) added public announcements, wallet-authenticated private notifications, member support inbox/replies and admin notification controls. Backend deployment `dep-dco3moh42hec73csm800` and admin static deployment `dep-dco3mop42hec73csm8e0` verified live. Production migration `20261226220000_public_announcements_member_support.sql` was applied; both tables were verified with RLS enabled.
- PR #161 (`1ee2b3fbcf3268670e618934784483eb8980b4b6`) added paginated BNB wallet-address history search for normal transactions, internal contract operations and BEP-20 transfers through Etherscan API V2/BscScan. Backend deployment `dep-dco3pddckfvc739jm870` and admin static deployment `dep-dco3pddckfvc739jm8lg` verified live. `BSC_SCAN_API_KEY` has since been added to the Render backend environment; Render automatically restarted the service and deployment `dep-dco43fgae00c738b251g` is verified live. The variable is present; a successful authenticated address-history query is still the final end-to-end validation.
- PR #162 (`bf76e0172d419bab73c07e1c08b6b843c4e19c99`) is merged and live on backend and admin static site (backend deployment `dep-dco3vu61egvs73b5gan0`, admin deployment `dep-dco3vu61egvs73b5gb50`). Telegram companion includes wallet-authenticated one-time pairing, secret-verified webhook, optional announcements/personal/support/referral delivery, member preferences and a retrying outbox. Production migration `20261226230000_telegram_member_companion.sql` is applied and all four tables were verified with RLS enabled. Bot delivery remains disabled until Render has `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, and `TELEGRAM_WEBHOOK_SECRET`. No OTP login/recovery, wallet recovery or changes to WhatsApp recovery are included.
- PR #91 wallet dependency upgrades remain blocked: its own audit reported nine high-severity findings still in Reown AppKit/Zod and explicitly said not to merge. Do not merge without a patched upstream release or separately tested compatibility remediation.
- PRs #117 and #159 were closed as superseded by the current-main notification rebuild in PR #160. Earlier splash PRs #118/#119 are superseded by later merged wallet/splash fixes. Mandatory-PIN PRs #42/#45 conflict with the wallet-first direction.
- No production member balances, ledger entries, purchases, withdrawals or wallet-auth security checks were changed by PRs #158–#161.


## 2026-12-30 financial-system upgrade — deposit API foundation

- PR #197 (feat/withdrawal-fee-accounting, head c6699c0f9a99d6714f944eb98d647c37ab4bba91) implements the fixed 1 USDT service-fee / net-payout split, reserves gross earnings, and records verified USDT service fees separately from actual BNB gas. Its backend and frontend CI checks pass. It remains a draft and is not merged or deployed.
- PR #198 (feat/deposit-activation-ledger) adds the initial activation-only deposit schema and authenticated BNB Smart Chain USDT deposit API. The member API creates deposit intents, validates submitted transfer calldata against the authenticated wallet, token, exact amount and receiver, then confirms a successful receipt with the required confirmations and exactly one matching Transfer log before crediting the append-only deposit ledger.
- Duplicate transaction hashes and duplicate deposit credits are protected by database unique indexes. Deposit credit transactions lock the member row so subsequent activation debits can serialize on the same lock. Historical direct package-payment rows are intentionally excluded from reusable deposit balance; an integration test verifies this.
- CI for code commit 956d7c17cdb0c57456b8a9bd2a84e2f4cf4ee588 passed backend lint/build/unit/integration tests, migration application on the CI PostgreSQL database, and frontend build/UI tests. This is CI-only validation, not a hosted migration.
- PR #198 remains draft/incomplete. Shared package settlement extraction, atomic activation debit/refund, dashboard/history separation, admin treasury and wallet-confirmed payout, demo simulation-only port, limits/failure handling and live E2E validation remain outstanding.
- No production/demo Supabase migration or financial records were changed; no Render settings or deployments were changed; no real payout signer/action is enabled.


## 2026-12-30 update — deposit activation implementation and verification

- PR #198 branch `feat/deposit-activation-ledger` now includes authenticated arbitrary-amount BNB Smart Chain USDT deposits, exact transfer/receipt/confirmation verification, idempotent ledger credits, member balance/history APIs, and wallet-side recovery of submitted deposits after refresh or app switching.
- A global `chain_transaction_claims` table claims BSC transaction hashes across both deposit intents and direct package purchases. Claims are inserted atomically with hash submission; migration backfill refuses to proceed if existing hashes overlap between flows.
- Existing package settlement was extracted into a shared service. Wallet-direct and deposit-balance package activations now share the same referral, matrix, earnings and platform-revenue settlement path. Deposit-funded activation locks the member row, verifies available principal, writes one debit and settles the purchase in one transaction. Repeated requests are idempotent; insufficient balance is rejected.
- Member dashboard separates deposit principal from earnings; member transaction history includes deposit credits and activation debits and renders withdrawals as debits. The package modal offers deposited-balance activation, while the separate Deposit action accepts an arbitrary amount and requests wallet approval.
- Integration tests cover historical direct-payment exclusion, global transaction-claim uniqueness, deposit-funded activation, idempotent retry, insufficient-balance rejection, and dashboard/history accounting. PR #198 code head `761267458b586ac52ce63bfb14d06e4ecc2a82e0` passed backend and frontend CI, including migration application and integration tests.
- PR #198 remains draft. No hosted database migration or financial data was changed; no Render deployment or environment change was made.


## 2026-12-30 integrated financial-system checkpoint

- Unified draft PR #200 is based on production main `06e5255fca2f11ce126e43908aab5651a263b16c`; integration branch head at this checkpoint is `e75f69a6c7a3d049cb1d5e8bf60633146a019c11`. It combines PR #198 deposit/activation ledger work and PR #197 withdrawal-fee/treasury work, including manually combined member UI and PostgreSQL integration tests.
- Deposit principal remains separate from earnings and is activation-only. Verified deposits are credited to an append-only ledger; package activation debits are atomic with shared package settlement; historical direct package payments are not reusable deposits.
- Withdrawals reserve gross eligible earnings, retain a fixed 1 USDT service fee after successful payout verification, and send the remaining net amount. Actual BNB gas is recorded separately.
- Admin payout flow uses the existing configured shared treasury wallet and explicit wallet confirmation. The backend verifies chain, sender, token, recipient, exact net amount, reserved nonce, receipt status, confirmations and Transfer event. Per-payout/daily limits and USDT/BNB balance/gas checks are required. No backend private key is stored.
- Safety review added unique nonce reservation across prepared/submitted intents, blocks premature manual failure/release after a payout has been broadcast, and records payout preparation/submission in the admin audit trail.
- PR #197 latest safety-hardening head `edec507b69f3403be1e16f5206e8c7f3317f0dde` passed backend and frontend CI. PR #200 integrated branch CI is running; do not treat integration as validated until it passes.
- PR #200 remains draft. No hosted Supabase migrations, financial record writes, Render setting changes or deployments have occurred. Production Render DATABASE_URL project identity remains unverified against the candidate production Supabase project. Demo remains separate and needs a selective simulation-only port.


## 2026-12-30 follow-up safety review

- Payout transaction-hash submission now updates the payout intent and writes the corresponding admin audit event in the same PostgreSQL transaction. This prevents a persisted submitted hash from being returned as successful when its audit write failed.
- Follow-up commit: `62c4bf552088885e7f648d0bd68ebe7fb412ee18`; backend and frontend CI were queued at the time of this checkpoint. Earlier integrated head `bdad5d98477b92bb068997681586844f4a54e62c` passed both CI jobs.
- Demo port is tracked separately in draft PR #201; it only adds simulated gross/fee/net withdrawal accounting and does not add a real treasury sender or real deposit route.


## 2027-01-01 financial integration continuation

- Financial integration branch reconciled with all nine commits that were on `main` after merge base `06e5255f`. The reconciliation includes the sponsor-placement bind correction (the refactored settlement service uses the sponsor node as parameter $2), clear package/deposit/withdrawal notifications, admin notification-composer guidance, numeric matrix-position casts, and the dashboard Buy / Activate Package entry point while keeping the wallet security notice off the dashboard.
- Merge commit: `59eb5d75d0da550673ce8f78a489058154f46077`; branch ancestry is now zero commits behind `main`.
- Added pure unit coverage for exact incoming-transfer matching, ambiguity handling, and intent expiry; added unit coverage for atomic deposit hash claim/link/audit/rollback; added API integration coverage for malformed and unsubmitted deposit-confirmation hashes.
- CI on `28aeb1f` passed backend and frontend, including backend lint/build, migrations on isolated CI PostgreSQL, unit tests, integration tests, frontend build and UI tests. A fresh CI run on merge commit `59eb5d7` is running; do not treat it as passed until both jobs finish.
- Production and demo databases/services were not changed or deployed by this work. The scanner links a deposit hash but does not credit balances; the existing receipt-verification confirmation path remains responsible for crediting.

## 2027-01-01 financial integration checkpoint

- Current-main financial integration is tracked in PR #218. It preserves the current production main features and adds the verified USDT deposit-intent/principal ledger, activation-only deposit balance, shared package settlement, fixed 1 USDT withdrawal fee, gross reservation/net payout split, treasury payout intents and on-chain verification.
- Production payout sender and payment receiver are a hard single-wallet invariant. Configuration and every payout preparation/submission/completion path reject a mismatch. No separate payout wallet is permitted.
- Treasury transaction limits default to zero in code, so payout sending remains disabled until the operator explicitly configures and reviews all limits. No signer key is stored by the backend; a treasury wallet must sign the prepared transaction.
- A reverted payout records actual BNB gas separately, marks the payout intent and withdrawal failed, releases the gross earnings reservation, and audits/notifies the outcome. A service fee is recorded only after a successful verified payout.
- CI run 53104827082 passed frontend build/tests, backend lint, complete backend/frontend build, migration application in the isolated CI database, unit tests and integration tests. PR #218 remains unmerged and undeployed. Production schema migrations were then applied separately and recorded with matching repository versions; the follow-up PR branch is aligning migration filenames and rerunning CI.
- Production Supabase project fukvhfrqafudqwnnuimq now has withdrawal fee columns, deposit intents/principal ledger, chain transaction claims, platform withdrawal ledger, payout intents, virtual-root matrix migration and append-only protections for deposit, claim and platform withdrawal ledgers. Migration versions 20270101071340, 20270101071343, 20270101071346, 20270101071349, 20270101071352, 20270101071354 and 20270101071914 are applied and match repository filenames. Read-only verification found zero deposit-intent rows, zero principal-ledger rows, zero transaction claims, zero platform-ledger rows, zero payout intents and zero withdrawal requests; the four existing package-purchase records remain. The preflight found no payment hashes to backfill. Demo project ctrnkxqobheuuuxuzsxl remains isolated with its own demo-prefixed principal ledger and demo fee schema.
- Demo remains simulated-only. Its DEMO_MODE configuration rejects PAYMENT_RECEIVER_ADDRESS and PAYOUT_SENDER_ADDRESS; its demo withdrawal completion path records simulated completion and never sends funds. Demo CI passed on the deployed branch commit; demo Render service is live on da8e9b1a07d4ea235a66e2e56ca9860a0c9fd5c3.
- PR #219 passed frontend/backend CI and merged to demo/sandbox-environment as commit 54802d65a01fcb30c227a6fa35cb1cb01f058fe3. Demo-only migration demo_deposit_ledger_immutable (recorded as 20270101071152) was applied only to Supabase project ctrnkxqobheuuuxuzsxl; the database now exposes before-update and before-delete triggers on demo_deposit_ledger_entries. Render demo deployment dep-dcrl3i142hec73arvv8g is building that commit; verify Live before treating the deployment as complete.
- Production Render deployment for the workspace-switch fix is live on 0413157eb2d51ea6ced9d4da309f5834840c6c87; demo switch deployment is live on da8e9b1a07d4ea235a66e2e56ca9860a0c9fd5c3.

Next gates: complete PR #221's authenticated 50-USDT-to-2x4-Elite demo integration test, then merge and deploy PR #218 to production and verify member/admin accounting. Demo append-only protection is already applied and Live. Do not enable real payouts or change treasury environment variables until the same-wallet invariant, limits, signing and on-chain verification are independently confirmed.

## 2027-01-01 financial release checkpoint

- PR #218 merged to main as 788b13cdd39ef64cd76ce283e0d9cf0ab74fbe50. Production Render service srv-dajmafdg1s2s73ba8k5g deployment dep-dcrl845bedkc73d9rh80 is Live on that commit. Startup logs show the automatic BNB Smart Chain USDT scanner running and completing block scans without a reported application error.
- Production Supabase project fukvhfrqafudqwnnuimq has the fee split, deposit/principal ledger, transaction claims, platform withdrawal ledger, payout intents, matrix placement and append-only triggers applied. Applied versions: 20270101071340, 20270101071343, 20270101071346, 20270101071349, 20270101071352, 20270101071354 and 20270101071914. Financial tables remain empty; the four existing package-purchase rows remain unchanged. No member balances or financial records were altered.
- PR #222 adds three indexes for new financial foreign keys. The index migration was applied as version 20270101072602; the repository file uses the exact recorded version. Supabase's follow-up advisor no longer flags the new financial foreign keys. Four older unindexed foreign keys remain on admin_alerts, public_announcements and telegram_outbox.
- PRs #219 and #220 merged the demo append-only principal ledger and aligned its migration filename to recorded version 20270101071152. Demo Render service srv-dcpf3g0ae00c738fun3g deployment dep-dcrl8gijnfac7397665g is Live on commit 5f8cec8093666bd2d59d4b01d906d3a0739ccea5.
- PR #221 passed authenticated demo integration CI for a 50 USDT simulated deposit and 2x4 Elite activation. It verifies idempotent credit, rollback, one activation debit, non-withdrawable principal, unchanged earnings, member/admin reconciliation and the 2x6 unlock. This ran against an isolated CI database; live demo member balances were not changed.
- Demo Supabase project ctrnkxqobheuuuxuzsxl remains isolated. Its live aggregate ledger is 250 USDT credited, 150 USDT activated and 100 USDT available; the append-only UPDATE/DELETE triggers are present. The test-only deployment did not change these balances.
- Treasury sending remains disabled by default. No treasury environment variables or signer keys were added or changed. Production payout sender must remain the exact same wallet as PAYMENT_RECEIVER_ADDRESS; a separate payout wallet is prohibited.
- Render builds emitted chunk-size warnings: wallet-bridge is about 1.16 MB (about 341 KB gzip) and the main app bundle about 728 KB (about 212 KB gzip). The wallet bridge is dynamically imported after first paint, but its load and wallet-connect responsiveness remain a performance follow-up. Render npm install also reported two high-severity dependency advisories; identify the exact packages before upgrading.

Next work: finish PR #222 CI and merge; inspect the exact npm audit advisories and make safe dependency updates; split the wallet/AppKit bundle further without regressing first-paint or wallet user-activation; review the four remaining non-financial FK indexes; then run desktop/mobile browser E2E for deposit, activation, withdrawal-fee display and admin reconciliation. Do not enable real payouts or initiate a real deposit without the user's explicit operational approval.

## 2027-01-01 dashboard, financial parity and dependency release

- PR #224 merged to production main as 1f2ffb025b54d66c7bad64cf3b40ef3579818a58; Render production deployment dep-dcrlmj3ncjis73brjna0 is Live. Backend npm audit is clean. Frontend audit has zero critical and zero moderate findings; nine high-severity package paths all trace to the same upstream Zod 3.22.4 dependency in the currently released Reown wallet-schema package. Do not force Zod 4 until Reown's schema package supports it.
- PR #225 merged as 640d0ef8790d594c8532aab64464509781fbe2ed; Render deployment dep-dcrlovqvcj2c73fmfi80 is Live. The production Wallet page now renders the verified principal balance panel. The production dashboard already used the same balance response and UI component; this release also exposes it on Wallet.
- Production main contains the shared package settlement engine (backend/src/services/package-settlement.ts), production deposit receipt verification, deposit-balance funding, wallet-direct funding, immutable principal ledger and fixed withdrawal fee accounting. Production Render service srv-dajmafdg1s2s73ba8k5g uses deployment commit 640d0ef8790d594c8532aab64464509781fbe2ed.
- Demo PR #227 merged as 0f7bf598f20caa397db9c4b0f8dd28e9d702f43c; demo now uses the same patched dependency versions and audit/lockfile workflows. Demo backend and frontend audit results match production: backend 0, frontend 0 critical / 0 moderate / 9 high (all the same upstream Zod paths).
- Demo PR #226 merged as 1f75245fbe23cd9575f67083c8eaf4c4de4ceeda. It ports the production shared package settlement service into the demo branch. Demo package activation now calls that same engine with the separate demo_deposit_balance payment kind and demo_deposit_ledger_entries; it never sends a blockchain transaction. The dashboard summary now returns the same depositBalance contract as production. The demo matrix toolbar and principal balance panel are aligned with production, while retaining clear DEMO/SIMULATED labels.
- PR #226 final CI passed: frontend build/UI tests; backend lint/build/unit tests and 39 PostgreSQL integration tests, including demo principal deposit-to-activation idempotency and rollback coverage. Matrix layout tests now validate the shared service.
- Live database comparison: package prices and economics match exactly. 2x4 prices: Starter 10, Growth 25, Elite 50 USDT; 2x6: Starter 30, Growth 60, Elite 120 USDT. All packages use 20% direct, 70% matrix and 10% admin. 2x4 level splits: 30/25/25/20; 2x6: 30/20/15/10/10/15.
- Matrix capacity is seeded identically: 30 positions for 2x4 and 126 for 2x6 (156 total). Production currently has 0 active positions; demo has 2 active 2x4 positions and 1 active 2x6 position. These are intentionally separate member records.
- Current production principal ledger has 0 deposit credits / 0 activations. The demo ledger currently reconciles 250 USDT credited = 150 USDT activated + 100 USDT available. Never copy simulated demo balances or memberships into production. Existing demo earnings remain separate.
- Demo Render service srv-dcpf3g0ae00c738fun3g deployment dep-dcrlqfnb9u1s73b0a9kg is building commit 1f75245fbe23cd9575f67083c8eaf4c4de4ceeda at this checkpoint; it reached Live; both API and demo admin static site are confirmed Live.
- Hard treasury constraint remains: the production payout sender wallet must be the exact same wallet configured as PAYMENT_RECEIVER_ADDRESS; no separate payout wallet. Treasury sending remains disabled by default. No treasury keys or environment variables were changed.

Next: verify demo deployment Live and startup; perform authenticated demo deposit, activation, idempotent retry and matrix-placement E2E without touching production funds; verify production wallet/dashboard UI in a real browser; then test production deposit only with an explicitly approved real transaction. Continue to keep branch-specific differences limited to payment verification/funding source, isolated database, and SIMULATED versus VERIFIED labels.

## Additional withdrawal and demo-session parity update (2027-01-01)

- Demo PR #229 merged as 1b377beae02c5f72569a27e47ce1a2dc02aa9ad5. It adds a demo-only append-only withdrawal service-fee ledger with a hard simulated=true constraint and no tx_hash column. The demo admin completion path validates gross/service-fee/net payout using the same calculateWithdrawalAmounts helper as production, records the service fee exactly once, marks the gross reservation completed, and is idempotent after completion. It rejects non-demo mode and any supplied transaction hash, so it cannot send or verify real payouts.
- Demo Supabase applied migration name demo_withdrawal_accounting at version 20270101080807. Verification: table exists, append-only trigger exists, and the new ledger has no tx_hash column. The demo database had zero withdrawal requests before this change; no history was backfilled. Production has no demo_platform_withdrawal_ledger table.
- Demo PR #230 merged as 6971608d914ccb439b2e194e8eaebff1a1282345. It removes the second-wallet-connection requirement for demo package activation: the authenticated backend-loaded demo session and its linked wallet identity are used. Production still requires the live wallet connection/signature. CI passed for #230. Render demo deployment dep-dcrltqrl550s73b6aqq0 is deploying this commit and includes #226, #227 and #229; verify it reaches Live.
- Current live database check: demo principal credits 450 USDT, activation debits 150 USDT, available principal 300 USDT. Demo withdrawal requests and demo fee-ledger rows are both 0. Demo package purchases: 6 confirmed (185 USDT) and 1 pending (10 USDT). Production package purchases: 4 pending (40 USDT), with 0 deposit-ledger entries and 0 withdrawal requests. Production has no confirmed deposit principal or active matrix memberships, so its principal/earnings balances correctly remain zero; do not copy demo balances into production.
- PR #231 merged as 3da567a9994cdc5ca48f6c8c81c7ca3aa9e81e5d, aligning the migration filename to applied version 20270101080807 without changing SQL.

## Final deployment verification (2027-01-01 08:11 UTC)

- Demo API deployment dep-dcrltqrl550s73b6aqq0 is Live on commit 6971608d914ccb439b2e194e8eaebff1a1282345. Render startup logs confirm the service is live at https://zenith-protocol-demo-api.onrender.com.
- Demo admin static deployment dep-dcrlv1142hec73auv2e0 is Live on the same commit. This includes the demo withdrawal fee reconciliation panel; production admin static service was not changed by the demo-only PR.
- PR #231 merged as 3da567a9994cdc5ca48f6c8c81c7ca3aa9e81e5d. The repository filename now matches the exact already-applied Supabase migration version: 20270101080807_demo_withdrawal_accounting.sql. SQL content is unchanged; no migration was re-applied.
- Final live DB totals at this checkpoint: demo 450 USDT principal credits, 150 USDT activation debits, 300 USDT available; 6 confirmed demo package purchases (185 USDT) and 1 pending (10 USDT); 0 demo withdrawal requests and 0 fee-ledger rows. Production has 4 pending package purchases (40 USDT), 0 deposit-ledger entries, 0 withdrawal requests, and no demo-only withdrawal table. The demo and production records remain strictly isolated.
- Demo API and admin static deployments are both Live. Production API and admin static deployments are both Live on commit 640d0ef8790d594c8532aab64464509781fbe2ed.


## Production 2x4-only launch / 2x6 suspension — 2027-01-01

- Production-only change merged in PR #236; main commit: `ccbf03881a427b8420b861f2c2522aa1bd44ada2`.
- CI run #4200 passed (backend lint/build, database migrations, unit and PostgreSQL integration tests; frontend build and login/trust/Telegram UI tests).
- Production Supabase project `fukvhfrqafudqwnnuimq`: migration `20270101130000_production_2x4_only_lock_2x6.sql` applied successfully. The 2x6 programme is inactive and all three 2x6 packages are inactive. A database trigger rejects 2x6 purchase inserts and confirmation transitions even if active flags are accidentally toggled later.
- Production backend also hard-blocks 2x6 package catalogue exposure, package purchases, wallet/deposit-balance settlement, and 2x6 matrix API reads. Member and admin UIs show an inline SVG padlock and the message “2x6 Matrix — Coming Soon”; only 2x4 is offered for activation.
- Production data after migration: 2x4 remains active with 3 active package tiers and 30 matrix positions; 2x6 has 3 preserved package definitions, 0 active packages, 126 preserved placeholder nodes, 0 memberships and 0 purchases.
- Existing financial records were not rewritten: 5 package-purchase records (50 USDT total), 1 deposit intent (100 USDT), and no deposit-ledger entries, earnings, revenue, withdrawal requests or payout intents at this checkpoint. Existing package economics remain unchanged: 20% direct / 70% matrix / 10% administration.
- Demo project `ctrnkxqobheuuuxuzsxl` was not changed; its 2x4 and 2x6 programmes both remain active with 3 active packages each.
- Render production API deploy `dep-dcrqf9gjo6nc73bj4st0` and admin static deploy `dep-dcrqf9gjo6nc73bj4spg` are Live on the merged main commit. API startup logs showed normal service startup and no error-level logs after deployment.
- Payout sender-wallet / payment-receiver-wallet identity requirement remains unchanged and must continue to be enforced.


## My Matrix — complete 2x4 package economics under the diagram — 2027-01-01

- PR #237 introduced complete Starter, Growth and Elite package cards under the My Matrix diagram. PR #238 added precision-aware payout formatting and moved the breakdown section to full width below the diagram. Both are merged to production main; final main commit: `3f931cfb5f3152f6502bb6f66a0dfda6bbbca64d`.
- Both production PR CI runs passed, including frontend build/login/trust/Telegram UI tests, backend lint/build, migration validation, unit tests and integration tests (runs #4208 and #4220); the merge push CI run #4227 also passed.
- Each card reads its own package price, direct/matrix/admin percentages and per-level distribution from the authenticated `/api/packages/catalog` response. It does not hardcode settlement rules or alter prices, package upgrade eligibility, sponsor attribution, matrix placement, or financial accounting.
- Verified package economics in both production and demo: Starter 10 USDT (direct 2.00, matrix 7.00, admin 1.00); Growth 25 USDT (direct 5.00, matrix 17.50, admin 2.50); Elite 50 USDT (direct 10.00, matrix 35.00, admin 5.00). All use 20% / 70% / 10% split.
- Level distribution for each package: Level 1, 2 positions (#1–#2), 30%; Level 2, 4 positions (#3–#6), 25%; Level 3, 8 positions (#7–#14), 25%; Level 4, 16 positions (#15–#30), 20%.
- Exact level amounts: Starter 2.10 / 1.75 / 1.75 / 1.40 USDT; Growth 5.25 / 4.375 / 4.375 / 3.50 USDT; Elite 10.50 / 8.75 / 8.75 / 7.00 USDT. Growth uses three decimal places where required so displayed shares sum exactly to the 17.50 USDT matrix pool.
- Production Render API deployment `dep-dcrrqpmi0phs73cclddg` is Live on main commit `3f931cfb5f3152f6502bb6f66a0dfda6bbbca64d`.
- Demo Render API deployment `dep-dcrrpucaqiuc73agpg10` is Live on `demo/sandbox-environment` commit `e8fa61fe80b50f4567af54cb4249214112e45ceb`; this includes the precision and full-width-under-diagram UI updates from the preceding demo commits.
- Demo and production Supabase package catalog values were read-only verified. No database migration or financial record mutation was needed for this UI-only task. Production 2x6 remains locked; demo 2x6 remains unchanged and available in the demo environment.
