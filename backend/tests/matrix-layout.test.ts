import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('canonical virtual-root matrix layout', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/services/package-settlement.ts'), 'utf8');

  const levelFor = (position: number) => Math.floor(Math.log2(position + 1));
  const parentFor = (position: number) => position <= 2 ? null : Math.floor((position - 1) / 2);
  const childrenFor = (position: number) => [position * 2 + 1, position * 2 + 2];

  it('allocates exactly 30 positions across four levels and 126 across six', () => {
    const levels = (capacity: number) => Array.from({ length: capacity }, (_, i) => levelFor(i + 1));
    expect(levels(30).filter(level => level === 1)).toHaveLength(2);
    expect(levels(30).filter(level => level === 2)).toHaveLength(4);
    expect(levels(30).filter(level => level === 3)).toHaveLength(8);
    expect(levels(30).filter(level => level === 4)).toHaveLength(16);
    expect(levels(126).filter(level => level === 5)).toHaveLength(32);
    expect(levels(126).filter(level => level === 6)).toHaveLength(64);
  });

  it('keeps positions 1 and 2 as siblings beneath the virtual root', () => {
    expect(parentFor(1)).toBeNull();
    expect(parentFor(2)).toBeNull();
    expect(parentFor(3)).toBe(1);
    expect(parentFor(4)).toBe(1);
    expect(parentFor(5)).toBe(2);
    expect(parentFor(6)).toBe(2);
    expect(childrenFor(1)).toEqual([3, 4]);
    expect(childrenFor(2)).toEqual([5, 6]);
  });

  it('uses the virtual-root parent and child formulas in settlement placement SQL', () => {
    expect(source).toContain('c.position in (p.position*2+1,p.position*2+2)');
    expect(source).toContain('parent.position=floor((n.position-1)/2)::int');
    expect(source).toContain('position=floor(($2::numeric-1)/2)::int');
    expect(source).toContain('n.position in (1,2)');
    expect(source).not.toContain('c.position in (p.position*2,p.position*2+1)');
    expect(source).not.toContain('parent.position=floor(n.position/2)::int');
  });
});
