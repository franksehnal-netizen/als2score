import { describe, expect, it } from 'vitest';
import { findInstrument } from '../../../src/core/instruments/instruments';
import { MeterMap } from '../../../src/core/notate/meter';
import { notatePart } from '../../../src/core/notate/part';
import { applyPercussionDisplay, detectRolls, percussionPart } from '../../../src/core/notate/percussion';
import type { Score } from '../../../src/core/notate/score';
import type { QNote } from '../../../src/core/quantize/quantize';
import { Rational } from '../../../src/core/time/rational';
import { writeMusicXml } from '../../../src/core/write/musicxml';
import { xsdErrors } from '../../helpers/xsd';

const q = (pitch: number, start: number, len = 0.25): QNote => ({
  pitch,
  start: Rational.fromFloat(start, 96),
  end: Rational.fromFloat(start + len, 96),
  velocity: 100,
  trackId: 'perc',
});
const meter = new MeterMap([], { startBeat: Rational.of(0), endBeat: Rational.of(8) });

describe('detectRolls', () => {
  it('8 strokes of C1 in 16ths → one roll warning with its measure', () => {
    const notes = Array.from({ length: 8 }, (_, i) => q(36, i * 0.25));
    const w = detectRolls(notes, meter);
    expect(w.map((x) => [x.code, x.measure])).toEqual([['roll', 1]]);
  });

  it('three fast strokes or alternating pitches are not a roll', () => {
    expect(detectRolls([q(36, 0), q(36, 0.25), q(36, 0.5)], meter)).toEqual([]);
    expect(detectRolls([q(36, 0), q(38, 0.25), q(36, 0.5), q(38, 0.75)], meter)).toEqual([]);
  });

  it('more than 16 notes in a measure → perc-dense', () => {
    const notes = Array.from({ length: 17 }, (_, i) => q(36 + (i % 2) * 2, i * 0.2, 0.1));
    expect(detectRolls(notes, meter).map((w) => w.code)).toContain('perc-dense');
  });
});

describe('percussionPart', () => {
  it('single instrument: one line, every pitch displayed on F5 (MuseScore draws the single line there), simultaneous hits merged', () => {
    const r = percussionPart([q(36, 0), q(38, 0), q(40, 1)], findInstrument('snare'));
    expect(r.staffLines).toBe(1);
    expect(r.notes).toHaveLength(2);
    expect([...new Set([...r.displayMap.values()].map((d) => `${d.step}${d.octave}`))]).toEqual(['F5']);
  });

  it('single instrument: short hits last until the next hit, at most one beat', () => {
    const r = percussionPart([q(36, 0, 0.25), q(36, 0.5, 0.25), q(36, 3, 0.25)], findInstrument('taiko'));
    expect(r.notes.map((n) => [n.start.toNumber(), n.end.toNumber()])).toEqual([
      [0, 0.5],
      [0.5, 1.5],
      [3, 4],
    ]);
  });

  it('single instrument: a hit ringing past the next onset is cut there (no second voice)', () => {
    const r = percussionPart([q(36, 0, 2), q(36, 1, 1)], findInstrument('taiko'));
    expect(r.notes.map((n) => [n.start.toNumber(), n.end.toNumber()])).toEqual([
      [0, 1],
      [1, 2],
    ]);
  });

  it('drum kit: GM map on five lines, unmapped pitch warns', () => {
    const r = percussionPart([q(36, 0), q(38, 1), q(42, 2), q(49, 3), q(60, 3.5)], findInstrument('percussion'));
    expect(r.staffLines).toBe(5);
    const d = (p: number) => r.displayMap.get(p)!;
    expect([d(36), d(38), d(42), d(49), d(60)].map((x) => `${x.step}${x.octave}${x.notehead === 'x' ? 'x' : ''}`)).toEqual([
      'F4', 'C5', 'G5x', 'A5x', 'E4',
    ]);
    expect(r.warnings.map((w) => w.code)).toEqual(['perc-unmapped']);
  });
});

describe('percussion MusicXML', () => {
  function snareScore(): Score {
    const inst = findInstrument('snare');
    const pp = percussionPart([q(38, 0, 1), q(38, 1, 1), q(38, 2, 0.5), q(38, 2.5, 0.5), q(38, 3, 1)], inst);
    const { measures } = notatePart(pp.notes, meter, { fifths: 0, mode: 'major' }, { voiceMode: 'chord' });
    applyPercussionDisplay(measures, pp.displayMap);
    return {
      title: 'Perc', composer: '', arranger: '', groups: [],
      parts: [{ id: 'P1', name: inst.en, abbr: inst.abbr, staves: 1, clefs: inst.clefs, percussion: true, staffLines: pp.staffLines === 1 ? 1 : undefined, measures }],
    };
  }

  it('writes unpitched notes on a one-line percussion staff', () => {
    const xml = writeMusicXml(snareScore());
    expect(xml).toContain('<staff-lines>1</staff-lines>');
    expect(xml).toContain('<sign>percussion</sign>');
    expect(xml).not.toContain('<pitch>');
    const steps = [...xml.matchAll(/<display-step>(\w)<\/display-step>/g)].map((m) => m[1]);
    expect(steps.length).toBeGreaterThan(0);
    expect(new Set(steps)).toEqual(new Set(['F']));
    expect(xml).not.toContain('<accidental>');
  });

  it('validates against the MusicXML 4.0 XSD', async () => {
    expect(await xsdErrors(writeMusicXml(snareScore()))).toEqual([]);
  });
});
