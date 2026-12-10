/** Quantization: float beats → Rational beats. */
import type { RawNote } from '../prepare/expandClips';
import { Rational } from '../time/rational';

export interface QNote {
  pitch: number;
  start: Rational;
  end: Rational;
  velocity: number;
  trackId: string;
  technique?: string;
  tremolo?: boolean;
}

/** M1 skeleton: snap start and end to a fixed binary grid (div per beat). */
export function quantizeNaive(notes: RawNote[], div = 4): QNote[] {
  const out: QNote[] = [];
  for (const n of notes) {
    const s = Math.round(n.start * div);
    let e = Math.round(n.end * div);
    if (e <= s) e = s + 1;
    out.push({ pitch: n.pitch, start: Rational.of(s, div), end: Rational.of(e, div), velocity: n.velocity, trackId: n.trackId });
  }
  return out;
}
