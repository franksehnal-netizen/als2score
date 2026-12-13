/** Per-track note filters before quantization (keyswitches, octave shift) and the range check after it. */
import type { Instrument } from '../instruments/instruments';
import type { Warning } from '../model';
import type { MeterMap } from '../notate/meter';
import type { QNote } from '../quantize/quantize';
import type { RawNote } from './expandClips';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** Ableton naming (middle C = C3), as Frank sees it in the piano roll. */
export const liveNoteName = (p: number) => `${NAMES[p % 12]}${Math.floor(p / 12) - 2}`;

export function applyOctaveShift(notes: RawNote[], shift: number): RawNote[] {
  return shift ? notes.map((n) => ({ ...n, pitch: n.pitch + shift })) : notes;
}

const KS_MAX_DUR = 0.25;
const KS_LOW = 35;

/** Keyswitch threshold suggestion: repeated short notes (or very low notes) under the instrument range. */
export function suggestKeyswitchBelow(notes: RawNote[], inst: Instrument): number | null {
  const floor = inst.range[0];
  const inRange = notes.filter((n) => n.pitch >= floor);
  if (!inRange.length) return null;
  const firstMusic = Math.max(...inRange.map((n) => n.start));
  const ks = notes.filter(
    (n) => n.pitch < floor && (n.end - n.start <= KS_MAX_DUR || n.pitch <= KS_LOW) && n.start <= firstMusic,
  );
  return ks.length >= 2 ? floor : null;
}

export function removeKeyswitches(notes: RawNote[], below: number | null): { notes: RawNote[]; warnings: Warning[] } {
  if (below === null) return { notes, warnings: [] };
  const removed = notes.filter((n) => n.pitch < below);
  if (!removed.length) return { notes, warnings: [] };
  const lo = Math.min(...removed.map((n) => n.pitch));
  const hi = Math.max(...removed.map((n) => n.pitch));
  const span = lo === hi ? liveNoteName(lo) : `${liveNoteName(lo)}–${liveNoteName(hi)}`;
  return {
    notes: notes.filter((n) => n.pitch >= below),
    warnings: [
      {
        code: 'keyswitch',
        message: `Removed ${removed.length} keyswitches ${span}`,
        track: removed[0].trackId,
      },
    ],
  };
}

/** Out-of-range notes stay in the score; one warning per measure. */
export function checkRange(notes: QNote[], inst: Instrument, part: string, meter: MeterMap): Warning[] {
  const [lo, hi] = inst.range;
  const byMeasure = new Map<number, QNote[]>();
  for (const n of notes) {
    if (n.pitch >= lo && n.pitch <= hi) continue;
    const m = meter.measureAt(n.start);
    byMeasure.set(m, [...(byMeasure.get(m) ?? []), n]);
  }
  return [...byMeasure.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([measure, ns]) => ({
      code: 'out-of-range',
      message: `${part}: ${ns.map((n) => liveNoteName(n.pitch)).join(', ')} out of the instrument range (${liveNoteName(lo)}–${liveNoteName(hi)})`,
      part,
      measure,
      beat: ns[0].start.toNumber(),
    }));
}
