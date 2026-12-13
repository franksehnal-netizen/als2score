import { describe, expect, it } from 'vitest';
import { groupWarnings } from '../../src/web/warningGroups';

describe('groupWarnings', () => {
  it('groups by code, problems before info, measures ascending inside a group', () => {
    const g = groupWarnings([
      { code: 'note-disabled', message: 'a', measure: 2 },
      { code: 'voice-overflow', message: 'b', measure: 9 },
      { code: 'note-disabled', message: 'c', measure: 1 },
      { code: 'voice-overflow', message: 'd', measure: 3 },
      { code: 'something-new', message: 'e' },
    ]);
    expect(g.map((x) => [x.code, x.items.length])).toEqual([
      ['voice-overflow', 2],
      ['something-new', 1],
      ['note-disabled', 2],
    ]);
    expect(g[0].items.map((w) => w.measure)).toEqual([3, 9]);
    expect(g[2].info).toBe(true);
    expect(g[0].label).toMatch(/vrstva/);
  });
});
