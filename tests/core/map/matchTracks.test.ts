import { describe, expect, it } from 'vitest';
import { matchTracks } from '../../../src/core/map/matchTracks';
import { normalizeName } from '../../../src/core/map/profile';
import { suggestProfile } from '../../../src/core/map/suggest';
import { liveSet, withNotes } from './fixtures';

describe('normalizeName', () => {
  it('strips the Live track number and lower-cases', () => {
    expect(normalizeName('35 Violins Pizz 1')).toBe('violins pizz 1');
  });
  it('keeps plain names', () => {
    expect(normalizeName('Violoncella')).toBe('violoncella');
  });
  it('strips the Live 10 hyphenated track number', () => {
    expect(normalizeName('6-Kontakt 7')).toBe('kontakt 7');
  });
  it('removes diacritics and collapses spaces', () => {
    expect(normalizeName('  12   Lesní  Roh ')).toBe('lesni roh');
  });
});

describe('matchTracks across set versions', () => {
  const v01 = liveSet([
    { id: 1, kind: 'group', name: '1 STRINGS' },
    { id: 2, kind: 'midi', name: '2 Violins', groupId: 1, ...withNotes },
    { id: 3, kind: 'midi', name: '3 Flute', ...withNotes },
    { id: 4, kind: 'midi', name: '4 Oboe', ...withNotes },
  ]);
  const profile = suggestProfile(v01);

  it('pairs by name + group when the Live Id changed; reports added and missing', () => {
    const v02 = liveSet([
      { id: 10, kind: 'group', name: '1 STRINGS' },
      { id: 20, kind: 'midi', name: '5 Violins', groupId: 10, ...withNotes },
      { id: 3, kind: 'midi', name: '3 Flute', ...withNotes },
      { id: 30, kind: 'midi', name: '6 Harp', ...withNotes },
    ]);
    const r = matchTracks(profile, v02);
    expect(r.pairs.map((p) => [p.mapping.key.name, p.track.name])).toEqual([
      ['2 Violins', '5 Violins'],
      ['3 Flute', '3 Flute'],
    ]);
    expect(r.added.map((t) => t.name)).toEqual(['6 Harp']);
    expect(r.missing.map((m) => m.key.name)).toEqual(['4 Oboe']);
  });

  it('disambiguates same-named tracks by group path', () => {
    const a = liveSet([
      { id: 1, kind: 'group', name: 'HIGH' },
      { id: 2, kind: 'midi', name: 'Strings', groupId: 1, ...withNotes },
      { id: 3, kind: 'group', name: 'LOW' },
      { id: 4, kind: 'midi', name: 'Strings', groupId: 3, ...withNotes },
    ]);
    const p = suggestProfile(a);
    p.tracks[0].note = 'high';
    p.tracks[1].note = 'low';
    const b = liveSet([
      { id: 7, kind: 'group', name: 'LOW' },
      { id: 8, kind: 'midi', name: 'Strings', groupId: 7, ...withNotes },
      { id: 5, kind: 'group', name: 'HIGH' },
      { id: 6, kind: 'midi', name: 'Strings', groupId: 5, ...withNotes },
    ]);
    const r = matchTracks(p, b);
    expect(r.pairs.map((x) => [x.mapping.note, x.track.groupPath[0]])).toEqual([
      ['high', 'HIGH'],
      ['low', 'LOW'],
    ]);
    expect(r.added).toEqual([]);
    expect(r.missing).toEqual([]);
  });

  it('does not pair ambiguous names without a distinguishing key', () => {
    const a = liveSet([{ id: 1, kind: 'midi', name: 'Pad', ...withNotes }]);
    const p = suggestProfile(a);
    const b = liveSet([
      { id: 8, kind: 'midi', name: 'Pad', ...withNotes },
      { id: 9, kind: 'midi', name: 'Pad', ...withNotes },
    ]);
    const r = matchTracks(p, b);
    expect(r.pairs).toEqual([]);
    expect(r.missing).toHaveLength(1);
    expect(r.added).toHaveLength(2);
  });
});
