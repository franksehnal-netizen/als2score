import { describe, expect, it } from 'vitest';
import { MeterMap } from '../../../src/core/notate/meter';
import { notatePart, notateStaff } from '../../../src/core/notate/part';
import type { QNote } from '../../../src/core/quantize/quantize';
import { r, Rational } from '../../../src/core/time/rational';
import { validateScore } from '../../../src/core/write/validate';

const q = (pitch: number, s: Rational, e: Rational): QNote => ({ pitch, start: s, end: e, velocity: 100, trackId: 't' });

describe('notatePart', () => {
  const meter = new MeterMap([{ time: 0, num: 4, den: 4 }], { startBeat: r(0), endBeat: r(8) });
  const notes = [q(60, r(0), r(1, 3)), q(61, r(1, 3), r(2, 3)), q(62, r(2, 3), r(1)), q(72, r(1), r(6)), q(64, r(2), r(3))];
  const { measures, warnings } = notatePart(notes, meter, { fifths: 0, mode: 'major' }, { voiceMode: 'chord' });

  it('writes one measure per meter span with key and time in the first', () => {
    expect(measures.map((m) => m.number)).toEqual([1, 2]);
    expect(measures[0].timeSig).toEqual([4, 4]);
    expect(measures[0].keyFifths).toBe(0);
  });
  it('uses two voices when lines overlap', () => {
    expect(measures[0].voices).toHaveLength(2);
    expect(measures[0].voices[1][0].voice).toBe(2);
  });
  it('omits an empty second voice in measures where it has nothing', () => {
    expect(measures[1].voices).toHaveLength(1);
  });
  it('spells the chromatic line by direction', () => {
    const second = measures[0].voices[0][1].pitches[0];
    expect([second.step, second.alter]).toEqual(['C', 1]);
  });
  it('produces a structurally valid part', () => {
    const s = { title: 'T', composer: '', arranger: '', groups: [], parts: [{ id: 'P1', name: 'X', abbr: 'X', staves: 1 as const, clefs: [], measures }] };
    expect(validateScore(s)).toEqual([]);
    expect(warnings).toEqual([]);
  });
});

describe('notateStaff fillGap', () => {
  const meter = new MeterMap([{ time: 0, num: 4, den: 4 }], { startBeat: r(0), endBeat: r(4) });
  const key = { fifths: 0, mode: 'major' as const };
  const f = (x: number) => Rational.fromFloat(x, 960);
  const n = (p: number, s: number, e: number) => q(p, f(s), f(e));
  /** voice `vi` of measure 1 as "n<chord size>:<duration>" / "r:<duration>" */
  const seq = (notes: QNote[], fillGap?: Rational, vi = 0) =>
    notateStaff(notes, meter, key, { voiceMode: 'chord', ...(fillGap ? { fillGap } : {}) })
      .voicesByMeasure[0][vi].map((e) => `${e.kind === 'rest' ? 'r' : 'n' + e.pitches.length}:${e.duration.toString()}`);
  const inner = [n(72, 0, 2.25), n(67, 1, 2), n(67, 2, 3), n(74, 3, 4)];

  it('held melody reaches its own next onset over an inner voice', () => {
    expect(seq(inner, r(2))).toEqual(['n1:3', 'n1:1']);
  });
  it('chord tones stay together', () => {
    expect(seq([n(60, 0, 1.75), n(64, 0, 1.75), n(67, 2, 3)], r(1, 4))).toEqual(['n2:2', 'n1:1', 'r:1']);
  });
  it('gap above fillGap keeps the rest', () => {
    expect(seq([n(60, 0, 1), n(62, 3, 4)], r(1, 4))).toEqual(['n1:1', 'r:1', 'r:1', 'n1:1']);
  });
  it('last note untouched', () => {
    expect(seq([n(60, 0, 1)], r(2))).toEqual(['n1:1', 'r:1', 'r:2']);
  });
  it('no fillGap = unchanged output', () => {
    expect(seq(inner)).toEqual(seq(inner, undefined));
    expect(seq(inner)).not.toEqual(['n1:3', 'n1:1']);
  });
});
