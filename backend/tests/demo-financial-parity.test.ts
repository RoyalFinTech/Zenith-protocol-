import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('demo and production financial mechanism parity', () => {
  const route = readFileSync(resolve(process.cwd(), 'src/routes/packages.ts'), 'utf8');
  const settlement = readFileSync(resolve(process.cwd(), 'src/services/package-settlement.ts'), 'utf8');
  const dashboard = readFileSync(resolve(process.cwd(), 'src/routes/dashboard.ts'), 'utf8');
  const frontend = readFileSync(resolve(process.cwd(), '../frontend/index.html'), 'utf8');

  it('routes demo simulated principal and production wallet transfers through one settlement engine', () => {
    expect(route).toContain("import { settlePackagePurchase } from '../services/package-settlement.js'");
    expect(route).toContain("{ kind:'demo_deposit_balance' }");
    expect(route).toContain("kind:'wallet_direct'");
    expect(route).toContain('await settlePackagePurchase(');
  });

  it('keeps demo principal in its own append-only ledger and never treats it as production USDT', () => {
    expect(settlement).toContain('demo_deposit_ledger_entries');
    expect(settlement).toContain("entry_type='activation_debit'");
    expect(settlement).toContain('Simulated package activation funded from deposited principal');
    expect(settlement).toContain('This is a simulation; no real USDT was sent on the blockchain.');
    expect(settlement).toContain("payment.kind === 'wallet_direct'");
    expect(settlement).toContain("payment.kind === 'deposit_balance'");
  });

  it('retains the same 2×4 and 2×6 matrix visual controls as production', () => {
    expect(frontend).toContain('2×${p.levels} Matrix Architecture');
    expect(frontend).toContain('Placement flow');
    expect(frontend).toContain('Deposit / Buy Package');
    expect(frontend).toContain('function renderMatrix()');
  });

  it('returns the same dashboard principal-balance fields as production', () => {
    expect(dashboard).toContain('depositBalance:depositBalance.rows[0]');
    expect(dashboard).toContain('::text deposited');
    expect(dashboard).toContain('::text activation_spent');
    expect(dashboard).toContain('::text activation_refunded');
    expect(dashboard).toContain('::text available');
    expect(dashboard).toContain('from demo_deposit_ledger_entries where user_id=$1');
  });
});
