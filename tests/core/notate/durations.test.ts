import { describe, expect, it } from 'vitest';
import { fillVoice } from '../../../src/core/notate/durations';
import { MeterMap, type MeasureSpan } from '../../../src/core/notate/meter';
import type { Event } from '../../../src/core/notate/score';
import { Rational, r } from '../../../src/core/time/rational';

const span = (num: number, den: number, start = 0): MeasureSpan => ({
  number: 1,
  start: r(start),
  length: r(num * 4, den),
  num,
  den,
});
const note = (s: Rational, e: Rational, pitches = [60]) => ({ start: s, end: e, pitches });
const show = (evs: Event[]) =>
  evs.map(
    (e) =>
      `${e.kind === 'rest' ? 'r' : 'n'}:${e.wholeMeasureRest ? 'measure' : e.type + (e.dots ? '.' : '')}${
        e.pitches[0]?.tieStop ? '<' : ''
      }${e.pitches[0]?.tieStart ? '>' : ''}`,
  );

describe('fillVoice – 4/4', () => {
  it('writes a dotted half from beat 1', () => {
    expect(show(fillVoice([note(r(0), r(3))], span(4, 4)))).toEqual(['n:half.', 'r:quarter']);
  });
  it('writes a syncopated half on beat 2 (4-2-4, Míša 60:1)', () => {
    expect(show(fillVoice([note(r(1), r(3))], span(4, 4)))).toEqual(['r:quarter', 'n:half', 'r:quarter']);
  });
  it('writes a dotted half from beat 2 to the bar end', () => {
    expect(show(fillVoice([note(r(1), r(4))], span(4, 4)))).toEqual(['r:quarter', 'n:half.']);
  });
  it('still splits a rest on beat 2 at the half-bar', () => {
    expect(show(fillVoice([note(r(0), r(1))], span(4, 4)))).toEqual(['n:quarter', 'r:quarter', 'r:half']);
  });
  it('does not cross the half-bar from beat 3.5 onwards (beat 4 note stays)', () => {
    expect(show(fillVoice([note(r(3), r(4))], span(4, 4)))).toEqual(['r:half.', 'n:quarter']);
  });
  it('writes a quarter on an offbeat eighth whole (8-4-8, Míša 57:0)', () => {
    expect(show(fillVoice([note(r(5, 2), r(7, 2))], span(4, 4)))).toEqual(['r:half', 'r:eighth', 'n:quarter', 'r:eighth']);
  });
  it('writes an offbeat quarter across the half-bar whole', () => {
    expect(show(fillVoice([note(r(3, 2), r(5, 2))], span(4, 4)))).toEqual(['r:quarter', 'r:eighth', 'n:quarter', 'r:eighth', 'r:quarter']);
  });
  it('keeps a dotted quarter on an offbeat eighth tied (Míša mostly tied)', () => {
    expect(show(fillVoice([note(r(5, 2), r(4))], span(4, 4)))).toEqual(['r:half', 'r:eighth', 'n:eighth>', 'n:quarter<']);
  });
  it('splits an offbeat note at the next beat', () => {
    expect(show(fillVoice([note(r(1, 2), r(2))], span(4, 4)))).toEqual(['r:eighth', 'n:eighth>', 'n:quarter<', 'r:half']);
  });
  it('writes an empty measure as a whole-measure rest', () => {
    expect(show(fillVoice([], span(4, 4)))).toEqual(['r:measure']);
  });
  it('marks ties into and out of the measure', () => {
    const evs = fillVoice([note(r(-1), r(5))], span(4, 4));
    expect(show(evs)).toEqual(['n:whole<>']);
  });
  it('keeps 16th-8th-16th inside a beat', () => {
    expect(show(fillVoice([note(r(1, 4), r(3, 4))], span(4, 4))).slice(0, 3)).toEqual(['r:16th', 'n:eighth', 'r:16th']);
  });
  it('sums every voice to the measure length', () => {
    const evs = fillVoice([note(r(1, 4), r(5, 2)), note(r(3), r(15, 4))], span(4, 4));
    expect(evs.reduce((a, e) => a.add(e.duration), r(0)).eq(r(4))).toBe(true);
  });
});

describe('fillVoice – 3/4 and 6/8', () => {
  it('writes a dotted half filling 3/4', () => {
    expect(show(fillVoice([note(r(0), r(3))], span(3, 4)))).toEqual(['n:half.']);
  });
  it('writes a dotted quarter as one 6/8 beat', () => {
    expect(show(fillVoice([note(r(0), r(3, 2))], span(6, 8)))).toEqual(['n:quarter.', 'r:quarter.']);
  });
  it('writes a dotted half filling 6/8', () => {
    expect(show(fillVoice([note(r(0), r(3))], span(6, 8)))).toEqual(['n:half.']);
  });
});

describe('MeterMap', () => {
  const m = new MeterMap(
    [
      { time: 0, num: 4, den: 4 },
      { time: 8, num: 3, den: 4 },
    ],
    { startBeat: r(0), endBeat: r(14) },
  );
  it('lists measures across a meter change', () => {
    expect(m.measures().map((x) => [x.number, x.start.toString(), `${x.num}/${x.den}`])).toEqual([
      [1, '0', '4/4'],
      [2, '4', '4/4'],
      [3, '8', '3/4'],
      [4, '11', '3/4'],
    ]);
  });
  it('finds the measure containing a beat', () => {
    expect(m.measureAt(r(9))).toBe(3);
  });
  it('numbers from the start of the range', () => {
    const m2 = new MeterMap([{ time: 0, num: 4, den: 4 }], { startBeat: r(8), endBeat: r(16) });
    expect(m2.measures().map((x) => [x.number, x.start.toString()])).toEqual([
      [1, '8'],
      [2, '12'],
    ]);
    expect(m2.barToBeat(3).toString()).toBe('8');
  });
  it('moves an off-barline meter change to the nearest barline with a warning', () => {
    const m3 = new MeterMap(
      [
        { time: 0, num: 4, den: 4 },
        { time: 5, num: 3, den: 4 },
      ],
      { startBeat: r(0), endBeat: r(10) },
    );
    expect(m3.measures()[1].num).toBe(3);
    expect(m3.warnings.map((w) => w.code)).toEqual(['meter-offbar']);
  });
});
