/** Quantization: float beats → Rational beats. */
import type { RawNote } from '../prepare/expandClips';
import type { Warning } from '../model';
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

export interface QuantizeSettings {
  /** finest binary subdivision per beat: 4 = 1/16, 8 = 1/32 */
  binaryDiv: 4 | 8;
  triplets: boolean;
  /** swung 2:1 eighths are written straight */
  swing: boolean;
  /** quantized notes shorter than this are lengthened */
  minDur: Rational;
}
export const DEFAULT_QUANTIZE: QuantizeSettings = { binaryDiv: 4, triplets: true, swing: false, minDur: Rational.of(1, 4) };

/** Penalty per event in a beat for choosing a ternary grid (beats). Tune on real sets. */
export const TERNARY_PENALTY = 0.05;

const EPS = 1e-9;

/** Swing: 2/3 of the beat → 1/2 (piecewise linear), applied before binary snapping. */
const unswing = (f: number) => (f <= 2 / 3 ? f * 0.75 : 0.5 + (f - 2 / 3) * 1.5);

/** Choose a grid per beat and return a snapping function for absolute float times. */
function makeSnapper(points: number[], s: QuantizeSettings, ternaryAllowed: (beat: number) => boolean): (x: number) => Rational {
  const byBeat = new Map<number, number[]>();
  for (const x of points) {
    const b = Math.floor(x + EPS);
    byBeat.set(b, [...(byBeat.get(b) ?? []), x]);
  }
  const ternary = s.swing || !s.triplets ? [] : s.binaryDiv === 8 ? [3, 6] : [3];
  const gridOf = new Map<number, number>();
  for (const [b, xs] of byBeat) {
    const uniq = [...new Set(xs.map((x) => Math.round(x * 1e6) / 1e6))];
    const cost = (g: number, pen: number) =>
      uniq.reduce((a, x) => {
        const f = s.swing ? unswing(x - b) : x - b;
        return a + Math.abs(f - Math.round(f * g) / g);
      }, 0) + pen * uniq.length;
    let best = s.binaryDiv as number;
    let bestCost = cost(best, 0);
    for (const g of ternaryAllowed(b) ? ternary : []) {
      const c = cost(g, TERNARY_PENALTY);
      if (c < bestCost - EPS) [best, bestCost] = [g, c];
    }
    gridOf.set(b, best);
  }
  return (x: number) => {
    const b = Math.floor(x + EPS);
    const g = gridOf.get(b) ?? s.binaryDiv;
    const f = s.swing ? unswing(x - b) : x - b;
    return Rational.of(b).add(Rational.of(Math.round(f * g), g));
  };
}

/**
 * `ternaryAllowed(beat)` – may the quarter beat starting at `beat` use a triplet grid? Notation writes
 * triplets only in quarter-beat meters, so the pipeline turns them off elsewhere (6/8, 2/2, 3/8).
 */
export function quantize(
  notes: RawNote[],
  s: QuantizeSettings,
  ternaryAllowed: (beat: number) => boolean = () => true,
): { notes: QNote[]; warnings: Warning[] } {
  const warnings: Warning[] = [];
  const snap = makeSnapper(
    notes.flatMap((n) => [n.start, n.end]),
    s,
    ternaryAllowed,
  );
  let q: QNote[] = notes.map((n) => {
    const start = snap(n.start);
    let end = snap(n.end);
    if (end.sub(start).lt(s.minDur)) end = start.add(s.minDur);
    return { pitch: n.pitch, start, end, velocity: n.velocity, trackId: n.trackId };
  });
  // same pitch: earlier note ends at the next onset; identical onsets merge
  q.sort((a, b) => a.pitch - b.pitch || a.start.cmp(b.start));
  const out: QNote[] = [];
  for (const n of q) {
    const prev = out[out.length - 1];
    if (prev && prev.pitch === n.pitch && prev.trackId === n.trackId && n.start.lt(prev.end)) {
      if (n.start.eq(prev.start)) {
        if (n.end.gt(prev.end)) prev.end = n.end;
        warnings.push({ code: 'note-merged', message: `Merged two notes of the same pitch (${n.pitch})`, beat: n.start.toNumber() });
        continue;
      }
      prev.end = n.start;
    }
    out.push(n);
  }
  q = out.sort((a, b) => a.start.cmp(b.start) || a.pitch - b.pitch);
  return { notes: q, warnings };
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
