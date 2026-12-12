import { describe, expect, it } from 'vitest';
import { fillVoice } from '../../../src/core/notate/durations';
import { MeterMap, type MeasureSpan } from '../../../src/core/notate/meter';
import type { Event } from '../../../src/core/notate/score';
import { DEFAULT_QUANTIZE, quantize } from '../../../src/core/quantize/quantize';
import { r, Rational } from '../../../src/core/time/rational';

const m44 = (start = 0, number = 1): MeasureSpan => ({ number, start: r(start), length: r(4), num: 4, den: 4 });
const note = (s: Rational, e: Rational) => ({ start: s, end: e, pitches: [60] });
const show = (evs: Event[]) =>
  evs.map(
    (e) =>
      `${e.kind === 'rest' ? 'r' : 'n'}:${e.wholeMeasureRest ? 'measure' : e.type + (e.dots ? '.' : '')}${e.tuplet ? '3' : ''}${
        e.tuplet?.start ? '[' : ''
      }${e.tuplet?.stop ? ']' : ''}${e.pitches[0]?.tieStart ? '>' : ''}`,
  );
const sum = (evs: Event[]) => evs.reduce((a, e) => a.add(e.duration), r(0));

describe('triplets', () => {
  it('writes three triplet eighths in one beat', () => {
    const evs = fillVoice([note(r(0), r(1, 3)), note(r(1, 3), r(2, 3)), note(r(2, 3), r(1))], m44());
    expect(show(evs).slice(0, 3)).toEqual(['n:eighth3[', 'n:eighth3', 'n:eighth3]']);
    expect(sum(evs).eq(r(4))).toBe(true);
  });
  it('splits a triplet note crossing a beat and keeps each triplet inside its beat', () => {
    const evs = fillVoice([note(r(2, 3), r(4, 3))], m44());
    expect(show(evs).slice(0, 4)).toEqual(['r:quarter3[', 'n:eighth3]>', 'n:eighth3[', 'r:quarter3]']);
    // every tuplet group spans exactly one beat
    let pos = r(0);
    let groupStart: Rational | null = null;
    for (const e of evs) {
      if (e.tuplet?.start) groupStart = pos;
      pos = pos.add(e.duration);
      if (e.tuplet?.stop) {
        expect(pos.sub(groupStart!).eq(r(1))).toBe(true);
        expect(groupStart!.div(r(1)).d).toBe(1);
      }
    }
  });
  it('ends a triplet exactly on the barline', () => {
    const evs = fillVoice([note(r(11, 3), r(4))], m44());
    expect(sum(evs).eq(r(4))).toBe(true);
    expect(evs[evs.length - 1].tuplet?.stop).toBe(true);
  });
  it('moves a note quantized onto the next downbeat into the next measure', () => {
    const q = quantize([{ pitch: 60, start: 3.97, end: 4.9, velocity: 100, trackId: 't' }], DEFAULT_QUANTIZE).notes;
    expect(q[0].start.toString()).toBe('4');
    const mm = new MeterMap([{ time: 0, num: 4, den: 4 }], { startBeat: r(0), endBeat: r(8) });
    expect(mm.measureAt(q[0].start)).toBe(2);
    const first = fillVoice(
      q.map((n) => note(n.start, n.end)),
      mm.measures()[0],
    );
    expect(show(first)).toEqual(['r:measure']);
  });
});
