import { erc20Abi, parseEventLogs, parseUnits, type TransactionReceipt } from 'viem';

export type DepositReceiptVerification =
  | { valid: true; confirmations: number; transferLogIndex: number; blockNumber: bigint }
  | { valid: false; reason: 'insufficient_confirmations' | 'transfer_mismatch'; confirmations: number };

export function verifyDepositReceipt(input: {
  receipt: TransactionReceipt;
  currentBlock: bigint;
  tokenAddress: string;
  senderAddress: string;
  receiverAddress: string;
  amount: string;
  tokenDecimals: number;
  requiredConfirmations: number;
}): DepositReceiptVerification {
  const confirmations = Number(input.currentBlock - input.receipt.blockNumber + 1n);
  if (confirmations < input.requiredConfirmations) {
    return { valid: false, reason: 'insufficient_confirmations', confirmations };
  }
  const expected = parseUnits(input.amount, input.tokenDecimals);
  const matches = parseEventLogs({
    abi: erc20Abi,
    eventName: 'Transfer',
    logs: input.receipt.logs,
    strict: false
  }).filter(log =>
    log.address.toLowerCase() === input.tokenAddress.toLowerCase() &&
    String(log.args.from).toLowerCase() === input.senderAddress.toLowerCase() &&
    String(log.args.to).toLowerCase() === input.receiverAddress.toLowerCase() &&
    log.args.value === expected
  );
  const matched = matches[0];
  if (matches.length !== 1 || !matched || matched.logIndex == null) {
    return { valid: false, reason: 'transfer_mismatch', confirmations };
  }
  return {
    valid: true,
    confirmations,
    transferLogIndex: matched.logIndex,
    blockNumber: input.receipt.blockNumber
  };
}
