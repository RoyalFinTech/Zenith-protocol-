# ZENIT Protocol — Decentralization Phase 0 Inventory

**Review date:** 2026-12-05  
**Repository checkpoint:** `main` after PR #83 merge (`26e5046646406920c624b6a13d943394761d36b5`)  
**Review type:** Static source and migration inspection; not a live-chain, production-data, penetration, or independent security audit.

## Executive finding

ZENIT currently has a **hybrid architecture**. It connects to BNB Smart Chain (chain ID 56) and verifies member-submitted USDT transfers against transaction and receipt data. The application still relies on its Node backend and PostgreSQL/Supabase database for member identity, authentication, package state, matrix placement, allocation calculations, earnings, ledger balances, withdrawal requests, and administrative decisions.

This is a useful starting point for progressive decentralization, but it is not a fully decentralized application today. The inspected repository checkpoint contains no verified ZENIT-owned Solidity/Vyper/Move contract source, deployed ZENIT contract address, or independent contract audit. Do not market core member or financial operations as smart-contract enforced.

## 1. Current trust boundaries

| Capability | Current authority / source of truth | On-chain role |
|---|---|---|
| Member profile and identity | Backend + `app_users` database records | Wallet address is used as an identity anchor; profile data is off-chain |
| Wallet ownership and sessions | Backend signature/nonce flow, PIN verification and session tables | Wallet signature proves control of an address; session authorization remains backend-controlled |
| Package catalog and eligibility | Database catalog, economics snapshots and backend validation | No package eligibility contract verified |
| Package payment | BNB Smart Chain transaction/receipt checked by backend RPC client | USDT transfer event is verified on chain |
| Matrix placement and parent/ancestor selection | Backend transaction + `matrix_nodes` / `matrix_memberships` | No on-chain placement state verified |
| Direct/matrix/admin allocation | Backend calculation using frozen package economics and distribution rules | No on-chain allocation contract verified |
| Member earnings and ledger | PostgreSQL `ledger_transactions` and related tables | Database is authoritative for displayed/accounted balances |
| Withdrawals and payout approvals | Backend routes, withdrawal records and staff/admin process | No on-chain vault or autonomous payout contract verified |
| Notifications and support | Backend services and external delivery providers | Off-chain |

## 2. What the package-payment verifier currently does

Source reviewed: `backend/src/routes/packages.ts`; configuration: `backend/src/config.ts`; migrations include package purchase settlement hardening and package economics snapshots.

1. Builds a Viem public client using the configured BNB Smart Chain RPC URL. Production configuration enforces chain ID 56. The default USDT token address is `0x55d398326f99059ff775485246999027b3197955`, but production environment configuration must be verified independently.
2. Loads the configured payment receiver and reads the configured token's `decimals` and `symbol`; the symbol must match the configured primary asset.
3. Requires the submitted transaction hash to resolve, checks the transaction sender against the authenticated wallet, checks the destination contract against the configured token, and checks the transaction chain ID when present.
4. Requires a successful receipt and a configured minimum confirmation count.
5. Parses ERC-20 `Transfer` events and requires a matching token contract, sender, receiver and exact raw token amount.
6. Starts a database transaction, locks the pending purchase row, checks purchase status and the frozen package economics snapshot, then applies matrix membership/placement and accounting updates.
7. Stores the payment transaction hash, receipt block number and confirmation count on the package purchase. It also writes a completed deposit ledger row and derives direct/matrix/admin allocations from the stored purchase snapshot.

This is meaningful on-chain payment verification. It does **not** mean that the package, matrix, reward allocation or withdrawal logic is enforced by a smart contract.

## 3. Evidence gaps to close before treating payment as independently auditable

The currently inspected settlement write persists the transaction hash, block number and confirmation count. It does not persist all of the following evidence fields in the purchase record/ledger metadata:

- chain ID captured with the individual settlement;
- block hash and transaction index;
- matched ERC-20 log index;
- exact token contract address as immutable settlement evidence;
- raw token amount and token decimals used for the comparison;
- receipt status and the matched event's from/to addresses in a structured evidence record;
- the RPC/provider identity and verification timestamp.

The inspected path also does not show a continuous canonical-chain watcher that rechecks previously confirmed settlements, detects a reorganization, pauses affected downstream accounting, and reconciles or reverses the corresponding off-chain entries safely. This is a source-review observation, not proof that no operational process exists outside this repository.

**Important timing risk:** confirmation is checked before the PostgreSQL transaction begins. A chain reorganization or provider inconsistency between RPC verification and database commit is not addressed by the evidence fields currently observed. A later verifier/indexer should re-read the canonical block/receipt and reconcile evidence before finality is treated as durable.

## 4. Trust and security assumptions

- **RPC trust:** the verifier currently depends on the configured RPC endpoint. Provider outage, stale data, inconsistent responses, or provider compromise can affect verification. A future indexer should cross-check critical evidence using independent BNB Chain RPC providers or a separately operated node.
- **Token trust:** the configured token contract is trusted. Symbol/decimals checks are not a substitute for verifying the exact token address and contract behavior against an approved chain-specific configuration.
- **Receiver trust:** payment is sent to a configured receiver address. The inspected flow is not an audited escrow/vault contract and does not provide trustless custody or autonomous payout.
- **Backend trust:** database and backend privileges can affect membership, accounting, withdrawals and displayed balances. Database controls, audit logs, restricted operator roles and reconciliation remain critical.
- **Finality/reorg trust:** a confirmation threshold reduces risk but is not equivalent to recording a canonical block proof or implementing reorg recovery.
- **Wallet privacy:** wallet addresses and transaction histories are publicly linkable. Do not put names, phone numbers, PINs, credentials, recovery secrets, session tokens or other personal data on chain.

## 5. Safe Phase 1 proposal — verifiable evidence before contracts

Implement this as a separate, backward-compatible evidence layer before moving financial rules on chain:

1. Define a versioned `chain_settlement_evidence` record linked to a purchase. Store chain ID, tx hash, block number/hash, transaction index, log index, token contract, sender, receiver, raw amount, decimals, receipt status, observed confirmations, provider/source, and timestamps.
2. Keep the existing purchase and ledger rows intact. Add new nullable evidence fields/table and backfill only when the original chain receipt can be independently retrieved and verified. Never fabricate missing historical evidence.
3. Make ingestion idempotent using a unique key such as (chain ID, transaction hash, log index). Enforce transaction-hash reuse rules without confusing multiple legitimate transfer events in one transaction.
4. Recheck block hashes against canonical chain data. If a reorg is detected, mark evidence disputed, stop new dependent settlement actions, and route the case to a deterministic reconciliation workflow. Do not silently rewrite historical financial rows.
5. Expose a member-facing explorer link and structured evidence details, while avoiding leakage of private member information.
6. Run the new verifier in shadow mode against existing records and compare its results with the current settlement path before it can authorize any financial state change.

## 6. Candidate on-chain boundaries for later testnet research

Only after Phase 1 evidence and a separate threat model should a testnet prototype be scoped. Candidates for research (not approvals to deploy) are:

- a narrowly scoped settlement registry that records verified purchase/payment references;
- a deterministic allocation/claim contract only if its rules can be specified completely and reconciled against existing economics;
- a constrained escrow/vault only after custody, signer, emergency, upgrade, and withdrawal policies are agreed.

Matrix placement, rewards, and withdrawals must not be moved merely because they are technically expressible in Solidity. First specify invariants, replay protection, idempotency, failure recovery, access control, upgrade authority, pause authority, and the consequences of irreversible mistakes.

## 7. Gates before any mainnet contract or financial migration

- Written operator approval for scope, treasury model, and deployment.
- Threat model and invariant specification reviewed independently.
- Reproducible testnet deployment and comprehensive unit, integration, fuzz, and invariant testing.
- Independent smart-contract security audit and remediation of all critical/high findings.
- Verified contract source and published deployment metadata.
- Multisig control, least-privilege roles, timelock where appropriate, emergency pause/recovery, and explicit upgrade policy.
- Shadow reconciliation against the existing backend ledger and historical records.
- A reversible, staged migration plan where technically possible; explicit handling where blockchain irreversibility makes rollback impossible.
- No personal data, PINs, credentials, private recovery data, or session tokens on chain.

## 8. Review limitations and next actions

This inventory is based on static source/migration inspection at the stated commit. It does not query production member or financial records, prove the configured production RPC/token/receiver values, test a live payment, inspect an operator's external treasury controls, or constitute an independent audit.

Next engineering actions:

1. Complete the Render auto-deploy configuration gate and verify the WalletConnect release is actually live.
2. Review the complete settlement transaction and database constraints with concurrency/replay/reorg-focused tests.
3. Design the Phase 1 evidence schema and shadow indexer; do not enable it to mutate financial state initially.
4. Continue authentication, responsive, push-delivery and ledger integrity acceptance separately from decentralization work.

**No production member, wallet, PIN, session, balance, ledger, withdrawal, referral, staff or admin records were changed in preparing this inventory.**
