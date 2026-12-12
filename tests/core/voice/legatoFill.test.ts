import { describe, expect, it } from 'vitest';
import type { QNote } from '../../../src/core/quantize/quantize';
import { Rational } from '../../../src/core/time/rational';
import { legatoFill } from '../../../src/core/voice/legato';

const q = (pitch: number, start: number, end: number): QNote => ({
  pitch,
  start: Rational.fromFloat(start, 960),
  end: Rational.fromFloat(end, 960),
  velocity: 100,
  trackId: 't',
});
const ends = (ns: QNote[]) => ns.map((n) => `${n.pitch}:${n.end.toNumber()}`);

describe('legatoFill', () => {
  it('a gap up to maxGap is filled to the next onset', () => {
    const out = legatoFill([q(60, 0, 0.75), q(62, 1, 2)], Rational.of(1, 4));
    expect(ends(out)).toEqual(['60:1', '62:2']);
  });

  it('a larger gap stays (a real rest)', () => {
    const out = legatoFill([q(60, 0, 0.5), q(62, 1, 2)], Rational.of(1, 4));
    expect(ends(out)).toEqual(['60:0.5', '62:2']);
  });

  it('every chord tone reaches the next onset; notes overlapping it are kept', () => {
    const out = legatoFill([q(48, 0, 4), q(60, 0, 1.75), q(64, 0, 2), q(67, 2, 3)], Rational.of(1, 4));
    expect(ends(out)).toEqual(['48:4', '60:2', '64:2', '67:3']);
  });

  it('the next onset is the nearest later onset of any pitch', () => {
    const out = legatoFill([q(60, 0, 2.5), q(72, 1, 1.5), q(62, 3, 4)], Rational.of(2));
    // 60 overlaps 72's onset → untouched; 72 fills to 3
    expect(ends(out)).toEqual(['60:2.5', '72:3', '62:4']);
  });

  it('the last note has nothing to reach and is untouched', () => {
    const out = legatoFill([q(60, 0, 0.9)], Rational.of(2));
    expect(ends(out)).toEqual(['60:0.9']);
  });

  it('pedal-style maxGap (2 beats) holds a short chord to the next chord', () => {
    const out = legatoFill([q(45, 0, 2.25), q(57, 0, 2.5), q(43, 4, 5)], Rational.of(2));
    expect(ends(out)).toEqual(['45:4', '57:4', '43:5']);
  });
});
