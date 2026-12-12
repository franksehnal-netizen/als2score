import { describe, expect, it } from 'vitest';
import { findInstrument } from '../../../src/core/instruments/instruments';
import { MeterMap } from '../../../src/core/notate/meter';
import {
  applyOctaveShift,
  checkRange,
  removeKeyswitches,
  suggestKeyswitchBelow,
} from '../../../src/core/prepare/filters';
import type { RawNote } from '../../../src/core/prepare/expandClips';
import type { QNote } from '../../../src/core/quantize/quantize';
import { Rational } from '../../../src/core/time/rational';

const raw = (pitch: number, start: number, end: number): RawNote => ({ pitch, start, end, velocity: 100, trackId: 'bs' });

// "Brass Stacatto": short keyswitches 0–3 before each phrase, music 60–72
const brass: RawNote[] = [
  raw(0, 0, 0.1), raw(60, 0, 1), raw(64, 1, 2),
  raw(3, 4, 4.1), raw(67, 4, 5), raw(72, 5, 6),
  raw(1, 8, 8.1), raw(60, 8, 9),
];

describe('keyswitches', () => {
  const tpt = findInstrument('trumpet');

  it('suggests the instrument floor when short low notes precede the music', () => {
    expect(suggestKeyswitchBelow(brass, tpt)).toBe(tpt.range[0]);
  });

  it('suggests nothing for an ordinary part', () => {
    expect(suggestKeyswitchBelow(brass.filter((n) => n.pitch >= 60), tpt)).toBeNull();
  });

  it('removes keyswitches with one summary warning per track', () => {
    const r = removeKeyswitches(brass, tpt.range[0]);
    expect(r.notes.map((n) => n.pitch)).toEqual([60, 64, 67, 72, 60]);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0].code).toBe('keyswitch');
    expect(r.warnings[0].message).toContain('3');
    expect(r.warnings[0].track).toBe('bs');
  });

  it('null threshold keeps everything', () => {
    expect(removeKeyswitches(brass, null)).toEqual({ notes: brass, warnings: [] });
  });
});

describe('octave shift', () => {
  it('+12 moves 50 to 62 without mutating the input', () => {
    const input = [raw(50, 0, 1)];
    expect(applyOctaveShift(input, 12).map((n) => n.pitch)).toEqual([62]);
    expect(input[0].pitch).toBe(50);
  });
});

describe('checkRange', () => {
  it('warns per measure for notes below the violin range; notes stay', () => {
    const q = (pitch: number, start: number): QNote => ({
      pitch, start: Rational.of(start), end: Rational.of(start + 1), velocity: 100, trackId: 'v',
    });
    const notes = [q(50, 0), q(52, 1), q(67, 2), q(50, 4)];
    const meter = new MeterMap([], { startBeat: Rational.of(0), endBeat: Rational.of(8) });
    const w = checkRange(notes, findInstrument('violins'), 'Violins', meter);
    expect(w.map((x) => [x.code, x.measure, x.part])).toEqual([
      ['out-of-range', 1, 'Violins'],
      ['out-of-range', 2, 'Violins'],
    ]);
    expect(notes).toHaveLength(4);
  });
});
