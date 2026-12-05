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


## 2026-12-05 implementation update — shadow observation writer

- Added `backend/src/services/settlement-evidence.ts` with a typed, best-effort writer for the exact matched BNB Chain USDT `Transfer` event. It records chain ID, transaction hash, receipt block number/hash, transaction index, matched log index, token contract, sender/receiver, raw token amount, decimals, successful receipt status, confirmation observation and a non-secret provider label.
- The package-confirmation route invokes this writer only after the existing financial settlement transaction commits. It requires a mined log index. The writer uses `ON CONFLICT DO NOTHING` and catches/logs evidence-storage failures; it cannot roll back or block the established purchase, membership, allocation, ledger, notification or response path.
- Every new record starts with `canonicality_status='observed'`. This is deliberately not a finality claim. A follow-up migration drops the `verified_at` default and documents that `verified_at` remains NULL until independent verification succeeds; an observation must not look verified merely because it was inserted. No independent RPC cross-check, canonical block watcher, reorg detector, retry queue or reconciliation report is active yet. An evidence-write failure is logged but not automatically retried; a later read-only reconciliation/replay process is still required.
- Existing confirmed purchases are not backfilled. Only future successful confirmation requests reaching the new code path can produce observations.
- Added unit tests for exact evidence parameter mapping, absence of accounting SQL in the writer, idempotent conflict handling, and non-blocking behavior on database failure. CI must verify TypeScript, unit and integration suites before merge.

## Production schema rollout verification

- The Zenith production Supabase project was identified as `fukvhfrqafudqwnnuimq`. Before migration, the table was confirmed absent.
- The additive migration was applied through the Supabase migration workflow and recorded remotely as version `20261205010644`, name `chain_settlement_evidence`. Production verification confirmed table exists, RLS is enabled, `anon` and `authenticated` have no SELECT or INSERT privileges, both unique constraints exist, and the table contains zero rows.
- The follow-up implementation branch renames the repository migration file to `20261205010644_chain_settlement_evidence.sql` so the checked-in timestamp matches the production migration history and a future `supabase db push` does not replay the same logical migration under a second version.
- This is a schema-only rollout. No production package, member, balance, ledger, withdrawal or historical record was modified.


## Verification timestamp semantics correction

- Final review found the original table definition defaulted `verified_at` to `now()`, which could imply independent verification even though runtime rows are only `observed`.
- Added `20261205011300_settlement_evidence_verified_at_semantics.sql` to drop that default and clarify the table/column comments. `verified_at` remains NULL until a future independent verifier explicitly sets it.
- This is additive metadata semantics only; it does not change any financial or member data. CI must apply both migrations in order before this PR is merged.
