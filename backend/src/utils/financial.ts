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
