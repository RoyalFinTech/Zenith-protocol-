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

## 2026-11-28 production and release status — PR #47 not merged/deployed

- Render workspace: Royal's Workspace (`tea-dadvf02d0e5s73eha320`).
- Production web service: `Zenith-protocol-`, ID `srv-dajmafdg1s2s73ba8k5g`, URL https://zenith-protocol-qvfe.onrender.com. It tracks `main`, has `rootDir=backend`, build `npm ci && npm run build`, start `npm start`, and auto-deploys commits.
- Latest live deploy verified: `dep-dbll4hflk1mc73ce0fe0`, status `live`, deployed runtime SHA `a3a302b78433bbd3c40e5fbb3ca7abb51b4cf5a0` (2026-11-04). Main is now at docs-only SHA `2cf1c7324e10d8be99cd48bc968cd42d54940f3b`, whose parent is the deployed runtime SHA. A Render process restart on 2026-11-27 produced the startup line `Zenit API listening on 0.0.0.0:10000`; a restart is not a deployment of the current feature branch.
- PR #47, branch `fix/returning-wallet-pin-route-modal-cancel-20261104`, head `2cb826d35907aa71b47f86345a2440a58a0f1568`, remains open/draft/unmerged. There is no matching Render deployment. The PR is intentionally not promoted until production database readiness and real-wallet acceptance can be verified.
- Latest GitHub Actions PR run #1262 passed on the PR head: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/46127604130. CI tests use isolated CI PostgreSQL and prove the source/build/test contract; they do not prove production Supabase connectivity or actual phone-wallet behaviour.
- Supabase project `fukvhfrqafudqwnnuimq`, region `eu-west-1`, reported `COMING_UP` on 2026-11-28 (previous read: `INACTIVE`). The management status is not `ACTIVE_HEALTHY`; do not run DB queries or claim account readiness until a fresh `get_project` says `ACTIVE_HEALTHY`. No restore/pause action or SQL mutation was issued here. Once healthy, inspect current schema/migration state and current account eligibility read-only before live acceptance.
- Health-check configuration drift remains: Render `healthCheckPath` is blank while repository `render.yaml` expects `/health`. No service setting was changed. Direct public HTTP checks of the Render app/health/config endpoints were not confirmed from this session; startup logs alone are not a health-check acceptance.
- No production deploy was triggered; no Render environment variables/secrets/configuration or Supabase schema, migrations, user/account/PIN/session, wallet, membership, ledger, financial, or admin data was changed.
- Next release sequence: confirm Supabase becomes `ACTIVE_HEALTHY`; perform read-only database and real-device wallet-signature → PIN verify → dashboard acceptance; confirm recovery behavior without collecting the user's PIN/OTP; merge the tested PR; monitor Render until its new deploy status is `live`; verify the actual deployed SHA and runtime logs, then run public `/health` and `/config/public` requests.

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

## 2026-11-04 authentication release state — PIN-only branch changes NOT DEPLOYED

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

## PIN setup bypass hardening PR #46 — NOT DEPLOYED — 2026-10-30

- Draft PR #46: https://github.com/RoyalFinTech/Zenith-protocol-/pull/46; branch `fix/pin-setup-bypass-guard-2026-10-30` based on current `main`.
- CI runs #1167 and #1168 passed both backend and frontend jobs. Latest run #1168: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/41007462715.
- `/api/auth/pin/setup` now locks challenge + user rows and returns HTTP 409 if a PIN already exists; regression integration test confirms stored hash remains unchanged.
- PR remains draft/open/unmerged/undeployed. Do not merge until release is explicitly authorized; Render auto-deploy is enabled for `main`.
- Current Render production deployment remains `d290b18be0523b48056184e764bc66a1f2367bcb` (`dep-dbhrkj7avr4c73and4vg`, live). Health-check setting remains blank despite repository `/health` expectation.
- Push implementation exists, but real phone delivery is not accepted yet. Resend domain `zenitprotocol.com` reports failed DNS records; ownership must be confirmed before DNS changes. Supabase project is reported inactive and read-only DB inspection failed. Public HTTP smoke check unavailable due DNS resolution failure from this environment.
- No production data, secrets, or service settings were modified.

---

## Required PIN authentication and splash repair — LIVE — 2026-10-29

- **PR:** #43 merged: https://github.com/RoyalFinTech/Zenith-protocol-/pull/43.
- **Production commit:** `d290b18be0523b48056184e764bc66a1f2367bcb`.
- **Render deployment:** `dep-dbhrkj7avr4c73and4vg` — `live`. Build succeeded at 21:28:57 UTC; service reported live at 21:29:49 UTC. Runtime log: `Zenit API listening on 0.0.0.0:10000`.
- **CI run #1143:** success. Frontend build, login wiring, trust UI, backend lint, admin-provision guard, bundle syntax, migrations, unit tests, and integration tests passed on the source/test checkpoint. No database migration was added by this auth change.
- **Production verification limitation:** the available web-fetch tool could not retrieve the public homepage or `/health`, so no independent HTTP status/body smoke check is claimed. Real-device wallet/PIN/dashboard acceptance is still required.
- **Current service configuration:** service `srv-dajmafdg1s2s73ba8k5g`, workspace `tea-dadvf02d0e5s73eha320`, branch `main`, root `backend`, build `npm ci && npm run build`, start `npm start`, health-check path blank. Repository `render.yaml` specifies `/health`; the available Render connector can inspect but not update this setting. Correct it through the authorized dashboard/operator path only, without changing unrelated settings.
- **Dependency warning:** Render build reported 9 vulnerabilities (3 moderate, 3 high, 3 critical). No automatic force-upgrade was applied.
- **Data safety:** no production account/wallet/session/financial/ledger/membership/admin records were intentionally changed; no Supabase counts are asserted because the read-only table-list request failed.
- **Next gates:** real-device acceptance, direct HTTP smoke check, health-path correction, responsive visual QA, branded status-card improvements, push delivery to a real phone, and financial/membership integrity audit.


---

## Returning login — auto-resume existing wallet — CI green and deployed — 2026-10-09 12:13 UTC

- **PR #41:** https://github.com/RoyalFinTech/Zenith-protocol-/pull/41 — merged as `a4cf6e71a8f5d8c5f79e6757b904083972da5fdc`.
- **CI:** Run #1055 passed frontend and backend jobs: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/37928249965. Checks include frontend build, login/trust regression coverage, backend lint/unit/integration tests and production build guards.
- **Live Render deployment:** Royal Workspace service `srv-dajmafdg1s2s73ba8k5g`, deployment `dep-db4djq740ujc73ed2hq0`, status **live**, commit `a4cf6e71a8f5d8c5f79e6757b904083972da5fdc`. Render recorded `deploy_ended` success at 2026-10-09 12:13:10 UTC. App URL: https://zenith-protocol-qvfe.onrender.com.
- **Returning login behavior:** Login first checks whether AppKit/Wagmi already has a wallet connection. If connected, it restores a valid session or asks for the backend-verified wallet signature without reopening the connect selector. It waits for dashboard hydration and the authenticated handoff, not just an address; if the connector is still initializing it waits/retries. The selector only opens when there is no connected wallet.
- **UX/security:** The redesigned login dialog gives clear checking/progress/retry status, offers saved passkey as an alternative, and keeps PIN/passkey setup optional. A cancelled signature returns a retry affordance instead of relaunching the same already-connected selector. Explicit Disconnect still clears the session; a temporary provider reconnect state no longer erases it.
- **Remaining acceptance:** Automated QA and Render deployment are confirmed, but actual device/browser acceptance with the user's registered wallet remains outstanding. Verify return from splash/login, dashboard/profile data, cancel/retry, and passkey skip on the operator's device.
- **Data safety:** No production financial/member records were changed by this release.

## Optional Profile PIN management — CI green, merged and deployed — 2026-10-09 11:42 UTC

- **PR #40:** https://github.com/RoyalFinTech/Zenith-protocol-/pull/40 — merged as `72b2a9c80dfe7f0fae217087715cff9f61dc053b`.
- **CI:** Run #1032 completed successfully for both frontend and backend jobs: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/37924989003. This includes login-wiring/trust UI checks, frontend build, backend lint/tests/integration and production build-guard coverage.
- **Live Render deployment:** Royal Workspace service `srv-dajmafdg1s2s73ba8k5g`, deployment `dep-db4d53qvcj2c73d3qlog`, status **live**, merged SHA `72b2a9c80dfe7f0fae217087715cff9f61dc053b`. Render event `deploy_ended` marked it successful at 2026-10-09 11:41:58 UTC. App URL: https://zenith-protocol-qvfe.onrender.com.
- **Behavior:** Valid wallet connection plus backend-verified signature opens the member dashboard and loads profile/dashboard data without forcing PIN/passkey setup. Profile shows whether a PIN is configured and supports optional four-digit PIN create/update. Passkey/biometric setup remains optional and is available later from Profile; prompts have skip/cancel controls.
- **Security:** PIN updates require an authenticated session, a four-digit PIN and matching confirmation; the API returns only a boolean PIN-presence value, not the hash. No production financial/member data was modified by this release.
- **Manual acceptance still required:** Ask the operator to hard-refresh on the actual device, reconnect and sign with the registered wallet, verify the correct account/profile data appears, skip the optional prompt, then open Profile and test PIN create/update. Automated QA and deployment are verified, but this actual user-device flow has not been independently exercised in the user's browser.

## Returning wallet authentication and optional device setup — merged and deployed 2026-10-09 11:34 UTC

- **PR #38:** https://github.com/RoyalFinTech/Zenith-protocol-/pull/38 — fix: make wallet access independent of PIN and passkey setup.
- **Build/QA:** Final PR-head CI run #1011 passed frontend and backend jobs on head 65a81964ea0271e1c41074b2293fd61881a2f7bc: https://github.com/RoyalFinTech/Zenith-protocol-/actions/runs/37923921296. The production frontend build guard validated optional PIN/passkey skip UI and the Profile enrollment route.
- **Source files changed:** backend/src/routes/auth.ts issues a session after a valid returning-wallet signature and carries the PIN challenge as optional metadata; frontend/src/wallet-bridge.ts waits for account data hydration and routes authenticated users to the app shell, while removing stale PIN challenge blockers; frontend/index.html adds explicit PIN/passkey skip/cancel controls and a Profile passkey enrollment action; frontend/tests/login-wiring.test.mjs and backend/scripts/build.mjs enforce the new behavior.
- **Auth contract:** The user still must connect the wallet on BNB Smart Chain and sign the backend challenge. After that, the registered user's backend identity/dashboard is loaded and displayed without PIN/passkey setup being a mandatory gate. Existing PIN submit remains available; users can skip it and can enroll a device passkey/biometric later from Profile. PIN/passkey setup is not mocked.
- **Deployment confirmed:** PR #38 merged at commit `9028275736aa7a4fd538600901e7bc52723094ec`. In the confirmed Royal Workspace (`tea-dadvf02d0e5s73eha320`), Render service `srv-dajmafdg1s2s73ba8k5g` deployment `dep-db4d07hsrm7s738i29og` is **LIVE** on that exact SHA (deploy finished 2026-10-09 11:31:33 UTC). The build reported success and logs show `Zenit API listening on 0.0.0.0:10000`. Runtime URL: https://zenith-protocol-qvfe.onrender.com; service dashboard: https://dashboard.render.com/web/srv-dajmafdg1s2s73ba8k5g. Direct `/health` access was unavailable from this environment, so this does not replace browser/device acceptance.
- **Manual acceptance still required:** Use the existing registered wallet in a real browser/device; test successful signature → correct Profile/Dashboard data; skip/close PIN and passkey dialogs; disconnect and reconnect; and use Profile to enroll or cancel device passkey setup. CI cannot fully simulate the operating-system passkey sheet or real wallet-provider mobile handoff.
- **Production-data safety:** No account, credential, transaction, package, ledger, earnings, or withdrawal records were intentionally changed for this QA. Keep tests isolated to CI/test databases.

## Create Account → Connect Wallet handoff — fixed, CI-green, and deployed — 2026-10-09 10:52 UTC

- **User report:** The registration “Create Account” button appeared unresponsive and did not reliably advance to the Connect Wallet step/dashboard onboarding.
- **Source findings:** Registration was rendered as a generic `div` and depended on a separate delegated global click dispatcher. The optional-WhatsApp path also opened a reminder modal before submitting, creating a second action before registration could proceed. The wallet action used optional chaining, which could silently do nothing while the wallet bridge was still loading.
- **Fix in PR #36:** https://github.com/RoyalFinTech/Zenith-protocol-/pull/36, merged as `eb3b4df4ff49557e26f539062fed045c2a926013`. Converted the identity area to a real `form`, made Create Account a submit button, and wired one dedicated submit handler for mouse/touch and Enter-key submission. Removed the additional WhatsApp reminder gate because WhatsApp is optional. Expanded the submit try/catch to reset the button and surface validation/network errors. Made the dynamically created Connect Wallet button explicitly `type="button"` and show a clear message if the wallet bridge is not ready.
- **Build/deploy guard in PR #37:** https://github.com/RoyalFinTech/Zenith-protocol-/pull/37, merged as `99fc2d61e3918e81a59b5a0e09a671e52f7caa50`. Because the frontend-only PR #36 did not trigger the existing Render service (`rootDir=backend`), a contract assertion was added to `backend/scripts/build.mjs`. A production build now fails if the form/submit handler, Connect Wallet button, wallet-ready feedback, or no-reminder behavior is missing. This guard caused the intended rebuild of the bundled frontend on the existing service.
- **Source-control/CI verification:** PR #36 head run #991 passed frontend build, login-wiring, trust-UI, backend lint, no-auto-admin guard, migrations, unit and integration tests. Post-merge main run #993 passed all jobs. PR #37 run #995 and post-merge main run #997 both passed frontend build/login/trust checks and backend lint, admin-provision guard, migrations, unit/integration tests.
- **Render live deployment confirmed:** Royal Workspace `tea-dadvf02d0e5s73eha320`, existing service `srv-dajmafdg1s2s73ba8k5g`, URL https://zenith-protocol-qvfe.onrender.com, deployment `dep-db4cdd6q1p3s739to8ug`, deployed code SHA `99fc2d61e3918e81a59b5a0e09a671e52f7caa50`, status `live`, completed `2026-10-09T10:51:26.130093Z`. Render recorded a successful build and deployment, and runtime logs report `Zenit API listening on 0.0.0.0:10000`. Documentation-only commit(s) after this release are not the runtime build SHA.
- **Behavioral contract:** User identity submission calls `POST /api/auth/register/request`; a successful response stores the one-time `walletHandoffToken` and sets `zenitAuthMode=onboarding`, replaces identity form content with Connect Wallet, and preserves the existing wallet-signature + PIN-authentication route into the authenticated dashboard. Backend auth, session/JWT, and ledger logic were not changed.
- **Data safety:** No production accounts, pending registrations, wallet bindings, financial transactions, memberships, balances, or ledger rows were created/deleted/rewritten as part of this work.
- **Remaining acceptance gate:** Automated build/source-contract tests and backend integration tests pass, and the exact code SHA is live. A real operator-device browser click through wallet approval and dashboard entry was not independently executed here because it requires the user's browser and actual wallet session. Ask the operator to hard-refresh the live URL (Ctrl+Shift+R), fill the registration form, leave WhatsApp blank to confirm it is optional, click Create Account once, confirm the Connect Wallet step appears, connect/sign with their intended wallet, complete the PIN prompt if shown, and confirm the dashboard opens. Do not enter or generate production credentials on the operator's behalf. If it still fails, record exact UTC time, the visible toast, and the browser Network result for `POST /api/auth/register/request` before further changes.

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

# 2026-10-08 23:57 UTC — Runtime/deployment reconfirmed for next-chat handoff

- **Repository:** `RoyalFinTech/Zenith-protocol-`, branch `main`. Pre-refresh main tip: `a4db4bf41380667263de1d68ff73fffe46c6bccf`; this documentation update creates later Markdown-only commits. Always resolve current main HEAD at the start of follow-up work.
- **Workspace:** Royal's Workspace (`tea-dadvf02d0e5s73eha320`). **Service:** `Zenith-protocol-` (`srv-dajmafdg1s2s73ba8k5g`), [Render dashboard](https://dashboard.render.com/web/srv-dajmafdg1s2s73ba8k5g), [live URL](https://zenith-protocol-qvfe.onrender.com).
- **Latest deployment found:** `dep-db42kho473hc7382h9j0`, status `live`, deployed runtime commit `924a18099ce402c87ac276362f5140d4626b0a85`, completed `2026-10-08T23:43:50.537827Z`. The PR #33 WhatsApp picker country-option markup/build-contract fix remains the deployed runtime release. The newer main commits are docs-only and no new deploy was observed.
- **Live config as queried:** branch `main`; auto-deploy `yes`; root directory `backend`; build `npm ci && npm run build`; start `npm start`; health-check path blank. The repository's `render.yaml` expects `/health`; API source provides `GET /health`. Both root directory and health path remain outstanding operator/dashboard changes. Do not create a duplicate service or alter unrelated production configuration.
- Prior notes record CI runs #961, #962 and #964 as passed before this refresh; no new build/test was executed for the documentation-only update.
- No database or runtime setting was changed in this pass. Last recorded 2026-10-08 production-slate counts were zero in the listed application/auth/wallet/push/financial tables, but this pass did not query Supabase again. Verify current data read-only before any cleanup or account-creation testing.
- **Continue from:** `HANDOFF_NEXT_CHAT_2026-10-08.md`, then this file and the top of `ENGINEERING_PROGRESS.md`. The next concrete steps are the user's hard-refresh browser acceptance of the country picker; operator correction of Render rootDir/health path; real-phone push notification acceptance; and MailerSend WhatsApp sender/template setup. Preserve backend wallet auth and financial invariants; no auto-admin provisioning.

---

# 2026-10-08 23:52 UTC — Handover / current release guard

- Handover instructions: `HANDOFF_NEXT_CHAT_2026-10-08.md` (repository root). It contains the end-to-end engineering context and ordered continuation plan.
- **Verified runtime live:** deployment `dep-db42kho473hc7382h9j0`, commit `924a18099ce402c87ac276362f5140d4626b0a85`, status `live` in Royal's Workspace. The current `main` may advance with docs-only commits; do not mistake those for a new runtime deployment.
- PR #33 CI run #961 and main run #962 passed; latest main CI run #964 passed before this documentation update. The picker/build-contract source has passed CI and the backend build included the corrected frontend bundle.
- Open release/config gates remain: real-browser visual acceptance after hard refresh; permanent Render root-directory correction (current root is `backend`, so frontend-only changes can be ignored by auto-deploy); Render health check currently blank while repository config declares `/health`; real-device push delivery; operator configuration of MailerSend WhatsApp sender/templates. First-admin provisioning remains operator controlled.

---

# 2026-10-08 23:44 UTC — WhatsApp country-picker fix confirmed live

- **Repository main:** `924a18099ce402c87ac276362f5140d4626b0a85` (PR #33)
- **Render workspace:** Royal's Workspace (`tea-dadvf02d0e5s73eha320`)
- **Render service:** `Zenith-protocol-` (`srv-dajmafdg1s2s73ba8k5g`)
- **Deployment:** `dep-db42kho473hc7382h9j0`, status `live`, finished at `2026-10-08T23:43:50Z`
- **CI:** PR run #961 passed; main run #962 passed.
- **Release correction:** fixed malformed country-option markup; Pakistan stays first/default; 211 country entries are retained; selected flags use image assets; the official WhatsApp glyph is bundled. The backend frontend-bundle step now asserts this contract to prevent silently shipping the one-option fallback.
- **Why the prior fix was not visible:** the live service's configured root directory is `backend`; Render skipped the frontend-only merge because paths outside that directory do not trigger an auto-deploy. The new release included a backend build-script contract change, which triggered a deployment.
- **Pending permanent infrastructure cleanup:** switch Render root directory to the repository root and update build/start commands to `cd backend && npm ci && npm run build` / `cd backend && npm start`. This setting cannot be updated through the currently available Render action interface, so it remains a dashboard/operator task. No unrelated Render setting was changed.

---

# 2026-10-08 — WhatsApp country picker / flag rendering release checkpoint

- **Repository:** `RoyalFinTech/Zenith-protocol-`
- **Main commit:** `9840698902798c7566634ef69bbed0b2dcd640f4` (PR #32 squash merge)
- **Render workspace:** Royal's Workspace (`tea-dadvf02d0e5s73eha320`)
- **Render service:** `Zenith-protocol-` (`srv-dajmafdg1s2s73ba8k5g`)
- **Branch / auto-deploy:** `main` / enabled
- **CI:** PR #32 workflow #951 completed successfully: frontend build + login/trust-UI tests and backend lint, migration validation, unit tests, and integration tests all passed.
- **Production source correction:** WhatsApp picker initialization order is fixed; Pakistan remains first/default; the broad country list is restored at runtime; selected flags render from image assets; WhatsApp logo uses the real brand glyph asset.
- **Render status at checkpoint:** no deployment for `9840698902798c7566634ef69bbed0b2dcd640f4` had appeared yet. Last confirmed live deployment: `dep-db3t05p42hec73ev2c70`, commit `8904345f6cde5e5211a23832d4c1d2f0e56de4d6`, status `live`.
- No manual deployment was triggered. Existing Render health-check drift (live setting blank vs repository `/health`) remains separate and unchanged.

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

# 2026-10-03 — Live push self-test release

- **Render workspace:** Royal's workspace (`tea-dadvf02d0e5s73eha320`)
- **Service:** `Zenith-protocol-` (`srv-dajmafdg1s2s73ba8k5g`)
- **Live deployment:** `dep-db06mk5ckfvc73chhkj0`
- **Live commit:** `d243938a4e196556f1822244df80e5237504056d` (PR #23 merge)
- **Status:** `live`, finished `2026-10-03 02:43:24 UTC`
- Build logs confirm `npm ci && npm run build` completed successfully, the frontend was bundled into `backend/frontend-dist`, and `npm start` launched `dist/server.js`.
- GitHub Actions CI run #719 passed backend and frontend gates before merge.
- Push self-test endpoint is now live at authenticated route `POST /api/me/push/test` and the member UI exposes the **Test** action when a push subscription exists.
- Production `push_subscriptions` count is currently 0, so actual phone-notification delivery remains unaccepted until a real device subscribes and receives the test.
- Existing Render health-check drift remains unchanged: service setting blank while repository `render.yaml` specifies `/health`.

---

# Current verified deployment checkpoint — 2026-10-03 02:35 UTC

- **Render workspace:** Royal's workspace (`tea-dadvf02d0e5s73eha320`)
- **Service:** `Zenith-protocol-` (`srv-dajmafdg1s2s73ba8k5g`)
- **Repository:** `https://github.com/RoyalFinTech/Zenith-protocol-`
- **Tracked branch:** `main`
- **Auto-deploy:** enabled, trigger `commit`
- **Current GitHub main:** `96a53c2865c44c5b0f27045e436cc7e148ecac39`
- **Live deployment:** `dep-datu5r2d0e5s73dho0s0`
- **Deployment status:** `live` (completed 2026-09-29 16:12:20 UTC)
- **Previous live deployment:** `ecc983c2adf20161046fdc1e4aeb86a01bb618a2` (PR #16), now deactivated.
- **Build/start:** `npm ci && npm run build` / `npm start`
- **Health-check drift:** Render's live service setting is blank while `render.yaml` specifies `/health`. The backend defines `GET /health`. This remains an operator/configuration reconciliation item, not a code-release failure.
- GitHub Actions CI run #707 passed for commit `96a53c2865c44c5b0f27045e436cc7e148ecac39`.
- Production push acceptance is not complete: Supabase currently has 0 `push_subscriptions`, so no real-device push delivery has been recorded.
- Production email acceptance is not complete because no operator-controlled verified sender domain/mailbox test has been completed.
- First-admin provisioning remains intentionally operator-controlled; current `admin_users` count is 0.

---

## Release gate audit — 2026-09-28 — post-PR #11 release gate audit

- `main` is now at merge commit `26eea6edf4a5a7a1ee489bd86a96cfb06b3409c0`; CI #629 passed.
- Supabase production security hardening is complete for the snapshot trigger search path. The production function reports `search_path=""`, and the corresponding Supabase security WARN is cleared.
- Render service ID `srv-dajmafdg1s2s73ba8k5g` still reports `healthCheckPath: ""`; repository `render.yaml` declares `healthCheckPath: /health`. Render's current app tool surface does not expose a health-path mutation, so this gate remains pending and no unrelated settings were changed.
- The latest Render deployment exposed through the service remains `dep-datcbiou01pc73f4jlgg` on commit `e0c4b687324b92793f5c38295b7b1ef1f063021d`; the post-merge `26eea6e...` commit is not yet reflected in the deployment list.
- Resend sender-domain status remains failed/unverified for the existing domain configuration; no delivery test was sent.
- Production push acceptance remains pending because there are currently zero registered device subscriptions; source service-worker handling is present, but physical phone delivery has not been proven.
- Production financial state remains unchanged by this audit.
# ZENIT Protocol — Deployment State

Last checked: 2026-09-28 16:55 UTC

## Render API

Service: `zenith-api`
Service ID: `srv-dajmafdg1s2s73ba8k5g`
URL: `https://zenith-protocol-qvfe.onrender.com`
Configured branch: `main`
Auto deploy: enabled
Root directory: `backend`
Build: `npm ci && npm run build`
Start: `npm start`
Region: Ohio
Plan: Free

### Live deployment observed

Latest live Render deployment observed before the current release:
- Deploy status: `live`
- Commit: `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`
- Deploy ID: `dep-dashbk3bc2fs73f91pig`
- This deployment finished live at 2026-09-27 13:12 UTC after the Render environment update.

### Current release deployment
- Feature branch is **not deployed**.
- Render `main` remains live on commit `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Live deployment observed: `dep-dashbk3bc2fs73f91pig`, status `live`, completed 2026-09-27 13:12 UTC after the Render environment update.
- Render VAPID environment configuration is present, but the live `main` code predates the feature-branch Web Push implementation; no live phone-push delivery claim is made.
- Current feature branch must pass its current-head CI and complete real-device acceptance before promotion.

### Drift / verification notes

- Repository `render.yaml` declares `healthCheckPath: /health`.
- Render service configuration currently reports an empty health-check path.
- This is configuration drift and remains pending reconciliation.
- The Render service is deployed from `main`; PR #7 security hardening has been merged to `main`.
- The security branch `security/atomic-auth-withdrawal` is no longer a release blocker.
- A direct browser-style health check could not be verified through the current web retrieval channel, so no claim is made about the live `/health` response.

## Supabase

Project: `fukvhfrqafudqwnnuimq`

Production migration history currently includes:
- `20260926145028_package_payment_settlement_hardening_constraints`
- `20260926145451_withdrawal_payout_idempotency`
- `20260926174932_webauthn_challenge_user_index`
- `20260926210429_enable_dual_starter_matrix_packages`
- `20260927114925_upgrade_package_lifecycle_and_admin`
- `20260927130432_push_notifications`
- `20260927130737_add_matrix_memberships_package_index`

Production financial integrity checks during this cycle reported no violations in the tracked package, matrix, ledger, or withdrawal invariants.

## Source-control state

Security branch:
`security/atomic-auth-withdrawal`

Draft PR:
`#7`

The branch contains the engineering hardening documented in `ENGINEERING_PROGRESS.md` and `BUILD_CONCEPT.md`.

## Release gate

The dual-program Starter change is committed directly to `main` and is awaiting the Render deployment to finish. GitHub CI run #342 passed.

Before promoting the security branch:
1. Obtain CI results for the actual current branch head.
2. Complete endpoint-level regression/integration coverage.
3. Reconcile Render health-check configuration.
4. Review deployment environment variables against the production configuration guards.
5. Review the final PR diff.
6. Deploy only the validated branch.


## Admin Control Center / lifecycle release — 2026-09-27

Feature branch: feature/admin-control-center-and-package-lifecycle
Current feature head: d5692d5fd1eb547e708a6aee650b1c3bc106b555 (merge of current main with the feature fixes).

The original package lifecycle/admin implementation was already merged into main in merge commit 229aa82785d20c87b395bd35af1096c784f03dfd. The feature branch was then refreshed by merging that current main back into the feature branch so a new PR can contain only the follow-up fixes.

### Production safety
- No production database mutation was performed for this engineering validation.
- Production Supabase migration history was inspected and remains at the previously observed versions; the new lifecycle/admin migration has not been applied to production.
- No treasury private key or automatic signer was introduced.
- Render remains configured to auto-deploy from main; this feature branch has not been declared live.
- Existing Render health-check drift (render.yaml /health versus live service configuration previously observed as blank) remains unresolved unless separately verified.

### Release gate
1. Current-head CI must pass.
2. Review PR diff and migration ordering.
3. Create PR to main.
4. Merge only after CI/review is satisfactory.
5. Verify Render deployment status and live commit after merge.


## Engineering continuation checkpoint — 2026-09-27 12:12 UTC

- Feature branch is being used as the working validation branch; production deployment is not being claimed for the continuation changes.
- Admin Security / first administrator provisioning is intentionally **PENDING**. Production `admin_users` currently has zero rows, and no privileged admin credential has been created by this continuation.
- Production inspection was read-only during this continuation.
- Current continuation changes include backend notification read APIs, backend-backed notification UI, reservation-aware member balance display, and removal of the obsolete duplicate matrix placement endpoint.
- CI for continuation head `0aaf4fd9ddc18d15758a58469f3325679369f982` was in progress at the checkpoint; deployment remains gated on CI and final review.
- Existing Render health-check configuration drift remains a separate pending infrastructure item.


## Current engineering checkpoint — 2026-09-27 12:41 UTC

- Latest continuation CI completed successfully for backend and frontend.
- Feature branch includes the notification-state, reservation-aware balance, duplicate placement removal, and matrix-capacity preflight fixes.
- Production deployment is NOT claimed for these continuation changes; Render deploys from main.
- Admin Security / first administrator provisioning remains PENDING.
- Production inspection during this cycle was read-only; no admin or financial production rows were created.
- Next release gates: review upgrade/settlement retry idempotency, reconcile stale deployment documentation, then decide whether the validated branch is ready for PR/release.


## Release checkpoint — 2026-09-27 12:43 UTC

- New admin withdrawal transition/completion APIs and frontend controls are on the feature branch and awaiting CI.
- Completion is verification-first: the staff UI cannot mark a withdrawal completed without an exact verified on-chain USDT payout.
- No production financial/admin rows were created by this continuation.
- Admin provisioning remains **PENDING**.
- Do not promote this continuation to production until CI and final accounting/state review pass.


## Engineering checkpoint — 2026-09-27 12:48 UTC

- Latest changes include payment-amount-based settlement accounting, shared admin withdrawal services, and expanded regression tests.
- Latest CI run #415 is queued/in progress; no production deployment is claimed for these changes.
- Production database remains untouched by this continuation.
- Admin Security / first administrator provisioning remains **PENDING**.


## Engineering checkpoint — 2026-09-27 12:50 UTC

- Latest accounting correction: pending earnings exclude withdrawal reservation ledger entries.
- Newest CI validation is still in progress.
- No production deployment is claimed for the feature branch.
- Admin Security / first administrator provisioning remains **PENDING**.


## Engineering checkpoint — 2026-09-27 12:52 UTC

- Lifecycle notifications are now generated by package and withdrawal events and consumed by the authenticated frontend notification center.
- Latest CI for the notification event changes is still in progress.
- Production remains untouched by this continuation.
- Admin Security / first administrator provisioning remains **PENDING**.


## Push notification release gate — 2026-09-27 13:10 UTC

- Feature branch: `feature/admin-control-center-and-package-lifecycle`.
- Production Supabase migration `20260927130000_push_notifications.sql` has been applied successfully.
- The new `push_subscriptions` table is RLS-protected and backend-owned; no public/anonymous grants were added.
- Production device delivery is **not yet enabled** because the VAPID subject/public/private key values must be provisioned as Render environment secrets. These values are intentionally not stored in GitHub or chat.
- The frontend now registers `/sw.js`, requests notification permission only from an explicit Enable action, supports installed iOS/iPadOS web apps, stores subscription material server-side, shows push status in the notification/profile UI, and removes the device registration on wallet logout.
- Real-device acceptance is still required before calling phone push delivery production-validated.
- Render continues to deploy from `main`; this feature branch is not being claimed live.
- Admin Security / first administrator provisioning remains **PENDING**.


## Engineering checkpoint — 2026-09-27 13:14 UTC

- Latest feature head: `b92654e11f2e6f9906bf2565d7ba9b46cdc8082e`.
- Current-head CI run #454 is in progress after correcting approved/processing withdrawal reservation accounting.
- Render `main` deployment `dep-dashbk3bc2fs73f91pig` is confirmed `live` on commit `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- The Render VAPID environment configuration is present, but the live `main` code does not yet include the feature-branch push implementation; no live push-delivery claim is made.
- Admin Security / first administrator provisioning remains **PENDING**.


## Engineering checkpoint — 2026-09-27 13:16 UTC

- Withdrawal reservation accounting was hardened so approved/processing payouts remain reserved.
- Package tier progression was hardened against repeat purchases and downgrades.
- New API and unit regressions are committed on the feature branch.
- Latest feature CI is still running; no feature-branch production release is claimed.
- Render main remains live on commit `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Admin Security / first administrator provisioning remains **PENDING**.


## Engineering checkpoint — 2026-09-27 13:17 UTC

- Member Earnings charts now use live authenticated ledger data rather than fixed illustrative values.
- Current feature branch is 72 commits ahead of `main`, with no branch divergence behind main.
- CI run #464 is still in progress for the latest frontend change.
- No feature-branch production release is claimed.
- Admin Security / first administrator provisioning remains **PENDING**.


## Current engineering checkpoint — 2026-09-27 13:25 UTC

- Current feature head: `383a8cce1e3cdc035caf84a001658ee3610ea5b5`.
- Feature branch is 78 commits ahead of `main` with no commits behind.
- CI runs #467 through #469 exposed the same backend regression introduced by the withdrawal-reservation assertion; the test was corrected to compare the dashboard reservation delta from a pre-test baseline.
- The pending-package response now returns the purchase's locked `amount` instead of the current catalog price, preventing payment instructions from changing when a catalog price changes while a purchase remains pending.
- Latest CI run #470 is in progress for the corrected test baseline.
- Render `main` remains live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`; no feature-branch deployment is claimed.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Current engineering checkpoint — 2026-09-27 13:28 UTC

- Current feature head: `7c9ba098b183b574ad4e61c789a74a63c2eed959`.
- CI run #473 completed successfully for the current code head: backend lint/unit/integration and frontend build/login tests all passed.
- The CI regression was isolated to a malformed test authorization header in the approved-withdrawal double-spend regression; the test now spreads the authenticated header object correctly.
- Pending package purchases now return their locked purchase amount in the purchase response.
- Feature branch remains un-deployed; Render `main` is still live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Real-device Web Push acceptance remains a release gate, and Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Current engineering checkpoint — 2026-09-27 13:41 UTC

- Runtime feature head validated: `d6e618ca360559a166ff85f750c7be250005ad30`.
- CI run #481 passed backend lint, all backend unit tests, migration application, integration tests, frontend build, and frontend login tests.
- Package settlement economics are now snapshotted on each new purchase: package tier, direct/matrix/admin percentages, and matrix distribution rules.
- Existing package purchases are backfilled from their package economics where available; purchase amount remains the authoritative locked payment amount.
- Production currently has 2 pending package purchases and 0 confirmed package purchases; production data was inspected read-only and not modified by this continuation.
- The feature branch is not deployed. Render `main` remains live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Real-device Web Push acceptance remains a release gate. Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Deployment / engineering checkpoint — 2026-09-27 14:04 UTC

- Current validated feature head: `c344de45d2fea27f85fb35eb26f890254c765cad`.
- CI run #488 passed backend lint, database migration application, backend unit tests, integration tests, frontend build, and frontend login tests.
- The package purchase route now captures the payment amount, package tier, allocation percentages, and matrix distribution rules in one atomic insert statement and rejects a preflight/insert catalog mismatch.
- The snapshot migration now verifies all existing purchases were backfilled before enforcing NOT NULL snapshot columns; migration validation is fail-closed.
- Production Supabase remains unchanged by this continuation. The two existing pending 2×6 Starter purchases remain 10.00000000 USDT despite the current 30.00000000 economics entry amount.
- Feature branch remains un-deployed. Render `main` remains live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Live Render Health Check Path is still blank while repository `render.yaml` specifies `/health`; infrastructure reconciliation remains pending.
- Real-device Web Push acceptance remains a release gate.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Deployment / engineering checkpoint — 2026-09-27 14:19 UTC

- Current validated feature head: `19f6a13089a488d41ddd60680cd0e1fd41c60375`.
- CI run #491 passed all backend and frontend gates, including the new package confirmation idempotency regression.
- Package confirmation retries now require the submitted transaction hash to match the transaction already recorded on a confirmed purchase; a different hash is rejected with HTTP 409.
- Production Supabase remains unchanged and does not yet contain the five economics-snapshot columns from the feature migration.
- The two existing pending 2×6 Starter purchases remain 10.00000000 USDT; no production financial rows were changed.
- Feature branch remains un-deployed; Render `main` remains live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Live Render Health Check Path is blank while `render.yaml` declares `/health`; reconciliation remains pending.
- Real-device Web Push acceptance remains a release gate.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## Deployment / engineering checkpoint — 2026-09-27 14:23 UTC

- Current validated feature head: `6cce8f5bbe2987447315ccc36f836397b9522319`.
- CI run #496 passed all backend and frontend gates, including database migration application and the snapshot immutability regression.
- Purchase settlement snapshots are now protected by a database trigger against post-creation mutation, and the trigger-only function is not executable by public/anonymous/authenticated Data API roles.
- Production Supabase remains unchanged and does not yet contain the five economics-snapshot columns from the feature migration.
- The two existing pending 2×6 Starter purchases remain 10.00000000 USDT; no production financial rows were changed.
- Feature branch remains un-deployed; Render `main` remains live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`.
- Live Render Health Check Path is blank while `render.yaml` declares `/health`; reconciliation remains pending.
- Real-device Web Push acceptance remains a release gate.
- Admin Security / first administrator provisioning remains intentionally **PENDING**.


## 2026-09-27 14:38 UTC — Purchase integrity + admin provisioning gate
- Feature branch purchase settlement integrity is validated through CI #499 and admin bootstrap cleanup through CI #501; both completed successfully.
- package_purchases now freezes settlement-critical identity and amount/asset fields together with the economics snapshot.
- Historical seeded administrator bootstrap is removed by a hash-specific cleanup migration; production currently has zero admin_users and zero historical seed email accounts.
- Production Supabase has not received the feature snapshot/immutability/cleanup migrations.
- Render production remains on main and was not deployed from this feature branch.
- Remaining release gates: real-device Web Push acceptance, Render health-check drift reconciliation, and intentional first-admin provisioning by an operator.


## 2026-09-27 15:35 UTC — Deployment/email state
- Render email configuration is live with production Resend sender settings.
- Resend has two published templates: `zenit-verify-email` and `zenit-welcome`.
- Resend domain verification is pending because DNS records are not yet present/verified outside the connected Resend account.
- Required DNS records are recorded in the engineering checkpoint and must be added at the authoritative DNS provider before the first real mailbox delivery test.
- The feature branch contains the one-time wallet handoff security hardening, branded verification error handling, and email delivery reliability changes; it has not been promoted to production.
- Remaining release gates: DNS verification + real mailbox delivery test, physical-device Web Push acceptance, health-check drift reconciliation, and operator-controlled first-admin provisioning.


## 2026-09-28 15:30 UTC — Correct production app origin / email-domain correction
- Confirmed the live Render application URL is `https://zenith-protocol-qvfe.onrender.com`; this URL is the application origin and the appropriate base for verification-link redirects and wallet handoff navigation.
- Updated Render production environment values for `APP_ORIGIN`, `CORS_ORIGINS`, and `WALLETCONNECT_METADATA_URL` to the live Render URL. Render automatically triggered deploy `dep-dat8glu0tbcc73aaefr0` on the existing `main` commit; at checkpoint time it was still `build_in_progress`.
- Corrected an earlier engineering assumption: `zenitprotocol.com` was not provided by the operator as an owned domain. It must not be treated as the production email domain, and no DNS changes should be requested for it.
- Resend domain `zenitprotocol.com` remains an isolated/unverified configuration and has not been used as evidence of production domain ownership. No domain removal was performed because Resend removal is irreversible and requires explicit operator confirmation.
- The Render `onrender.com` application URL can be used for web links/origin, but it is not a domain controlled by the operator and therefore is not being treated as the sender domain for production email verification.
- Production email remains gated on a sender domain that the operator actually controls and can verify in Resend. Resend's current Free tier supports 3 verified domains at no monthly cost; no paid upgrade is required for verification itself.
- Official logo usage remains unchanged; no SVG or replacement logo has been introduced.
- All future environment/domain records must distinguish **application origin** from **email sending domain** before configuration is applied.


## 2026-09-28 16:55 UTC — Current verified deployment/audit state
- Feature validation head: `92f58496d2fdbf254a1423018a7075d9dd715afc`; feature branch is unmerged and not deployed to production.
- CI #527 is green: backend lint, migration application, unit tests, integration tests, frontend build, frontend login tests, and automatic-admin provisioning guard all passed.
- Production Render remains configured to deploy `main` and is live on `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`. Live URL: `https://zenith-protocol-qvfe.onrender.com`.
- Render service configuration still reports a blank Health Check Path while `render.yaml` specifies `/health`; no production change was made because the available Render action surface does not expose a health-path update operation.
- Production Supabase migration history is unchanged through `20260927130737`. The four feature-only migrations remain pending and were not applied.
- Production read-only checks: 2 pending package purchases, 0 confirmed, 0 admin users, 0 push subscriptions, 0 active pending registrations.
- Production purchase rows remain untouched, including the existing historical amount mismatch described in earlier checkpoints.
- Resend has one pending/unverified domain configuration and two published templates; no outgoing email records exist. The templates are not wired to application runtime.
- No admin credentials were provisioned. No feature-branch deployment was triggered. No irreversible Resend domain/template deletion was performed.
- Operator actions remaining: provide/verify an actually controlled Resend sender domain, then perform one real mailbox delivery test; decide when to promote feature migrations; reconcile Render health-check drift; provision the first admin intentionally; review the PostgreSQL maintenance upgrade.


## 2026-09-28 16:57 UTC — Final validation checkpoint
- Current feature head: `e7aeed9491266793390ed35691b6e681cdee2895`.
- GitHub Actions CI #529 passed on the current head.
- Feature remains unmerged and not deployed to production.
- Production Render remains on main commit `1ad5c74a2f09cae92a8868bad4b13ad2e50f91ca`; production Supabase remains unchanged.


## 2026-09-28 — Package pricing verification and protection

- Read-only Supabase verification confirmed the current production package catalog is:
  - 2x4 Starter 10 USDT
  - 2x4 Growth 25 USDT
  - 2x4 Elite 50 USDT
  - 2x6 Starter 30 USDT
  - 2x6 Growth 60 USDT
  - 2x6 Elite 120 USDT
- Production `package_economics.entry_amount` matches those package prices and uses 20% direct / 70% matrix / 10% platform administration for each package.
- Production matrix distribution rules are 2x4 = 30/25/25/20 and 2x6 = 30/20/15/10/10/15.
- Two historical pending 2x6 Starter purchase intents remain at 10 USDT. No production records were changed. Those rows are not the current catalog price.
- The feature branch now rejects reuse of a pending purchase intent when its recorded amount differs from the current catalog price, preventing a stale historical intent from being silently presented as a current-price purchase.
- The feature branch purchase insert also fails closed when `package_economics.entry_amount` does not match `program_packages.price`.
- Canonical pricing and accounting rules are recorded in `docs/PACKAGE_ECONOMICS.md`.
- Release impact: feature branch only; no production deployment or migration was triggered by this pricing hardening checkpoint.


## 2026-09-28 — Pricing hardening CI validation
- Commit `46e67f1117e5d221b317a338088ea5dfb44932ec` passed GitHub Actions CI #532.
- CI validated database migrations, backend lint/unit/integration tests, frontend build, frontend login regression, and the automatic-admin provisioning guard.
- No production database rows or production deployment were changed by this checkpoint.


## Frontend visual redesign checkpoint — 2026-09-28
- Source-level frontend verification fixed and regression-covered two Admin-portal runtime-safety issues: the withdrawal action renderer and the delegated action listener's async declaration.

- Final brand pass also removes the remaining literal blue accents
- PWA browser/app chrome now uses the same dark-gold ZENIT theme and the official PNG icon remains the only manifest icon.
 from the staff/admin interface; the feature branch now uses the ZENIT gold family as the primary visual accent, with semantic green/red status colors preserved.

- The feature branch now contains the premium member-workspace redesign based on the approved reference direction.
- Official brand asset remains `frontend/public/zenit-logo.png`.
- Primary UI accent is the ZENIT gold family; green is reserved for genuine positive/connected status indicators.
- The redesign includes responsive 3D-style Dashboard, onboarding and Profile visuals, shared member-page styling, backend-driven package cards, Matrix economics sourced from the package catalog, masked wallet display/copy controls, backend-persistent profile photos, and corrected mobile navigation.
- These frontend changes are feature-branch only. Render production remains on `main` and has not been promoted to this design.
- No production database mutation was performed for the redesign.
- Current-head CI remains the release gate for this continuation; successful earlier runs do not certify commits made afterward.

- The current feature branch also contains the premium gold 3D Wallet command-center surface and gold-aligned package/withdrawal lifecycle status docks; these remain feature-only and are not in production.


---

# 2026-10-05 — Current verified deployment state

- Render workspace: Royal's workspace (tea-dadvf02d0e5s73eha320)
- Service: Zenith-protocol- (srv-dajmafdg1s2s73ba8k5g)
- Repository: RoyalFinTech/Zenith-protocol-
- Tracked branch: main
- Auto-deploy: enabled, trigger commit
- Current main: 07182fe12f7030617df2e1187ad491ba11b727a1
- Live deployment: dep-db1bn2mq1p3s73f5iilg
- Deployment status: live, finished 2026-10-04 20:50:02 UTC
- Build/start: npm ci && npm run build / npm start
- CI: GitHub Actions run #736 passed backend and frontend jobs.
- PR #26: merged security regression test for unauthenticated push self-test access; no production data mutation.
- Health-check drift: live Render setting remains blank while repository render.yaml specifies /health; backend exposes GET /health.
- Push gate: implementation is live, but real-device subscription and native notification delivery remain unverified.
- Email gate: controlled sender-domain verification and real mailbox delivery remain pending.
- Admin gate: first-admin provisioning remains intentionally operator-controlled.


## 2026-10-05 — Onboarding/returning-auth feature checkpoint

- Current production baseline before this feature: main commit `36811318990c42bdf39b55c00242c8728958cfdf`.
- Render Royal's workspace remains the confirmed production workspace: `tea-dadvf02d0e5s73eha320`.
- Service remains `Zenith-protocol-` (`srv-dajmafdg1s2s73ba8k5g`) and the live deployment for commit `368113189...` is `dep-db1lta942hec73da7ni0`, status **live**, finished 2026-10-05 08:25:49 UTC.
- Feature branch `fix/onboarding-real-images-returning-auth-20261005` is not yet promoted to production at this checkpoint.
- The feature replaces the onboarding logo-as-art treatment with real office/financial photography, forces onboarding actions to the ZENIT gold system, resumes valid stored sessions directly into the dashboard after splash, and hardens phone WebAuthn registration so it does not require a browser-specific public-key accessor.
- Render builds the frontend from the repository's `frontend` directory during `backend/scripts/build.mjs`, so the next merged frontend change will be included in the production build when main deploys.
- No production database rows were modified by this feature branch.


# 2026-10-05 — PR #30 onboarding/returning-auth release checkpoint

- Re-verified GitHub `main`: merge commit `fc8ada9ffb33f67a57fab86573deab5513b0d29e` from PR #30.
- PR #30 hardened onboarding gold selectors, replaced onboarding visual overlays with realistic photography sources, added returning-member WebAuthn challenge validation/timeout/error handling, and routed successful biometric authentication directly to the dashboard.
- Initial CI runs for PR #30 exposed a regression-test assertion problem, not an application build/type failure. The regression assertion was corrected on the PR branch; final push CI run #778 completed successfully for the merged commit, with frontend and backend jobs successful.
- Render Royal's workspace service `Zenith-protocol-` is configured for `main`, auto-deploy enabled, rootDir `backend`. After CI verification, deployment `dep-db1ml6h42hec73dddpkg` was manually triggered to ensure the frontend bundled by the backend build is refreshed; at this checkpoint it remains `build_in_progress` and has not yet been called live.
- No production database/member/financial/admin records were changed by PR #30 or this deployment trigger.
- Live Render health-check drift remains unchanged: service configuration reports an empty health-check path while repository `render.yaml` declares `/health`; no unrelated configuration mutation was made.


# 2026-10-05 — Continued release verification checkpoint

- Verified the PR #30 runtime deployment is live in Royal's Workspace before continuing.
- Confirmed production Supabase remains a fresh slate: no app members, admins, wallet accounts, active sessions, WebAuthn credentials, push subscriptions, package purchases, matrix memberships, withdrawals, or ledger transactions were present at the verification point.
- Removed a dead duplicate onboarding controller from `frontend/index.html`; this does not alter the active onboarding flow. Commit: `4a9138b7a042ad1593549d6a087099a6b8a330fd`.
- Triggered Render deployment `dep-db21aiss728c73an544g` for that commit in the correct Royal Workspace. Current state: `build_in_progress`; therefore the cleanup is not yet declared live.
- Resend sender-domain audit: `zenitprotocol.com` exists in Resend but all reported DKIM/SPF records are currently failed. No DNS, domain, sender, or credential changes were made because ownership/control was not verified.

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


# 2026-10-06 — Optional WhatsApp registration / PIN recovery checkpoint

- Feature branch feat/mailersend-email-provider-20261005 now treats registration WhatsApp as optional.
- The registration UI provides a professional security reminder when the user attempts to continue without WhatsApp; the user can add it immediately or continue without it.
- The reminder explicitly states that only the WhatsApp number stored on the account can be used for PIN recovery.
- Backend registration accepts null WhatsApp values and does not apply a uniqueness conflict check when no number is supplied.
- PIN recovery remains bound to app_users.whatsapp_number; an unrecognized number does not identify an account and cannot complete PIN recovery.
- This checkpoint is feature-branch only. Production main and Render Royal Workspace have not been changed by this work.


# 2026-10-08 — Production-first authentication checkpoint

- Removed the email-verification gate from the registration and wallet onboarding path.
- Email remains a required registration field, but registration no longer waits for a verification message or email callback.
- New registration receives a short-lived server-issued wallet handoff token directly and proceeds to wallet signature authentication.
- WhatsApp remains optional at registration, with the existing reminder and strict account-bound PIN recovery implementation retained.
- Resend/email-verification routes and their frontend callers were retired.
- Email provider configuration remains available for future transactional messages but no longer blocks backend startup or member registration.
- The additive WhatsApp/PIN recovery migration is still pending on production at this checkpoint; no production rows were changed by these code edits.
- Target production context remains Royal Workspace / Zenith-protocol- Render service on main.


# 2026-10-08 — Registration action and WhatsApp UX correction

- Production Create Account issue traced to an undefined WhatsApp validation helper referenced by the registration flow.
- Registration submit is now delegated through the main action handler and explicitly rendered as type="button".
- Added shared WhatsApp country selection with flags; Pakistan (+92) is first/default, Gambia remains available in the list.
- Replaced the Gambian phone placeholder with the Pakistan-local format and standardized E.164 composition across registration/profile/recovery.
- Replaced the low-contrast WhatsApp SVG with a visible green/white logo treatment.
- Added frontend regression coverage for the corrected registration action and WhatsApp selector.
- No production financial/member/admin rows were changed.


# 2026-10-08 — Create Account reliability hardening

- Removed the client-side availability check as a submission gate.
- Backend uniqueness validation remains authoritative; the UI now submits valid registration data directly and surfaces the backend response.
- Create Account remains explicitly type=button and delegated through the main action handler.
- No production data rows were changed.

## 2026-11-28 — Splash routing deployment gate

- Merged PR #49 at `686d38eb9e4051b0f3b843e2fb13769ac8aa4046` adds a readiness wait for the returning-member login controller and a visible startup fallback, preventing a blank screen if the controller does not initialise.
- The first post-merge Render check confirmed the production service still serves `9cb8a0be828ae89cf63bb939641148d0e94e9f4e`. Render service rootDir is `backend`; PR #49 changed only `frontend/index.html` and its regression test, so the service's root-directory auto-deploy filter did not start a build.
- Updated `backend/scripts/build.mjs` deployment contract to require the new returning-login readiness guard, app-ready signal, fallback, and direct controller invocation. This backend-root change is intended to trigger Render's normal auto-deploy and ensures the build rejects stale frontend routing.
- Do not ask operator to test until Render deploy SHA equals the latest main SHA and the production health endpoint is confirmed. Then perform real-device QR wallet + ownership signature + PIN challenge + backend PIN verification + dashboard acceptance. Never bypass PIN or alter production member/financial records during QA.


## 2026-11-28 — Production deployment verification

- Latest production SHA: `47c571fe479caa290d4d3fd0e32a4bed293646d2` (`main`). Render deployment `dep-dc5giu8473hc73angrpg` status: `live`; build and deploy end events both report success.
- GitHub Actions run `46168463147`: backend and frontend jobs both concluded `success`. This includes frontend login/trust UI tests, backend lint/build/unit tests/integration tests, and the migration job.
- Render app startup log confirms `Zenit API listening on 0.0.0.0:10000` and Render reports `Your service is live`.
- `/health` route is present in `backend/src/server.ts`, but the Render service's configured `healthCheckPath` remains empty. External HTTP verification was not possible from this environment due DNS resolution failure. This is an outstanding observability/configuration gate, not evidence that the application health route failed.
- Source checks confirm the returning-member PIN form and Forgot PIN access-help action are present and wired to the backend PIN reset request/verify routes. Actual WhatsApp delivery depends on the configured provider and was not exercised. Actual wallet QR/signature/PIN-to-dashboard acceptance still requires the operator's real device.
- No production business/member/financial records were modified. Existing npm audit vulnerabilities and oversized frontend chunks are recorded for separate review; no dependency upgrades were applied.


## 2026-11-28 18:14 UTC — Current production release

- Current main SHA: `4f321a09547535d74c4723dbd51a3a16c917f74b`.
- Current Render deployment: `dep-dc5gnhqrlj7c73eg7erg`, status `live`, production bundle commit `d02426bfd39aa9ae4ced533c6921533216105dc9`. This deployment includes current `main` frontend, raster favicon/PWA manifest and production build-contract changes.
- CI run `46169513031` passed both frontend and backend jobs. Frontend login/trust tests and build passed. Backend lint, full bundle build, admin-provision guard, migration job, unit tests, and integration tests passed.
- Runtime logs confirm API listening on port 10000 and Render service live; deploy-ended event succeeded.
- `/health` endpoint exists in source but external HTTP fetch was not possible here; Render `healthCheckPath` remains empty. This remains a configuration/verification task.
- Blank-screen visual resolution is NOT yet confirmed: startup fallback is hardened and tested statically, but the user's browser must confirm welcome/onboarding renders after splash. Do not tell user the visual bug is definitively fixed until that check.
- PWA manifest now identifies Zenith Protocol and references `/zenit-logo.png` as its install icon; browser favicon and Apple touch icon use the same PNG. Confirm exact icon appearance after hard refresh and in the browser's install UI.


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


## 2026-12-03 16:25 UTC — Returning-wallet handoff release

- Live Render deployment: dep-dc8peobtqb8s73cd5ptg, commit 0c806ed066988093bd9d3a5224ce6f6ad8000eb6, status live.
- Render build completed successfully, built the frontend, and uploaded it into backend/frontend-dist. New instance startup logs confirm Zenit API listening on 0.0.0.0:10000.
- GitHub Actions run 47149887591 for the release commit completed successfully: frontend and backend jobs passed. Frontend build/login wiring/trust UI checks, backend lint, production build, and backend tests passed.
- Release includes a non-blocking AppKit modal open, bounded AppKit-to-Wagmi connector reconciliation, a longer independent wallet handoff poll, clearer provider-sync diagnostics, frontend regression checks, and production build-contract guards.
- Wallet connection is still not sufficient for dashboard access: returning users must complete backend wallet-signature verification and PIN verification. No production user records or financial records were changed.
- Public HTTP/browser rendering remains unverified from this engineering environment: web fetch could not access the Render hostname. The service has no configured Render health-check path, so no health endpoint response is claimed. The user's actual MetaMask QR scan, signature approval, PIN entry, and dashboard landing still require physical-device acceptance.


## 2026-12-03 18:34 UTC — Render build alert triage

- Render sent a build-failure notification for two intermediate commits (be56d3f and 4c3d04e). Logs show the frontend TypeScript compiler failed with TS2304, Cannot find name 'setupWatchers', at frontend/src/wallet-bridge.ts lines 710 and 819. The removed watcher still had two references; this was a source compilation error, not a Render platform outage.
- Commit 193ea38 removed both stale call sites. Release commit a40b27e added a build-contract guard that rejects any reintroduced setupWatchers() call.
- Latest GitHub Actions run 47174471882 passed both backend and frontend jobs.
- Latest Render deployment dep-dc8raa0u01pc73e6lsa0 is live on a40b27ecc62efbea85c9aadfdd4cac97be764c85. Build succeeded; new service instance started and logged Zenit API listening on port 10000; Render emitted Your service is live.
- Main currently points to a40b27e. The two failed intermediate deploys were superseded by this successful deployment. This does not establish that a physical wallet QR/signature/PIN login has passed; that still needs browser/device acceptance.


## 2026-12-03 18:49 UTC — Returning-wallet recovery deployment

- Main release commit: 5ca40832bfe1ede0639c9fdc74ce1adda3753df2.
- GitHub Actions run 47177575371: completed successfully; backend and frontend jobs passed.
- Render deployment dep-dc8ri0cipgvc739mfp40: status live; build succeeded; frontend bundle was emitted into backend/frontend-dist; app instance started with Zenit API listening on 0.0.0.0:10000; Render emitted Your service is live.
- The previous three failed intermediate builds were superseded by the successful 5ca40832 deployment. Their failure was due to mistakes in the added build guard, corrected in the final commit.
- Returning-wallet login now has finite deadlines for nonce fetch, wallet signature, backend signature verification, wallet binding, profile loading, and full wallet handoff. A hidden modal no longer prevents the login button from being re-enabled after an unsuccessful attempt.
- Authentication security remains unchanged: valid wallet ownership signature and backend PIN verification are required before dashboard access. No production member/financial records were modified.
- Acceptance still outstanding: real MetaMask QR scan on phone, ownership-signature approval, PIN display/entry, and dashboard landing. The web fetch client could not access the public Render URL; Render healthCheckPath is still blank, so live deployment logs are not equivalent to independent HTTP/browser smoke testing.


## 2026-12-03 20:13 UTC — Current production deployment (PIN modal recovery)

- Deployed application source SHA: `2f91138fb347e836c3b962974bac17048d11e486` on GitHub `main` at release time; this exact SHA is deployed to Render Royal Workspace service `srv-dajmafdg1s2s73ba8k5g`. Subsequent `main` commits `15b4639` and `0b787c1` update only the two engineering/deployment Markdown records; they do not change application code and are outside the Render service's `backend` root build inputs.
- Render deployment `dep-dc8slsks728c73fgigeg`: status `live`; build-ended and deploy-ended events both report success. New runtime instance logged `Zenit API listening on 0.0.0.0:10000`; Render emitted `Your service is live` at 2026-12-03 20:04:59 UTC.
- GitHub Actions run `47191687454`: backend and frontend jobs completed successfully. Backend lint, admin-provision guard, full production build, migration, unit and integration steps passed; frontend build, login-wiring and trust UI tests passed.
- Release addresses a duplicate PIN-challenge UI state: if the same server-issued challenge is dispatched again after the QR wallet selector has closed the modal, the existing PIN modal is explicitly reopened and onboarding/registration are hidden. Build-contract assertions prevent the deployed bundle from omitting this recovery behavior.
- **Not yet device-accepted:** actual desktop QR scan, wallet ownership signature, visible PIN form, private valid-PIN entry and dashboard hydration must still be verified by the user in their browser/wallet. Do not equate CI or Render startup with successful real-device authentication. Wallet connection alone never grants dashboard access; backend PIN verification remains mandatory.
- Public HTTP page rendering and `/health` response were not independently verified. No production account, wallet, PIN, session/challenge, financial or admin data was modified. No environment secrets or unrelated Render settings were changed.


## 2026-12-03 20:30 UTC — Returning-member no-onboarding + wallet identity release

- Production app SHA: `cdcd4edceb84d723ba58eeb636a54cfaf9ff7f54` on GitHub `main`; deployed to Render Royal Workspace service `srv-dajmafdg1s2s73ba8k5g` via deployment `dep-dc8t1astif2c73cg5bt0`.
- Render build and deploy ended successfully; deployment status is `live`. Runtime logged `Zenit API listening on 0.0.0.0:10000` at 2026-12-03 20:30:24 UTC. Render deploy-ended success event recorded at 20:30:27 UTC.
- GitHub Actions run `47196123514`: backend and frontend jobs succeeded. Frontend build, login-wiring tests and trust UI tests passed; backend lint, admin-provision guard, production build, migrations, unit tests and integration tests passed.
- Returning-member startup now hides onboarding/registration and uses the returning-login route/recovery surface. Wallet UI displays the active restored wallet address in shortened form with a green glowing indicator. The PIN challenge page also shows the verified wallet identity.
- Authentication invariant unchanged: the PIN screen appears after the server verifies wallet ownership signature; wallet connection alone never grants dashboard access. A valid server-verified PIN is still mandatory.
- **Real-device acceptance remains open:** desktop QR → phone wallet approval → ownership signature → PIN screen with wallet identity → PIN verification → dashboard. No user PIN or recovery phrase should be requested. Do not mark auth flow fully accepted until the user confirms this path in the actual browser/wallet.
- No production member, wallet binding, PIN, session, challenge, financial/ledger/package or admin data changed. No secrets or unrelated Render settings changed. Public browser rendering and dedicated health-check URL were not independently verified.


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


## 2026-12-04 — Pending dedicated admin static site

- Production API remains Render service `srv-dajmafdg1s2s73ba8k5g` in Royal Workspace, currently on the prior live main release until PR #58 passes and is merged.
- PR #58 adds explicit `ADMIN_PORTAL_ORIGIN` support to the API CORS allowlist. This value must be set to the exact generated origin of the new static admin portal service; do not use wildcard CORS.
- Planned admin static site source: same Git repository, `main` branch, publish path `admin-portal`, build command `echo "Static admin portal ready"`. The portal calls only the protected `/api/admin-portal/*` endpoints and uses the existing admin login/session. No DB credentials or service-role secrets belong in the static site.
- Admin static site creation and CORS env configuration are blocked on PR #58 passing CI and merging. After creation, verify the exact service URL, set `ADMIN_PORTAL_ORIGIN` on the API service, wait for API redeploy to become live, then verify staff login, /me, read-only tabs, audit, and withdrawal transitions against protected backend rules.
- Render service grouping/project association is not yet configured; current available Render integration supports service creation but no project-creation action was found during this pass.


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


## 2026-12-04 — Main contains PR #63 and PR #64; deployment pending

- Main SHA: 85ef0d3d33f7f91e6c1ab80696725746508e20ed.
- PR #63 API-base normalization merged at 2191bce1ab15bb60dc4e283d82145059f0ed6579; PR frontend/backend checks passed.
- PR #64 returning-login cancellation fix merged at 85ef0d3d33f7f91e6c1ab80696725746508e20ed; PR frontend/backend checks passed. Main post-merge run 47422793302 had frontend passed and backend still in progress at the time of this note (lint and admin provisioning guard had passed; full production bundle build was running).
- Render backend service srv-dajmafdg1s2s73ba8k5g, Royal Workspace tea-dadvf02d0e5s73eha320, still reports latest live deployment dep-dc9h2i2fngtc73f6taa0 at SHA 456fda4082f4db23616e2e4cb5e58014c4235e2b (PR #61). No Render build/deploy event for PR #63 or #64 was present through 2026-12-04 20:55 UTC. Production therefore does not yet include these two changes.
- Do not trigger a deployment until post-merge main CI is fully successful. Once green, recheck Render for an automatic deployment; if none starts, use the documented controlled recovery process and verify the deployed SHA/build/deploy/startup before marking live.
- No public HTTP, health endpoint, browser, CORS, or real-device acceptance is claimed. Health-check path drift and Vite large-chunk warning remain open.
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


## 2026-12-05 — Deployment gate update and frontend auto-deploy diagnosis

- Latest confirmed Render live deploy remains `f1174e604c910cf7a3ee9620efc90a5280bf7975` (`dep-dc9knfom7kps73aeg22g`). It includes the local MetaMask and Trust Wallet assets, but not the merged WalletConnect local asset change at `07a3ffbc107c13b9073eb7b377240f95e639aa5c`.
- Render service `srv-dajmafdg1s2s73ba8k5g` is linked to `main`, has `autoDeploy=yes`, and uses root directory `backend`. The backend build script reads and builds the sibling `frontend/` directory, but Render's root-directory autodeploy filter ignores frontend-only commits unless `frontend/**` is included explicitly.
- A repository-side fix is proposed in `render.yaml`: build filter includes `backend/**` and `frontend/**`. This does not by itself prove the live service has received the setting. Confirm Blueprint linkage/sync or apply the two include paths in the service's Build Filters, then verify the next frontend commit triggers a deploy and that its exact SHA reaches `live`.
- Do not manually trigger a deploy while automatic deployment is enabled unless the operator explicitly chooses that route. Keep existing build/start commands and root directory unchanged for this narrow fix.
- Live `healthCheckPath` remains blank while repository `render.yaml` declares `/health`; it remains a separate configuration-drift gate.
- The public root, `/health`, and wallet SVG URLs could not be fetched from this environment. Browser visual QA, desktop QR/mobile wallet handoff, wallet+PIN dashboard acceptance, and physical-device push delivery remain unverified.


## 2026-12-05 — PR #83 merged; Render settings still require confirmation

- PR #83 merged to `main` as `26e5046646406920c624b6a13d943394761d36b5`; repository `render.yaml` now includes build-filter paths `backend/**` and `frontend/**`. Root directory and build/start commands are unchanged.
- This repository change is not yet reflected in the live Render service details. Service `srv-dajmafdg1s2s73ba8k5g` still reports `autoDeploy=yes`, branch `main`, rootDir `backend`, blank `healthCheckPath`, and no visible buildFilter configuration. Confirm existing Blueprint linkage and sync the file, or apply the same two include paths in the Render Dashboard Build Filters. Do not claim the trigger fix is live until the service reports the filters.
- Latest confirmed live deployment remains `f1174e604c910cf7a3ee9620efc90a5280bf7975`; WalletConnect logo commit `07a3ffbc107c13b9073eb7b377240f95e639aa5c` is still not confirmed live. Do not manually trigger a deploy while autoDeploy is enabled.
- Merge workflow #1696 / run `47455052606`: frontend job passed; backend job was still running its production build at record time. Verify terminal workflow conclusion before treating the merge CI gate as complete.
- Separate `healthCheckPath` drift remains: live service blank, repo declares `/health`. Do not combine this change with build-filter sync.
- Phase 0 source inventory is in `docs/DECENTRALIZATION_INVENTORY_2026-12-05.md`. Static inspection confirms backend verification of BNB Chain USDT transfer events but database/backend control of member, matrix, allocation, ledger and withdrawal logic. Full block/event evidence and reorg reconciliation remain design gaps; no contract deployment or financial migration is authorized by this documentation.


## 2026-12-05 — CI green; Phase 1 evidence schema is pending review

- Post-merge workflow #1704 / run `47455605236` for the Phase 0 merge completed successfully across frontend and backend. Backend lint, admin-provision guard, production bundle build, disposable migrations, unit tests and integration tests passed.
- New PR work is on `feat/phase1-settlement-evidence-schema`, based on `a445fe9f484a44fb7288a5556553c26f732de863`. Its migration is additive and creates an RLS-protected `chain_settlement_evidence` table only; runtime does not write it, no historical rows are populated, and no financial/accounting behavior changes. Awaiting CI and review; not merged or deployed.
- Production Render service remains `srv-dajmafdg1s2s73ba8k5g` in Royal Workspace. Live configuration: branch `main`, autoDeploy `yes`, rootDir `backend`, build command `npm ci && npm run build`, start command `npm start`, healthCheckPath blank; build filters are not visible/applied in service details.
- Latest confirmed production deployment remains `f1174e604c910cf7a3ee9620efc90a5280bf7975` (`dep-dc9knfom7kps73aeg22g`). WalletConnect self-hosted logo change is not verified live. Do not claim production acceptance until the build filter is synced, a later main SHA is live, and the three wallet SVGs are verified.
- The separate live `/health` configuration discrepancy remains unresolved. Do not change it as part of the build-filter task.
- No production financial or member data was changed.


## 2026-12-05 — Build filters applied; Phase 1 schema merged; deployment running

- Operator applied Render Build Filters in the existing Royal Workspace service. Direct service inspection now confirms `buildFilter.paths` = `backend/**`, `frontend/**`, `ignoredPaths` = `[]`; `autoDeploy=yes`, branch `main`, rootDir `backend`, build `npm ci && npm run build`, start `npm start`. This supersedes earlier entries saying build filters were not applied.
- PR #85 passed pull-request CI run `47456797425` (frontend and backend, including migration, unit and integration tests) and was squash-merged to `main` as `3960573e9a364de5dc3fd4c5d0d6e4dc0d127405`.
- Render automatically started deploy `dep-dc9m5lm7bikc73907i4g` for that exact SHA; last observed status was `build_in_progress`. Do not call it live until Render reports `live` and the deployed SHA matches.
- Main push CI run `47458760209` for the merge SHA was still `in_progress` at last check. Poll both CI and Render before acceptance.
- The migration is present in `main` but CI only applied it to a disposable database. Confirm the production database migration rollout separately; do not infer production schema state from the Render app build.
- WalletConnect local-logo commit `07a3ffbc107c13b9073eb7b377240f95e639aa5c` should be included in the new main deployment once it goes live; verify the three wallet SVG assets on production after deploy.
- `healthCheckPath` remains blank in live Render settings while repo declares `/health`; investigate separately after checking actual health endpoint behavior.
- No production financial/member data was modified by PR #85. Runtime does not write to `chain_settlement_evidence`; no indexer, reorg watcher, backfill or accounting mutation is enabled.


## 2026-12-05 — Phase 1 schema live and production DB verified

- Post-merge main workflow #1704 / run `47458760209` completed successfully. Frontend build, login/trust UI tests, backend lint, admin-provision guard, production bundle build, disposable migrations, unit tests and integration tests all passed.
- Render deployment `dep-dc9m5lm7bikc73907i4g` is `live` at exact main SHA `3960573e9a364de5dc3fd4c5d0d6e4dc0d127405`. Build Filters are live and verified: included `backend/**` and `frontend/**`, ignored paths empty; autoDeploy on main remains enabled; rootDir/build/start commands unchanged.
- Production Supabase project `fukvhfrqafudqwnnuimq`: additive `chain_settlement_evidence` migration applied and recorded as `20261205010644`. Direct SQL verification: table exists, RLS enabled, anon/authenticated SELECT and INSERT privileges false, two unique constraints present, zero rows. No production financial/member rows changed.
- The schema rollout itself does not deploy runtime code to write evidence. A follow-up branch `feat/phase1-shadow-settlement-ingestion` is adding a best-effort evidence observation after the existing settlement transaction commits; it is not merged or deployed yet.
- Production wallet SVG HTTP verification has not been completed from this environment because outbound DNS resolution was unavailable. The deployed bundle includes the merged WalletConnect local-asset change by ancestry, but do not claim browser-level asset acceptance until checked from a browser/device or successful external HTTP probe.
- Live Render `healthCheckPath` remains blank while repository configuration declares `/health`; keep this a separate investigation. No manual deploy was triggered.


## 2026-12-05 — Admin control-centre feature work is not deployed

- Production admin portal and API remain on the existing production `main` deployment. The `feat/admin-control-center` branch is feature-only and has two unmerged commits: `d1cdef0cb0ad61338ec482bca2cae51c95dfe724` and `79960e365602a130b99472ff96348f98050d346a`.
- Changes so far are limited to the static admin portal: branded login wording, responsive hamburger navigation, and additional charts using existing backend aggregates. No backend API, database schema, admin account, member record, financial record, Render setting, or production deployment was changed for this admin work.
- CI workflow lookup and combined status did not return a check result for the latest feature commit. Do not treat this as passed. Browser/device acceptance has not been run.
- Critical backend gap confirmed: current admin sessions have no staff role/permission enforcement. Staff management, suspension/reactivation, detailed member profiles and blockchain evidence monitoring remain unimplemented. Do not merge/deploy this branch until backend authorization, migrations, audit coverage, tests and frontend acceptance are complete.


## 2026-12-05 — Read-only blockchain monitor remains feature-only

- Feature branch adds protected `GET /api/admin-portal/chain-evidence` and a Blockchain monitor UI section. It reads the production evidence table's verified schema but has not been deployed or exercised against the live admin API.
- No production database schema/data, financial/member records, Render service configuration, or deployment was changed by this feature work.
- Latest feature commit `c3ca87674d4ef9cf80b50772d576c2d545249ba0` has no returned GitHub workflow run or combined status result; CI is not confirmed. Do not merge or deploy until tests and authorization review pass.


## 2026-12-05 — Admin RBAC foundation is feature-only; no production rollout

- `feat/admin-control-center` now contains an additive role migration, server-side route authorization and RBAC unit tests. The branch is 14 commits ahead of `main` and 0 behind before this documentation-only commit.
- Migration `20261205012000_admin_role_based_access_control.sql` has NOT been applied to production Supabase. Its one-admin promotion guard is designed to preserve the existing sole admin as Super Admin; if more than one admin exists at migration time it aborts and requires explicit operator role assignment. New admin rows default to `support`.
- No production admin role, admin account, active session, member/financial record, database schema, Render setting or deployment was changed. The existing admin login is not expected to gain role metadata in production until the migration and corresponding backend release are intentionally rolled out together.
- GitHub Actions run #1759 (`47503861823`) for the RBAC code was still in progress at the time of this update. Do not merge or deploy until terminal CI is green, migration tests and security review pass, and runtime/browser QA is performed.
- Staff creation/invitation, role changes, suspension/reactivation, staff session revocation, detailed member management and the staff UI remain unimplemented. No staff controls should be exposed yet.
- Production stays on the previously verified main deployment. This feature branch is not deployed; no production migration or data change is authorized by this record.


## 2026-12-05 — Staff lifecycle API remains feature-only

- Added a feature-branch migration for the dedicated staff audit table and Super Admin-only staff lifecycle endpoints.
- The staff API revokes affected sessions, prevents self-suspension, and protects the last active Super Admin.
- No production Supabase migration, admin account change, financial/member record change, merge, or deployment has occurred.
- CI run #1764 passed for commit `6824455`, including frontend and backend jobs, after updating two existing integration fixtures to use explicit Super Admin roles. Subsequent staff API/audit commits are under fresh CI verification; they are not yet cleared for merge.


## 2026-12-05 — Staff UI added; CI and rollout gates remain open

- The feature branch now includes a Super Admin-only staff management screen backed by protected staff APIs and a separate staff audit table. Role assignment is limited to non-root roles; the root role cannot be assigned through the UI or API.
- A transaction-scoped advisory lock serializes staff lifecycle changes around the last active Super Admin check.
- An earlier staff CI run failed at TypeScript lint because of a malformed route regex. The regex was fixed and new CI runs were started for the corrected middleware, concurrency lock, and staff UI. Terminal success has not yet been confirmed.
- This is feature-branch-only. Do not merge, deploy, or apply either admin migration until CI, migration/integration tests, security review, and browser/device QA are all green and rollout is explicitly approved.
- Production remains unchanged: no production schema migration, staff/admin account modification, financial/member record modification, merge, or deployment has occurred.


## 2026-12-05 — Admin RBAC/staff feature CI checkpoint

- CI run `47506131089` passed both backend and frontend jobs for commit `bb0ae1279e322c1d141452069b740103065e9ec5`. The feature branch includes role-based API authorization, protected staff lifecycle endpoints, separate staff audit history, and the Super Admin-only staff management screen.
- Commit `06770c4` adds further frontend assertions for the staff controls and role-aware navigation; its CI is pending and must pass before the branch's latest state is considered fully green.
- Staff invitation creation remains deliberately gated pending a reviewed one-time token/password activation design and verified sender-domain configuration. No temporary passwords or unverified email sends are being used.
- No production migration, staff/admin account mutation, member/financial record mutation, merge, or deployment has occurred.


## 2026-12-05 — Admin control-centre feature CI passed; rollout not authorized

- Feature branch `feat/admin-control-center` tip verified as `f34d089628ef388f0b46c05ce0a99408d7f663f5`.
- GitHub Actions run `47509334947` completed successfully for this exact SHA: backend and frontend jobs both passed, including the disposable migration/integration workflow.
- CI test isolation fix changed only test request IPs in `backend/tests/production.integration.test.ts`; production rate-limit settings were not changed.
- Admin RBAC, staff lifecycle endpoints, separate staff audit migration, staff UI, read-only blockchain monitor and analytics additions remain feature-branch-only. Neither admin migration has been applied to production.
- No production schema/data, staff/admin account/session, member/financial record, Render configuration, merge or deployment was changed by this work. Existing production deployment remains untouched; this note does not assert a fresh live Render SHA verification.
- Do not merge, deploy or apply migrations yet. Required gates: independent security review, browser/device acceptance across desktop/tablet/mobile, verify Royal Workspace and service settings plus live deployment SHA, then obtain explicit operator approval for the rollout.
- Staff invitations remain unimplemented until the one-time activation flow is reviewed and sender-domain verification is available.


## 2026-12-05 — Admin control-centre CI and route audit checkpoint

- Feature branch tip: `18557fe15eed9daa009ee98a79e313135962ba15`.
- GitHub Actions run `47511631670`: frontend and backend jobs completed successfully.
- Route-surface audit: admin API permission middleware uses explicit role allow-lists and denies unmapped routes; staff roles do not inherit Super Admin permissions.
- Not yet implemented: member suspension/reactivation endpoint, staff creation/invitation workflow, and live RPC/network health checks. Current blockchain page is evidence-oriented/read-only.
- Analytics caveat: ledger totals are currently all-time, not selected-period totals, because the ledger schema does not provide the previously assumed `created_at` field. Do not represent these totals as period-filtered.
- Production remains untouched: no PR merge, Render deploy, production migration, configuration change, or member/financial record mutation performed by this feature work.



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


## 2026-12-05 — Admin alerts release gate

The in-app admin alert centre is implemented on `feat/admin-control-center`, pending final CI and production rollout. It covers API server failures, rejected admin sign-ins, BNB Smart Chain RPC availability/chain mismatch, and withdrawals awaiting review for more than 24 hours. Staff can acknowledge and resolve incidents inside the admin portal. Alerts are deduplicated and role-protected; no external notification channels are involved.

**Production schema gate:** The linked Zenith Supabase project currently has one admin account, but does not yet contain the admin RBAC role column, staff audit table, member account-status columns, or alert table. The four additive migrations listed in `ENGINEERING_PROGRESS.md` must be applied in order after final CI is green and before the dependent backend/static portal release. The production Render API and static admin services are configured to deploy from `main`; the feature branch is not live. No merge, deploy, production migration, or financial/member record change has occurred for this alert-centre work.


## 2026-12-05 — Alert centre release gate

PR #87 (`feat/admin-control-center` → `main`) contains the in-app admin alerts and operations centre. Latest code commit before this documentation update: `51c0728c208d5c3019174824ed6bf785d72085a4`. CI run `47518357438` passed backend lint/build, disposable database migrations, unit/integration tests, and frontend build/login/trust UI checks.

**Production schema:** Four additive migrations were applied successfully to the linked Zenith Supabase project, in order: RBAC roles, staff audit, member access controls, and admin in-app alerts. Verification shows one existing active Super Admin and all required columns/tables present; the alert table is empty. No member or financial records were changed.

**Still pending:** merge PR #87, allow the API and admin static services to auto-deploy from `main`, monitor both Render deploys to `live`, and verify API health, admin login, alert inbox, read-only chain probe, and responsive portal behavior. Do not claim deployment complete until those checks pass.


## 2026-12-05 — Admin alert centre live

**Live commit:** `3a5aee65ffcffacc62d2b3a174322bd9061b516f` (PR #87 merged).

- API Render deploy `dep-dca012rbc2fs73dun6v0`: **live**. Build succeeded; instance startup log confirms the API is listening on port 10000.
- Admin static Render deploy `dep-dca012rbc2fs73dun7d0`: **live**.
- Supabase production migrations applied before merge: `admin_role_based_access_control`, `admin_staff_audit`, `member_access_controls`, `admin_in_app_alerts`. Verification: one active Super Admin; required tables/columns present; alert table empty; no member/financial record mutations.

In-app alerts are deployed for API 5xx failures, suspicious admin/authentication activity, BNB Smart Chain RPC and settlement-evidence anomalies, and overdue withdrawal review. Acknowledge/resolve actions are RBAC-protected and audited. Delivery is only within the admin portal; no email, SMS, browser push or member notification channel is used.

**Follow-up security issue:** Render's install step reported 11 dependency vulnerabilities (3 moderate, 5 high, 3 critical). Detailed package/advisory mapping is still required; no automatic or force upgrade was performed. Audit backend lockfile and patch in a separate PR. Frontend bundler also warns that the largest emitted chunk is about 1.16 MB; optimize code splitting separately.

Manual signed-in portal acceptance is still outstanding; deployment status and server startup are verified, but no credentialed browser interaction was performed in this deployment check.


Security follow-up tracked in GitHub issue [#88 — production npm audit findings](https://github.com/RoyalFinTech/Zenith-protocol-/issues/88). This is separate from the successful admin-alert deployment; do not apply force upgrades without package/advisory review.


## 2026-12-05 — Dependency security follow-up

The live admin alert centre remains deployed. A separate full dependency audit identified backend and frontend production issues; details are tracked in GitHub issue #88.

- **Backend PR #90:** targeted dependency upgrades and refreshed lockfile; backend npm audit now reports zero vulnerabilities. Awaiting its own PR CI before merge and API deployment.
- **Frontend PR #89:** compatible wallet/build dependency updates reduce frontend audit findings from 16 production findings to nine high Reown AppKit/Zod findings. AppKit 2.0.0 has an unresolved Wagmi peer conflict and was not force-installed. Awaiting separate review; do not deploy this frontend update until the remaining nine high findings are mitigated or an explicit risk acceptance is recorded.

No dependency remediation has been merged or deployed as of this checkpoint. Production member and financial data remain unchanged.


## 2026-12-05 — Backend dependency remediation live

- PR #90 merged as `ab96a74a605e91e289f3af74d47bc903b0833e26`.
- Render API deploy `dep-dca0kj0ae00c73dfj7o0`: **live**; startup log confirms API listening on port 10000.
- Render admin static deploy `dep-dca0kj0ae00c73dfj860`: **live**.
- Production API install output: **found 0 vulnerabilities**.
- Full PR CI `47522234860` passed backend and frontend checks, including disposable PostgreSQL migrations, unit/integration tests, frontend build and login/trust UI tests.

Frontend wallet dependency remediation is isolated in PR #91 and remains unmerged/undeployed because nine high Reown AppKit/Zod findings remain. Do not merge or deploy that frontend update until an upstream patched release or a reviewed mitigation/risk decision is available.


## 2026-12-05 14:20 UTC — Wallet signature hand-off fix live

- PR #92 merged to `main` as `6686bbd55837bced8b38b653681a41c59d731880`; CI run `47528681815` passed both backend and frontend jobs.
- The frontend wallet connector readiness wait is now bounded at 20 seconds instead of 6 seconds. This addresses the observed source-level race where AppKit can publish a connected wallet address before the Wagmi signing connector is ready, especially after mobile wallet/deep-link returns.
- Render API service `srv-dajmafdg1s2s73ba8k5g` deployed exact commit `6686bbd55837bced8b38b653681a41c59d731880` with deploy `dep-dca1q88u01pc73blpfqg`: **live** at 2026-12-05 14:20:09 UTC. Build event and deploy event both succeeded; runtime log confirms `Zenit API listening on 0.0.0.0:10000`.
- Automatic deploy did not start for this commit; a manual deploy was triggered only after confirming there was no new API deployment. No Render service settings or environment variables were modified.
- Security flow unchanged: chain ID 56 (BNB Smart Chain), fresh one-time nonce, EVM message signature verified server-side, then mandatory PIN challenge for returning members. No session from wallet connection alone. No on-chain transaction or production member/financial data mutation.

**Not yet device-verified:** MetaMask, Trust Wallet, WalletConnect QR and additional BNB-compatible wallets must still be tested on actual devices/browsers. CI and Render live status do not prove the signature prompt appears in each wallet. Customer guidance: use the wallet's built-in dApp browser when available; for desktop use WalletConnect QR and approve on the phone. Never ask customers to share a PIN, seed phrase or private key.

PR #91's separate AppKit dependency/audit work remains unmerged and undeployed; the nine high Reown AppKit/Zod findings are not resolved by PR #92. The earlier backend dependency remediation remains live with zero findings in the backend install audit.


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


## 2026-12-05 21:55 UTC — PR #99 blockchain monitor deployment

- PR #99 merged to `main` as `a7842b3e0a7e77de56e46dd7246534e471c9fbd8`; frontend and backend PR CI checks passed.
- Supabase migration `20261205213000_blockchain_monitor_telemetry` was applied and verified in project `fukvhfrqafudqwnnuimq`. It adds RLS-enabled `public.chain_monitor_samples` for non-financial RPC telemetry; no member or financial records were changed.
- Render Royal Workspace API service `srv-dajmafdg1s2s73ba8k5g`: deploy `dep-dca8dcgae00c73dp528g`, exact SHA `a7842b3e0a7e77de56e46dd7246534e471c9fbd8`, build succeeded, deploy status **live** at 2026-12-05 21:50:16 UTC. New instance startup log confirms `Zenit API listening on 0.0.0.0:10000`. The admin static site was also already confirmed live on the merged commit.
- **Not HTTP-verified:** public requests to `/health` and the blockchain endpoints could not be made from this execution environment because the hostname could not be resolved/accessed. Render live status and process startup must not be mistaken for endpoint smoke-test success. Authenticated `GET /chain-monitor/history` and role-denial behavior remain pending browser/API acceptance.
- Monitor samples read-only BNB RPC health and verifies eligible settlement evidence without changing ledger, balance, purchase or withdrawal records. The monitor runs inside the API process; the Render Free service can sleep, pausing the monitor. No separate worker/cron or paid plan was added.
- The build retains a frontend large-chunk warning. PR #91's separate AppKit dependency findings remain unresolved and were not altered by this release.
- No production member, wallet, PIN, session, admin, package or financial records, Render secrets, environment variables or unrelated service settings were changed.
- Next: run health and authenticated history/permission tests from a network-capable, credentialed environment; perform signed-in admin UI acceptance; continue real-device wallet acceptance and separately plan always-on monitoring if approved.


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


## 2026-12-08 — Referral routing release and splash failsafe follow-up

- Current main SHA: `62bc5ae109a3d17164703ad26b2bd58a09946c7c`; CI run `47870255474` passed. Render API deploy `dep-dcbe523m8hqs73cb2ffg` is **live** on that exact SHA (completed 2026-12-07 16:46:59 UTC).
- Referral endpoint `/r/:code` redirects to the main application `/?ref=CODE&continue=1`, preserving the code and allowing the splash-first application route to render. Invalid codes are rejected.
- Reported splash hang at 41% remains unverified on a real browser. Code inspection found all existing splash deadlines rely on JavaScript timers, which cannot progress if the main thread is blocked. PR #116 adds a CSS compositor-driven 10-second emergency fade so the wallet welcome fallback is not hidden indefinitely. This is not yet merged/deployed; do not state it is live until Render reports the new SHA.
- Public HTTP/browser smoke verification is unavailable from this environment. User-device acceptance is still required for splash → welcome → wallet connect/signature → dashboard and referral attribution.
- Admin dashboard currently uses the visible action label `Lock portal`; its click handler posts `/logout` and clears/locks the portal. User requested a clear `Sign out` label; this UI wording/visibility audit remains outstanding. Public announcement notifications and member-to-admin messages/feedback remain follow-up work pending endpoint and UI audit.
- Render service remains on Free plan; in-process blockchain monitoring is not guaranteed to run continuously while service sleeps. No worker/cost change has been authorized.


## 2026-12-26 production deployment update

- Production member backend: `https://zenith-protocol-qvfe.onrender.com` (Render service `srv-dajmafdg1s2s73ba8k5g`, root directory `backend`, Free plan). Admin portal: `https://zenit-protocol-admin.onrender.com` (static service `srv-dc9faed9fdbs73849omg`).
- Light mode correction PR #157 is merged and live; owner confirmed daylight mode works.
- PR #158 commit `020d3e4f8b86fd8ca52a3f59014d7c844aed5ace` is live. Admin Blockchain Monitor supports RPC transaction-hash lookup; Platform Transactions combines recorded ledger, package-purchase and withdrawal records. Known-hash retrieval does not enumerate the entire BNB chain.
- PR #160 commit `74d71a20b1096db4fb5b268736bfa735cb8e7c9d` is live on both backend and admin static site. Production Supabase migration `20261226220000_public_announcements_member_support.sql` is applied. `public_announcements` and `member_support_messages` were checked for `relrowsecurity=true`; direct anon/authenticated table access is revoked.
- PR #161 commit `1ee2b3fbcf3268670e618934784483eb8980b4b6` is live on backend and admin static site. Address history uses Etherscan API V2/BscScan on chain ID 56. `BSC_SCAN_API_KEY` is now present in the backend environment. Render automatically restarted the backend; deployment `dep-dco43fgae00c738b251g` is verified live on commit `bf76e0172d419bab73c07e1c08b6b843c4e19c99`. The variable's presence is confirmed without exposing its value; an authenticated wallet-address search is still needed to verify the key is accepted by the explorer.
- PR #162 commit `bf76e0172d419bab73c07e1c08b6b843c4e19c99` is merged and live: backend deployment `dep-dco3vu61egvs73b5gan0`, admin static deployment `dep-dco3vu61egvs73b5gb50`. Production migration `20261226230000_telegram_member_companion.sql` is applied; all four Telegram tables were verified with RLS enabled. Bot delivery remains disabled until `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, and `TELEGRAM_WEBHOOK_SECRET` are configured in Render. BotFather token is required; Telegram client `api_id`/`api_hash` are not required for the Bot API webhook.
- Super Admin has unrestricted admin-portal permissions; Admin and specialist staff roles remain permission-scoped. The public announcement/support features are live. Telegram notification delivery is not active yet.
- Outstanding security gate: PR #91 is intentionally not merged because its audit still reports nine high-severity AppKit/Zod findings. Reassess only after upstream fixes or a separately validated dependency plan.
- Do not claim full global BNB-chain indexing: current coverage is platform records, known transaction hashes and (after API-key configuration) indexed history for a specified wallet address. This is not a global all-chain archive.


## 2026-12-30 financial upgrade deployment hold

- Production main remains at 06e5255fca2f11ce126e43908aab5651a263b16c; demo branch remains demo/sandbox-environment at last known 37128892aa1c89dea047e111ea61e16707e756cb. The branches are divergent; do not merge wholesale.
- PR #197 (withdrawal fee accounting) and PR #198 (deposit ledger/API foundation) are draft-only. PR #197 CI passed. PR #198 code commit 956d7c17cdb0c57456b8a9bd2a84e2f4cf4ee588 passed backend and frontend CI, including the new migration in the ephemeral CI PostgreSQL database.
- No hosted production or demo Supabase migration has been applied for these changes. The production and demo Supabase projects are visible through separate account links, but the production Render DATABASE_URL host/ref has not been cross-checked against the candidate production project. Do not apply a hosted migration until project identity is confirmed.
- No Render service settings, environment variables, deployments or payout signer configuration were changed. No real payout has been enabled. The existing payment receiver wallet is the user's chosen future shared deposit receiver/payout wallet, but a public address alone does not authorize signing.
- Next deployment gates: complete the shared settlement and balance-reservation implementation; selectively port simulation-only behavior to the demo branch; verify production/demo database identities; review both PRs; then migrate and deploy each environment independently with live SHA and behavior checks.


## 2026-12-30 financial upgrade status — deployment hold

- Production main remains unchanged at `06e5255fca2f11ce126e43908aab5651a263b16c`. Demo branch remains separate and divergent; no bulk merge was performed.
- PR #198 code head `761267458b586ac52ce63bfb14d06e4ecc2a82e0` passed backend/frontend CI, including the deposit and activation migrations, integration tests and frontend checks. It remains a draft.
- PR #197 now includes a read-only treasury API and admin Treasury tab in addition to the fixed 1 USDT withdrawal fee accounting. Its new CI is running; do not treat the treasury changes as validated until all jobs complete. The view reads BNB/USDT balances and liability/fee/gas metrics but explicitly keeps real sending disabled.
- No production or demo Supabase migration has been applied. The production Render DATABASE_URL host/ref still needs to be cross-checked against the candidate production Supabase project before any hosted write.
- No Render settings or deployments changed. No payout signer or real payout action is enabled. The user's existing payment receiver wallet remains the selected shared deposit receiver/future payout wallet; connected-wallet signing is still to be implemented and tested.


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


## 2027-01-01 financial integration deployment gate

- No deployment was performed from the financial integration branch. Production and demo remain on their previously verified deployments; recheck Render deploy history before any release decision.
- PR #200 remains open and draft. Financial branch head after main ancestry reconciliation: `59eb5d75d0da550673ce8f78a489058154f46077`. A fresh CI run is pending on this merge commit.
- No production or demo Supabase migration was applied. The CI pipeline applied the migrations only to its isolated PostgreSQL test database.
- Read-only Render environment-key audit: production API has `PAYMENT_RECEIVER_ADDRESS` but no separately configured `PAYOUT_SENDER_ADDRESS` and no treasury payout-limit keys. The financial branch deliberately defaults payout sender to the receiver wallet and refuses mismatches; treasury limits default to zero, so automatic sending remains disabled until separately reviewed and configured. Demo API has `DEMO_MODE`/`DEMO_PROJECT_REF` and no payment receiver/payout keys.
- Hard payout invariant remains: payout sender must be exactly the payment receiver wallet. Code rejects mismatched addresses; no separate payout wallet is permitted.
- Do not deploy to production until the merge-commit CI is green, scanner/receipt verification coverage is reviewed, migration compatibility is checked against the correct database without mixing demo and production, and treasury wallet settings and limits are verified. Do not enable real payouts based only on passing CI.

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
