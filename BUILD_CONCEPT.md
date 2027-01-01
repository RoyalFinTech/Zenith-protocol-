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

## 2026-11-28 authentication acceptance contract — continuation

- For a registered member, wallet ownership and PIN verification are distinct gates. The frontend must not issue a dashboard session after wallet connection or signature alone.
- Backend `POST /api/auth/verify` validates the nonce/signature and creates a one-time PIN challenge for a returning member, returning no token. The frontend PIN view accepts exactly four digits and calls `POST /api/auth/pin/verify`. That route validates the challenge and stored PIN hash, consumes the challenge, and creates the authenticated session. Only then may the UI store the token, load `/api/me`, and reveal the dashboard.
- For a member with no stored PIN, the challenge directs to first-time `/api/auth/pin/setup`; setup must reject an account that already has a PIN. The Forgot PIN action appears only for returning accounts that already have a PIN; it reuses the existing WhatsApp recovery mechanism.
- The first returning-member screen (connect-wallet state) is deliberately pre-PIN. It should show the PIN field only after the connected wallet has signed and the backend has issued the challenge. This avoids accepting a PIN before wallet ownership is established.
- Closing a recovery attempt must restore the screen from which recovery started. The pre-PIN login panel can be cancelled; the PIN-required state cannot be dismissed to gain access. Restart-wallet-verification may request a new challenge, but cannot create a session.
- PR #47 adds routing/modal safeguards and the recovery affordance; it remains draft/unmerged/unreleased as of 2026-11-28. Current production authentication remains the last deployed code on `main` until PR #47 is merged and Render reports the corresponding deploy `live`.
- Production acceptance is currently blocked by Supabase project `fukvhfrqafudqwnnuimq` reporting `COMING_UP` (not `ACTIVE_HEALTHY`) as of 2026-11-28. The account state and wallet-to-dashboard flow must be reverified against the live database and actual device after the database becomes healthy.
- CI PR run #1262 passed on head `2cb826d35907aa71b47f86345a2440a58a0f1568`; it is not a substitute for production database/device acceptance.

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

# ZENIT Protocol — Build Concept

## Current authentication operating mode — 2026-11-04

- Returning-member access is wallet ownership signature followed by a mandatory four-digit PIN. The API must not create an authenticated session for a returning user until `/api/auth/pin/verify` succeeds.
- A user without a PIN may set one only through a fresh, unexpired wallet challenge. An existing PIN cannot be replaced using the ordinary wallet-only PIN setup route; use an authenticated PIN change or the supported recovery route.
- New registration stores a one-way PIN hash in a pending registration record and requires a short-lived handoff token to bind that registration to the wallet. Unknown wallets without a valid handoff must not be auto-provisioned.
- Biometric/passkey sign-in is temporarily frozen: the frontend login/profile/enrollment/prompt paths are removed, and backend `/api/auth/webauthn/*` requests return HTTP 410. Related storage/handlers are retained for possible future reactivation, not available for current authentication.
- These changes are being reviewed on PR #46 and are not in production yet. Supabase project access is currently inactive; individual account eligibility must be verified read-only after access is restored.

---


## System shape

ZENIT is a production-oriented web application split into four responsibilities:

1. **Frontend**
   - Location: `frontend/`
   - Build: Vite
   - Deployment target: Vercel
   - Handles wallet connection/UI, member dashboards, package purchase UX, withdrawal UX, and authenticated API calls.
   - Does not contain database credentials or server secrets.

2. **Backend API**
   - Location: `backend/`
   - Runtime: Node.js + TypeScript + Express
   - Deployment target: Render web service `zenit-api`
   - Owns authentication, authorization, business rules, financial state transitions, ledger writes, audit logs, and blockchain verification.
   - Connects directly to Supabase PostgreSQL using `DATABASE_URL`.

3. **Database**
   - Supabase PostgreSQL project: `fukvhfrqafudqwnnuimq`
   - Backend-only access model.
   - Core tables have RLS enabled while public-facing database roles have no table grants; application access is enforced through the API layer.
   - Database constraints are treated as final financial integrity guards.

4. **Blockchain**
   - BNB Smart Chain, chain ID 56.
   - Primary settlement asset: USDT.
   - Package purchases are verified against on-chain `Transfer` events.
   - Withdrawal completion verifies an already-broadcast treasury payout transaction.
   - The backend does not hold or use a treasury private key.

## Authentication model

Wallet login:
`/api/auth/nonce` → wallet signature → `/api/auth/verify` → server session + JWT.

Session validation:
- JWT is verified with HS256.
- Middleware checks the backing `user_sessions` row, revocation, ownership, and expiry.
- Infrastructure/database failures are separated from invalid credentials.

PIN:
- Four-digit PIN.
- scrypt-derived hash with random salt.
- Failed attempts are tracked with temporary lockout.
- PIN challenge consumption is atomic.
- Successful PIN challenge consumption, lockout reset, and session creation are transactional.

WebAuthn:
- Challenge and credential tables in PostgreSQL.
- Registration validates origin, RP hash, user verification, and supported ES256 credential material.
- Credential IDs are insert-only.
- Registration challenge + credential creation are transactional.
- Login challenge, credential counter update, and session creation are transactional with row locking.
- Credential counter monotonicity protects against replay.

## Package purchase model

Package creation:
1. Authenticate the member.
2. Validate package and settlement asset.
3. Reject a second position in the same program.
4. Preflight matrix capacity only when creating a new purchase intent.
5. Reuse the member's existing pending purchase when appropriate.
6. Database uniqueness prevents concurrent duplicate pending intents.

Payment confirmation:
1. Verify purchase ownership and pending state.
2. Verify configured receiver and token metadata.
3. Reject reused transaction hashes.
4. Verify chain, sender wallet, USDT contract, receipt success, confirmation count, and exact Transfer event.
5. Start a database transaction.
6. Lock the purchase row.
7. Lock one available matrix node with `FOR UPDATE SKIP LOCKED`.
8. Create membership and activate the node.
9. Confirm the purchase and record settlement metadata.
10. Create idempotent deposit/direct/matrix ledger records.
11. Write an audit log.
12. Commit.

Settlement errors:
- Retryable validation failures remain `pending`.
- The human-readable reason is stored in `settlement_error`.
- Successful confirmation clears the error.
- Repeating the same confirmed transaction is idempotent.
- A different transaction for an already-confirmed purchase is rejected.

## Withdrawal model

Request:
1. Validate amount and EVM destination.
2. Lock the user row.
3. Calculate available balance using completed earnings minus reserved pending/completed withdrawals.
4. Create the withdrawal request and its pending ledger reservation in the same transaction.

Admin state machine:
`pending → approved/rejected`
`approved → processing/rejected`
`processing → failed`
`processing → completed` only through on-chain payout verification.

Completion verification:
- Requires `PAYOUT_SENDER_ADDRESS`.
- Verifies chain, treasury sender, USDT contract, receipt success, confirmations, exact destination, and exact token-unit amount.
- Requires the matching pending withdrawal ledger reservation.
- Finalizes the reservation and withdrawal atomically.
- Unique payout transaction hashes prevent duplicate payout recording.

No automatic treasury signing is implemented.

## Program/package activation model

Members choose one of two Starter entry paths:
- **2x4 Starter:** 10 USDT, 30 matrix positions, 4 levels.
- **2x6 Starter:** 30 USDT, 126 matrix positions, 6 levels.

The canonical package catalog is:
- 2x4 Starter: 10 USDT; Growth: 25 USDT; Elite: 50 USDT.
- 2x6 Starter: 30 USDT; Growth: 60 USDT; Elite: 120 USDT.
- Every confirmed purchase allocates 20% direct, 70% matrix, and 10% platform administration.
- Starter creates one matrix position; Growth upgrades the same position; Elite upgrades the same position.

The authenticated purchase flow sends the selected package code to the backend. Settlement verifies the exact on-chain USDT transfer, then atomically activates the first available node in the selected program and creates the matching active membership.

Both Starter packages use the established 20/70/10 allocation model. The configured matrix distributions are 2x4 = 30/25/25/20% across levels 1–4 and 2x6 = 30/20/15/10/10/15% across levels 1–6. Growth and Elite upgrades retain the existing matrix position and sponsor/referrer.

## Database integrity strategy

The application uses both:
- **Transactional row locking** for race-sensitive operations.
- **Database constraints/indexes** as final backstops.

Important invariants currently represented in production/source:
- One pending package purchase per user/package.
- Unique non-null package payment transaction hash.
- Unique non-null withdrawal payout transaction hash.
- One active membership per user/program.
- Unique matrix position per program.
- One matrix earning per purchase/recipient/level.
- Unique ledger reference.

Production integrity checks performed during this engineering cycle found zero violations for:
- active nodes without memberships
- active memberships without active nodes
- confirmed packages without deposit ledgers
- matrix earnings without ledger entries
- confirmed purchases without timestamps
- confirmed purchases without tx hashes
- completed withdrawals without completed ledger records
- active withdrawals without reservation records

## Email delivery model

- The backend generates the transactional Verification and Welcome email HTML and calls the Resend API server-side.
- Production sending uses `RESEND_API_KEY` + `RESEND_FROM`; a production sender must be an address on an operator-controlled, Resend-verified domain.
- The Render `onrender.com` hostname is the web application origin and can be used for links/assets such as verification redirects and `/zenit-logo.png`; it is not the operator's email-sender domain.
- During development, Resend provides provider-owned test mode. The repository includes `npm run test:resend` in `backend/`, which is guarded against `NODE_ENV=production` and can simulate delivered, bounced, and spam/complaint events using Resend's documented test recipients.
- The Resend test recipient `complained@resend.dev` simulates a message being marked as spam/complained; it does not prove that a message will physically land in a Gmail/Outlook Spam folder.
- The existing `zenitprotocol.com` Resend configuration is currently failed/unverified and is not treated as an owned production domain.

## Deployment model

### Render
The repository Blueprint defines:
- service: `zenit-api`
- root: `backend`
- build: `npm ci && npm run build`
- start: `npm start`
- health endpoint: `/health`
- auto deploy: enabled

The live Render service should still be treated as a separate deployment state from this security branch until an explicit merge/deploy.

### Frontend delivery
The current Render web service builds the frontend with the backend and serves the resulting production frontend from the Node service. Vite remains the frontend build tool, with output bundled into the backend's `frontend-dist` during the Render build.

### Supabase migrations
Production migration records were last verified through:
- `20260927114925 upgrade_package_lifecycle_and_admin`
- `20260927130432 push_notifications`
- `20260927130737 add_matrix_memberships_package_index`

The feature branch additionally contains the purchase-snapshot, snapshot-immutability, admin-bootstrap cleanup, and wallet-handoff hardening migrations that remain unpromoted to production.

## Engineering workflow

1. Inspect current production/schema state before changing financial behavior.
2. Patch the security branch first.
3. Add regression coverage for each new invariant.
4. Verify CI.
5. Update `ENGINEERING_PROGRESS.md`.
6. Keep production deployment separate until explicitly approved.
7. Never introduce treasury signing without a separately secured signer architecture.

## Current source of truth

- Engineering progress: `ENGINEERING_PROGRESS.md`
- This architecture/build map: `BUILD_CONCEPT.md`
- Active engineering branch: `feature/admin-control-center-and-package-lifecycle`
- Current feature PR: #9


## Package lifecycle and staff operations — 2026-09-27

The package model now supports one matrix position per user per program:
- Starter creates the position.
- Growth requires confirmed Starter in the same program and upgrades that position.
- Elite requires confirmed Growth in the same program and upgrades that position.
- Starter cannot be repurchased once a position exists.
- Referral codes are accepted only on Starter; later purchases retain the original sponsor.

Every confirmed purchase records 20% direct, 70% matrix, and 10% platform administration. Direct and matrix amounts are member liabilities; admin revenue, unallocated direct, and unallocated matrix are tracked separately in the platform revenue ledger.

Matrix placement uses the sponsor's active position as the search root, traverses binary descendants breadth-first by level/position, requires an active binary parent, and falls back to the first available position with a valid active parent (or the root). parent_node_id is the actual matrix relationship and is not derived from sponsor ancestry.

Staff administration is isolated from member wallet sessions through admin_users / admin_sessions, email/password authentication, lockout, server-side session validation, credential-change revocation, and protected /api/admin-portal/* analytics endpoints.

### Approved package catalog
- 2x4 Starter 10 USDT; Growth 25 USDT; Elite 50 USDT.
- 2x6 Starter 30 USDT; Growth 60 USDT; Elite 120 USDT.
- 2x4 distribution: 30/25/25/20% of the matrix pool by levels 1–4.
- 2x6 distribution: 30/20/15/10/10/15% of the matrix pool by levels 1–6.


## PR #61 — Accessible matrix guidance release (2026-12-04)
- PR #61 (`fix/matrix-guidance-accessibility`) was squash-merged to `main` as `456fda4082f4db23616e2e4cb5e58014c4235e2b` (`fix(frontend): preserve accessible matrix guidance text`).
- Main-branch GitHub Actions run `47405722670` completed successfully; frontend and backend jobs both passed.
- The change removes CSS-generated replacement copy that hid real matrix guidance text (`font-size: 0` plus `:after` content). Guidance remains real, selectable DOM text for assistive technology, translation, copy/paste and responsive styling; regression coverage asserts the real text and absence of the hiding hack.
- Render service `srv-dajmafdg1s2s73ba8k5g` deployed this exact SHA in deployment `dep-dc9h2i2fngtc73f6taa0`. Render events show build and deploy succeeded at 2026-12-04 19:17:31 UTC; startup log confirms `Zenit API listening on 0.0.0.0:10000` and Render marked the service live. Deployment used the existing build cache (`clearCache:false`).
- Render automatic deployment did not create an event for this main push; a controlled deployment was triggered only after confirming CI success and no automatic deployment had started. Root cause of missed GitHub-to-Render event delivery remains unknown; do not infer a webhook cause.
- Verification boundary: Render build/deploy/startup are verified, but public `/` and `/health` URLs could not be fetched from this session (web fetch returned inaccessible URL). No live browser visual check, API health response, CORS check or real-device flow is claimed. Service `healthCheckPath` remains blank despite `render.yaml` declaring `/health`; configuration drift is open and was not changed.
- Build still emits the existing Vite large-chunk warning (including chunks above 500 kB). Treat bundle splitting/performance work as a separate, measured follow-up; do not silence the warning by merely raising the limit.
- No production member, financial, wallet, PIN, session, ledger, staff or admin records were changed.


---

# Decentralization and on-chain evolution roadmap — 2026-12-05

## Current architecture: hybrid Web3, not fully decentralized

ZENIT currently uses BNB Smart Chain (chain ID 56) for wallet connectivity and verification of relevant USDT transfers. The backend API and Supabase PostgreSQL still execute and store important application functions, including member authentication/session management, PIN verification, package lifecycle rules, matrix placement, earnings/ledger accounting, withdrawal review, notification delivery and staff administration.

The existing package-settlement path verifies the chain, token contract, sender, receiver, receipt success, confirmation depth and exact USDT Transfer event before committing the corresponding application records. This is blockchain-connected settlement verification; it does not mean that the entire program or accounting system is executed by decentralized smart contracts.

Repository/source review recorded in the current engineering handoff has not identified a deployed ZENIT Solidity, Vyper or Move smart contract. No ZENIT contract address, contract audit or fully on-chain matrix/reward engine may be claimed until independently verified. The existing USDT token contract is an external network asset, not a ZENIT protocol contract.

## Target architecture

The objective is progressive, evidence-based decentralization. Move only functions that benefit from public verifiability and deterministic on-chain execution. Retain private, operational and legally sensitive data off-chain.

### Phase 0 — inventory and threat model (required before contract implementation)

- Map each current financial invariant and state transition to its source of truth: chain, backend, database or operator process.
- Document trust assumptions, privileged roles, failure modes, replay/reorg risks, transaction finality, upgrade authority and emergency recovery.
- Identify which rules are safe and useful to enforce publicly on-chain and which require private data or human review.
- Establish a contract threat model and independent review scope before selecting the final contract toolchain.
- Do not change production settlement, member balances, package purchases, withdrawals or historical records during this phase.

### Phase 1 — verifiable chain evidence

- Standardize persisted chain evidence for every relevant transaction: chain ID, transaction hash, block number/hash, transaction/log index, token contract, sender, receiver, raw token amount, receipt status and observed confirmation/finality state.
- Make transaction references independently inspectable through the appropriate BNB Chain explorer, while keeping private member data out of public URLs and events.
- Make the event indexer idempotent and reorg-aware. A previously observed log must not be counted twice, and a transaction must not be treated as final before the configured confirmation policy is met.
- Reconcile indexed events against the existing database ledger; record discrepancies for review instead of silently rewriting historical records.
- Preserve the backend as the current business-rule and accounting authority until a separately approved contract migration is complete.

### Phase 2 — isolated smart-contract proof of concept

- Build a separate, reviewable Solidity contract workspace only after Phase 0 is approved. Select and pin the toolchain after a small reproducible prototype; do not introduce a contract dependency into production merely for branding.
- Begin with the narrowest useful scope, such as an independently verifiable payment/settlement registry or a constrained escrow/vault design, rather than moving the entire application into one contract.
- Specify exact roles, permitted transitions, token allowlists, amount precision, replay protection, pause/recovery behavior, event schemas and upgrade policy.
- Include unit, integration, fuzz, invariant and adversarial tests; test chain reorg handling and failed/duplicate transactions.
- Use BNB Smart Chain testnet first. Never point a prototype at the production treasury or real member funds.

### Phase 3 — independent security and controlled migration

- Require independent smart-contract security review/audit, remediation of findings, reproducible deployment artifacts and verified source code before mainnet deployment.
- Use appropriately separated multisignature control for any contract administrator or treasury authority; evaluate timelocks, least privilege, emergency pause limits and transparent governance.
- Run a shadow reconciliation period in which contract events and existing backend calculations are compared without double-crediting or changing balances.
- Define a migration and rollback plan, explicit member communication, accounting reconciliation and operator approval before any production value is routed through a new contract.
- Do not introduce automated treasury signing or custody of member assets in the application backend.

### Phase 4 — progressive decentralization

- Move only proven, audited deterministic functions to contracts where doing so improves user security, transparency and resilience.
- Keep authentication secrets, PIN hashes, email/phone details, identity documents, session tokens and private member information off-chain.
- Treat wallet addresses and public transaction histories as potentially linkable personal data; avoid emitting unnecessary identifiers or referral/member metadata in contract events.
- Consider governance only after contract responsibilities, legal obligations, voting power, emergency authority and conflict-of-interest controls are clearly specified.
- Publish verified contract addresses, source, audit reports, deployment chain, version and upgrade/admin controls in a transparency registry only after deployment is real.

## Acceptance gates and non-negotiable safeguards

1. No statement that ZENIT is fully decentralized until the actual contract scope and control model support that statement.
2. No smart-contract deployment to mainnet without explicit operator approval and independent security review.
3. No on-chain storage of PINs, credentials, personal data or private member records.
4. No change to existing production member, wallet, financial, ledger, package or withdrawal records as part of architecture documentation.
5. No duplicate accounting: every on-chain event and corresponding database ledger entry must have a stable idempotency key and reconciliation trail.
6. Existing backend controls remain authoritative until a tested, audited and explicitly approved migration changes that boundary.

## Current status

- Network integration: BNB Smart Chain, chain ID 56.
- Relevant USDT transfer verification: implemented in the backend settlement flow.
- ZENIT-owned smart contracts: no deployed contract verified in this repository handoff.
- Contract address / independent audit: not established; do not advertise either.
- Decentralization roadmap: documented as a future engineering objective, not a completed feature.


## Phase 0 source inventory — 2026-12-05

The initial source-based trust-boundary and payment-evidence inventory is maintained in [`docs/DECENTRALIZATION_INVENTORY_2026-12-05.md`](docs/DECENTRALIZATION_INVENTORY_2026-12-05.md). It confirms that BNB Chain USDT transfers are checked by the backend, while membership, matrix placement, reward allocation, balances, and withdrawals remain backend/database-controlled. It also records the missing structured evidence fields and reorg-reconciliation requirements to address before moving any financial rule on chain. This is a static source review, not a live-chain or independent security audit.


## Phase 1 settlement evidence foundation — 2026-12-05

The proposed additive database foundation for Phase 1 is documented in [`docs/PHASE1_SETTLEMENT_EVIDENCE_2026-12-05.md`](docs/PHASE1_SETTLEMENT_EVIDENCE_2026-12-05.md). It introduces a backend-only, RLS-protected evidence table for BNB Chain transaction, block and Transfer-log coordinates. This is schema groundwork only: the runtime settlement path remains unchanged, no historical evidence is backfilled, and no indexer or reorganisation watcher is active. Evidence ingestion must remain shadow-only until idempotency, independent RPC/canonical-block checks, reorg handling and reconciliation have passed review. No financial rules or production accounting are moved on chain by this phase.


## Financial ledger separation — 2026-12-30 approved direction

- Member USDT deposits are principal, not earnings. They are activation-only and must not be withdrawable.
- Package activations may use either a direct wallet transfer or a previously verified deposit balance. Deposit-balance debits must be atomic and share the existing package settlement path so sponsor attribution, matrix placement, referral earnings and platform allocations remain unchanged.
- Withdrawals are sourced only from eligible completed earnings. The approved fee model is a fixed 1 USDT service fee deducted from gross withdrawal; the member receives gross minus fee. Actual BNB network gas is a separate platform operating cost, not part of the member fee.
- The user selected the existing PAYMENT_RECEIVER_ADDRESS wallet as both deposit receiver and future payout wallet for now. The future payout flow is wallet-confirmed: an authorized admin reviews the request and fee, initiates a transfer, approves it in the connected wallet, and the backend verifies the resulting BNB Smart Chain transaction. Never put a private key or recovery phrase in chat, frontend code, ordinary logs or an untrusted server setting.
- Demo must use its own database and simulated deposits/activations/withdrawals only. It must never access production treasury or signing credentials.
- Implementation status at this update: PR #197 has the withdrawal fee/accounting foundation; PR #198 has deposit intents, on-chain verification and verified-deposit ledger credits. Neither is merged or deployed. Atomic activation spending, dashboard separation, treasury operations, signer workflow, demo port and final operational limits remain future work.


## Financial-system implementation checkpoint — 2026-12-30

- Deposit principal is distinct from earnings and is activation-only. Historical direct package payments are not backfilled as reusable deposit balance.
- PR #198 implements deposit intents, exact BSC USDT transfer verification, global transaction-hash claims across deposit/package payment flows, append-only deposit credits/debits, shared package settlement and atomic deposit-funded activation. Member dashboard and transaction history show principal, activation spend, remaining balance, package payments, earnings and withdrawals separately.
- PR #198 integration tests verify the activation path, idempotent retry/no double debit, insufficient balance rejection, and balance/history reporting. Code head 761267458b586ac52ce63bfb14d06e4ecc2a82e0 passed backend and frontend CI. Draft only; no live deployment.
- PR #197 implements the fixed 1 USDT service fee and net payout accounting, with actual BNB gas recorded separately. A read-only admin Treasury view/API has been added to that branch; it reports wallet balances, pending liabilities, completed payouts, service fees and gas, and deliberately disables sending until wallet-confirmed signer safeguards are ready. CI pending for its latest treasury commit.
- Demo selective port, secure connected-wallet payout, final limits/failure recovery, production/demo DB identity cross-check, hosted migrations and independent deployments remain outstanding.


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


## Financial integration safety notes — 2027-01-01

- Automatic incoming USDT detection may associate a transfer only with one exact, time-valid pending request from the matching wallet to the configured receiver. If package and deposit requests both match, the scanner leaves the transfer unassigned for review.
- For a deposit intent, chain transaction claim, intent hash link, and audit record are one database transaction. Scanner association is not balance credit: a member's deposited balance is credited only after the separate confirmation path verifies the transaction receipt, confirmation depth, and exact USDT Transfer event.
- Withdrawal accounting uses gross request amount, fixed 1 USDT service fee, and net payout. The payout sender is required to be the same exact wallet as the configured payment receiver.
- Demo and production are isolated environments. CI migrations run only against disposable test PostgreSQL; no hosted database migrations or live payout deployments are implied by CI success.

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
