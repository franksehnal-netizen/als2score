import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateXML } from 'xmllint-wasm';
import { applyAccidentals } from '../../../src/core/notate/accidentals';
import { beamVoice } from '../../../src/core/notate/beams';
import { fillVoice } from '../../../src/core/notate/durations';
import type { MeasureSpan } from '../../../src/core/notate/meter';
import type { Score } from '../../../src/core/notate/score';
import { spellOne } from '../../../src/core/notate/spelling';
import { r } from '../../../src/core/time/rational';
import { writeMusicXml } from '../../../src/core/write/musicxml';

const dir = new URL('../../schema/', import.meta.url);
const schemaFile = (f: string) => ({ fileName: f, contents: readFileSync(new URL(f, dir), 'utf8') });

export async function xsdErrors(xml: string): Promise<string[]> {
  const res = await validateXML({
    xml: [{ fileName: 'score.musicxml', contents: xml.replace(/<!DOCTYPE[^>]*>/, '') }],
    schema: [schemaFile('musicxml.xsd')],
    preload: [schemaFile('xml.xsd'), schemaFile('xlink.xsd')],
  });
  return res.errors.map((e) => e.rawMessage);
}

export function sampleScore(): Score {
  const m = (start: number): MeasureSpan => ({ number: 1, start: r(start), length: r(4), num: 4, den: 4 });
  const key = { fifths: 0, mode: 'major' as const };
  const spell = (x: number) => spellOne(x, key, null);
  const fl1 = fillVoice(
    [
      { start: r(0), end: r(1, 3), pitches: [72] },
      { start: r(1, 3), end: r(2, 3), pitches: [74] },
      { start: r(2, 3), end: r(1), pitches: [75] },
      { start: r(1), end: r(5), pitches: [77] },
    ],
    m(0),
    { spell },
  );
  const fl2 = fillVoice([{ start: r(1), end: r(5), pitches: [77] }], m(4), { spell });
  const cl = fillVoice([{ start: r(0), end: r(4), pitches: [62, 66] }], m(0), { spell });
  const rh = fillVoice([0, 1, 2, 3].map((i) => ({ start: r(i, 4), end: r(i + 1, 4), pitches: [72 + i] })), m(0), { spell });
  const lh = fillVoice([{ start: r(0), end: r(4), pitches: [36, 43] }], m(0), { staff: 2, voice: 5, spell });
  for (const v of [fl1, fl2, cl, rh, lh]) beamVoice(v, r(1));
  applyAccidentals([fl1], 0);
  return {
    title: 'Schema test',
    composer: 'F & J',
    arranger: 'M',
    groups: [{ name: 'Woodwinds', partIds: ['P1', 'P2'], symbol: 'bracket' }],
    parts: [
      {
        id: 'P1',
        name: 'Flute',
        abbr: 'Fl.',
        staves: 1,
        clefs: [{ sign: 'G', line: 2 }],
        measures: [
          {
            number: 1,
            timeSig: [4, 4],
            keyFifths: 0,
            length: r(4),
            voices: [fl1],
            directions: [
              { at: r(0), staff: 1, kind: 'tempo', bpm: 130 },
              { at: r(0), staff: 1, kind: 'rehearsal', text: 'A' },
              { at: r(1), staff: 1, kind: 'technique', text: 'flz.' },
            ],
          },
          { number: 2, length: r(4), voices: [fl2], directions: [] },
        ],
      },
      {
        id: 'P2',
        name: 'Clarinet in B♭',
        abbr: 'Cl. in B♭',
        staves: 1,
        clefs: [{ sign: 'G', line: 2 }],
        transpose: { diatonic: -1, chromatic: -2 },
        measures: [
          { number: 1, timeSig: [4, 4], keyFifths: 2, length: r(4), voices: [cl], directions: [] },
          { number: 2, length: r(4), voices: [fillVoice([], m(4))], directions: [] },
        ],
      },
      {
        id: 'P3',
        name: 'Piano',
        abbr: 'Pno.',
        staves: 2,
        clefs: [
          { sign: 'G', line: 2 },
          { sign: 'F', line: 4 },
        ],
        measures: [
          { number: 1, timeSig: [4, 4], keyFifths: 0, length: r(4), voices: [rh, lh], directions: [] },
          {
            number: 2,
            length: r(4),
            voices: [fillVoice([], m(4)), fillVoice([], m(4), { staff: 2, voice: 5 })],
            directions: [],
          },
        ],
      },
    ],
  };
}

describe('MusicXML 4.0 schema', () => {
  it('validates a score with groups, triplets, ties, transposition and two staves', async () => {
    expect(await xsdErrors(writeMusicXml(sampleScore()))).toEqual([]);
  });
  it('reports errors (control: an invalid element is rejected)', async () => {
    const broken = writeMusicXml(sampleScore()).replace('<voice>1</voice>', '<voice>1</voice><bogus/>');
    expect((await xsdErrors(broken)).length).toBeGreaterThan(0);
  });
});
