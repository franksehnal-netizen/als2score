import { describe, expect, it } from 'vitest';
import type { QNote } from '../../../src/core/quantize/quantize';
import { Rational } from '../../../src/core/time/rational';
import { splitHands } from '../../../src/core/voice/pianoSplit';

const q = (pitch: number, start: number, end = start + 1): QNote => ({
  pitch,
  start: Rational.of(start),
  end: Rational.of(end),
  velocity: 100,
  trackId: 'pno',
});
const p = (ns: QNote[]) => ns.map((n) => n.pitch);

describe('splitHands', () => {
  it('clear pitches go to their hand', () => {
    const r = splitHands([q(48, 0), q(76, 0)], 60);
    expect(p(r.lh)).toEqual([48]);
    expect(p(r.rh)).toEqual([76]);
  });

  it('hysteresis keeps a line near the split in the same hand', () => {
    const r = splitHands([q(67, 0), q(62, 1), q(60, 2), q(59, 3)], 60);
    expect(p(r.rh)).toEqual([67, 62, 60, 59]);
    expect(r.lh).toEqual([]);
  });

  it('a descending bass line near the split stays in the left hand', () => {
    const r = splitHands([q(52, 0), q(57, 1), q(59, 2), q(61, 3)], 60);
    expect(p(r.lh)).toEqual([52, 57, 59, 61]);
  });

  it('a chord spanning more than 14 semitones gives its low tones to the left hand', () => {
    const r = splitHands([q(76, 0), q(72, 0), q(67, 0), q(60, 0)], 60);
    expect(p(r.rh)).toEqual([76, 72, 67]);
    expect(p(r.lh)).toEqual([60]);
  });

  it('uses the default split of 60', () => {
    const r = splitHands([q(40, 0), q(80, 0)]);
    expect([p(r.lh), p(r.rh)]).toEqual([[40], [80]]);
  });
});
