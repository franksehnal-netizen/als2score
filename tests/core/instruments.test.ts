import { describe, expect, it } from 'vitest';
import { INSTRUMENTS, findInstrument } from '../../src/core/instruments/instruments';

describe('instrument table', () => {
  it('horn in F transposes down a perfect fifth', () => {
    expect(findInstrument('horn').transpose).toEqual({ diatonic: -4, chromatic: -7 });
  });

  it('violas use alto clef', () => {
    expect(findInstrument('violas').clefs[0]).toEqual({ sign: 'C', line: 3 });
  });

  it('score order runs from piccolo/flute to basses', () => {
    const sorted = [...INSTRUMENTS].sort((a, b) => a.order - b.order);
    expect(['piccolo', 'flute']).toContain(sorted[0].id);
    expect(sorted[sorted.length - 1].id).toBe('basses');
  });

  it('every percussion instrument has a percussion clef', () => {
    const perc = INSTRUMENTS.filter((i) => i.percussion);
    expect(perc.length).toBeGreaterThanOrEqual(5);
    for (const i of perc) expect(i.clefs[0].sign, i.id).toBe('percussion');
  });

  it('pinned names, ranges and transpositions', () => {
    const v = findInstrument('violins');
    expect([v.en, v.abbr, v.range, v.defaultVoiceMode]).toEqual(['Violins', 'Vlns.', [55, 103], 'chord']);
    expect(findInstrument('basses').transpose).toEqual({ diatonic: 0, chromatic: 0, octaveChange: -1 });
    expect(findInstrument('clarinet').abbr).toBe('Cl. in B♭');
    expect(findInstrument('glockenspiel').transpose).toEqual({ diatonic: 0, chromatic: 0, octaveChange: 2 });
    expect(findInstrument('piano').staves).toBe(2);
    expect(findInstrument('piano').clefs.map((c) => c.sign)).toEqual(['G', 'F']);
  });

  it('ids are unique and unknown id throws', () => {
    expect(new Set(INSTRUMENTS.map((i) => i.id)).size).toBe(INSTRUMENTS.length);
    expect(() => findInstrument('kazoo')).toThrow();
  });
});
