import { describe, expect, it } from 'vitest';
import createVerovioModule from 'verovio/wasm';
import { VerovioToolkit } from 'verovio/esm';
import { fillVoice } from '../../src/core/notate/durations';
import type { Measure, Score } from '../../src/core/notate/score';
import { r } from '../../src/core/time/rational';
import { writeMusicXml } from '../../src/core/write/musicxml';
import { measureIdsFromMei, ScorePreview } from '../../src/web/preview/scorePreview';

function score(bars: number): Score {
  const measures: Measure[] = Array.from({ length: bars }, (_, i) => ({
    number: i + 1,
    length: r(4),
    voices: [fillVoice([{ start: r(0), end: r(1), pitches: [60 + (i % 12)] }], { number: i + 1, start: r(0), length: r(4), num: 4, den: 4 })],
    directions: [],
    ...(i === 0 ? { timeSig: [4, 4] as [number, number], keyFifths: 0 } : {}),
  }));
  return {
    title: 'T',
    composer: '',
    arranger: '',
    groups: [],
    parts: [{ id: 'P1', name: 'Flute', abbr: 'Fl.', staves: 1, clefs: [{ sign: 'G', line: 2 }], measures }],
  };
}

describe('measureIdsFromMei', () => {
  it('reads n and xml:id in either attribute order', () => {
    const m = measureIdsFromMei('<measure xml:id="m1" n="1"><x/></measure><measure n="2" right="end" xml:id="m2">');
    expect([...m]).toEqual([
      [1, 'm1'],
      [2, 'm2'],
    ]);
  });
});

describe('ScorePreview (real Verovio)', () => {
  it('pages a score and maps a measure number to its page', async () => {
    const tk = new VerovioToolkit(await createVerovioModule());
    const p = new ScorePreview(tk, { pageWidth: 1000, pageHeight: 800 });
    const { pageCount } = p.load(writeMusicXml(score(60)));
    expect(pageCount).toBeGreaterThan(1);
    expect(p.pageOfMeasure(1)).toBe(1);
    expect(p.pageOfMeasure(60)).toBe(pageCount);
    expect(p.pageOfMeasure(999)).toBeNull();
    expect(p.svg(1)).toContain('<svg');
  });
});
