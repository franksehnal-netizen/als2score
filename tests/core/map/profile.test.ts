import { describe, expect, it } from 'vitest';
import { parseProfile, serializeProfile } from '../../../src/core/map/profile';
import { suggestProfile } from '../../../src/core/map/suggest';
import { Rational } from '../../../src/core/time/rational';
import { liveSet, withNotes } from './fixtures';

describe('profile serialization', () => {
  const p = suggestProfile(liveSet([{ id: 2, kind: 'midi', name: '35 Violins Pizz 1', ...withNotes }]));
  p.settings.range = { from: { kind: 'locator', name: 'A' }, to: { kind: 'bar', bar: 40 } };
  p.settings.keyOverride = { fifths: -3, mode: 'minor' };

  it('round-trips', () => {
    const back = parseProfile(serializeProfile(p));
    expect(back.warnings).toEqual([]);
    expect(back.profile).toStrictEqual(p);
    expect(back.profile.settings.quantize.minDur).toBeInstanceOf(Rational);
  });

  it('invalid JSON gives a warning, not an exception', () => {
    const r = parseProfile('{nope');
    expect(r.warnings).toHaveLength(1);
    expect(r.profile.tracks).toEqual([]);
    expect(r.profile.schema).toBe(1);
  });

  it('wrong schema gives a warning', () => {
    const r = parseProfile(JSON.stringify({ schema: 99, parts: [], tracks: [] }));
    expect(r.warnings.map((w) => w.code)).toContain('profile-schema');
  });
});
