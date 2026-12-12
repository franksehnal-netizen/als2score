import { describe, expect, it } from 'vitest';
import { findInstrument } from '../../../src/core/instruments/instruments';
import type { PartDef } from '../../../src/core/map/profile';
import type { Score } from '../../../src/core/notate/score';
import { spellOne, toWritten, transposeKey } from '../../../src/core/notate/spelling';
import { Rational } from '../../../src/core/time/rational';
import { writeMusicXml } from '../../../src/core/write/musicxml';
import { buildPartGroups, outputFileName, partNames } from '../../../src/core/write/parts';

const C = { fifths: 0, mode: 'major' as const };
const sp = (midi: number) => spellOne(midi, C, null);

describe('toWritten', () => {
  it('clarinet in B♭: sounding C5 → written D5', () => {
    const w = toWritten(sp(72), findInstrument('clarinet').transpose!);
    expect([w.step, w.alter, w.octave, w.midi]).toEqual(['D', 0, 5, 74]);
  });

  it('horn in F: sounding C4 → written G4', () => {
    const w = toWritten(sp(60), findInstrument('horn').transpose!);
    expect([w.step, w.alter, w.octave, w.midi]).toEqual(['G', 0, 4, 67]);
  });

  it('contrabass: sounding E1 (28) → written E2', () => {
    const w = toWritten(sp(28), findInstrument('basses').transpose!);
    expect([w.step, w.alter, w.octave, w.midi]).toEqual(['E', 0, 2, 40]);
  });

  it('clarinet: sounding B♭4 → written C5, sounding E♭4 → written F4', () => {
    const t = findInstrument('clarinet').transpose!;
    const bb = toWritten(spellOne(70, { fifths: -1, mode: 'major' }, null), t);
    expect([bb.step, bb.alter, bb.octave]).toEqual(['C', 0, 5]);
    const eb = toWritten(spellOne(63, { fifths: -3, mode: 'major' }, null), t);
    expect([eb.step, eb.alter, eb.octave]).toEqual(['F', 0, 4]);
  });
});

describe('transposeKey', () => {
  it('B♭ instrument: C → D, F → G', () => {
    const t = findInstrument('clarinet').transpose!;
    expect(transposeKey(0, t)).toBe(2);
    expect(transposeKey(-1, t)).toBe(1);
  });
  it('horn in F: C → G; octave transposers keep the key', () => {
    expect(transposeKey(0, findInstrument('horn').transpose!)).toBe(1);
    expect(transposeKey(-3, findInstrument('basses').transpose!)).toBe(-3);
  });
  it('stays within −7…+7', () => {
    expect(transposeKey(6, findInstrument('clarinet').transpose!)).toBe(-4);
  });
});

describe('writer transpose element', () => {
  it('writes diatonic/chromatic and octave-change', () => {
    const part = (id: string, inst: string) => {
      const i = findInstrument(inst);
      return {
        id, name: i.en, abbr: i.abbr, staves: 1 as const, clefs: i.clefs, transpose: i.transpose,
        measures: [{ number: 1, timeSig: [4, 4] as [number, number], keyFifths: 0, length: Rational.of(4), voices: [[]], directions: [] }],
      };
    };
    const score: Score = { title: 'T', composer: '', arranger: '', groups: [], parts: [part('P1', 'clarinet'), part('P2', 'basses')] };
    const xml = writeMusicXml(score);
    expect(xml).toContain('<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>');
    expect(xml).toContain('<octave-change>-1</octave-change>');
  });
});

describe('outputFileName', () => {
  it('CamelCase without diacritics, two-digit version', () => {
    expect(outputFileName('Global Expansion', 3)).toBe('ZlinCity_MUS_GlobalExpansion_FullScore_v03.musicxml');
    expect(outputFileName('Zlín – Prolog', 1)).toBe('ZlinCity_MUS_ZlinProlog_FullScore_v01.musicxml');
  });
});

describe('partNames', () => {
  const vln1: PartDef = { id: 'violins-1', instrumentId: 'violins', name: 'Violins', abbr: 'Vlns.', number: 1 };
  it('english default with roman numbers for strings', () => {
    expect(partNames(vln1, 'en')).toEqual({ name: 'Violins I', abbr: 'Vlns. 1' });
  });
  it('czech names on request', () => {
    expect(partNames(vln1, 'cs')).toEqual({ name: 'Housle I', abbr: 'Hsl. 1' });
  });
  it('winds use arabic numbers; unnumbered parts keep the plain name', () => {
    expect(partNames({ id: 'h2', instrumentId: 'horn', name: 'Horn in F', abbr: 'Hn. in F', number: 2 }, 'en')).toEqual({
      name: 'Horn in F 2',
      abbr: 'Hn. in F 2',
    });
    expect(partNames({ id: 'fl', instrumentId: 'flute', name: 'Flute', abbr: 'Fl.' }, 'en')).toEqual({ name: 'Flute', abbr: 'Fl.' });
  });
  it('a renamed part keeps the user name in english', () => {
    expect(partNames({ id: 'x', instrumentId: 'violins', name: 'Violins - pizzicato', abbr: 'Vlns. pizz.' }, 'en').name).toBe(
      'Violins - pizzicato',
    );
  });
});

describe('buildPartGroups', () => {
  const pd = (id: string, instrumentId: string): PartDef => ({ id, instrumentId, name: id, abbr: id });
  it('brackets consecutive parts of one family; braces 2-staff keyboards', () => {
    const parts = [pd('fl', 'flute'), pd('ob', 'oboe'), pd('hn', 'horn'), pd('pno', 'piano'), pd('vln', 'violins'), pd('vla', 'violas')];
    expect(buildPartGroups(parts).map((g) => [g.symbol, g.partIds])).toEqual([
      ['bracket', ['fl', 'ob']],
      ['bracket', ['hn']],
      ['brace', ['pno']],
      ['bracket', ['vln', 'vla']],
    ]);
  });
});
