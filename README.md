# ZENIT Protocol

Production-oriented wallet-first blockchain member platform with a Vite frontend and Node/TypeScript API, developed by Royal FinTech.

## Deployment

- Frontend: Vercel from `frontend/`, build `npm run build`, output `dist/`.
- Backend: Render Web Service from `backend/`, build `npm ci && npm run build`, start `npm start`.
- Database: Supabase PostgreSQL using the database connection string from Supabase.
- Wallet authentication: Reown AppKit / WalletConnect with BNB Smart Chain.

The frontend only stores the public API base URL and Reown project ID. JWT, database credentials and any server secrets remain backend-only.

## Architecture and database

See `BUILD_CONCEPT.md` for the current end-to-end architecture, authentication model, package settlement flow, withdrawal lifecycle, database invariants, deployment boundaries, and engineering workflow.

Production migrations are tracked in `supabase/migrations/`. Do not run superseded migrations from older revisions of this repository.

## Important production boundary

The application now supports real wallet-signature authentication, backend-backed profiles, referrals, matrix data, transactions and withdrawal-request creation. It does **not** claim that a withdrawal is paid on-chain. Real-value settlement still requires a separately deployed/audited smart contract, transaction processor, confirmation/indexing process and explicit withdrawal approval rules.


## Smart-contract and decentralization status

ZENIT currently uses BNB Smart Chain for wallet connectivity and backend verification of relevant USDT transfers. Member accounts, program rules, matrix placement, reward calculations, ledger balances and withdrawal workflows remain backend/database-controlled. The product roadmap is to introduce carefully scoped, independently reviewed smart-contract components and progressively decentralize suitable functions. No ZENIT-owned mainnet smart contract or independent contract audit is currently verified in this repository. Do not treat the USDT token contract as a ZENIT protocol contract.
