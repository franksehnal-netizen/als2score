/** Measure map: absolute beats ↔ measures, numbered from 1 at the start of the score range. */
import type { TimeSigPoint, Warning } from '../model';
import { Rational } from '../time/rational';

export interface MeasureSpan {
  number: number;
  start: Rational;
  length: Rational;
  num: number;
  den: number;
}

/** Length of the notated beat in quarters (6/8, 9/8, 12/8 → dotted quarter). */
export function beatLength(num: number, den: number): Rational {
  if (den === 8 && num % 3 === 0 && num > 3) return Rational.of(3, 2);
  return Rational.of(4, den);
}

const EPS = 1e-6;

export class MeterMap {
  readonly warnings: Warning[] = [];
  /** all measures from beat 0 (absolute bar numbers = index + 1) */
  private all: MeasureSpan[] = [];
  private first = 0;

  constructor(timeSigs: TimeSigPoint[], range: { startBeat: Rational; endBeat: Rational }) {
    const changes = [...timeSigs].sort((a, b) => a.time - b.time);
    let cur = changes.length ? changes[0] : { time: 0, num: 4, den: 4 };
    let ci = 1;
    let start = Rational.of(0);
    const end = range.endBeat.toNumber();
    do {
      // apply changes that fall before the middle of the measure starting here
      while (ci < changes.length) {
        const len = Rational.of(cur.num * 4, cur.den).toNumber();
        const c = changes[ci];
        if (c.time >= start.toNumber() + len / 2 - EPS) break;
        if (Math.abs(c.time - start.toNumber()) > EPS)
          this.warnings.push({
            code: 'meter-offbar',
            message: `Time signature change ${c.num}/${c.den} off the barline (beat ${+c.time.toFixed(3)}) moved to the nearest barline`,
            beat: c.time,
          });
        cur = c;
        ci++;
      }
      const length = Rational.of(cur.num * 4, cur.den);
      this.all.push({ number: this.all.length + 1, start, length, num: cur.num, den: cur.den });
      start = start.add(length);
    } while (start.toNumber() < end - EPS);
    const sb = range.startBeat.toNumber();
    this.first = Math.max(0, this.all.findIndex((m) => m.start.add(m.length).toNumber() > sb + EPS));
  }

  /** Measures inside the range, numbered from 1. */
  measures(): MeasureSpan[] {
    return this.all.slice(this.first).map((m, i) => ({ ...m, number: i + 1 }));
  }

  /** Is the measure containing absolute `beat` in a quarter-beat meter (where triplets are written)? */
  quarterBeatAt(beat: number): boolean {
    const m = this.all.find((x) => beat < x.start.add(x.length).toNumber() - EPS) ?? this.all[this.all.length - 1];
    return !m || beatLength(m.num, m.den).eq(Rational.of(1));
  }

  /** Range-relative number of the measure containing `beat`. */
  measureAt(beat: Rational): number {
    let idx = this.all.length - 1;
    for (let i = 0; i < this.all.length; i++)
      if (beat.lt(this.all[i].start.add(this.all[i].length))) {
        idx = i;
        break;
      }
    return idx - this.first + 1;
  }

  /** Absolute beat where absolute bar `bar` (Live numbering, 1 at beat 0) starts. */
  barToBeat(bar: number): Rational {
    const i = bar - 1;
    if (i < this.all.length) return this.all[Math.max(0, i)].start;
    const last = this.all[this.all.length - 1];
    return last.start.add(last.length.mul(Rational.of(i - this.all.length + 1)));
  }
}
