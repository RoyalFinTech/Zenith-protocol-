# ZENIT Phase 1 — Settlement Evidence Store

**Date:** 2026-12-05  
**Implementation branch:** `feat/phase1-settlement-evidence-schema`  
**Base:** `a445fe9f484a44fb7288a5556553c26f732de863`  
**Status:** Additive database foundation only; shadow ingestion and canonical-chain watcher are not enabled.

## Scope of this change

The migration `20261205010000_chain_settlement_evidence.sql` creates `public.chain_settlement_evidence` as a separate evidence record linked to one package purchase. It stores the chain and event coordinates needed to independently re-check a payment:

- chain ID, transaction hash, block number and block hash;
- transaction index and ERC-20 log index;
- token contract, sender, receiver, raw token amount and decimals;
- successful receipt status, observed confirmations and provider identifier;
- version, canonicality status, observation/verification timestamps and last-check timestamp.

The database enforces one evidence record per purchase and uniqueness of a chain transaction/log event. The table is RLS-enabled and inaccessible to the Supabase `anon` and `authenticated` roles, consistent with the existing backend-only data access model.

## Safety boundary

- The migration is additive. It does not update, backfill, delete or rewrite package purchases, ledger rows, balances, memberships, withdrawals or historical records.
- No application route writes to this table in this phase. The existing package settlement verifier and its financial side effects are unchanged.
- No indexer, cron, worker, RPC cross-check, reorg handler or member-facing explorer has been activated.
- An empty evidence table is not proof that any past payment was re-verified. Historical evidence must only be populated from independently retrieved and validated canonical receipts.
- `canonicality_status` is a workflow marker, not cryptographic proof of finality. A later watcher must compare block hashes with canonical chain data and safely mark disputed/orphaned events; it must not silently reverse ledger history.
- This change does not deploy a smart contract or move any business rule on-chain.

## Required next implementation gates

1. Add a typed evidence-ingestion module that records the exact matched `Transfer` log and receipt coordinates in shadow mode only.
2. Make ingestion idempotent and test duplicate delivery, duplicate log, same transaction with distinct logs, purchase races and malformed evidence.
3. Re-fetch the receipt and canonical block hash through an independent RPC provider; explicitly model provider disagreement and reorg transitions.
4. Build a reconciliation report comparing shadow evidence to the existing purchase and ledger records without mutating them.
5. Review retention, operator access, observability and alerting before enabling a scheduled watcher.
6. Only after a separate approval and threat-model review consider whether verified evidence can inform financial state transitions.

## Verification limits

CI must apply this migration to its disposable test database and run the existing frontend/backend suites. That demonstrates migration compatibility, not production rollout, live RPC correctness, chain finality, or independent security audit. Production schema/deployment status must be checked separately.
