import { describe, expect, it } from 'vitest';
import { encodeAbiParameters, encodeEventTopics, erc20Abi, type TransactionReceipt } from 'viem';
import { verifyDepositReceipt } from '../src/services/verify-deposit-receipt.js';

const token = '0x5555555555555555555555555555555555555555';
const sender = '0x1111111111111111111111111111111111111111';
const receiver = '0x2222222222222222222222222222222222222222';
const txHash = `0x${'a'.repeat(64)}`;
const blockHash = `0x${'b'.repeat(64)}`;

function transferLog(from = sender, to = receiver, value = 10_000_000n, logIndex = 3) {
  const topics = encodeEventTopics({ abi: erc20Abi, eventName: 'Transfer', args: { from: from as `0x${string}`, to: to as `0x${string}` } });
  return {
    address: token as `0x${string}`,
    topics,
    data: encodeAbiParameters([{ type: 'uint256' }], [value]),
    blockNumber: 100n,
    transactionHash: txHash as `0x${string}`,
    transactionIndex: 0,
    blockHash: blockHash as `0x${string}`,
    logIndex,
    removed: false
  };
}

function receipt(logs = [transferLog()]): TransactionReceipt {
  return {
    status: 'success',
    transactionHash: txHash as `0x${string}`,
    transactionIndex: 0,
    blockHash: blockHash as `0x${string}`,
    blockNumber: 100n,
    from: sender as `0x${string}`,
    to: token as `0x${string}`,
    cumulativeGasUsed: 21000n,
    gasUsed: 21000n,
    contractAddress: null,
    effectiveGasPrice: 1n,
    logsBloom: `0x${'0'.repeat(512)}` as `0x${string}`,
    type: 'legacy',
    logs
  } as TransactionReceipt;
}

const verify = (logs = [transferLog()], currentBlock = 101n) => verifyDepositReceipt({
  receipt: receipt(logs),
  currentBlock,
  tokenAddress: token,
  senderAddress: sender,
  receiverAddress: receiver,
  amount: '10',
  tokenDecimals: 6,
  requiredConfirmations: 2
});

describe('verified USDT deposit receipt', () => {
  it('accepts one exact transfer after the required confirmation depth', () => {
    expect(verify()).toEqual({
      valid: true,
      confirmations: 2,
      transferLogIndex: 3,
      blockNumber: 100n
    });
  });

  it('does not accept a transfer with a different sender, receiver or amount', () => {
    expect(verify([transferLog('0x3333333333333333333333333333333333333333')])).toMatchObject({ valid: false, reason: 'transfer_mismatch' });
    expect(verify([transferLog(sender, '0x4444444444444444444444444444444444444444')])).toMatchObject({ valid: false, reason: 'transfer_mismatch' });
    expect(verify([transferLog(sender, receiver, 9_000_000n)])).toMatchObject({ valid: false, reason: 'transfer_mismatch' });
  });

  it('rejects ambiguous receipts containing more than one exact transfer', () => {
    expect(verify([transferLog(), transferLog(sender, receiver, 10_000_000n, 4)])).toMatchObject({ valid: false, reason: 'transfer_mismatch' });
  });

  it('waits until the configured confirmation depth is reached', () => {
    expect(verify([transferLog()], 100n)).toEqual({ valid: false, reason: 'insufficient_confirmations', confirmations: 1 });
  });
});
