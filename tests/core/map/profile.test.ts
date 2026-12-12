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

  it('drops invalid settings values back to defaults with a warning', () => {
    const bad = JSON.parse(serializeProfile(p));
    bad.settings.keyOverride = { fifths: '0</fifths><script>x</script>', mode: 'major' };
    bad.settings.range = null;
    bad.settings.quantize.binaryDiv = 'x';
    bad.settings.title = 42;
    bad.settings.pianoSplit = 500;
    const r = parseProfile(JSON.stringify(bad));
    expect(r.profile.settings.keyOverride).toBeNull();
    expect(r.profile.settings.range).toEqual({ from: { kind: 'bar', bar: 1 }, to: null });
    expect(r.profile.settings.quantize.binaryDiv).toBe(4);
    expect(r.profile.settings.title).toBe('');
    expect(r.profile.settings.pianoSplit).toBe(60);
    expect(r.warnings.map((w) => w.code)).toContain('profile-field');
  });

  it('drops parts with an unknown instrument and malformed tracks', () => {
    const bad = JSON.parse(serializeProfile(p));
    bad.parts.push({ id: 'x', instrumentId: 'theremin', name: 'X', abbr: 'X' }, null);
    bad.tracks.push({ nope: true }, null);
    bad.tracks[0].octaveShift = 'up';
    const r = parseProfile(JSON.stringify(bad));
    expect(r.profile.parts).toEqual(p.parts);
    expect(r.profile.tracks).toHaveLength(p.tracks.length);
    expect(r.profile.tracks[0].octaveShift).toBe(0);
    expect(r.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['profile-part', 'profile-track']));
  });

  it('wrong schema gives a warning', () => {
    const r = parseProfile(JSON.stringify({ schema: 99, parts: [], tracks: [] }));
    expect(r.warnings.map((w) => w.code)).toContain('profile-schema');
  });
});
