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

## 2026-11-28 engineering handoff — resume PR #47 / returning wallet → PIN → dashboard

**Start here. Do not restart or redesign the project.** Work in `RoyalFinTech/Zenith-protocol-`, production branch `main`, Render Royal Workspace. Current task is continuation of the returning-wallet authentication regression, not a new auth architecture.

### Current branch and changes
- PR #47: https://github.com/RoyalFinTech/Zenith-protocol-/pull/47
- Branch: `fix/returning-wallet-pin-route-modal-cancel-20261104`
- Latest code head: `2cb826d35907aa71b47f86345a2440a58a0f1568`
- PR is open and draft, not merged. CI PR run #1262 passed: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/46127604130.
- Source files changed in PR #47: `backend/scripts/build.mjs`, `frontend/index.html`, `frontend/src/wallet-bridge.ts`, `frontend/tests/login-wiring.test.mjs`.
- It prevents splash/onboarding from overriding returning-wallet routing, hides onboarding behind wallet selection, restores the returning login screen if the selector/signature flow is cancelled or incomplete, stops wallet polling when the server issues a PIN challenge, and provides an accessible cancel control on the pre-PIN returning-member panel.
- The four-digit PIN input is on the post-signature PIN challenge view (not on the first screen in the screenshot). That view submits to `/api/auth/pin/verify`; a session token is stored and the dashboard is opened only after backend verification succeeds. The wallet-signature route `/api/auth/verify` does not issue a returning-member session; it creates a PIN challenge without a token. `/api/auth/pin/setup` is only for accounts without an existing PIN and refuses to overwrite an existing PIN.
- Forgot PIN is now also visible on the PIN challenge view when the returning account already has a PIN. It calls the existing WhatsApp recovery flow, not a new shortcut. Cancelling recovery restores the same PIN challenge; on the earlier returning-member access screen, cancelling recovery restores the access screen. A wallet-only signature never bypasses PIN. PIN and recovery codes must never be asked for in chat.
- First-time account with no PIN sees CREATE PIN; it does not see Forgot PIN. Biometrics/passkeys remain disabled; do not re-add without a separate user request.

### Live infrastructure — read again before changes
- Render service `srv-dajmafdg1s2s73ba8k5g`, https://zenith-protocol-qvfe.onrender.com, Royal Workspace ID `tea-dadvf02d0e5s73eha320`, tracks `main`. Latest recorded live deploy is `dep-dbll4hflk1mc73ce0fe0` on runtime SHA `a3a302b78433bbd3c40e5fbb3ca7abb51b4cf5a0`; PR #47 has not been deployed. Recent startup logs show the API listening on port 10000, but no HTTP/auth acceptance was confirmed.
- Render config: root directory `backend`; build `npm ci && npm run build`; start `npm start`; auto deploy on commit; health-check path remains blank although `/health` exists in repo. Do not change unrelated settings.
- Supabase project `fukvhfrqafudqwnnuimq` was `INACTIVE` and then `COMING_UP` in latest reads on 2026-11-28. It has not yet been confirmed `ACTIVE_HEALTHY`. Do not attempt SQL/read-only table queries until status is `ACTIVE_HEALTHY`. The 2026-11-04 account and PIN-hash observations are historical and must be rechecked; no current account status is established.
- No Supabase restore, database mutation, Render setting/environment change, merge or production deployment was done in this continuation.

### Immediate next actions
1. Supabase now reports `ACTIVE_HEALTHY`. The 2026-11-28 read-only schema/migration and target-account checks are complete: Member role, PIN configured, zero failed attempts, no active PIN lock, one verified BNB Smart Chain wallet, zero active sessions and zero unexpired/unused PIN challenges. Proceed to the real desktop QR-wallet acceptance test; do not pause/restore or mutate the database.
2. Re-check Render service and latest deploy SHA in the correct Royal Workspace. Confirm no unexpected workspace/service drift.
3. Complete the real desktop QR-wallet acceptance test on BNB Smart Chain: click Connect Registered Wallet; connect/restore the registered wallet; approve the ownership signature; confirm the PIN screen appears; submit a test PIN privately in the app only; verify the server returns a token/session; confirm dashboard data hydrates. Never ask the user to disclose their PIN.
4. Verify wrong PIN leaves no application session, repeated failures respect backend lock limits, restart/cancel does not produce onboarding, and Forgot PIN/WhatsApp recovery works only when configured. Test recovery cancellation restores the active login/PIN challenge.
5. Once production DB and live-device acceptance are green, mark PR #47 ready, merge using the repo's permitted method, then monitor Render until deploy is `live`; verify deployed SHA, startup logs, and public `/health` and `/config/public` responses. Update these docs after the gate.
6. Continue other engineering TODOs from existing sections below only after the auth release gate; preserve financial/account records and don't do unrelated production mutation.

**Important:** GitHub Actions passing is not production acceptance. The branch is not live. Don't claim deployment or wallet → PIN → dashboard success until the real checks above are complete.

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

## 2026-10-30 continuation — PIN setup hardening PR #46 and remaining acceptance gates

- PR #46: https://github.com/RoyalFinTech/Zenith-protocol-/pull/46. Branch `fix/pin-setup-bypass-guard-2026-10-30`, based on current `main`. CI #1167 and #1168 passed; latest #1168 is green. Draft/open, mergeable, not merged/deployed.
- Security review found `/api/auth/pin/setup` could be called with a wallet-only challenge even when a member already had a PIN. The endpoint now locks both challenge and app user rows and returns 409 if a PIN hash exists. Integration coverage confirms the old hash remains unchanged. No existing PIN can be overwritten through this wallet-only route.
- Returning-member contract: wallet signature creates challenge only; PIN verify creates session. First-time no-PIN setup is allowed only for a valid, unused, unexpired challenge. Passkeys/biometrics remain optional.
- Do not merge/deploy until explicitly authorized because Render auto-deploys `main`.
- Remaining manual/infrastructure gates: operator phone test of wallet → PIN → dashboard; browser permission and real push receipt; iOS Home Screen acceptance; mobile/tablet/desktop visual QA; Render `/health` setting (currently blank, repo expects `/health`); dependency vulnerability remediation; financial/membership integrity audit.
- Push source exists for package purchase/activation and withdrawal lifecycle notifications. Web Push VAPID configuration/actual delivery not verified. Browser/OS permission cannot be silently granted by application code.
- Resend domain `zenitprotocol.com` currently reports `failed` with DKIM, SPF MX/TXT and return-path CNAME records failing. Confirm domain ownership before modifying DNS; do not assume `ZinetProtocol.com` or any domain is controlled by the operator.
- Supabase project ref `fukvhfrqafudqwnnuimq` appears `INACTIVE`; read-only tables/advisors could not be retrieved (`Database is possibly not accessible at the moment`). Do not make integrity claims until authorized DB access is restored and queries succeed.
- Direct HTTP smoke tests failed at environment DNS resolution; no production HTTP success claim. Render connector confirms service live on `d290b18`, no setting changes made. No production records/secrets/settings were modified.

---

## 2026-10-29 continuation update — PIN gate merged and deployed

PR #43 (`https://github.com/RoyalFinTech/Zenith-protocol-/pull/43`) was squash-merged as `d290b18be0523b48056184e764bc66a1f2367bcb`. Render deployment `dep-dbhrkj7avr4c73and4vg` is **LIVE**. Build succeeded at 21:28:57 UTC; Render reported the service live at 21:29:49 UTC and logged `Zenit API listening on 0.0.0.0:10000`.

CI run #1143 passed frontend build, login-wiring and trust-UI tests; backend lint, admin-provision guard, bundle syntax guard, migrations, unit tests and integration tests passed on source/test checkpoint `1b9c4c8c58bfd69862a3d34bec3245b4790e8119`. The merge contains documentation-only changes after that tested source checkpoint.

The returning-member path now requires wallet signature plus backend PIN verification/setup before issuing an application session. No token or private profile payload is returned from the wallet-signature challenge endpoint. Unknown wallets without a valid registration handoff are rejected rather than silently inserted. The PIN modal cannot be skipped; passkeys/biometrics remain optional. Splash readiness is persisted and idempotent. The local SVG financial-workspace artwork and repository logo replacement are deployed, but visual acceptance on real phones/tablets is still pending.

**Important unverified items:** the available web-fetch tool cannot open the public homepage or `/health`, so direct HTTP smoke checks are not confirmed. The Render service health-check path is still blank while `render.yaml` says `/health`; the available Render connector does not provide a service-setting update action. Use the authorized Render dashboard/operator path for that targeted correction. Real-device acceptance of the actual registered wallet → PIN → dashboard flow remains required; do not claim the user journey is fully verified yet.

Render build logs reported 9 dependency vulnerabilities (3 moderate, 3 high, 3 critical); no forced dependency upgrades were applied. No production account, wallet, session, financial, membership, ledger, admin or Supabase records were intentionally changed.

**Next actions:** (1) ask the operator to test the deployed returning-wallet/PIN flow on their phone and report the exact screen/result; (2) correct the health-check path via Render dashboard; (3) perform responsive visual QA; (4) improve shared branded success/error status cards; (5) complete real-phone push notification delivery acceptance; (6) continue read-only financial/membership integrity audit. Never reset the existing account or alter production financial history for testing.


---

# ZENIT Protocol — Engineering Handover for Next Chat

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

**Handover timestamp:** 2026-10-09 00:48 UTC (registration failure fixed and deployed)
**Repository:** `RoyalFinTech/Zenith-protocol-`  
**Production branch:** `main`  
**Production Render workspace:** Royal's Workspace (`tea-dadvf02d0e5s73eha320`)

> Continue from this exact state. Read this file, then review the top sections of `ENGINEERING_PROGRESS.md` and `DEPLOYMENT_STATE.md` before making changes. Use repository source as the truth; do not rely only on prior chat summaries. Do not claim a fix is live unless Render shows the expected commit as `live`.

## 1. Current state at handover

## 1A. Fresh repository + Render verification — 2026-10-08 23:57 UTC

This section records a new read-only verification pass made for the requested next-chat handoff. It does not replace the detailed historical engineering record below.

- **Repository:** `RoyalFinTech/Zenith-protocol-`, default/production branch `main`. The pre-refresh main tip was `a4db4bf41380667263de1d68ff73fffe46c6bccf`; subsequent commits from this pass are Markdown-only changes to the three handoff/status files. Re-resolve HEAD at the start of the next chat.
- **Render workspace:** Royal's Workspace, ID `tea-dadvf02d0e5s73eha320`.
- **Render service:** `Zenith-protocol-`, ID `srv-dajmafdg1s2s73ba8k5g`, URL `https://zenith-protocol-qvfe.onrender.com`, dashboard `https://dashboard.render.com/web/srv-dajmafdg1s2s73ba8k5g`.
- **Latest deployment confirmed by the live service's deploy list:** `dep-db42kho473hc7382h9j0`; status `live`; runtime commit `924a18099ce402c87ac276362f5140d4626b0a85`; finished `2026-10-08T23:43:50.537827Z`. No newer deployment appeared in the list during this verification. Do not mistake newer Markdown commits on `main` for a new application runtime.
- **Current Render settings read from the service:** branch `main`; auto-deploy enabled on commits; root directory `backend`; build command `npm ci && npm run build`; start command `npm start`; health-check path is blank. Repository `render.yaml` specifies `/health`, and backend source implements `GET /health`. Root-directory and health-path drift are still unresolved.
- **CI evidence:** the prior handover records PR #33 run `#961`, main run `#962`, and latest main run `#964` as passed before that documentation checkpoint. This pass did not run a new build or test suite; all commits made here are documentation-only. Do not claim this refresh itself has fresh runtime test evidence.
- **Database safety boundary:** the last recorded 2026-10-08 production-slate checkpoint reported zero rows in the named user/auth/wallet/push/financial tables listed below, but this pass did not re-query Supabase and cannot guarantee the counts are unchanged. No database query, insert, delete, migration, wallet action, or admin provisioning was performed in this pass. Re-check with read-only counts before any data cleanup; never repeat a destructive reset merely to reproduce a prior test state.
- **No production runtime state was changed by this handoff refresh.** The three files being maintained are `ENGINEERING_PROGRESS.md`, `DEPLOYMENT_STATE.md`, and this handoff. The root-directory misconfiguration means documentation-only root changes do not trigger Render auto-deploy.


### GitHub and CI
- **Main tip observed before this refresh:** `a4db4bf41380667263de1d68ff73fffe46c6bccf` (`docs: link current engineering handoff and release gates`, 2026-10-08 23:54:16 UTC). It superseded `b24844e...` through documentation-only commits: `1fdac8d...` added this handoff, `d30d98b...` updated `ENGINEERING_PROGRESS.md`, and `a4db4bf...` updated `DEPLOYMENT_STATE.md`. This refresh also changes only Markdown. Resolve the live `main` HEAD again on the next chat rather than treating any prior docs SHA as the current tip.
- Runtime fix merged through **PR #33**: `924a18099ce402c87ac276362f5140d4626b0a85`.
- CI: PR run **#961** passed all frontend and backend gates; main-branch run **#962** passed for the PR #33 runtime merge; latest main run **#964** passed for commit `b24844e...`.
- The country-picker code change has been merged. Do not recreate the PR or revert it.

### Render production
- Service: `Zenith-protocol-`
- Service ID: `srv-dajmafdg1s2s73ba8k5g`
- Workspace ID: `tea-dadvf02d0e5s73eha320`
- URL: `https://zenith-protocol-qvfe.onrender.com`
- Render dashboard: `https://dashboard.render.com/web/srv-dajmafdg1s2s73ba8k5g`
- Branch: `main`; auto-deploy set to `yes`; root directory currently `backend`; build command `npm ci && npm run build`; start command `npm start`.
- Latest verified live deployment: **`dep-db42kho473hc7382h9j0`**, status `live`, runtime commit **`924a18099ce402c87ac276362f5140d4626b0a85`**, finished `2026-10-08T23:43:50.537827Z`.
- Render build script confirmed it builds and bundles the sibling frontend into `backend/frontend-dist` before serving. This deploy was triggered because PR #33 included a meaningful change under `backend/`.
- Do not confuse the latest documentation-only `main` SHA (`b24844e...`) with the latest deployed runtime SHA (`924a180...`). That distinction is expected; later commits only updated Markdown files.

### Production database / data safety
- Supabase project ref: `fukvhfrqafudqwnnuimq`.
- Backend auth is custom wallet-signature nonce/challenge + server JWT/session + hashed 4-digit PIN + WebAuthn/passkeys; do not replace it with Supabase Auth or invent alternate auth.
- The 2026-10-08 production-slate checkpoint recorded zero rows in the key tables: `app_users`, `admin_users`, `wallet_accounts`, `active_sessions`, `active_wallet_handoffs`, `webauthn_credentials`, `push_subscriptions`, `notifications`, `package_purchases`, `matrix_memberships`, `withdrawal_requests`, `ledger_transactions`, `pending_registrations`, and `pin_reset_challenges`. The WhatsApp/auth schema migration was applied without intentionally creating member or financial records. These are the last recorded counts, not a promise that nobody has registered since; re-check read-only counts before any future destructive operation.
- The picker/logo release made no database, wallet, authentication, package, withdrawal, ledger, membership or admin-state changes.
- First-admin provisioning remains intentionally operator-controlled. Never seed or create an admin automatically.

## 2. Recent country-picker / logo incident — what happened and what is fixed

The user repeatedly reported that the WhatsApp country-code dropdown displayed only Pakistan, the flag was missing, and the WhatsApp logo looked wrong. Three separate issues were found across the attempts:

1. **Initialization-order bug (PR #32):** the registration picker was called before `WHATSAPP_COUNTRIES` (`const`) and its helper functions were initialized. This threw a temporal-dead-zone `ReferenceError`, leaving only the static Pakistan fallback and potentially interrupting later frontend event wiring.
2. **Option markup bug (corrected in PR #33):** the first patch's string-builder for dynamic `<option>` markup was not reliably valid. PR #33 changed it to a template string producing valid HTML and added tests/build checks so a malformed generator or one-country list fails CI/build rather than shipping silently.
3. **Deployment/build-root bug:** Render's configured `rootDir=backend` means frontend-only commits can be ignored for auto-deploy purposes. PR #32 changed frontend files and was not deployed; Render continued to serve the old bundle. PR #33 included a meaningful backend build-script change, which triggered the deployment and brought the corrected frontend bundle live.

### Current picker implementation
- `frontend/index.html` owns the main UI and WhatsApp picker logic.
- Pakistan (`PK`, dial code `+92`) remains the first/default country.
- The list currently contains **211 country/territory entries**.
- The selected country flag uses image assets like `https://flagcdn.com/w40/pk.png`, with an emoji fallback if the image cannot load.
- The country code display updates on country selection; profile and PIN-recovery picker paths share the same helper set.
- `frontend/public/whatsapp.svg` now contains the WhatsApp brand glyph rendered as a white glyph on the green WhatsApp background styling. The UI enlarges and strengthens its green brand container so it is visible.
- `backend/scripts/build.mjs` includes a fail-closed contract validating a country list of at least 200 entries, that the registration picker binding follows helper initialization, that the flag helper is present, and that the WhatsApp SVG has the expected title/path. It validates the frontend artifact before copying it to `backend/frontend-dist`.
- Frontend regression tests check country list breadth, valid country option markup, initialization order and WhatsApp SVG; CI also checks the build script syntax.

### Relevant commits and release history
- PR #32 merge (picker helper/order and flag/logo updates): `9840698902798c7566634ef69bbed0b2dcd640f4`. CI passed but this was not the deployed bundle because only frontend/test paths changed.
- PR #33 merge (fix generated option markup; add bundle contract in `backend/scripts/build.mjs`): `924a18099ce402c87ac276362f5140d4626b0a85`.
- Render deployment `dep-db42kho473hc7382h9j0` confirmed `live` on PR #33 merge at 23:43:50 UTC.
- Documentation is now updated at the top of `ENGINEERING_PROGRESS.md` and `DEPLOYMENT_STATE.md`; keep those Markdown checkpoints current.

### Acceptance still needed
The live Render build is verified, but the next Chat should still ask the user to hard-refresh/close and reopen the app, then inspect the live registration form in a real browser/device. Confirm that selecting countries other than Pakistan changes the displayed flag and dial code, and that account creation still proceeds with WhatsApp both blank and filled (do not create production test accounts without operator intent). If the user still sees Pakistan-only options after a fresh reload, inspect the actual live response/cache and browser console rather than making another blind source patch.

## 3. Authentication and registration behavior — preserve this

- Email address remains mandatory for registration; **email verification was intentionally removed** as a registration gate because the user does not currently have a controlled, verified sender domain. Do not re-add email verification or block registration on Resend/MailerSend configuration.
- WhatsApp number is optional at registration. The user wants a friendly reminder if omitted, describing the usefulness for PIN recovery, with an option to continue without it.
- PIN recovery is only allowed when the requested WhatsApp number matches the number stored on an existing account. Unknown numbers must not receive usable recovery codes. Unknown identities result in non-verifiable challenges; the server is authoritative.
- Recovery uses a six-digit one-time code, then a new four-digit PIN and confirmation. A successful reset revokes old sessions and creates a fresh session. Rate-limits and audit events are implemented.
- User requested Pakistan first/default in country selection. Gambia (+220) may be in the country list, but must not be the default or placeholder.
- User wants the official WhatsApp logo/glyph, not a generic phone-like mark; the SVG and brand container updates have shipped in PR #33.
- The `Create Account` button previously had a separate failure: code called `internationalWhatsAppValid()` before that helper existed, causing a ReferenceError when a number was entered; availability checking could also block submission while waiting. A helper, delegated action wiring, and server-authoritative availability behavior were added and tested in commits around `9992d3c` and `6dd208e`. Do not regress this wiring.
- Registration uses a short-lived server-side pending registration and one-time wallet handoff token; the wallet signature remains the authentication boundary. Returning users must not be forced through new registration.
- Existing-wallet flow: splash → auth determination/onboarding → connect wallet/login or phone biometrics → authenticated dashboard. Successful WebAuthn/biometrics routes directly to dashboard.
- Wallet connector integration lives in `frontend/src/wallet-bridge.ts` and uses Reown AppKit/WagmiAdapter on BNB Smart Chain (chain 56); `/api/wallets/bind` remains backend controlled.
- Do not save PINs in browser registration drafts or localStorage.

## 4. Email and WhatsApp delivery configuration

- Email provider code remains in the backend (Resend/MailerSend API/SMTP) for future transactional messages, but email config must not block server boot or user registration. No sender domain is confirmed operator-owned and verified. Do not treat `zenitprotocol.com` as owned or `onrender.com` as a mail sender domain.
- MailerSend WhatsApp sending is implemented, but sending requires an enabled WhatsApp add-on, a connected WhatsApp Business sender, approved templates, and a token with `whatsapp_full` scope. Expected configuration includes `MAILERSEND_WHATSAPP_FROM`, `MAILERSEND_WHATSAPP_PIN_RESET_TEMPLATE_ID`, and `MAILERSEND_WHATSAPP_UPDATE_TEMPLATE_ID`.
- The user has not supplied/confirmed a sender identifier or the required approved templates yet. Do not invent sender IDs, templates, or API credentials; continue with safe placeholders/config documentation until the operator provides them.
- The user previously pasted email-provider credentials into chat. Do not repeat them, store them in Git/docs, or ask them to paste secrets again. Recommend revoking/rotating any credential that remains active and have the operator enter secrets directly in Render/MailerSend.

## 5. Project and design requirements

- Product: **ZENIT Protocol**, digital wealth/network app. Repository: `https://github.com/RoyalFinTech/Zenith-protocol-`.
- Primary style: premium dark + gold financial interface. Gold for primary actions; green only for semantic WhatsApp/connected/success states. Avoid changing unrelated styling while fixing bugs.
- Official logo path: `frontend/public/zenit-logo.png`.
- User asked for thorough quality checks across desktop, tablet, iPhone/Android, and modern browsers; mobile content must not overflow or overlap.
- They prefer exact root-cause analysis and end-to-end source testing over superficial patches. Report verified facts only and distinguish CI/source proof from real-device acceptance.
- No unnecessary redesign while debugging, and do not alter accounting/settlement/withdrawal logic when addressing frontend-only bugs.

## 6. Outstanding engineering queue — do next in this order

### P0 — Confirm user-visible country picker after live deployment
1. Re-read the top current entries of `ENGINEERING_PROGRESS.md` and `DEPLOYMENT_STATE.md`.
2. Verify GitHub `main`, Render service configuration and latest live deploy again. Expected runtime SHA is PR #33 merge `924a18099ce402c87ac276362f5140d4626b0a85`; later documentation-only commits can advance main without changing runtime.
3. Ask the user to hard-refresh or reopen `https://zenith-protocol-qvfe.onrender.com` and confirm the dropdown. They should see many countries in the open dropdown, a visible Pakistan flag, changed flag/code when selecting another country, and the WhatsApp glyph shown clearly.
4. If still wrong, gather browser console errors and verify the actual served frontend bundle/cache. Avoid repeating prior patches without new evidence.

### P1 — Permanent Render root-directory cleanup
- Current drift: Render service setting has `rootDir=backend`; this is why frontend-only commits didn't deploy.
- Desired service config: repository root as service root, build command `cd backend && npm ci && npm run build`, start command `cd backend && npm start` (or the equivalent accepted by Render with root directory at repo root).
- This requires changing the existing service configuration in the Render dashboard/operator interface; the available connected Render tool surface can read service details but does not expose a root-directory update operation.
- Before changing, inspect current config and plan a safe cutover. Do not create a duplicate service. Afterward, trigger/observe deploy and verify the same URL and health.

### P1 — Reconcile Render health-check drift
- Repository `render.yaml` says `healthCheckPath: /health`, while the actual service setting currently reads blank. Backend implements `GET /health`.
- Set/check the Render health path during the root-directory cleanup if possible; verify successful health checks without changing other unrelated production settings.

### P1 — Real-device push acceptance
- Push implementation and member self-test are in source. Actual production `push_subscriptions` was last recorded as 0 at the slate checkpoint, so no real phone delivery has yet been demonstrated.
- Test on a real supported device/browser with explicit permission, create the subscription, confirm backend persistence, use the authenticated self-test, and record that a notification actually arrives. Check iOS/iPadOS installed-web-app requirements as relevant. Do not claim accepted before device evidence.

### P1 — MailerSend WhatsApp sender setup
- Continue only after the operator supplies a legitimate sender identifier and configures approved templates/token scope in MailerSend. Then use a controlled account to test PIN recovery delivery and security-update template behavior.
- Confirm that unknown/non-matching numbers cannot receive an actionable reset and that registered number matching is exact after normalization.

### P2 — Financial/data integrity and release hygiene
- Continue the previously established read-only audit of package settlement, ledger, matrix, withdrawal idempotency, and historical-record integrity. Never rewrite old production financial or membership rows to make the current UI look consistent.
- Keep admin provisioning operator-authorized. No auto-admin creation.
- Review remaining accessibility/mobile/browser regressions and update docs after each meaningful gate.

## 7. Commands/checks the next Chat should use

From repository root, if a working checkout is available:
```bash
cd frontend
npm install --no-audit --no-fund
npm run build
npm run test:login
npm run test:trust-ui

cd ../backend
npm ci --no-audit --no-fund
npm run build
npm run lint
npm test
npm run test:integration
```
The backend build script already runs/bundles frontend into `backend/frontend-dist` and asserts the country picker contract. CI #961 (PR #33) and main CI #962 / latest main CI #964 are recorded successful at handover.

## 8. Change-management rules

- Preserve production branch `main`; use a focused branch + PR for code changes, review the diff, wait for CI and merge only once green.
- Never claim Render is live based only on a GitHub merge. Verify deployment status + deployed SHA in **Royal's Workspace**.
- Render currently ignores frontend-only commits due `rootDir=backend`; include a meaningful backend build/contract change only when it is genuinely required, and still pursue the permanent configuration cleanup.
- After each completed gate, update `ENGINEERING_PROGRESS.md` and `DEPLOYMENT_STATE.md`. Keep the newest status at the top and avoid leaving contradictory old checkpoints unqualified.
- Do not store secrets in the repository or this handover.
- Production user/database records are sensitive. Inspect read-only first and get explicit approval before destructive data actions.
- Current known open items are deployment/config/device acceptance and provider setup—not the just-merged country-picker code itself.

## 9. First message to the next ChatGPT

Continue the ZENIT Protocol engineering work from this handover. First verify current `main`, read the top of `ENGINEERING_PROGRESS.md` and `DEPLOYMENT_STATE.md`, and confirm Render's live deployment in Royal's Workspace. PR #33's WhatsApp country-picker fix is already deployed live on commit `924a18099ce402c87ac276362f5140d4626b0a85`; do not repeat its code changes. Help the user validate the visible picker after hard refresh, then prioritize permanent Render root-directory/health-check cleanup, real-device push acceptance, and WhatsApp sender setup while preserving wallet authentication and financial data integrity. Update both engineering Markdown files after each gate.


## 10. Additional frontend acceptance items from the user's continuing brief

Alongside the current country-picker acceptance gate, preserve the user's broader frontend requirements when validating the live site:

- The user previously reported mobile onboarding content that was oversized/overlapping, a splash screen that appeared absent, and uncertainty about the returning-member Connect Wallet/login route and its biometrics option. Verify the present source and real rendered behavior before deciding these are still broken or already fixed; do not implement mock wallet/auth flows.
- Returning users with an existing wallet should retain the intended login/biometrics path into the dashboard, while new users use the real backend registration/wallet-handoff flow. Do not regress the wallet signature/session boundary.
- The desired visual system is premium dark + gold, with gold primary actions and semantic green reserved for WhatsApp/success/connected states. Validate actual rendered button colors and spacing rather than relying on source descriptions. Check phone-sized layouts and desktop/tablet breakpoints without unnecessary redesign.
- Keep the current P0 country-picker test first: user must hard-refresh/reopen the live site, then confirm the open dropdown shows the full list, the visible image flag updates with selected country, the dial code changes, and the WhatsApp glyph is clear. If any symptom remains, collect browser console and served-bundle evidence before patching.


## 2026-12-03 — Current returning-wallet login release status

Latest main release 5ca40832bfe1ede0639c9fdc74ce1adda3753df2 is live on Render deployment dep-dc8ri0cipgvc739mfp40; CI run 47177575371 passed frontend and backend jobs. It adds finite timeouts across the returning-wallet authentication handoff and restores the login button when the wallet selector has hidden the login modal. Render confirmed frontend bundle creation, API listener startup, and deployment live status.

The outstanding acceptance test is the user's real desktop MetaMask QR → phone approval → ownership signature → PIN → dashboard journey. Do not bypass wallet signature or PIN, and do not mark this gate complete until that journey is observed. If it still fails, collect the exact timeout/error and browser Console + Network failures. Public HTTP/browser rendering could not be independently fetched by this session; Render health-check path remains unconfigured. No production records were reset or changed.


## PR #61 — Accessible matrix guidance release (2026-12-04)
- PR #61 (`fix/matrix-guidance-accessibility`) was squash-merged to `main` as `456fda4082f4db23616e2e4cb5e58014c4235e2b` (`fix(frontend): preserve accessible matrix guidance text`).
- Main-branch GitHub Actions run `47405722670` completed successfully; frontend and backend jobs both passed.
- The change removes CSS-generated replacement copy that hid real matrix guidance text (`font-size: 0` plus `:after` content). Guidance remains real, selectable DOM text for assistive technology, translation, copy/paste and responsive styling; regression coverage asserts the real text and absence of the hiding hack.
- Render service `srv-dajmafdg1s2s73ba8k5g` deployed this exact SHA in deployment `dep-dc9h2i2fngtc73f6taa0`. Render events show build and deploy succeeded at 2026-12-04 19:17:31 UTC; startup log confirms `Zenit API listening on 0.0.0.0:10000` and Render marked the service live. Deployment used the existing build cache (`clearCache:false`).
- Render automatic deployment did not create an event for this main push; a controlled deployment was triggered only after confirming CI success and no automatic deployment had started. Root cause of missed GitHub-to-Render event delivery remains unknown; do not infer a webhook cause.
- Verification boundary: Render build/deploy/startup are verified, but public `/` and `/health` URLs could not be fetched from this session (web fetch returned inaccessible URL). No live browser visual check, API health response, CORS check or real-device flow is claimed. Service `healthCheckPath` remains blank despite `render.yaml` declaring `/health`; configuration drift is open and was not changed.
- Build still emits the existing Vite large-chunk warning (including chunks above 500 kB). Treat bundle splitting/performance work as a separate, measured follow-up; do not silence the warning by merely raising the limit.
- No production member, financial, wallet, PIN, session, ledger, staff or admin records were changed.


## Continuation update — 2026-12-04 (PR #63 / #64)

- Current main SHA: 85ef0d3d33f7f91e6c1ab80696725746508e20ed.
- PR #63 merged: API base URL normalization (commit 2191bce1ab15bb60dc4e283d82145059f0ed6579); both PR CI jobs passed.
- PR #64 merged: returning-login Cancel no longer reloads into the same route; it presents an accessible “Sign-in paused” state with a retry button. Pending PIN challenge cannot be dismissed to bypass verification. It does not disconnect wallet or clear a server-authenticated session. Both PR CI jobs passed.
- Main post-merge Actions run 47422793302 had frontend passed and backend in progress at last inspection. Recheck before any production deployment.
- Render API service remains on live SHA 456fda4082f4db23616e2e4cb5e58014c4235e2b (PR #61). No Render event for PR #63/#64 was seen through 2026-12-04 20:55 UTC despite auto-deploy enabled. Do not assume production contains these commits. Once main CI is green, check auto-deploy; if still absent, use controlled deploy and verify exact SHA.
- Source-level UI audit: 121 buttons; no implicit-submit button inside forms; all images have alt attributes; iframe titles present; dynamic referral code/link inputs have accessible labels. This does not replace browser testing.
- Next member-side priorities: verify normalized API requests on production after deployment; browser-test returning-login cancel/retry; run full desktop and mobile wallet → ownership signature → PIN → dashboard hydration; validate all dashboard actions and mobile sidebar; perform physical-device push delivery test.
- Open gates: no live public HTTP/browser/CORS or real-device acceptance yet; Render healthCheckPath blank while render.yaml declares /health; large Vite chunks remain; push phone delivery pending; sender domain needs operator-controlled domain and credentials.
- Admin bootstrap remains separate and unprovisioned: user-provided initial admin email is zenithprotocolwallet@gmail.com; database had zero admin accounts at last read-only check. Do not ask user to share password in chat, do not rely on paid Render Shell; design a safe one-time environment-variable/bootstrap flow only after primary member-side work is progressing.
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

# 2026-12-05 continuation — WalletConnect CI repair and decentralized architecture direction

## Verified repository checkpoint

- Repository: `RoyalFinTech/Zenith-protocol-`; production branch: `main`; Render workspace: **Royal Workspace**.
- PR #78 is merged and records the preceding dashboard/wallet-logo release.
- PR #80 was squash-merged to `main` as `07a3ffbc107c13b9073eb7b377240f95e639aa5c`. It adds the local WalletConnect SVG and regression assertion.
- Initial PR #80 workflow #1673 failed only in frontend `test:trust-ui`: the test still expected the old CDN URL. Backend checks passed.
- That stale test assertion was corrected in commit `5320cb84e9e46131eae62968bd5792f604310018`. Workflow #1674 (run ID `47452863751`) passed both frontend and backend jobs before merge.
- PR #79 was closed as a duplicate in favor of the passing PR #80. Do not reopen or merge the duplicate.
- Render auto-deploy is enabled on `main`, but the latest observed live deployment remained SHA `f1174e604c910cf7a3ee9620efc90a5280bf7975` (`dep-dc9knfom7kps73aeg22g`) after the merge. The merge SHA `07a3ffbc107c13b9073eb7b377240f95e639aa5c` was not yet observed live. Recheck Render; do not manually trigger while auto-deploy is enabled. Do not claim the WalletConnect change is live until exact SHA is confirmed.

## Decentralization direction from the operator

The operator wants ZENIT to progress from a blockchain-connected hybrid application toward a genuinely verifiable, progressively decentralized ecosystem. This is a long-term engineering objective, not authorization to deploy a contract or change production financial behavior immediately.

Current system truth:
- BNB Smart Chain, chain ID 56, is integrated.
- The backend verifies relevant USDT transfer events for package settlement.
- Supabase/backend continue to own member identity, wallet-signature/PIN session authorization, matrix placement, accounting/ledger state, withdrawal review, notifications and staff operations.
- No deployed ZENIT-owned smart contract, verified contract address or independent contract audit has been established in this checkpoint.

Required direction:
1. Start with a documented inventory of on-chain/off-chain responsibilities, financial invariants, trust assumptions and threat model.
2. Improve transaction evidence and reconciliation: chain ID, tx hash, block/log identity, token contract, exact amount, confirmation/finality policy, idempotency and reorg handling.
3. Build any Solidity contract as an isolated testnet proof of concept first; choose the final toolchain after a reproducible prototype.
4. Require unit/integration/fuzz/invariant testing, independent audit, verified source, multisignature administration, emergency controls and a controlled migration plan before mainnet use.
5. Progressively decentralize only those deterministic operations that benefit from on-chain enforcement. Keep PINs, credentials, personal/member information and session secrets off-chain.
6. Do not claim full decentralization, a ZENIT smart-contract deployment or an audit until each is independently verified.

## Immediate continuation checklist

- Check Render auto-deploy for merge SHA `07a3ffbc107c13b9073eb7b377240f95e639aa5c`; verify exact live SHA and all three local wallet SVG URLs before claiming production completion.
- Continue desktop/tablet/mobile visual and interaction QA.
- Complete real desktop QR and mobile wallet authentication: wallet ownership signature → mandatory four-digit PIN → dashboard. Biometrics/passkeys remain non-mandatory/frozen per the current authentication handoff.
- Test actual phone push permission and delivery.
- Continue Render health-check drift, secure first-admin bootstrap, sender-domain verification using only an operator-controlled domain, measured bundle splitting and dependency audit.
- Begin decentralization Phase 0 only after the wallet-logo release gate is resolved; no production contract deployment or financial migration without explicit approval.

No production member, wallet, PIN, session, financial, ledger, referral, staff or admin records were changed by this documentation and test correction work.


## 2026-12-05 continuation — PR #82 merged; Render frontend auto-deploy root cause found

- PR #82 was squash-merged to `main` as `ae92c7cc3f7f64039f0f485ab947f6ef8e17bad3`. Workflow #1688 / run `47453296787` passed both frontend and backend jobs. The decentralization roadmap is now in the main branch.
- PR #80's WalletConnect local asset change remains merged as `07a3ffbc107c13b9073eb7b377240f95e639aa5c`; however, Render's latest confirmed live SHA is still `f1174e604c910cf7a3ee9620efc90a5280bf7975`. Do not tell the operator WalletConnect is live yet.
- Root cause identified: Render service rootDir is `backend`, but the wallet UI and assets are under `frontend/`. The backend build script explicitly bundles the sibling frontend, but Render's root-directory autodeploy detection ignores changes outside `backend/` unless build filters include them. Proposed repo-side change adds `buildFilter.paths: [backend/**, frontend/**]` to `render.yaml`.
- This does not update live service settings automatically unless the service is connected to the Blueprint and the change is synced. Confirm Blueprint linkage; otherwise apply the two included paths in Render Dashboard → service Settings → Build & Deploy → Build Filters. Verify the resulting service configuration before claiming the auto-deploy issue is fixed. Keep rootDir/build/start commands unchanged.
- Render service remains `autoDeploy=yes`, rootDir `backend`, live `healthCheckPath` blank; `render.yaml` expects `/health`. Do not change healthCheckPath in the same operation.
- Public app and wallet asset URLs could not be fetched from this environment. No live visual/browser, wallet QR/mobile handoff, mandatory PIN/dashboard, or physical-phone push acceptance is claimed.
- No production member, wallet, PIN, session, financial, ledger, withdrawal, staff or admin records were changed.

Next steps:
1. Review/merge the build-filter PR after CI; apply/sync the filter in Render and verify the exact live SHA for the WalletConnect release.
2. Confirm all three wallet SVGs over HTTP and visually in desktop/mobile browsers.
3. Continue desktop/tablet/mobile QA and returning-member wallet ownership signature → mandatory PIN → dashboard tests; keep PIN/OTP entry private to the user's device.
4. Complete real-device push notification receipt acceptance.
5. Resolve the separate Render `healthCheckPath` drift only after verifying `/health` behavior.
6. Continue sender-domain verification, safe first-admin provisioning, dependency/chunk audit and Phase 0 decentralization inventory/threat model.


## 2026-12-05 continuation — Render filter PR merged; decentralization Phase 0 inventory started

- PR #83 merged to `main` as `26e5046646406920c624b6a13d943394761d36b5`. Repository `render.yaml` now includes `backend/**` and `frontend/**` build-filter paths; existing rootDir `backend`, build command and start command remain unchanged.
- Merge workflow #1696 / run `47455052606`: frontend job passed; backend lint and admin-provision checks passed, but backend production bundle build was still running at the time of the last check. Confirm full workflow success before declaring all checks green.
- Render's live service details still show autoDeploy enabled, rootDir `backend`, blank `healthCheckPath`, and no buildFilter fields. The Blueprint/dashboard sync has not been confirmed. Apply/sync the build-filter paths through the existing Render configuration, then verify the service settings. Do not create a duplicate service or manually trigger deploy while autoDeploy is enabled.
- Latest confirmed live SHA remains `f1174e604c910cf7a3ee9620efc90a5280bf7975`; PR #80 WalletConnect change at `07a3ffbc107c13b9073eb7b377240f95e639aa5c` is not verified live. Check Render after filter sync and confirm exact deployed SHA and the three wallet assets.
- New static source inventory: `docs/DECENTRALIZATION_INVENTORY_2026-12-05.md`. It maps current backend/database trust boundaries, documents BNB Chain USDT receipt/event checks, and identifies missing structured settlement evidence and reorg reconciliation as Phase 1 priorities. No ZENIT-owned deployed smart contract or independent audit was verified. No financial behavior or production records were changed.

Next steps:
1. Finish checking workflow #1696; if backend build/tests pass, record the successful terminal result.
2. Sync Render build filters and verify live service settings; then verify WalletConnect release deploy SHA and asset URLs.
3. Continue browser/device QA for returning-wallet signature → mandatory PIN → dashboard, responsive layouts, and real phone push delivery.
4. Resolve `healthCheckPath` drift separately after verifying `/health`.
5. Design Phase 1 evidence storage/indexer in shadow mode, with block hash/log index/canonical reorg handling. Do not alter historical financial records or let the shadow indexer mutate accounting.
6. Continue controlled first-admin provisioning, operator-controlled email sender verification, and financial/ledger integrity review.


## 2026-12-05 continuation — CI green; Phase 1 evidence foundation opened

- PR #84 merged to `main` as `a445fe9f484a44fb7288a5556553c26f732de863`. Post-merge workflow #1704 / run `47455605236` is now fully successful across frontend and backend, including production build, disposable database migrations, unit and integration tests.
- Phase 1 work is on `feat/phase1-settlement-evidence-schema`, based on the Phase 0 merge. It adds migration `20261205010000_chain_settlement_evidence.sql` and design note `docs/PHASE1_SETTLEMENT_EVIDENCE_2026-12-05.md`. The table is an additive, RLS-protected evidence store with chain/tx/block/log coordinates and token transfer details. It is not yet written by application code; no backfill, indexer, reorg watcher, financial mutation or contract deployment is included.
- Next: inspect PR diff, run CI, review migration constraints/compatibility; then implement typed shadow-only ingestion and canonical block-hash reconciliation with independent RPC cross-checks. Add replay, duplicate log, same transaction distinct logs, race, provider disagreement and reorg tests. Never let shadow evidence mutate ledger, membership, balance or withdrawal state.
- Render production blocker persists: workspace Royal Workspace, service `srv-dajmafdg1s2s73ba8k5g`, branch main, autoDeploy enabled, rootDir backend, no visible live build filters, healthCheckPath blank. Latest confirmed live SHA `f1174e604c910cf7a3ee9620efc90a5280bf7975`; WalletConnect local asset change remains not verified live. Operator must sync/apply `backend/**` and `frontend/**` build filters through existing Blueprint or Dashboard, then verify live service settings and deploy SHA. Do not create a duplicate service or manually trigger while autoDeploy is enabled.
- Main post-merge CI is green. No production member/financial data changed.


## 2026-12-05 continuation — Render filters applied; PR #85 merged

- Operator completed the Render Build Filters step. Live service inspection confirms included `backend/**` and `frontend/**`, ignored paths empty, autoDeploy enabled on `main`, rootDir `backend`, and existing build/start commands preserved.
- PR #85 passed CI run `47456797425` on both frontend and backend and was squash-merged to `main` as `3960573e9a364de5dc3fd4c5d0d6e4dc0d127405`. It adds the additive `chain_settlement_evidence` table, RLS/backend-only access controls, uniqueness constraints, integration checks and Phase 1 design note.
- Render auto-started deploy `dep-dc9m5lm7bikc73907i4g` for the merge SHA; last observed status `build_in_progress`. Main push CI `47458760209` was also still running. Continue polling; do not claim live until the exact SHA is reported live.
- CI migration validation used a disposable database. Production database migration rollout must be separately verified. The new table is not written by runtime and must remain shadow-only; no historical backfill, ledger mutation, member/balance/withdrawal change, indexer or reorg worker is active.
- Next: verify post-merge CI and Render deploy; verify the production database migration using the approved Supabase workflow; check all three self-hosted wallet logos on production; then proceed with typed shadow ingestion, idempotency, independent RPC/block-hash cross-checks, provider disagreement/reorg tests and read-only reconciliation. Do not let shadow evidence mutate financial state.
- `healthCheckPath` drift remains a separate issue. No production member or financial records changed.


## 2026-12-05 continuation — release live; production evidence table applied; shadow ingestion branch open

- Render Build Filters were applied by the operator and verified through service settings: included `backend/**` and `frontend/**`, ignored paths empty. Auto-deploy is enabled on `main`; rootDir and build/start commands are unchanged.
- PR #85 merged to main as `3960573e9a364de5dc3fd4c5d0d6e4dc0d127405`. Main CI run `47458760209` passed both frontend and backend. Render deploy `dep-dc9m5lm7bikc73907i4g` is live at that exact SHA.
- Production Supabase project `fukvhfrqafudqwnnuimq` has the new `chain_settlement_evidence` table. Remote migration version is `20261205010644`; direct verification confirms RLS on, no anon/authenticated SELECT or INSERT privileges, two uniqueness constraints, and zero rows. No historical or financial records were changed.
- Follow-up work is on `feat/phase1-shadow-settlement-ingestion`. It adds a typed writer for the exact matched BNB Chain USDT receipt/log, invoked after the existing settlement transaction commits. Failures are logged and isolated; no settlement or accounting behavior depends on the shadow write. Tests cover mapping and failure isolation.
- This is not yet merged or deployed. The branch aligns the migration filename with the version recorded in production. CI must pass before merge.
- Remaining Phase 1 gates: independent RPC receipt/block-hash cross-check; canonicality/reorg detection; safe retry/replay for failed evidence writes; read-only reconciliation report; monitoring and alerting. Never let shadow evidence mutate ledger, balances, membership or withdrawals.
- Browser-level verification of the three local wallet logos remains outstanding; outbound DNS was unavailable from this execution environment. Render `healthCheckPath` remains blank while repo says `/health`; investigate separately. No production financial/member data changed.


## 2026-12-30 continuation checkpoint — financial upgrade

### Current code branches
- Production main remains 06e5255fca2f11ce126e43908aab5651a263b16c.
- PR #197: feat/withdrawal-fee-accounting, head c6699c0f9a99d6714f944eb98d647c37ab4bba91. Fixed 1 USDT withdrawal fee, gross reservation, net payout and post-verification USDT fee / BNB gas ledger. CI passed. Draft only; do not merge until combined review.
- PR #198: feat/deposit-activation-ledger, code head 956d7c17cdb0c57456b8a9bd2a84e2f4cf4ee588 (documentation updates may advance the branch). Adds deposit_intents, append-only deposit_ledger_entries, authenticated deposit intent/list/balance/submit/confirm API, BSC USDT exact-transfer verification, duplicate hash protection, app-user row locking for serialized credits, and test proving historic direct package payments are not reusable deposits. Backend and frontend CI passed at that code SHA, including CI migration and integration tests. Draft only; not deployable.

### Safety and environment state
- No production/demo Supabase migration or financial data was changed. CI's ephemeral PostgreSQL migration test is not a hosted DB migration.
- Demo branch remains divergent and at last known 37128892aa1c89dea047e111ea61e16707e756cb. Port changes selectively and preserve demo simulated-only payments.
- Production Render DATABASE_URL identity has not been verified against the candidate production Supabase project. Confirm exact project identity before any hosted schema write.
- No Render settings or deployments changed. No payout signer is configured and no real payout action is enabled. Existing receiver wallet is selected for both future deposits and payouts, subject to connected-wallet authorization.

### Next implementation sequence
1. Extract current package settlement into one shared service without changing referral, matrix, earnings or platform allocation semantics.
2. Add an atomic deposit-balance activation route: lock the member row, compute available deposit balance, reserve/debit it once, create the purchase with funding_source='deposit_balance', and execute the same shared settlement transaction. Add refund/reversal rules for failed/cancelled activations.
3. Update dashboard, member transaction history and package history to show deposited principal, activation spend, remaining deposit balance, earnings and withdrawals separately. Never backfill old package payments as available deposits.
4. Finish PR #197 withdrawal accounting review, then implement admin treasury monitoring and the connected-wallet-confirmed payout flow. Verify signer address equals the configured shared treasury wallet; check USDT/BNB balances, idempotency, recipient, limits, actual gas, receipt and audit trail.
5. Port the approved UX and accounting to demo/sandbox-environment selectively, with simulated transactions and its independent database; prove no production treasury or signing credentials are reachable.
6. Verify Render DATABASE_URL-to-Supabase project mapping, review PRs, then apply migrations and deploy production and demo independently. Confirm deployment SHAs and live member/admin behavior before marking complete.

Do not merge or deploy either draft PR merely because CI passes. Do not enable real payouts or apply hosted migrations before the above gates are complete.


## 2026-12-30 handoff — financial upgrade continued

### Deposit / activation branch
- PR #198: `feat/deposit-activation-ledger`, code head `761267458b586ac52ce63bfb14d06e4ecc2a82e0`. CI passed backend and frontend, including migrations and integration tests.
- Includes arbitrary-amount member USDT deposit flow through connected wallet; authenticated intent creation; sender/token/receiver/amount/receipt/confirmation/Transfer-log verification; idempotent credit; pending deposit recovery; global single-use BSC transaction claims across package and deposit flows.
- Shared package settlement service used by direct wallet and deposit-funded activation. Deposit activation serializes on the member row, checks available principal, inserts one debit and settles package/referral/matrix/platform allocations atomically. Retry is idempotent; insufficient funds are rejected.
- Dashboard and transaction history separate deposited principal, activation spend, remaining balance, package payments, earnings and withdrawals. Member package modal offers deposit-balance activation.
- Tests cover old direct package payment exclusion, cross-flow transaction-hash uniqueness, deposit-funded activation, idempotent retry, insufficient balance, and dashboard/history reporting.

### Withdrawal / treasury branch
- PR #197: `feat/withdrawal-fee-accounting`. Fixed 1 USDT fee, gross earnings reservation, net payout and separate BNB gas/service-fee accounting remain in this draft.
- Added read-only `GET /api/admin-portal/treasury` and Treasury admin tab to display BSC USDT/BNB wallet balances, pending payout liabilities, approved/completed payouts, collected service fees, gas costs, failed/duplicate alerts and recent withdrawals. Treasury API is permission-gated to revenue + withdrawal readers.
- Latest treasury commit `08cf668212c700e63bc38d461dca0ef02383f082` CI is running. The page is read-only: signer not configured, Send USDT disabled. Connected-wallet-confirmed payout workflow is not yet implemented.

### Safety / next gates
- No hosted Supabase migrations or financial records changed; no Render settings or deployments changed. Production Render DATABASE_URL project identity still needs verification before any hosted write.
- Keep production and demo databases isolated. Demo branch is divergent and must receive a selective simulation-only port; it must never see production treasury credentials.
- Next: complete admin wallet-confirmed payout workflow with recipient/amount limits, USDT/BNB balance checks, idempotency, actual gas capture, receipt verification and audit trail; then selective demo port, independent database checks, migrations and deployments.
- Do not merge draft PRs or enable live payout until combined review and all safety checks pass.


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


## Handoff checkpoint — 2027-01-01 03:22 UTC

- Continue PR #200 on `feat/financial-system-integration`; latest branch merge commit is `59eb5d75d0da550673ce8f78a489058154f46077`. It has `main` as a parent after manually reviewing and reconciling all nine mainline commits since `06e5255f`; comparison now reports zero commits behind main.
- New test modules: `backend/tests/automatic-payment-detection.test.ts` and `backend/tests/deposit-intent-claim.test.ts`. The existing `backend/tests/production.integration.test.ts` includes a deposit-confirmation precondition test (malformed hash rejected; valid but unsubmitted hash cannot be confirmed and produces no ledger credit).
- Scanner logic was extracted into `backend/src/services/exact-transfer-match.ts` and `backend/src/services/deposit-intent-claim.ts`; scanner now queries pending deposit intents, refuses ambiguous matches, and atomically claims/links/audits the transaction. Balance credit remains exclusively in the receipt-verifying confirmation route.
- CI run `53081373459` on `28aeb1f` passed both backend and frontend, including clean-database migrations and integration tests. CI run `53081578551` on merge commit `59eb5d7` was running at checkpoint; verify both jobs before proceeding.
- No production or demo deployment/migration was performed. Preserve the exact same-wallet payout invariant and separate production/demo Supabase projects. Do not deploy or enable real payouts until remaining release checks are complete.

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
