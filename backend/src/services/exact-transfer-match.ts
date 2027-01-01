import { parseUnits } from 'viem';

export type TransferCandidate = {
  id: string;
  amount: string;
  created_at: Date | string;
  expires_at?: Date | string;
};

export type ExactTransferMatch<TPurchase extends TransferCandidate, TDeposit extends TransferCandidate> =
  | { kind: 'purchase'; candidate: TPurchase; purchaseCount: 1; depositCount: 0 }
  | { kind: 'deposit'; candidate: TDeposit; purchaseCount: 0; depositCount: 1 }
  | { kind: 'none'; purchaseCount: 0; depositCount: 0 }
  | { kind: 'ambiguous'; purchaseCount: number; depositCount: number };

function isExactCandidate(candidate: TransferCandidate, transferTime: number, transferAmount: bigint, decimals: number, requireExpiry: boolean) {
  const createdAt = new Date(candidate.created_at).getTime();
  const expiresAt = candidate.expires_at == null ? Number.POSITIVE_INFINITY : new Date(candidate.expires_at).getTime();
  if (!Number.isFinite(createdAt) || (requireExpiry && !Number.isFinite(expiresAt))) return false;
  if (createdAt > transferTime || expiresAt <= transferTime) return false;
  try { return parseUnits(String(candidate.amount), decimals) === transferAmount; }
  catch { return false; }
}

/** Match only a single exact wallet transfer; never guess across package and deposit requests. */
export function matchExactIncomingTransfer<TPurchase extends TransferCandidate, TDeposit extends TransferCandidate>(
  purchases: TPurchase[],
  deposits: TDeposit[],
  transferTime: number,
  transferAmount: bigint,
  decimals: number
): ExactTransferMatch<TPurchase, TDeposit> {
  const exactPurchases = purchases.filter(candidate => isExactCandidate(candidate, transferTime, transferAmount, decimals, false));
  const exactDeposits = deposits.filter(candidate => isExactCandidate(candidate, transferTime, transferAmount, decimals, true));
  if (exactPurchases.length + exactDeposits.length > 1) {
    return { kind: 'ambiguous', purchaseCount: exactPurchases.length, depositCount: exactDeposits.length };
  }
  if (exactPurchases.length === 1) return { kind: 'purchase', candidate: exactPurchases[0]!, purchaseCount: 1, depositCount: 0 };
  if (exactDeposits.length === 1) return { kind: 'deposit', candidate: exactDeposits[0]!, purchaseCount: 0, depositCount: 1 };
  return { kind: 'none', purchaseCount: 0, depositCount: 0 };
}
