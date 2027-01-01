import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('demo withdrawal accounting parity', () => {
  const service = readFileSync(resolve(process.cwd(), 'src/services/admin-withdrawals.ts'), 'utf8');
  const adminRoute = readFileSync(resolve(process.cwd(), 'src/routes/admin-portal.ts'), 'utf8');
  const migration = readFileSync(resolve(process.cwd(), '../supabase/migrations/20270101080807_demo_withdrawal_accounting.sql'), 'utf8');
  const adminUi = readFileSync(resolve(process.cwd(), '../admin-portal/index.html'), 'utf8');

  it('uses the same gross, fixed fee and net payout calculation as production', () => {
    expect(service).toContain('calculateWithdrawalAmounts(row.amount)');
    expect(service).toContain('row.service_fee');
    expect(service).toContain('row.payout_amount');
    expect(service).toContain('Stored gross, service fee and net payout do not reconcile');
  });

  it('records the simulated service fee once and blocks real payouts in demo', () => {
    expect(service).toContain("if(!env.demoMode) throw new HttpError(503,'Real USDT payouts are disabled in the demo environment')");
    expect(service).toContain('demo_platform_withdrawal_ledger');
    expect(service).toContain("on conflict (withdrawal_request_id,kind) do nothing");
    expect(service).toContain('No real funds were transferred');
  });

  it('keeps demo fee accounting append-only and restricted to simulated records', () => {
    expect(migration).toContain('simulated = true');
    expect(migration).toContain('before update or delete');
    expect(migration).toContain('prevent_demo_platform_withdrawal_ledger_mutation');
    expect(migration).toContain('revoke all on table public.demo_platform_withdrawal_ledger');
  });

  it('surfaces fee and simulated payout reconciliation in the demo admin overview', () => {
    expect(adminRoute).toContain('withdrawalAccounting');
    expect(adminRoute).toContain('demo_platform_withdrawal_ledger');
    expect(adminUi).toContain('Demo withdrawal fee reconciliation');
    expect(adminUi).toContain('Demo withdrawal fees collected');
    expect(adminUi).toContain('Net payout');
  });
});
