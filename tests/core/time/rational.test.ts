import { describe, expect, it } from 'vitest';
import { Rational, R0, R1 } from '../../../src/core/time/rational';

describe('Rational', () => {
  it('normalizes', () => {
    expect(Rational.of(2, 4).toString()).toBe('1/2');
    expect(Rational.of(-2, -4).d).toBeGreaterThan(0);
    expect(Rational.of(4, 2).toString()).toBe('2');
    expect(Rational.of(0, 5).eq(R0)).toBe(true);
  });
  it('does arithmetic', () => {
    expect(Rational.of(1, 3).add(Rational.of(1, 6)).eq(Rational.of(1, 2))).toBe(true);
    expect(R1.sub(Rational.of(1, 3)).eq(Rational.of(2, 3))).toBe(true);
    expect(Rational.of(2, 3).mul(Rational.of(3, 4)).eq(Rational.of(1, 2))).toBe(true);
    expect(Rational.of(1, 2).div(Rational.of(1, 4)).eq(Rational.of(2))).toBe(true);
  });
  it('compares', () => {
    expect(Rational.of(1, 3).lt(Rational.of(1, 2))).toBe(true);
    expect(Rational.of(1, 2).le(Rational.of(2, 4))).toBe(true);
    expect(Rational.of(3, 4).cmp(Rational.of(1, 2))).toBe(1);
  });
  it('converts from float', () => {
    expect(Rational.fromFloat(0.3333333, 48).eq(Rational.of(1, 3))).toBe(true);
    expect(Rational.fromFloat(2.5, 48).toString()).toBe('5/2');
  });
  it('rejects zero denominator', () => {
    expect(() => Rational.of(1, 0)).toThrow();
  });
});
