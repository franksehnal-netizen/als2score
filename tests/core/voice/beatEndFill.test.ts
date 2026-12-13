import { describe, expect, it } from 'vitest';
import { MeterMap } from '../../../src/core/notate/meter';
import type { QNote } from '../../../src/core/quantize/quantize';
import { Rational } from '../../../src/core/time/rational';
import { beatEndFill } from '../../../src/core/voice/legato';

const q = (pitch: number, start: number, end: number): QNote => ({
  pitch,
  start: Rational.fromFloat(start, 960),
  end: Rational.fromFloat(end, 960),
  velocity: 100,
  trackId: 't',
});
const ends = (ns: QNote[]) => ns.map((n) => `${n.pitch}:${n.end.toNumber()}`);
const meter = (num: number, den: number) =>
  new MeterMap([{ time: 0, num, den }], { startBeat: Rational.of(0), endBeat: Rational.of(24) });
const HALF = Rational.of(1, 2);

describe('beatEndFill (Míša: 115 filled vs 20 kept for gaps ≤ 1/2 beat)', () => {
  it('an eighth on the beat followed by an eighth rest becomes a quarter', () => {
    expect(ends(beatEndFill([q(60, 1, 1.5)], meter(4, 4), HALF))).toEqual(['60:2']);
  });

  it('a held note ending a 1/16 before the barline reaches it', () => {
    expect(ends(beatEndFill([q(60, 0, 3.75)], meter(4, 4), HALF))).toEqual(['60:4']);
  });

  it('a 3/4-beat gap stays (Míša 14 filled vs 36 kept)', () => {
    expect(ends(beatEndFill([q(60, 0, 1.25)], meter(4, 4), HALF))).toEqual(['60:1.25']);
  });

  it('a note ending on a beat is untouched', () => {
    expect(ends(beatEndFill([q(60, 0, 1)], meter(4, 4), HALF))).toEqual(['60:1']);
  });

  it('an onset in the rest of the beat blocks the fill', () => {
    expect(ends(beatEndFill([q(60, 0, 0.5), q(62, 0.75, 1)], meter(4, 4), HALF))).toEqual(['60:0.5', '62:1']);
  });

  it('an onset exactly on the next beat does not block', () => {
    expect(ends(beatEndFill([q(60, 0, 0.5), q(62, 1, 2)], meter(4, 4), HALF))).toEqual(['60:1', '62:2']);
  });

  it('a note held by another voice does not block', () => {
    expect(ends(beatEndFill([q(48, 0, 4), q(60, 0, 1.5)], meter(4, 4), HALF))).toEqual(['48:4', '60:2']);
  });

  it('uses the dotted-quarter beat in 6/8', () => {
    expect(ends(beatEndFill([q(60, 0, 1)], meter(6, 8), HALF))).toEqual(['60:1.5']);
  });

  it('works in a later measure', () => {
    expect(ends(beatEndFill([q(60, 6, 6.5)], meter(4, 4), HALF))).toEqual(['60:7']);
  });
});
