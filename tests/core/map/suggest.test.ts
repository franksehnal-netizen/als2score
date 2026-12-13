import { describe, expect, it } from 'vitest';
import { suggestProfile } from '../../../src/core/map/suggest';
import { liveSet, n, withNotes } from './fixtures';

describe('suggestProfile', () => {
  const set = liveSet([
    { id: 1, kind: 'group', name: '21 STRINGS' },
    { id: 2, kind: 'midi', name: '35 Violins Pizz 1', groupId: 1, ...withNotes },
    { id: 3, kind: 'midi', name: '36 Violins Trem', groupId: 1, ...withNotes },
    { id: 4, kind: 'midi', name: '40 Riser FX', ...withNotes },
    { id: 5, kind: 'midi', name: '41 Flute', muted: true, ...withNotes },
    { id: 6, kind: 'midi', name: '42 Oboe' },
    { id: 7, kind: 'midi', name: '43 Kontakt', ...withNotes },
    { id: 8, kind: 'midi', name: '44 Bass Trombone', ...withNotes },
    { id: 9, kind: 'midi', name: '45 Horns Sustaine', ...withNotes },
  ]);
  const p = suggestProfile(set);
  const byName = (name: string) => p.tracks.find((t) => t.key.name === name)!;
  const partOf = (name: string) => p.parts.find((x) => x.id === byName(name).targets[0])!;

  it('maps a violin pizz track in a strings group to a violins part', () => {
    const m = byName('35 Violins Pizz 1');
    expect(m.status).toBe('OK');
    expect(partOf('35 Violins Pizz 1').instrumentId).toBe('violins');
    expect(m.articulation).toBe('pizz');
    expect(m.voiceMode).toBe('chord');
    expect(m.key.groupPath).toEqual(['21 STRINGS']);
  });

  it('merges several tracks of one instrument into one part', () => {
    expect(byName('36 Violins Trem').targets).toEqual(byName('35 Violins Pizz 1').targets);
    expect(byName('36 Violins Trem').articulation).toBe('trem');
    expect(p.parts.filter((x) => x.instrumentId === 'violins')).toHaveLength(1);
  });

  it('excludes FX, muted, empty and unrecognised tracks with a reason', () => {
    for (const name of ['40 Riser FX', '41 Flute', '42 Oboe', '43 Kontakt']) {
      expect(byName(name).status, name).toBe('X');
      expect(byName(name).reason, name).toBeTruthy();
      expect(byName(name).note, name).toBe('');
      expect(byName(name).targets, name).toEqual([]);
    }
  });

  it('prefers multi-word aliases and matches articulation prefixes', () => {
    expect(partOf('44 Bass Trombone').instrumentId).toBe('bassTrombone');
    expect(partOf('45 Horns Sustaine').instrumentId).toBe('horn');
    expect(byName('45 Horns Sustaine').articulation).toBe('sus');
  });

  it('detects piano hand tokens as rh / lh articulation', () => {
    const s = suggestProfile(
      liveSet([
        { id: 1, kind: 'midi', name: '3 Piano RH', ...withNotes },
        { id: 2, kind: 'midi', name: '4 Klavír levá', ...withNotes },
      ]),
    );
    expect(s.tracks.map((t) => [t.articulation, t.targets[0]])).toEqual([
      ['rh', 'piano'],
      ['lh', 'piano'],
    ]);
  });

  it('suggests a keyswitch threshold for tracks with short notes below the range', () => {
    const s = suggestProfile(
      liveSet([
        {
          id: 1, kind: 'midi', name: 'Trumpets Stacc',
          clips: [{ time: 0, notes: [n(0, 0, 0.1), n(67, 0, 1), n(1, 2, 0.1), n(69, 2, 1)] }],
        },
        { id: 2, kind: 'midi', name: 'Flute', ...withNotes },
      ]),
    );
    expect(s.tracks.map((t) => t.keyswitchBelow)).toEqual([52, null]);
  });

  it('orders parts by score order and skips group tracks', () => {
    expect(p.parts.map((x) => x.instrumentId)).toEqual(['horn', 'bassTrombone', 'violins']);
    expect(p.tracks.some((t) => t.key.name === '21 STRINGS')).toBe(false);
    expect(p.parts[0]).toMatchObject({ name: 'Horn in F', abbr: 'Hn. in F' });
  });
});
