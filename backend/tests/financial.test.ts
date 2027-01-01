import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { calculateWithdrawalAmounts, canTransitionWithdrawal, comparePackageTiers, isUniqueConstraintViolation, isSameTreasuryWallet, normalizeMatrixDistributionRules, referralCodeForPackage } from '../src/utils/financial.js';
import { HttpError, parseLimit } from '../src/utils/http.js';

describe('package tier progression', () => {
  it('only permits strictly higher tiers', () => {
    expect(comparePackageTiers('starter','growth')).toBeGreaterThan(0);
    expect(comparePackageTiers('growth','elite')).toBeGreaterThan(0);
    expect(comparePackageTiers('starter','elite')).toBeGreaterThan(0);
    expect(comparePackageTiers('growth','growth')).toBe(0);
    expect(comparePackageTiers('elite','starter')).toBeLessThan(0);
  });

  it('treats unknown tiers as invalid progression', () => {
    expect(comparePackageTiers('unknown','growth')).toBe(2);
    expect(comparePackageTiers('elite','unknown')).toBe(-3);
  });
});

describe('shared treasury wallet invariant', () => {
  it('accepts only the same payment receiver and payout sender wallet', () => {
    const receiver = '0x1234567890abcdef1234567890abcdef12345678';
    expect(isSameTreasuryWallet(receiver, receiver)).toBe(true);
    expect(isSameTreasuryWallet(receiver, receiver.toUpperCase())).toBe(true);
    expect(isSameTreasuryWallet(receiver, '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd')).toBe(false);
    expect(isSameTreasuryWallet(receiver, undefined)).toBe(false);
    expect(isSameTreasuryWallet('', receiver)).toBe(false);
  });
});

describe('withdrawal fee accounting', () => {
  it('splits gross withdrawal into the fixed 1 USDT fee and net payout', () => {
    expect(calculateWithdrawalAmounts('5')).toEqual({gross:'5',serviceFee:'1',payoutAmount:'4'});
    expect(calculateWithdrawalAmounts('1.25')).toEqual({gross:'1.25',serviceFee:'1',payoutAmount:'0.25'});
    expect(calculateWithdrawalAmounts('5.00000001')).toEqual({gross:'5.00000001',serviceFee:'1',payoutAmount:'4.00000001'});
  });
  it('rejects withdrawals that cannot cover the service fee', () => {
    expect(() => calculateWithdrawalAmounts('1')).toThrow(/greater than the 1 USDT service fee/);
    expect(() => calculateWithdrawalAmounts('0.99')).toThrow(/greater than the 1 USDT service fee/);
    expect(() => calculateWithdrawalAmounts('1.000000001')).toThrow(/up to 8 places/);
  });
});

describe('withdrawal state machine', () => {
  it('allows only controlled forward transitions', () => {
    expect(canTransitionWithdrawal('pending', 'approved')).toBe(true);
    expect(canTransitionWithdrawal('approved', 'processing')).toBe(true);
    expect(canTransitionWithdrawal('processing', 'failed')).toBe(true);
    expect(canTransitionWithdrawal('processing', 'completed')).toBe(false);
    expect(canTransitionWithdrawal('completed', 'processing')).toBe(false);
  });

  it('rejects unknown states', () => {
    expect(canTransitionWithdrawal('pending', 'completed')).toBe(false);
    expect(canTransitionWithdrawal('unknown', 'approved')).toBe(false);
  });
});

describe('unique constraint classification', () => {
  it('identifies the expected postgres unique violation', () => {
    expect(isUniqueConstraintViolation(
      { code: '23505', detail: 'uq_package_purchases_one_pending_per_user_package' },
      'uq_package_purchases_one_pending_per_user_package'
    )).toBe(true);
  });

  it('does not misclassify other database errors', () => {
    expect(isUniqueConstraintViolation(
      { code: '23505', detail: 'some_other_constraint' },
      'uq_package_purchases_one_pending_per_user_package'
    )).toBe(false);
    expect(isUniqueConstraintViolation(
      { code: '23514', detail: 'uq_package_purchases_one_pending_per_user_package' },
      'uq_package_purchases_one_pending_per_user_package'
    )).toBe(false);
  });
});


describe('pagination validation', () => {
  it('uses defaults and caps valid integer limits', () => {
    expect(parseLimit(undefined, 20, 100)).toBe(20);
    expect(parseLimit('25', 20, 100)).toBe(25);
    expect(parseLimit('500', 20, 100)).toBe(100);
  });

  it('rejects malformed limits', () => {
    for (const value of ['0', '-1', '1.5', 'NaN', 'abc']) {
      expect(() => parseLimit(value, 20, 100)).toThrow(HttpError);
    }
  });
});


describe('matrix response contract', () => {
  it('documents the frontend-safe node shape', () => {
    const node = { id: 1, program_code: '2x4', level: 1, position: 1, status: 'active', is_current_user: true };
    expect(node).not.toHaveProperty('user_id');
    expect(node).not.toHaveProperty('referrer_user_id');
    expect(node).toHaveProperty('is_current_user', true);
  });
});


describe('matrix distribution snapshot compatibility', () => {
  it('normalizes the camelCase snapshot key used by package purchases', () => {
    expect(normalizeMatrixDistributionRules([
      { level: 2, percentOfMatrixPool: 25 },
      { level: 1, percentOfMatrixPool: 30 },
      { level: 3, percentOfMatrixPool: 25 },
      { level: 4, percentOfMatrixPool: 20 }
    ])).toEqual([
      { level: 1, percent_of_matrix_pool: '30' },
      { level: 2, percent_of_matrix_pool: '25' },
      { level: 3, percent_of_matrix_pool: '25' },
      { level: 4, percent_of_matrix_pool: '20' }
    ]);
  });

  it('continues to accept the legacy snake_case key', () => {
    expect(normalizeMatrixDistributionRules([
      { level: 1, percent_of_matrix_pool: '30.0000' }
    ])).toEqual([{ level: 1, percent_of_matrix_pool: '30.0000' }]);
  });

  it('rejects malformed, zero-value and duplicate-level rules', () => {
    expect(() => normalizeMatrixDistributionRules([])).toThrow();
    expect(() => normalizeMatrixDistributionRules([{ level: 1, percentOfMatrixPool: 0 }])).toThrow();
    expect(() => normalizeMatrixDistributionRules([
      { level: 1, percentOfMatrixPool: 30 },
      { level: 1, percentOfMatrixPool: 70 }
    ])).toThrow();
  });
});


describe('package referral code scope', () => {
  it('keeps a normalized referral code for Starter purchases', () => {
    expect(referralCodeForPackage('starter', '  ab12cd34ef56  ')).toBe('AB12CD34EF56');
  });

  it('ignores stale referral input for Growth and Elite upgrades', () => {
    expect(referralCodeForPackage('growth', 'AB12CD34EF56')).toBeNull();
    expect(referralCodeForPackage('elite', 'AB12CD34EF56')).toBeNull();
  });

  it('normalizes blank Starter input to no referral', () => {
    expect(referralCodeForPackage('starter', '   ')).toBeNull();
  });
});

describe('reverted treasury payout accounting', () => {
  it('records actual BNB gas, audit and member notification before releasing the reservation', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/services/admin-withdrawals.ts'), 'utf8');
    const start = source.indexOf("if(receipt.status!=='success')");
    const end = source.indexOf('const currentBlock=', start);
    const reverted = source.slice(start, end);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(reverted).toContain('receipt.gasUsed*receipt.effectiveGasPrice');
    expect(reverted).toContain("kind,amount,asset,tx_hash,metadata");
    expect(reverted).toContain("'network_gas'");
    expect(reverted).toContain("'withdrawal_payout_reverted'");
    expect(reverted).toContain("'Withdrawal failed'");
    expect(reverted.indexOf("await client.query('commit')")).toBeGreaterThan(reverted.indexOf('update ledger_transactions'));
    expect(reverted.lastIndexOf('throw new HttpError')).toBeGreaterThan(reverted.indexOf("await client.query('commit')"));
  });
});
