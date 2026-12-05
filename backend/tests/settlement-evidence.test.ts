import { describe, expect, it, vi } from 'vitest';
import type { PoolClient } from 'pg';
import {
  recordShadowSettlementEvidence,
  type ShadowSettlementEvidenceInput
} from '../src/services/settlement-evidence.js';

const evidence: ShadowSettlementEvidenceInput = {
  purchaseId: '7d2db9f7-ec35-4b1b-9a0c-7d5b2b52e75a',
  chainId: 56,
  transactionHash: `0x${'A'.repeat(64)}`,
  blockNumber: 123456789n,
  blockHash: `0x${'B'.repeat(64)}`,
  transactionIndex: 7,
  logIndex: 3,
  tokenContract: '0x55d398326f99059ff775485246999027b3197955',
  senderAddress: '0x1111111111111111111111111111111111111111',
  receiverAddress: '0x2222222222222222222222222222222222222222',
  rawAmount: 10000000000000000000n,
  tokenDecimals: 18,
  observedConfirmations: 4
};

describe('shadow settlement evidence writer', () => {
  it('stores the exact receipt/log coordinates without changing accounting state', async () => {
    const query = vi.fn().mockResolvedValue({ rowCount: 1 });
    const client = { query } as unknown as Pick<PoolClient, 'query'>;

    await recordShadowSettlementEvidence(client, evidence);

    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('insert into chain_settlement_evidence'),
      [
        evidence.purchaseId,
        56,
        `0x${'a'.repeat(64)}`,
        '123456789',
        `0x${'b'.repeat(64)}`,
        7,
        3,
        evidence.tokenContract.toLowerCase(),
        evidence.senderAddress.toLowerCase(),
        evidence.receiverAddress.toLowerCase(),
        '10000000000000000000',
        18,
        4
      ]
    );
    const sql = String(query.mock.calls[0]?.[0] ?? '');
    expect(sql).toContain("'configured_primary_bsc_rpc'");
    expect(sql).toContain("'observed'");
    expect(sql).toContain('on conflict do nothing');
    expect(sql).not.toContain('ledger_transactions');
    expect(sql).not.toContain('package_purchases set');
  });

  it('does not throw when the shadow evidence insert fails', async () => {
    const query = vi.fn().mockRejectedValue(new Error('temporary database failure'));
    const client = { query } as unknown as Pick<PoolClient, 'query'>;
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(recordShadowSettlementEvidence(client, evidence)).resolves.toBeUndefined();
    expect(warning).toHaveBeenCalledOnce();

    warning.mockRestore();
  });
});
