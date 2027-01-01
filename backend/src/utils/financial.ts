export const packageTierRank = { starter:1, growth:2, elite:3 } as const;

export function comparePackageTiers(current: string, next: string): number {
  const currentRank = packageTierRank[current as keyof typeof packageTierRank] ?? 0;
  const nextRank = packageTierRank[next as keyof typeof packageTierRank] ?? 0;
  return nextRank - currentRank;
}

export const withdrawalTransitions = {
  pending: ['approved', 'rejected'],
  approved: ['processing', 'rejected'],
  processing: ['failed'],
  completed: [],
  rejected: [],
  failed: []
} as const;

export function canTransitionWithdrawal(current: string, next: string): boolean {
  return (withdrawalTransitions as Record<string, readonly string[]>)[current]?.includes(next) ?? false;
}

export function isUniqueConstraintViolation(error: unknown, constraint: string): boolean {
  if (!error || typeof error !== 'object') return false;
  const value = error as Record<string, unknown>;
  const code = String(value.code ?? '');
  if (code !== '23505') return false;
  return Object.values(value).some(v => typeof v === 'string' && v.includes(constraint));
}


export type MatrixDistributionRule = {
  level: number;
  percent_of_matrix_pool: string;
};

/**
 * Normalize the package-purchase JSON snapshot used by settlement.
 * Current snapshots use percentOfMatrixPool (camelCase); accept the older
 * percent_of_matrix_pool spelling as a compatibility fallback.
 */
export function normalizeMatrixDistributionRules(value: unknown): MatrixDistributionRule[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('Matrix distribution rules must be a non-empty array');
  }

  const rules = value.map((entry): MatrixDistributionRule => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('Matrix distribution rule must be an object');
    }
    const rule = entry as Record<string, unknown>;
    const level = Number(rule.level);
    const percentage = rule.percentOfMatrixPool ?? rule.percent_of_matrix_pool;
    const percent = Number(percentage);
    if (!Number.isInteger(level) || level < 1 || !Number.isFinite(percent) || percent <= 0 || percent > 100) {
      throw new Error('Matrix distribution rule contains an invalid level or percentage');
    }
    return { level, percent_of_matrix_pool: String(percentage) };
  }).sort((a, b) => a.level - b.level);

  if (new Set(rules.map(rule => rule.level)).size !== rules.length) {
    throw new Error('Matrix distribution rules contain duplicate levels');
  }
  return rules;
}


/** Referral codes are only meaningful when a Starter position is first created. */
export function referralCodeForPackage(tier: string, suppliedCode: string | null | undefined): string | null {
  if (tier !== 'starter') return null;
  const normalized = String(suppliedCode ?? '').trim().toUpperCase();
  return normalized || null;
}

/** Split a gross USDT withdrawal into the fixed platform fee and member net payout. */
export function calculateWithdrawalAmounts(grossAmount: string): { gross: string; serviceFee: string; payoutAmount: string } {
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,8})?$/.test(grossAmount)) {
    throw new Error('Withdrawal amount must be a positive decimal with up to 8 places');
  }
  const [whole = '0', fraction = ''] = grossAmount.split('.');
  const grossUnits = BigInt(whole) * 100000000n + BigInt((fraction + '00000000').slice(0, 8));
  const feeUnits = 100000000n;
  if (grossUnits <= feeUnits) throw new Error('Withdrawal must be greater than the 1 USDT service fee');
  const format = (units: bigint) => {
    const major = units / 100000000n;
    const minor = String(units % 100000000n).padStart(8, '0');
    return minor === '00000000' ? String(major) : String(major) + '.' + minor.replace(/0+$/, '');
  };
  return { gross: format(grossUnits), serviceFee: '1', payoutAmount: format(grossUnits - feeUnits) };
}


/** Payout signing must use the exact same treasury wallet that receives member deposits. */
export function isSameTreasuryWallet(paymentReceiverAddress: string | null | undefined, payoutSenderAddress: string | null | undefined): boolean {
  return Boolean(paymentReceiverAddress?.trim() && payoutSenderAddress?.trim() &&
    paymentReceiverAddress.trim().toLowerCase() === payoutSenderAddress.trim().toLowerCase());
}
