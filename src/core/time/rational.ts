/** Exact rational number; used for all musical time (unit = quarter note). */
function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
}

export class Rational {
  readonly n: number;
  readonly d: number;

  private constructor(n: number, d: number) {
    if (d === 0) throw new Error('Rational: zero denominator');
    if (!Number.isInteger(n) || !Number.isInteger(d)) throw new Error(`Rational: non-integer ${n}/${d}`);
    if (d < 0) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d);
    this.n = n / g + 0; // +0 normalizes -0
    this.d = d / g;
  }

  static of(n: number, d = 1): Rational {
    return new Rational(n, d);
  }

  /** Best approximation with denominator ≤ maxDen (continued fractions). */
  static fromFloat(x: number, maxDen: number): Rational {
    const sign = x < 0 ? -1 : 1;
    let v = Math.abs(x);
    let [h0, h1, k0, k1] = [0, 1, 1, 0];
    for (let i = 0; i < 64; i++) {
      const a = Math.floor(v);
      const h2 = a * h1 + h0;
      const k2 = a * k1 + k0;
      if (k2 > maxDen) break;
      [h0, h1, k0, k1] = [h1, h2, k1, k2];
      const frac = v - a;
      if (frac < 1e-9) break;
      v = 1 / frac;
    }
    return new Rational(sign * h1, k1);
  }

  add(o: Rational): Rational {
    return new Rational(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o: Rational): Rational {
    return new Rational(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o: Rational): Rational {
    return new Rational(this.n * o.n, this.d * o.d);
  }
  div(o: Rational): Rational {
    return new Rational(this.n * o.d, this.d * o.n);
  }
  cmp(o: Rational): -1 | 0 | 1 {
    const l = this.n * o.d;
    const r = o.n * this.d;
    return l < r ? -1 : l > r ? 1 : 0;
  }
  eq(o: Rational): boolean {
    return this.n === o.n && this.d === o.d;
  }
  lt(o: Rational): boolean {
    return this.cmp(o) < 0;
  }
  le(o: Rational): boolean {
    return this.cmp(o) <= 0;
  }
  gt(o: Rational): boolean {
    return this.cmp(o) > 0;
  }
  ge(o: Rational): boolean {
    return this.cmp(o) >= 0;
  }
  floor(): number {
    return Math.floor(this.n / this.d);
  }
  toNumber(): number {
    return this.n / this.d;
  }
  toString(): string {
    return this.d === 1 ? `${this.n}` : `${this.n}/${this.d}`;
  }
  static min(a: Rational, b: Rational): Rational {
    return a.le(b) ? a : b;
  }
  static max(a: Rational, b: Rational): Rational {
    return a.ge(b) ? a : b;
  }
}

export const R0 = Rational.of(0);
export const R1 = Rational.of(1);
export const r = (n: number, d = 1) => Rational.of(n, d);
