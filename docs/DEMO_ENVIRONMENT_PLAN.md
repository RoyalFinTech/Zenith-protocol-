# ZENIT Protocol — Isolated Demo Environment Plan

**Branch:** demo/sandbox-environment
**Production baseline:** main
**Status:** Source audit completed for the primary wallet, package, matrix, withdrawal, notification and admin paths. First demo-mode application slice is implemented on `demo/sandbox-environment` and under CI review in draft PR #188. Isolated Supabase demo project is healthy. No demo service is deployed yet.

## Non-negotiable isolation rules
1. Production Render services, production Supabase project, production environment variables, production wallet receiver, and production records remain untouched.
2. Demo runs against a separately provisioned database with a separately generated schema and demo-only seed data.
3. Demo backend rejects real package-payment submission, chain settlement, payout execution, and any operation that could transfer real assets.
4. No production database URL, JWT secret, payment receiver, payout sender, bot token, mail credentials, or other production secret may be copied into demo.
5. Wallet connection is a demo identity step. The browser may connect a wallet through the familiar wallet selector, but the demo must not request a payment, token approval, or transaction signature. A clear demo-only identity message must be used.
6. All simulated purchase, activation, matrix placement, referral credit, earnings, ledger, notification, and withdrawal records must be persisted only in the demo database and visibly marked simulated.
7. Referral links must preserve the existing /r/:code journey, capture referral attribution at wallet identity creation, and remain inside the demo origin.
8. Demo UI must carry a persistent notice: DEMO ENVIRONMENT — SIMULATED DATA — NO REAL FUNDS.

## Verified production baseline
- Monorepo: Vite frontend + Node/TypeScript Express API.
- Production backend Render service exists in Royal's workspace; current service name: Zenith-protocol-.
- Backend build script compiles TypeScript, builds the Vite frontend, and bundles the frontend into the backend release (frontend-dist).
- Backend currently connects to PostgreSQL through DATABASE_URL; Supabase is the production database provider.
- Wallet identity uses Reown AppKit/WalletConnect and BNB Smart Chain. Backend authentication uses a wallet nonce and signature.
- Current package-purchase route performs live BNB Smart Chain USDT contract metadata and transfer verification. This route must be replaced or isolated in demo mode before deployment.
- Current README states that member accounts, programme rules, matrix placement, reward calculations, ledger balances, and withdrawal workflows are backend/database-controlled. No ZENIT-owned mainnet smart contract or independent contract audit is verified in the repository.

## Canonical programme catalogue to reproduce
Source: docs/PACKAGE_ECONOMICS.md.

| Programme | Tier | Price |
|---|---|---:|
| 2×4 | Starter | 10 USDT |
| 2×4 | Growth | 25 USDT |
| 2×4 | Elite | 50 USDT |
| 2×6 | Starter | 30 USDT |
| 2×6 | Growth | 60 USDT |
| 2×6 | Elite | 120 USDT |

Growth and Elite upgrade the existing position; they are not new matrix positions. Required order: Starter → Growth → Elite.

Each confirmed purchase allocation model is 20% direct/referral, 70% matrix, and 10% platform administration revenue. Admin revenue is not a member earning. Missing direct or matrix ancestors remain unallocated rather than being silently reassigned.

- 2×4 matrix pool distribution: 30% / 25% / 25% / 20% across four levels.
- 2×6 matrix pool distribution: 30% / 20% / 15% / 10% / 10% / 15% across six levels.
- The 2×4 programme has 30 descendant slots; the 2×6 programme has 126 descendant slots.
- Exact placement, rollover, completion, and lifecycle behavior must be ported from active SQL functions and API code—not guessed from the diagram alone.

## Planned implementation stages
### Stage 1 — Complete source audit
- Inspect active frontend navigation and referral routing.
- Trace wallet nonce/signature, account creation, referral capture, and session handoff.
- Trace package catalogue, upgrade eligibility, matrix placement, earnings allocation, ledger, and withdrawal lifecycle through SQL functions and API routes.
- Identify external integrations that must be disabled or redirected to demo-safe behavior.

### Stage 2 — Demo backend mode
- Add explicit demo-mode configuration that fails closed unless demo mode and a demo database are both configured.
- Keep the same API contract where practical, but route all financial actions to simulation-only database logic.
- Use demo-only seeded accounts and a deterministic simulation ledger.
- Disable real chain reads/writes, payment verification, token approvals, real payouts, and production notifications.
- Add tests proving demo mode cannot invoke production payment or payout paths.

### Stage 3 — Demo frontend
- Reuse the current branded frontend and page structure.
- Inject a visible demo ribbon and demo-specific wallet copy.
- Keep referral URL behavior and dashboard navigation.
- Replace purchase confirmation with simulated activation; show explicit simulated status on earnings, transactions, and withdrawals.
- Keep wallet connection optional for visitors who want to inspect the demo; if connected, use it only as a demo identity and never ask for a financial signature.

### Stage 4 — Isolated deployment
- Create a dedicated Render PostgreSQL database or another separately approved isolated PostgreSQL project.
- Provision only demo-specific environment variables and a new JWT secret.
- Deploy a separate Render web service from this branch using the repository build script and bundled frontend.
- Configure demo APP_ORIGIN, API_PUBLIC_URL, and CORS to the demo origin only.
- Do not configure production receiver/payout addresses or production credentials.

### Stage 5 — Verification
- Test fresh visitor → referral welcome → wallet connect → demo account → dashboard.
- Test both matrix programmes and all six package tiers, including upgrade order and price.
- Test direct referral attribution, matrix placement, distribution, simulated ledger balances, withdrawal request, and history.
- Test reload/session restore, mobile wallet return, desktop wallet selection, and mobile/tablet layouts.
- Confirm demo records exist only in the demo database and production database/service configuration has not changed.
- Publish the demo URL only after full end-to-end tests pass.

## Current progress
- [x] Confirmed production repository and current main baseline.
- [x] Created isolated working branch demo/sandbox-environment.
- [x] Identified production Render service and Royal workspace.
- [x] Confirmed production backend's real-chain purchase path must not be reused unchanged.
- [x] Retrieved canonical package catalogue and matrix economics from repository documentation.
- [x] Trace wallet nonce/signature authentication and referral attribution at first successful wallet authentication.
- [x] Trace package eligibility, Starter → Growth → Elite upgrades, sponsor-subtree placement, binary parent positions, direct/referral allocation, matrix ancestor allocation, and platform revenue accounting.
- [x] Confirm the member withdrawal route only creates a reserved request; admin payout completion verifies a real BNB Smart Chain transfer and must remain disabled in demo.
- [x] Finish auditing frontend transaction/withdrawal and notification flows.
- [x] Connected isolated Supabase project `ctrnkxqobheuuuxuzsxl` (`Zenith-protocol-demo`, `eu-west-1`) and verified `ACTIVE_HEALTHY`.
- [x] Applied the canonical schema plus ordered follow-up migrations to the isolated demo project; verified the expected six package tiers, two programmes, 156 matrix nodes, empty member/financial tables, and RLS enabled on all listed public tables.
- [x] Kept production untouched; all database operations targeted only the demo project.
- [ ] Resolve the one intentionally skipped `remove_seeded_admin_bootstrap` migration after confirming whether any demo admin rows need cleanup (currently zero rows, so no cleanup is required).
- [x] Fixed the mutable-search-path warning on `public.package_economics_quote(uuid)` with a dedicated follow-up migration; verified the function executes and the Supabase security advisor reports no remaining security findings.
- [x] Implement first demo-only backend behavior: fail-closed mode, separate JWT secret, explicit demo database identity, disabled external messaging/push, simulated package settlement, and simulated admin withdrawal completion (CI/runtime tests pending).
- [x] Implement demo UI ribbon and package simulation branch in the existing wallet bridge; no token transfer or payment submission is called for demo quotes.
- [x] Point the demo admin portal build at a configured demo API origin; its payout completion flow no longer requests a real transaction hash in demo mode.
- [x] Provision isolated Render PostgreSQL database (free plan, Ohio; available; expires 2027-01-27; currently unused pending final database choice).
- [x] Provision and connect isolated Supabase demo project (free plan, EU West / Ireland; healthy; currently selected as the demo database).
- [x] Create separate Render demo API web service `zenith-protocol-demo-api` in Royal's workspace (Frankfurt, free plan, branch `demo/sandbox-environment`, auto-deploy disabled).
- [x] Create separate Render demo admin static site `zenith-protocol-demo-admin` (free static site, branch `demo/sandbox-environment`, auto-deploy disabled) and verify its initial deploy is live.
- [x] Configure admin portal build API origin to `https://zenith-protocol-demo-api.onrender.com` and include the admin site in demo API CORS.
- [x] Generate a separate demo JWT secret and set fail-closed demo mode/project-ref variables in Render.
- [ ] Add the isolated Supabase Session Pooler `DATABASE_URL` and `WALLETCONNECT_PROJECT_ID` to the demo API service, then provision the demo admin and deploy the API.
- [ ] Deploy and complete end-to-end QA.

**Application state (2026-12-28):** Render resources: API service `srv-dcpf3g0ae00c738fun3g` (`https://zenith-protocol-demo-api.onrender.com`, dashboard `https://dashboard.render.com/web/srv-dcpf3g0ae00c738fun3g`) and admin static site `srv-dcpf3kdckfvc73bj6hbg` (`https://zenith-protocol-demo-admin.onrender.com`, dashboard `https://dashboard.render.com/static/srv-dcpf3kdckfvc73bj6hbg`). The admin static site is live, but its API is not yet deployed. The API service has auto-deploy disabled and its first build failed before deployment; no API runtime is serving traffic. Render env includes a generated demo-only JWT secret, `DEMO_MODE=true`, the exact demo project ref, Node 22 and the build dependency override. No production secrets, payment receiver, payout sender, mail, Telegram or push credentials were copied. The demo admin login email is `demo-admin@zenithprotocol.local`; its password is stored as a demo-only Render environment variable and will be shared after provisioning. 

**Application state (2026-12-28):** Draft PR [#188](https://github.com/RoyalFinTech/Zenith-protocol-/pull/188) contains the first implementation slice. CI caught an initial TypeScript syntax error in the simulated settlement route; that was corrected, and checks for the latest commits are being rerun. The PR is draft-only, not merged, and no Render demo service has been created. The admin portal now builds with a generated `demo-config.js` from the `ZENIT_API_URL` build variable; the static site still needs provisioning and a demo API origin.

**Database state (2026-12-28):** The isolated Supabase project is healthy. The canonical production schema and ordered follow-up migrations have been applied only to that demo project, plus a demo-branch follow-up migration that pins the package quote helper's `search_path`. The database contains the package catalogue and matrix capacity seed data, but no member accounts, sessions, transactions, purchases, withdrawals, or admin users. All public tables listed by Supabase have RLS enabled and remain inaccessible to the public Data API by default. The `remove_seeded_admin_bootstrap` migration was deliberately not applied because it issues an unconditional `DELETE FROM public.admin_users`; the demo currently has zero admin rows, so there is nothing to clean up. Supabase's security advisor now reports no security findings after the dedicated `search_path` hardening migration. Informational RLS-without-policy notices are expected for this architecture: the Node API connects directly to PostgreSQL and the public Data API has no table privileges. The separately provisioned Render Postgres database remains available but unused. Demo web service, simulation code, and public demo URL have not yet been created or verified.