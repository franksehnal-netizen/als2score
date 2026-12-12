/**
 * Printed accidentals per measure (key signature + accidentals earlier in the measure, per step+octave).
 * MuseScore recomputes them on import; Verovio needs them explicitly.
 */
import { Rational } from '../time/rational';
import type { Event, SpelledPitch, Step } from './score';

const SHARP_ORDER: Step[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const NAMES: Record<number, SpelledPitch['accidental']> = {
  [-2]: 'flat-flat',
  [-1]: 'flat',
  0: 'natural',
  1: 'sharp',
  2: 'double-sharp',
};

export function keyAlter(step: Step, fifths: number): number {
  const i = SHARP_ORDER.indexOf(step);
  if (fifths > 0) return i < fifths ? 1 : 0;
  if (fifths < 0) return 6 - i < -fifths ? -1 : 0;
  return 0;
}

/** Voices of one staff in one measure. */
export function applyAccidentals(voices: Event[][], fifths: number): void {
  const timed: { pos: Rational; e: Event }[] = [];
  for (const v of voices) {
    let pos = Rational.of(0);
    for (const e of v) {
      timed.push({ pos, e });
      pos = pos.add(e.duration);
    }
  }
  timed.sort((a, b) => a.pos.cmp(b.pos));
  const state = new Map<string, number>();
  for (const { e } of timed) {
    if (e.kind !== 'note') continue;
    for (const p of e.pitches) {
      if (p.unpitched) continue;
      const k = `${p.step}${p.octave}`;
      const current = state.get(k) ?? keyAlter(p.step, fifths);
      if (p.tieStop) continue;
      if (p.alter !== current) {
        p.accidental = NAMES[p.alter];
        state.set(k, p.alter);
      }
    }
  }
}
