import { describe, expect, it } from 'vitest';
import { applyAccidentals } from '../../../src/core/notate/accidentals';
import { beamVoice } from '../../../src/core/notate/beams';
import { fillVoice } from '../../../src/core/notate/durations';
import type { MeasureSpan } from '../../../src/core/notate/meter';
import type { Event, Measure, PartScore, Score } from '../../../src/core/notate/score';
import { spellOne } from '../../../src/core/notate/spelling';
import { r, Rational } from '../../../src/core/time/rational';
import { writeMusicXml } from '../../../src/core/write/musicxml';
import { validateScore } from '../../../src/core/write/validate';

const span = (start = 0): MeasureSpan => ({ number: 1, start: r(start), length: r(4), num: 4, den: 4 });
const n = (s: Rational, e: Rational, pitches = [60]) => ({ start: s, end: e, pitches });
const measure = (voices: Event[][], number = 1, extra: Partial<Measure> = {}): Measure => ({
  number,
  length: r(4),
  voices,
  directions: [],
  ...extra,
});
const part = (id: string, name: string, measures: Measure[], extra: Partial<PartScore> = {}): PartScore => ({
  id,
  name,
  abbr: name,
  staves: 1,
  clefs: [{ sign: 'G', line: 2 }],
  measures,
  ...extra,
});

describe('beams', () => {
  it('beams four sixteenths in a beat at both levels', () => {
    const evs = fillVoice([0, 1, 2, 3].map((i) => n(r(i, 4), r(i + 1, 4))), span());
    beamVoice(evs, r(1));
    expect(evs.slice(0, 4).map((e) => e.beams)).toEqual([
      ['begin', 'begin'],
      ['continue', 'continue'],
      ['continue', 'continue'],
      ['end', 'end'],
    ]);
  });
  it('does not beam across beats or rests', () => {
    const evs = fillVoice([n(r(1, 2), r(1)), n(r(1), r(3, 2))], span());
    beamVoice(evs, r(1));
    expect(evs.every((e) => !e.beams)).toBe(true);
  });
});

describe('accidentals', () => {
  it('prints accidentals against the key and the measure', () => {
    const key = { fifths: 0, mode: 'major' as const };
    const evs = fillVoice([n(r(0), r(1), [61]), n(r(1), r(2), [61]), n(r(2), r(3), [60]), n(r(3), r(4), [73])], span(), {
      spell: (m) => spellOne(m, key, 'up'),
    });
    applyAccidentals([evs], 0);
    expect(evs.map((e) => e.pitches[0].accidental)).toEqual(['sharp', undefined, 'natural', 'sharp']);
  });
  it('uses the key signature', () => {
    const key = { fifths: 1, mode: 'major' as const };
    const evs = fillVoice([n(r(0), r(4), [66])], span(), { spell: (m) => spellOne(m, key, null) });
    applyAccidentals([evs], 1);
    expect(evs[0].pitches[0].accidental).toBeUndefined();
  });
});

describe('validateScore', () => {
  it('flags a measure that does not add up', () => {
    const evs = fillVoice([n(r(0), r(4))], span());
    evs[0].duration = r(3);
    const s: Score = { title: 'T', composer: '', arranger: '', groups: [], parts: [part('P1', 'A', [measure([evs])])] };
    expect(validateScore(s).map((w) => w.code)).toEqual(['invariant']);
  });
  it('accepts an empty part written as whole-measure rests', () => {
    const ms = [1, 2].map((i) => measure([fillVoice([], span((i - 1) * 4))], i));
    const s: Score = { title: 'T', composer: '', arranger: '', groups: [], parts: [part('P1', 'A', ms)] };
    expect(ms.every((m) => m.voices[0][0].wholeMeasureRest)).toBe(true);
    expect(validateScore(s)).toEqual([]);
  });
  it('flags an unpaired tie', () => {
    const evs = fillVoice([n(r(0), r(4))], span());
    evs[0].pitches[0].tieStart = true;
    const s: Score = { title: 'T', composer: '', arranger: '', groups: [], parts: [part('P1', 'A', [measure([evs])])] };
    expect(validateScore(s).map((w) => w.code)).toEqual(['invariant']);
  });
});

describe('writer', () => {
  it('escapes names and titles', () => {
    const s: Score = {
      title: 'Zlín <test>',
      composer: 'F & J',
      arranger: '',
      groups: [],
      parts: [part('P1', 'Housle & Violy', [measure([fillVoice([], span())], 1, { timeSig: [4, 4], keyFifths: 0 })])],
    };
    const xml = writeMusicXml(s);
    expect(xml).toContain('<part-name>Housle &amp; Violy</part-name>');
    expect(xml).toContain('<work-title>Zlín &lt;test&gt;</work-title>');
    expect(xml).toContain('F &amp; J');
  });
  it('writes a second staff with voice 5 after a backup', () => {
    const rh = fillVoice([n(r(0), r(4), [72])], span(), { staff: 1, voice: 1 });
    const lh = fillVoice([n(r(0), r(4), [48])], span(), { staff: 2, voice: 5 });
    const s: Score = {
      title: 'T',
      composer: '',
      arranger: '',
      groups: [],
      parts: [
        part('P1', 'Piano', [measure([rh, lh], 1, { timeSig: [4, 4], keyFifths: 0 })], {
          staves: 2,
          clefs: [
            { sign: 'G', line: 2 },
            { sign: 'F', line: 4 },
          ],
        }),
      ],
    };
    const xml = writeMusicXml(s);
    expect(xml).toMatch(/<staves>2<\/staves>/);
    expect(xml).toMatch(/<backup><duration>\d+<\/duration><\/backup><note><pitch><step>C<\/step><octave>3<\/octave>/);
    expect(xml).toMatch(/<voice>5<\/voice><type>whole<\/type><staff>2<\/staff>/);
  });
});
