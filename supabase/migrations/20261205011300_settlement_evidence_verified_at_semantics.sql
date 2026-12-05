-- Keep unverified shadow observations from receiving a misleading verification timestamp.
-- The evidence writer records only observed data; independent canonicality verification
-- must set verified_at explicitly after its own successful checks.

alter table public.chain_settlement_evidence
  alter column verified_at drop default,
  alter column verified_at drop not null;

comment on table public.chain_settlement_evidence is
  'Versioned, append-oriented chain receipt evidence for shadow verification. Runtime writes are observational only; evidence is not authoritative for financial accounting.';

comment on column public.chain_settlement_evidence.verified_at is
  'Timestamp of independent verification; NULL until a separate verifier has checked the evidence.';
