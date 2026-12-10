import { Rational } from '../time/rational';
import type { NoteType } from './score';

const BASE: [NoteType, Rational][] = [
  ['whole', Rational.of(4)],
  ['half', Rational.of(2)],
  ['quarter', Rational.of(1)],
  ['eighth', Rational.of(1, 2)],
  ['16th', Rational.of(1, 4)],
  ['32nd', Rational.of(1, 8)],
  ['64th', Rational.of(1, 16)],
];
const DOT = Rational.of(3, 2);

/** Written value for a (non-tuplet) duration in quarters; null if not representable with ≤1 dot. */
export function noteTypeOf(d: Rational): { type: NoteType; dots: 0 | 1 } | null {
  for (const [type, v] of BASE) {
    if (d.eq(v)) return { type, dots: 0 };
    if (d.eq(v.mul(DOT))) return { type, dots: 1 };
  }
  return null;
}

/** Plain (undotted) values, longest first. */
export const PLAIN_VALUES: Rational[] = BASE.map(([, v]) => v);

/** Naive sharp spelling (M1 only; M2 replaces with spell()). */
const SHARP: [string, number][] = [
  ['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0],
];
export function naiveSpell(midi: number) {
  const [step, alter] = SHARP[((midi % 12) + 12) % 12];
  return { step: step as 'C', alter, octave: Math.floor(midi / 12) - 1, midi };
}
