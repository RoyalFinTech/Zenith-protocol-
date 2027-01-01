import { describe, expect, it } from 'vitest';
import { matchExactIncomingTransfer } from '../src/services/exact-transfer-match.js';

const transferTime = Date.parse('2027-01-01T00:00:00.000Z');
const purchase = (id: string, amount = '10', created = '2026-12-31T23:00:00.000Z') => ({
  id, amount, created_at: new Date(created)
});
const deposit = (id: string, amount = '10', created = '2026-12-31T23:00:00.000Z', expires = '2027-01-01T00:15:00.000Z') => ({
  id, amount, created_at: new Date(created), expires_at: new Date(expires)
});

describe('automatic incoming USDT transfer matching', () => {
  it('matches one exact pending package purchase', () => {
    expect(matchExactIncomingTransfer([purchase('p1')], [], transferTime, 10_000_000n, 6))
      .toMatchObject({ kind: 'purchase', candidate: { id: 'p1' } });
  });

  it('matches one exact, unexpired deposit intent', () => {
    expect(matchExactIncomingTransfer([], [deposit('d1')], transferTime, 10_000_000n, 6))
      .toMatchObject({ kind: 'deposit', candidate: { id: 'd1' } });
  });

  it('does not match a transfer before the request was created', () => {
    const later = purchase('p1', '10', '2027-01-01T00:00:00.001Z');
    expect(matchExactIncomingTransfer([later], [], transferTime, 10_000_000n, 6).kind).toBe('none');
  });

  it('does not match a deposit after its expiry', () => {
    const expired = deposit('d1', '10', '2026-12-31T23:00:00.000Z', '2026-12-31T23:59:59.999Z');
    expect(matchExactIncomingTransfer([], [expired], transferTime, 10_000_000n, 6).kind).toBe('none');
  });

  it('does not match a transfer whose amount differs by one token unit', () => {
    expect(matchExactIncomingTransfer([purchase('p1')], [], transferTime, 10_000_001n, 6).kind).toBe('none');
  });

  it('refuses to guess when a package purchase and deposit intent both match', () => {
    expect(matchExactIncomingTransfer([purchase('p1')], [deposit('d1')], transferTime, 10_000_000n, 6))
      .toMatchObject({ kind: 'ambiguous', purchaseCount: 1, depositCount: 1 });
  });

  it('refuses to guess between multiple matching requests of the same type', () => {
    expect(matchExactIncomingTransfer([purchase('p1'), purchase('p2')], [], transferTime, 10_000_000n, 6))
      .toMatchObject({ kind: 'ambiguous', purchaseCount: 2, depositCount: 0 });
  });

  it('rejects malformed amounts rather than throwing or guessing', () => {
    expect(matchExactIncomingTransfer([purchase('p1', 'not-a-number')], [], transferTime, 10_000_000n, 6).kind)
      .toBe('none');
  });
});
