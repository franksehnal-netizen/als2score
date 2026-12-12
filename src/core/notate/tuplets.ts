/** Triplet detection: a beat is a triplet beat when any boundary inside it is off the binary grid. */
import { Rational } from '../time/rational';
import type { MeasureSpan } from './meter';
import { beatLength } from './meter';

const isTernary = (x: Rational) => x.d % 3 === 0;

/** Measure-relative beat indices (quarter beats only) that must be written as triplets. */
export function tripletBeats(boundaries: Rational[], m: MeasureSpan): Set<number> {
  const out = new Set<number>();
  const beat = beatLength(m.num, m.den);
  if (!beat.eq(Rational.of(1))) return out; // v1: triplets only in quarter-beat meters
  for (const b of boundaries) {
    const rel = b.sub(m.start);
    if (rel.lt(Rational.of(0)) || rel.ge(m.length)) continue;
    if (isTernary(rel)) out.add(rel.floor());
  }
  return out;
}

/** Written value of a triplet duration (3 in the time of 2). */
export const TRIPLET_SCALE = Rational.of(3, 2);
