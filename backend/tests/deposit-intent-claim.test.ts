import { describe, expect, it } from 'vitest';
import { linkDetectedDepositIntent, type DepositClaimClient, type DepositClaimPool } from '../src/services/deposit-intent-claim.js';

function fakePool(options: { claimRows?: number | null; linkedRows?: number | null; failAudit?: boolean } = {}) {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  let released = false;
  const client: DepositClaimClient = {
    async query(sql, values) {
      calls.push({ sql, values });
      if (sql.includes('insert into chain_transaction_claims')) return { rowCount: options.claimRows ?? 1 };
      if (sql.includes('update deposit_intents')) return { rowCount: options.linkedRows ?? 1 };
      if (sql.includes('insert into audit_logs') && options.failAudit) throw new Error('audit write failed');
      return { rowCount: 1 };
    },
    release() { released = true; }
  };
  const pool: DepositClaimPool = { async connect() { return client; } };
  return { pool, calls, wasReleased: () => released };
}

const input = {
  chainId: 56,
  txHash: `0x${'a'.repeat(64)}`,
  depositIntentId: '00000000-0000-4000-8000-000000000001',
  userId: '00000000-0000-4000-8000-000000000002',
  transferTime: 1_798_761_600_000,
  blockNumber: 123456n,
  transferLogIndex: 7,
  amount: '10.25'
};

describe('automatic deposit intent claim transaction', () => {
  it('claims the hash, links the intent, audits and commits in one transaction', async () => {
    const f = fakePool();
    await expect(linkDetectedDepositIntent(f.pool, input)).resolves.toBe(true);
    const sql = f.calls.map(call => call.sql.trim().toLowerCase());
    expect(sql[0]).toBe('begin');
    expect(sql[1]).toContain('insert into chain_transaction_claims');
    expect(sql[2]).toContain('update deposit_intents');
    expect(sql[3]).toContain('insert into audit_logs');
    expect(sql[4]).toBe('commit');
    expect(f.wasReleased()).toBe(true);
  });

  it('rolls back without linking when the chain transaction is already claimed', async () => {
    const f = fakePool({ claimRows: 0 });
    await expect(linkDetectedDepositIntent(f.pool, input)).resolves.toBe(false);
    const sql = f.calls.map(call => call.sql.trim().toLowerCase());
    expect(sql).toContain('rollback');
    expect(sql.some(value => value.includes('update deposit_intents'))).toBe(false);
    expect(sql.some(value => value.includes('insert into audit_logs'))).toBe(false);
    expect(f.wasReleased()).toBe(true);
  });

  it('rolls back the chain claim if the pending intent changed or expired', async () => {
    const f = fakePool({ linkedRows: 0 });
    await expect(linkDetectedDepositIntent(f.pool, input)).resolves.toBe(false);
    const sql = f.calls.map(call => call.sql.trim().toLowerCase());
    expect(sql).toContain('rollback');
    expect(sql.some(value => value.includes('insert into audit_logs'))).toBe(false);
    expect(f.wasReleased()).toBe(true);
  });

  it('rolls back if the audit record cannot be written', async () => {
    const f = fakePool({ failAudit: true });
    await expect(linkDetectedDepositIntent(f.pool, input)).rejects.toThrow('audit write failed');
    const sql = f.calls.map(call => call.sql.trim().toLowerCase());
    expect(sql).toContain('rollback');
    expect(sql).not.toContain('commit');
    expect(f.wasReleased()).toBe(true);
  });
});
