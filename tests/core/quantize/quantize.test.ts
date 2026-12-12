import { describe, expect, it } from 'vitest';
import type { RawNote } from '../../../src/core/prepare/expandClips';
import { DEFAULT_QUANTIZE, quantize, type QuantizeSettings } from '../../../src/core/quantize/quantize';
import { Rational } from '../../../src/core/time/rational';

/** consecutive notes, each ending where the next starts; last ends at `end` */
const line = (starts: number[], end = 1, pitch = 60): RawNote[] =>
  starts.map((s, i) => ({ pitch: pitch + i, start: s, end: starts[i + 1] ?? end, velocity: 100, trackId: 't' }));
const starts = (notes: RawNote[], s: Partial<QuantizeSettings> = {}) =>
  quantize(notes, { ...DEFAULT_QUANTIZE, ...s }).notes.map((n) => n.start.toString());

describe('quantize', () => {
  it('snaps near-sixteenths to the binary grid', () => {
    expect(starts(line([0, 0.26, 0.49, 0.76]))).toEqual(['0', '1/4', '1/2', '3/4']);
  });
  it('chooses triplets when they clearly fit', () => {
    expect(starts(line([0, 0.34, 0.66]))).toEqual(['0', '1/3', '2/3']);
  });
  it('keeps nearly-straight eighths binary (complexity penalty)', () => {
    expect(starts(line([0, 0.52]))).toEqual(['0', '1/2']);
  });
  it('uses only binary grid when triplets are off', () => {
    expect(starts(line([0, 0.33]), { triplets: false })).toEqual(['0', '1/4']);
  });
  it('writes swung eighths straight', () => {
    expect(starts(line([0, 0.66, 1, 1.67], 2), { swing: true })).toEqual(['0', '1/2', '1', '3/2']);
  });
  it('trims an earlier note of the same pitch at the next onset', () => {
    const notes: RawNote[] = [
      { pitch: 60, start: 0, end: 1, velocity: 100, trackId: 't' },
      { pitch: 60, start: 0.5, end: 1.5, velocity: 100, trackId: 't' },
    ];
    const q = quantize(notes, DEFAULT_QUANTIZE).notes;
    expect(q.map((n) => [n.start.toString(), n.end.toString()])).toEqual([
      ['0', '1/2'],
      ['1/2', '3/2'],
    ]);
  });
  it('merges same-pitch notes that collapse to one onset, with a warning', () => {
    const notes: RawNote[] = [
      { pitch: 60, start: 0, end: 0.5, velocity: 100, trackId: 't' },
      { pitch: 60, start: 0.02, end: 0.5, velocity: 100, trackId: 't' },
    ];
    const r = quantize(notes, DEFAULT_QUANTIZE);
    expect(r.notes).toHaveLength(1);
    expect(r.warnings.map((w) => w.code)).toEqual(['note-merged']);
  });
  it('extends notes shorter than minDur', () => {
    const q = quantize([{ pitch: 60, start: 0, end: 0.05, velocity: 100, trackId: 't' }], DEFAULT_QUANTIZE).notes;
    expect(q[0].end.eq(Rational.of(1, 4))).toBe(true);
  });
});
