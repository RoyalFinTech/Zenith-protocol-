-- Evidence is not verified until canonical block and successful receipt checks pass.
-- The monitor must be able to clear verified_at when evidence becomes disputed/orphaned.
-- This is schema-only: it does not update existing evidence or financial records.
alter table public.chain_settlement_evidence
  alter column verified_at drop not null,
  alter column verified_at drop default;

comment on column public.chain_settlement_evidence.verified_at is
  'Timestamp when canonical block and successful receipt checks verified this evidence; NULL while unverified, disputed, or orphaned.';
