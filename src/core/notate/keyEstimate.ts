/** Key: from Live scale information, else Krumhansl–Schmuckler estimate (Krumhansl–Kessler profiles). */
import type { QNote } from '../quantize/quantize';

export interface Key {
  /** key signature of the (relative) major: −7…+7 */
  fifths: number;
  mode: 'major' | 'minor';
}

/** Major-key signature for each tonic pitch class (F♯ = 6, D♭ = −5). */
const MAJOR_FIFTHS = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

export function keyOf(tonicPc: number, mode: 'major' | 'minor'): Key {
  const pc = ((tonicPc % 12) + 12) % 12;
  return { fifths: mode === 'major' ? MAJOR_FIFTHS[pc] : MAJOR_FIFTHS[(pc + 3) % 12], mode };
}

const MAJOR_NAMES = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'];
const MINOR_NAMES = ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯'];

/** English key name: "D major", "B minor". */
export function keyName(fifths: number, mode: 'major' | 'minor'): string {
  return mode === 'major' ? `${MAJOR_NAMES[fifths + 7]} major` : `${MINOR_NAMES[fifths + 7]} minor`;
}

/**
 * Key from Live's scale information. Root 0 + Major is Live 12's untouched default (reference sets
 * carry it with InKey on), so it says nothing and the caller estimates instead.
 */
export function keyFromScale(scale: { root: number; name: string }): Key | null {
  if (scale.name === 'Major' && scale.root === 0) return null;
  if (scale.name === 'Major') return keyOf(scale.root, 'major');
  if (scale.name === 'Minor') return keyOf(scale.root, 'minor');
  return null;
}

function corr(a: number[], b: number[]): number {
  const ma = a.reduce((x, y) => x + y, 0) / a.length;
  const mb = b.reduce((x, y) => x + y, 0) / b.length;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

export function estimateKey(notes: QNote[]): Key {
  const hist = new Array(12).fill(0);
  for (const n of notes) hist[((n.pitch % 12) + 12) % 12] += n.end.sub(n.start).toNumber();
  let best: Key = { fifths: 0, mode: 'major' };
  let bestR = -Infinity;
  for (let t = 0; t < 12; t++) {
    for (const [mode, prof] of [
      ['major', KK_MAJOR],
      ['minor', KK_MINOR],
    ] as const) {
      const rotated = hist.map((_, i) => hist[(i + t) % 12]);
      const c = corr(rotated, prof);
      if (c > bestR) [bestR, best] = [c, keyOf(t, mode)];
    }
  }
  return best;
}
