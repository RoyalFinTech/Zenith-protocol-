import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db.js', () => ({ pool: { connect: vi.fn(), query: vi.fn() } }));
vi.mock('../src/config.js', () => ({ env: { nodeEnv: 'test', chainId: 56, paymentConfirmations: 2, bscRpcUrl: 'https://bsc.example' } }));
vi.mock('viem', () => ({ createPublicClient: vi.fn(), http: vi.fn(() => ({ transport: 'mock' })) }));

import { pool } from '../src/db.js';
import { createPublicClient, http } from 'viem';
import { runAdminOperationalChecks } from '../src/services/admin-alerts.js';

const client = {
  query: vi.fn(),
  release: vi.fn()
};
const rpc = {
  getChainId: vi.fn(),
  getBlockNumber: vi.fn(),
  getBlock: vi.fn(),
  getTransactionReceipt: vi.fn()
};
const connectMock = pool.connect as unknown as ReturnType<typeof vi.fn>;
const queryMock = pool.query as unknown as ReturnType<typeof vi.fn>;
const createClientMock = createPublicClient as unknown as ReturnType<typeof vi.fn>;

let queryCalls: Array<{ sql: string; args: unknown[] }> = [];

describe('independent admin operational monitor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryCalls = [];
    client.query.mockImplementation(async (sql: string) => {
      if (sql.includes('pg_try_advisory_xact_lock')) return { rows: [{ locked: true }] };
      return { rows: [] };
    });
    connectMock.mockResolvedValue(client);
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text = String(sql);
      queryCalls.push({ sql: text, args });
      if (text.includes('from withdrawal_requests')) return { rows: [{ count: 12 }] };
      if (text.includes('select id,transaction_hash')) return { rows: [] };
      if (text.includes('from chain_settlement_evidence')) return { rows: [{ count: 2, disputed: 1, orphaned: 1 }] };
      return { rows: [] };
    });
    rpc.getChainId.mockResolvedValue(56);
    rpc.getBlockNumber.mockResolvedValue(123n);
    rpc.getBlock.mockResolvedValue({ hash: '0x' + 'a'.repeat(64) });
    rpc.getTransactionReceipt.mockResolvedValue({ status: 'success', blockHash: '0x' + 'a'.repeat(64) });
    createClientMock.mockReturnValue(rpc);
  });

  it('records overdue withdrawals and disputed evidence without an admin session', async () => {
    await expect(runAdminOperationalChecks()).resolves.toBe(true);
    const inserts = queryCalls.filter(call => call.sql.includes('insert into admin_alerts'));
    expect(inserts.map(call => call.args[0])).toEqual(expect.arrayContaining([
      'operations:withdrawals-awaiting-review',
      'blockchain:settlement-evidence-anomaly'
    ]));
    expect(client.query).toHaveBeenCalledWith('commit');
    expect(client.release).toHaveBeenCalled();
    expect(http).toHaveBeenCalledWith('https://bsc.example', { timeout: 8000, retryCount: 0 });
  });

  it('logs a sanitized warning and continues when a healthy RPC sample cannot be persisted', async () => {
    const warning=vi.spyOn(console,'warn').mockImplementation(() => {});
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text=String(sql);
      queryCalls.push({sql:text,args});
      if(text.includes('insert into chain_monitor_samples')) throw Object.assign(new Error('postgres error with secret https://private.example/key'),{code:'08006'});
      if(text.includes('from withdrawal_requests')) return {rows:[{count:0}]};
      if(text.includes('from chain_settlement_evidence')) return {rows:[{count:0,disputed:0,orphaned:0}]};
      if(text.includes('select id,transaction_hash')) return {rows:[]};
      return {rows:[]};
    });

    await expect(runAdminOperationalChecks()).resolves.toBe(true);
    const telemetryWarnings=warning.mock.calls.filter(([entry])=>{
      try { return JSON.parse(String(entry)).event==='chain_monitor_sample_persist_failed'; }
      catch { return false; }
    });
    expect(telemetryWarnings.length).toBeGreaterThanOrEqual(1);
    const payload=JSON.parse(String(telemetryWarnings[0][0]));
    expect(payload).toEqual({level:'warn',event:'chain_monitor_sample_persist_failed',sampleStatus:'healthy',errorCode:'08006'});
    expect(String(telemetryWarnings[0][0])).not.toContain('private.example');
    expect(client.query).toHaveBeenCalledWith('commit');
    warning.mockRestore();
  });

  it('logs a sanitized warning and preserves the unavailable-RPC alert when its sample cannot be persisted', async () => {
    const warning=vi.spyOn(console,'warn').mockImplementation(() => {});
    rpc.getChainId.mockRejectedValue(new Error('provider failure with secret https://private.example/key'));
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text=String(sql);
      queryCalls.push({sql:text,args});
      if(text.includes('insert into chain_monitor_samples')) throw Object.assign(new Error('database rejected sample'),{code:'23505'});
      if(text.includes('from withdrawal_requests')) return {rows:[{count:0}]};
      if(text.includes('from chain_settlement_evidence')) return {rows:[{count:0,disputed:0,orphaned:0}]};
      if(text.includes('select id,transaction_hash')) return {rows:[]};
      return {rows:[]};
    });

    await expect(runAdminOperationalChecks()).resolves.toBe(true);
    const telemetryWarnings=warning.mock.calls.filter(([entry])=>{
      try { return JSON.parse(String(entry)).event==='chain_monitor_sample_persist_failed'; }
      catch { return false; }
    });
    expect(telemetryWarnings).toHaveLength(1);
    const payload=JSON.parse(String(telemetryWarnings[0][0]));
    expect(payload).toEqual({level:'warn',event:'chain_monitor_sample_persist_failed',sampleStatus:'unavailable',errorCode:'23505'});
    expect(String(telemetryWarnings[0][0])).not.toContain('private.example');
    expect(queryCalls.some(call=>call.sql.includes('insert into admin_alerts')&&call.args[0]==='blockchain:primary-rpc-unavailable')).toBe(true);
    expect(client.query).toHaveBeenCalledWith('commit');
    warning.mockRestore();
  });

  it('records a critical alert when the configured RPC reports the wrong chain', async () => {
    rpc.getChainId.mockResolvedValue(97);
    await runAdminOperationalChecks();
    const inserts = queryCalls.filter(call => call.sql.includes('insert into admin_alerts'));
    expect(inserts.map(call => call.args[0])).toContain('blockchain:primary-rpc-chain-mismatch');
  });

  it('records RPC unavailability when the read-only probe fails', async () => {
    rpc.getChainId.mockRejectedValue(new Error('provider timeout'));
    await runAdminOperationalChecks();
    const inserts = queryCalls.filter(call => call.sql.includes('insert into admin_alerts'));
    expect(inserts.map(call => call.args[0])).toContain('blockchain:primary-rpc-unavailable');
  });

  it('rechecks observed evidence and marks it canonical only after confirmation and receipt checks', async () => {
    const evidence = { id: 'evidence-1', transaction_hash: '0x' + 'b'.repeat(64), block_number: '120', block_hash: '0x' + 'a'.repeat(64) };
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text = String(sql);
      queryCalls.push({ sql: text, args });
      if (text.includes('from withdrawal_requests')) return { rows: [{ count: 0 }] };
      if (text.includes('select id,transaction_hash')) return { rows: [evidence] };
      if (text.includes('from chain_settlement_evidence')) return { rows: [{ count: 0, disputed: 0, orphaned: 0 }] };
      return { rows: [] };
    });
    await runAdminOperationalChecks();
    expect(rpc.getBlock).toHaveBeenCalledWith({ blockNumber: 120n });
    expect(rpc.getTransactionReceipt).toHaveBeenCalledWith({ hash: evidence.transaction_hash });
    expect(queryCalls.some(call => call.sql.includes("canonicality_status='canonical'") && call.args[0] === evidence.id)).toBe(true);
  });

  it('does not mark evidence orphaned when the RPC has not reached its block yet', async () => {
    const evidence = { id: 'evidence-3', transaction_hash: '0x' + 'b'.repeat(64), block_number: '130', block_hash: '0x' + 'a'.repeat(64) };
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text = String(sql);
      queryCalls.push({ sql: text, args });
      if (text.includes('from withdrawal_requests')) return { rows: [{ count: 0 }] };
      if (text.includes('select id,transaction_hash')) return { rows: [evidence] };
      if (text.includes('from chain_settlement_evidence')) return { rows: [{ count: 0, disputed: 0, orphaned: 0 }] };
      return { rows: [] };
    });
    rpc.getBlockNumber.mockResolvedValue(125n);
    await runAdminOperationalChecks();
    expect(rpc.getBlock).not.toHaveBeenCalled();
    expect(queryCalls.some(call => call.sql.includes("update chain_settlement_evidence set canonicality_status='orphaned'"))).toBe(false);
  });

  it('marks evidence orphaned when the canonical block hash differs', async () => {
    const evidence = { id: 'evidence-2', transaction_hash: '0x' + 'b'.repeat(64), block_number: '120', block_hash: '0x' + 'a'.repeat(64) };
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text = String(sql);
      queryCalls.push({ sql: text, args });
      if (text.includes('from withdrawal_requests')) return { rows: [{ count: 0 }] };
      if (text.includes('select id,transaction_hash')) return { rows: [evidence] };
      if (text.includes('from chain_settlement_evidence')) return { rows: [{ count: 0, disputed: 0, orphaned: 0 }] };
      return { rows: [] };
    });
    rpc.getBlock.mockResolvedValue({ hash: '0x' + 'c'.repeat(64) });
    await runAdminOperationalChecks();
    expect(queryCalls.some(call => call.sql.includes("canonicality_status='orphaned'") && call.args[0] === evidence.id)).toBe(true);
    expect(queryCalls.some(call => call.sql.includes('insert into admin_alerts') && call.args[0] === 'blockchain:evidence-orphaned:'+evidence.id)).toBe(true);
  });

  it('marks evidence disputed when the receipt no longer confirms a successful settlement', async () => {
    const evidence = { id: 'evidence-4', transaction_hash: '0x' + 'd'.repeat(64), block_number: '120', block_hash: '0x' + 'a'.repeat(64) };
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text = String(sql);
      queryCalls.push({ sql: text, args });
      if (text.includes('from withdrawal_requests')) return { rows: [{ count: 0 }] };
      if (text.includes('select id,transaction_hash')) return { rows: [evidence] };
      if (text.includes('from chain_settlement_evidence')) return { rows: [{ count: 0, disputed: 0, orphaned: 0 }] };
      return { rows: [] };
    });
    rpc.getTransactionReceipt.mockResolvedValue({ status: 'reverted', blockHash: evidence.block_hash });
    await runAdminOperationalChecks();
    expect(queryCalls.some(call => call.sql.includes("canonicality_status='disputed'") && call.sql.includes('verified_at=null') && call.args[0] === evidence.id)).toBe(true);
    expect(queryCalls.some(call => call.sql.includes('insert into admin_alerts') && call.args[0] === 'blockchain:evidence-disputed:'+evidence.id)).toBe(true);
  });

  it('raises a sanitized critical alert when an individual evidence recheck fails', async () => {
    const evidence = { id: 'evidence-failed-1', transaction_hash: '0x' + 'e'.repeat(64), block_number: '120', block_hash: '0x' + 'a'.repeat(64) };
    const warning=vi.spyOn(console,'warn').mockImplementation(() => {});
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text=String(sql);
      queryCalls.push({sql:text,args});
      if(text.includes('from withdrawal_requests')) return {rows:[{count:0}]};
      if(text.includes('select id,transaction_hash')) return {rows:[evidence]};
      if(text.includes('from chain_settlement_evidence')) return {rows:[{count:0,disputed:0,orphaned:0}]};
      return {rows:[]};
    });
    rpc.getBlock.mockRejectedValue(Object.assign(new Error('provider URL leaked https://private.example/token'),{code:'ETIMEDOUT'}));

    await expect(runAdminOperationalChecks()).resolves.toBe(true);
    const alert=queryCalls.find(call=>call.sql.includes('insert into admin_alerts')&&call.args[0]==='blockchain:evidence-check-failed:'+evidence.id);
    expect(alert).toBeDefined();
    expect(alert?.args[2]).toBe('critical');
    expect(alert?.args[6]).toContain('canonical_block');
    expect(warning).toHaveBeenCalled();
    const warningText=String(warning.mock.calls[0][0]);
    expect(warningText).toContain('chain_evidence_check_failed');
    expect(warningText).toContain('ETIMEDOUT');
    expect(warningText).not.toContain('private.example');
    expect(queryCalls.some(call=>call.sql.includes('last_checked_at=now()')&&call.args[0]===evidence.id)).toBe(false);
    warning.mockRestore();
  });

  it('alerts and retries when the RPC returns no canonical block for an eligible evidence record', async () => {
    const evidence = { id: 'evidence-missing-block', transaction_hash: '0x' + '9'.repeat(64), block_number: '120', block_hash: '0x' + 'a'.repeat(64) };
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text=String(sql);
      queryCalls.push({sql:text,args});
      if(text.includes('from withdrawal_requests')) return {rows:[{count:0}]};
      if(text.includes('select id,transaction_hash')) return {rows:[evidence]};
      if(text.includes('from chain_settlement_evidence')) return {rows:[{count:0,disputed:0,orphaned:0}]};
      return {rows:[]};
    });
    rpc.getBlock.mockResolvedValue(null);

    await expect(runAdminOperationalChecks()).resolves.toBe(true);
    const alert=queryCalls.find(call=>call.sql.includes('insert into admin_alerts')&&call.args[0]==='blockchain:evidence-check-failed:'+evidence.id);
    expect(alert).toBeDefined();
    expect(alert?.args[6]).toContain('BLOCK_NOT_FOUND');
    expect(queryCalls.some(call=>call.sql.includes('last_checked_at=now()')&&call.args[0]===evidence.id)).toBe(false);
  });

  it('resolves an evidence recheck failure alert after a later successful verification', async () => {
    const evidence = { id: 'evidence-recovered-1', transaction_hash: '0x' + 'f'.repeat(64), block_number: '120', block_hash: '0x' + 'a'.repeat(64) };
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text=String(sql);
      queryCalls.push({sql:text,args});
      if(text.includes('from withdrawal_requests')) return {rows:[{count:0}]};
      if(text.includes('select id,transaction_hash')) return {rows:[evidence]};
      if(text.includes('from chain_settlement_evidence')) return {rows:[{count:0,disputed:0,orphaned:0}]};
      return {rows:[]};
    });
    await runAdminOperationalChecks();
    expect(queryCalls.some(call=>call.sql.includes("update admin_alerts set status='resolved'")&&call.args[0]==='blockchain:evidence-check-failed:'+evidence.id)).toBe(true);
  });

  it('raises a stale-provider alert when the RPC responds without advancing block height', async () => {
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text = String(sql);
      queryCalls.push({ sql: text, args });
      if (text.includes('select block_number::text,checked_at')) {
        return { rows: [{ block_number: '123', checked_at: new Date(Date.now()-4*60_000) }] };
      }
      if (text.includes('from withdrawal_requests')) return { rows: [{ count: 0 }] };
      if (text.includes('from chain_settlement_evidence')) return { rows: [{ count: 0, disputed: 0, orphaned: 0 }] };
      if (text.includes('select id,transaction_hash')) return { rows: [] };
      return { rows: [] };
    });
    rpc.getBlockNumber.mockResolvedValue(123n);
    await runAdminOperationalChecks();
    expect(queryCalls.some(call => call.sql.includes('insert into admin_alerts') && call.args[0] === 'blockchain:primary-rpc-stale')).toBe(true);
  });

  it('resolves a stale-provider alert after the reported block height advances', async () => {
    queryMock.mockImplementation(async (sql: string, args: unknown[] = []) => {
      const text = String(sql);
      queryCalls.push({ sql: text, args });
      if (text.includes('select block_number::text,checked_at')) {
        return { rows: [{ block_number: '122', checked_at: new Date(Date.now()-4*60_000) }] };
      }
      if (text.includes('from withdrawal_requests')) return { rows: [{ count: 0 }] };
      if (text.includes('from chain_settlement_evidence')) return { rows: [{ count: 0, disputed: 0, orphaned: 0 }] };
      if (text.includes('select id,transaction_hash')) return { rows: [] };
      return { rows: [] };
    });
    rpc.getBlockNumber.mockResolvedValue(123n);
    await runAdminOperationalChecks();
    expect(queryCalls.some(call => call.sql.includes("update admin_alerts set status='resolved'") && call.args[0] === 'blockchain:primary-rpc-stale')).toBe(true);
  });

  it('skips a cycle when another API instance holds the advisory lock', async () => {
    client.query.mockImplementation(async (sql: string) => {
      if (sql.includes('pg_try_advisory_xact_lock')) return { rows: [{ locked: false }] };
      return { rows: [] };
    });
    await expect(runAdminOperationalChecks()).resolves.toBe(false);
    expect(queryMock).not.toHaveBeenCalled();
    expect(createClientMock).not.toHaveBeenCalled();
    expect(client.query).toHaveBeenCalledWith('rollback');
    expect(client.release).toHaveBeenCalled();
  });
});
