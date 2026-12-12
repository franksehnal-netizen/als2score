/** Pitch spelling on the line of fifths: key signature first, then melodic direction, then closeness to the key. */
import type { Key } from './keyEstimate';
import type { SpelledPitch, Step, Transpose } from './score';

const STEPS: Step[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

/** Line-of-fifths position → step and alteration (C = 0, G = 1, F = −1, F♯ = 6, B♭ = −2). */
export function fromFifthsPos(p: number): { step: Step; alter: number } {
  const i = p + 1;
  return { step: STEPS[((i % 7) + 7) % 7], alter: Math.floor(i / 7) };
}

export function spelledFromPos(midi: number, p: number): SpelledPitch {
  const { step, alter } = fromFifthsPos(p);
  return { step, alter, octave: Math.floor((midi - alter) / 12) - 1, midi };
}

/** Positions on the line of fifths for a pitch class, near the key. */
function candidates(pc: number, k: number): number[] {
  const base = (pc * 7) % 12; // 0..11, C=0 G=1 ... (F = 11)
  const out: number[] = [];
  for (let p = base - 24; p <= base + 24; p += 12) if (p >= k - 13 && p <= k + 17) out.push(p);
  return out;
}

export function spellOne(midi: number, key: Key, dir: 'up' | 'down' | null): SpelledPitch {
  const k = key.fifths;
  const pc = ((midi % 12) + 12) % 12;
  const cands = candidates(pc, k);
  const pick = (pred: (p: number) => boolean) => cands.find(pred);
  const p =
    pick((p) => p >= k - 1 && p <= k + 5) ??
    (key.mode === 'minor' ? pick((p) => p === k + 8 || p === k + 6) : undefined) ??
    (dir === 'up' ? pick((p) => p >= k + 6 && p <= k + 11) : undefined) ??
    (dir === 'down' ? pick((p) => p >= k - 7 && p <= k - 2) : undefined) ??
    // closest to the key centre (k+2); ties → flat side
    [...cands].sort((a, b) => Math.abs(a - (k + 2)) - Math.abs(b - (k + 2)) || a - b)[0];
  return spelledFromPos(midi, p);
}

const DIATONIC: Step[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const NATURAL = [0, 2, 4, 5, 7, 9, 11];

/** Written pitch of a transposing instrument: sounding moved by −(chromatic + 12·octaveChange) and −diatonic steps. */
export function toWritten(p: SpelledPitch, t: Transpose): SpelledPitch {
  const oct = t.octaveChange ?? 0;
  const d = DIATONIC.indexOf(p.step) + 7 * p.octave - t.diatonic - 7 * oct;
  const step = DIATONIC[((d % 7) + 7) % 7];
  const octave = Math.floor(d / 7);
  const midi = p.midi - t.chromatic - 12 * oct;
  const alter = midi - (12 * (octave + 1) + NATURAL[DIATONIC.indexOf(step)]);
  return { ...p, step, alter, octave, midi, accidental: undefined };
}

/** Written key signature of a transposing instrument, kept within −7…+7. */
export function transposeKey(fifths: number, t: Transpose): number {
  let shift = (((t.chromatic * 7) % 12) + 12) % 12;
  if (shift > 6) shift -= 12;
  let k = fifths - shift;
  if (k > 7) k -= 12;
  if (k < -7) k += 12;
  return k;
}

/** Spell a melodic line; chromatic steps follow their direction. */
export function spell(line: number[], key: Key): SpelledPitch[] {
  return line.map((m, i) => {
    const next = line[i + 1];
    const prev = line[i - 1];
    let dir: 'up' | 'down' | null = null;
    if (next === m + 1) dir = 'up';
    else if (next === m - 1) dir = 'down';
    else if (prev === m - 1) dir = 'up';
    else if (prev === m + 1) dir = 'down';
    return spellOne(m, key, dir);
  });
}
