import { describe, expect, it } from 'vitest';
import type { CompareReport } from '../../../src/core/compare/compare';
import { diffRuns, summarize, type RegressRun } from '../../../src/core/compare/regress';

const zero = { spelling: 0, pitch: 0, rhythm: 0, voices: 0, added: 0, removed: 0, marks: 0 };

function report(over: Partial<typeof zero>, items: [string, number][] = []): CompareReport {
  return {
    perCategory: { ...zero, ...over },
    arrangement: [{ part: 'Piano', measure: 3 }],
    items: items.map(([part, measure]) => ({ category: 'pitch', part, measure, detail: '' })),
    unpaired: { ours: [], theirs: ['Organ'] },
  };
}

describe('summarize', () => {
  it('totals the notation corrections without arrangement and ranks places by item count', () => {
    const s = summarize(report({ pitch: 3, rhythm: 2 }, [['Flute', 4], ['Tuba', 9], ['Flute', 4], ['Tuba', 9], ['Tuba', 9], ['Horn', 1]]), 2);
    expect(s.total).toBe(5);
    expect(s.arrangement).toBe(1);
    expect(s.unpaired.theirs).toEqual(['Organ']);
    expect(s.top).toEqual([
      { part: 'Tuba', measure: 9, count: 3 },
      { part: 'Flute', measure: 4, count: 2 },
    ]);
  });
});

describe('diffRuns', () => {
  const run = (pairs: Record<string, Partial<typeof zero>>): RegressRun => ({
    date: 'x',
    pairs: Object.fromEntries(Object.entries(pairs).map(([k, v]) => [k, summarize(report(v))])),
  });

  it('has no previous run → baseline, not a regression', () => {
    const d = diffRuns(null, run({ prolog: { pitch: 4 } }));
    expect(d.regressed).toBe(false);
    expect(d.lines.join('\n')).toMatch(/baseline/);
  });

  it('flags a pair whose total grew and names the categories that rose', () => {
    const d = diffRuns(run({ prolog: { pitch: 4, rhythm: 1 }, main: { pitch: 9 } }), run({ prolog: { pitch: 6, rhythm: 0, marks: 1 }, main: { pitch: 2 } }));
    expect(d.regressed).toBe(true);
    const text = d.lines.join('\n');
    expect(text).toMatch(/prolog: 5 → 7/);
    expect(text).toMatch(/pitch \+2/);
    expect(text).toMatch(/marks \+1/);
    expect(text).not.toMatch(/rhythm/);
    expect(text).toMatch(/main: 9 → 2/);
  });

  it('does not count a growing arrangement share or a pair new in this run', () => {
    const d = diffRuns(run({ prolog: { pitch: 4 } }), run({ prolog: { pitch: 4 }, ge: { pitch: 50 } }));
    expect(d.regressed).toBe(false);
    expect(d.lines.join('\n')).toMatch(/ge: new pair/);
  });
});
