import { describe, expect, it } from 'vitest';
import { compareScores } from '../../../src/core/compare/compare';
import { readMusicXml } from '../../../src/core/compare/readMusicXml';
import { fillVoice } from '../../../src/core/notate/durations';
import type { Measure, Transpose } from '../../../src/core/notate/score';
import { r, type Rational } from '../../../src/core/time/rational';
import { writeMusicXml } from '../../../src/core/write/musicxml';
import { parseXmlTree } from '../../../src/core/xml/xmlTree';

type N = [Rational, Rational, number];

function xml(notes: N[], opts: { transpose?: Transpose; name?: string } = {}): string {
  const span = { number: 1, start: r(0), length: r(4), num: 4, den: 4 };
  const m: Measure = {
    number: 1,
    length: r(4),
    voices: [fillVoice(notes.map(([s, e, p]) => ({ start: s, end: e, pitches: [p] })), span)],
    directions: [],
    timeSig: [4, 4],
    keyFifths: 0,
  };
  return writeMusicXml({
    title: 'T',
    composer: '',
    arranger: '',
    groups: [],
    parts: [{ id: 'P1', name: opts.name ?? 'Flute', abbr: 'Fl.', staves: 1, clefs: [{ sign: 'G', line: 2 }], measures: [m], ...(opts.transpose ? { transpose: opts.transpose } : {}) }],
  });
}

const zero = { spelling: 0, pitch: 0, rhythm: 0, voices: 0, added: 0, removed: 0, marks: 0 };

describe('parseXmlTree', () => {
  it('builds a tree with attributes and text', () => {
    const t = parseXmlTree('<a x="1"><b>hi</b><c/></a>');
    expect(t.name).toBe('a');
    expect(t.attrs.x).toBe('1');
    expect(t.children.map((c) => c.name)).toEqual(['b', 'c']);
    expect(t.children[0].text).toBe('hi');
  });
});

describe('compareScores', () => {
  it('C♯ → D♭ on the same beat counts as spelling only', () => {
    const ours = xml([[r(0), r(1), 61]]);
    const theirs = ours.replace('<step>C</step><alter>1</alter>', '<step>D</step><alter>-1</alter>');
    expect(theirs).not.toBe(ours);
    const rep = compareScores(readMusicXml(ours), readMusicXml(theirs));
    expect(rep.perCategory).toEqual({ ...zero, spelling: 1 });
    expect(rep.arrangement).toEqual([]);
  });

  it('eighth → quarter counts as rhythm', () => {
    const rep = compareScores(readMusicXml(xml([[r(0), r(1, 2), 60]])), readMusicXml(xml([[r(0), r(1), 60]])));
    expect(rep.perCategory).toEqual({ ...zero, rhythm: 1 });
  });

  it('a measure with 4/4 changed pitches is an arrangement change, not pitch fixes', () => {
    const ours = xml([0, 1, 2, 3].map((i): N => [r(i), r(i + 1), [60, 62, 64, 65][i]]));
    const theirs = xml([0, 1, 2, 3].map((i): N => [r(i), r(i + 1), [67, 69, 71, 72][i]]));
    const rep = compareScores(readMusicXml(ours), readMusicXml(theirs));
    expect(rep.arrangement).toEqual([{ part: 'Flute', measure: 1 }]);
    expect(rep.perCategory).toEqual(zero);
  });

  it('one changed pitch of four is a pitch fix', () => {
    const ours = xml([0, 1, 2, 3].map((i): N => [r(i), r(i + 1), [60, 62, 64, 65][i]]));
    const theirs = xml([0, 1, 2, 3].map((i): N => [r(i), r(i + 1), [60, 62, 64, 67][i]]));
    const rep = compareScores(readMusicXml(ours), readMusicXml(theirs));
    expect(rep.perCategory).toEqual({ ...zero, pitch: 1 });
    expect(rep.items[0]).toMatchObject({ category: 'pitch', part: 'Flute', measure: 1 });
  });

  it('clarinet written D5 in both compares as sounding C5 → pitch 0', () => {
    const cl: Transpose = { diatonic: -1, chromatic: -2 };
    const a = readMusicXml(xml([[r(0), r(1), 74]], { transpose: cl, name: 'Clarinet in B♭' }));
    const b = readMusicXml(xml([[r(0), r(1), 74]], { transpose: cl, name: 'Clarinet in B♭' }));
    expect(a.parts[0].measures[0].notes[0].midi).toBe(72);
    expect(compareScores(a, b).perCategory).toEqual(zero);
  });

  it('pairs "Trumpet in B♭" with MuseScore\'s "Trumpet in Bb"', () => {
    const ours = readMusicXml(xml([[r(0), r(1), 60]], { name: 'Trumpet in B♭' }));
    const theirs = readMusicXml(xml([[r(0), r(1), 60]], { name: 'Trumpet in Bb' }));
    expect(compareScores(ours, theirs).unpaired).toEqual({ ours: [], theirs: [] });
  });

  it('pairs parts by normalized name or by an explicit map', () => {
    const ours = readMusicXml(xml([[r(0), r(1), 60]], { name: 'Housle' }));
    const theirs = readMusicXml(xml([[r(0), r(1), 62]], { name: 'Violins I' }));
    expect(compareScores(ours, theirs).unpaired).toEqual({ ours: ['Housle'], theirs: ['Violins I'] });
    const rep = compareScores(ours, theirs, { Housle: 'Violins I' });
    expect(rep.unpaired).toEqual({ ours: [], theirs: [] });
    expect(rep.arrangement).toEqual([{ part: 'Housle', measure: 1 }]);
  });
});
