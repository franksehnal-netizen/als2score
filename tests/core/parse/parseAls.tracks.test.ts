import { describe, expect, it } from 'vitest';
import { parseAls } from '../../../src/core/parse/parseAls';
import { makeAls } from '../../helpers/makeAls';

const n = (pitch: number, time: number, duration: number, enabled?: boolean) => ({
  pitch,
  time,
  duration,
  velocity: 100,
  enabled: enabled as boolean,
});

describe('parseAls – tracks, groups, clips, notes', () => {
  const set = parseAls(
    makeAls({
      version: 12,
      tracks: [
        { id: 9, kind: 'group', name: '3 ORCHESTRA' },
        { id: 10, kind: 'group', name: '4 BRASS', groupId: 9 },
        {
          id: 11,
          kind: 'midi',
          name: '5 Brass Stacatto',
          groupId: 10,
          clips: [{ time: 8, currentEnd: 12, notes: [n(60, 0, 1, true), n(64, 1, 0.5, false), n(60, 2, 1, true)] }],
          sessionClips: [{ time: 0, notes: [n(70, 0, 1, true)] }],
          takeLaneClips: [{ time: 0, notes: [n(71, 0, 1, true)] }],
        },
        { id: 12, kind: 'midi', name: 'Housle & Violy', muted: true },
        { id: 13, kind: 'audio', name: 'Audio' },
      ],
    }),
  );

  it('reads creator', () => expect(set.creator).toMatch(/Live 12/));
  it('reads track kinds and names with escaped characters', () => {
    expect(set.tracks.map((t) => [t.id, t.kind])).toEqual([
      ['9', 'group'],
      ['10', 'group'],
      ['11', 'midi'],
      ['12', 'midi'],
      ['13', 'audio'],
    ]);
    expect(set.tracks.find((t) => t.id === '12')!.name).toBe('Housle & Violy');
  });
  it('resolves nested group path outermost first', () => {
    const t = set.tracks.find((t) => t.id === '11')!;
    expect(t.groupId).toBe('10');
    expect(t.groupPath).toEqual(['3 ORCHESTRA', '4 BRASS']);
  });
  it('reads mute state', () => {
    expect(set.tracks.find((t) => t.id === '12')!.muted).toBe(true);
    expect(set.tracks.find((t) => t.id === '11')!.muted).toBe(false);
  });
  it('reads only arrangement clips with notes grouped by key track', () => {
    const t = set.tracks.find((t) => t.id === '11')!;
    expect(t.clips).toHaveLength(1);
    const c = t.clips[0];
    expect([c.time, c.currentStart, c.currentEnd]).toEqual([8, 8, 12]);
    expect(c.loop).toEqual({ start: 0, end: 4, startRelative: 0, on: false });
    expect(c.disabled).toBe(false);
    expect(c.notes).toHaveLength(3);
    expect(c.notes.filter((x) => x.pitch === 60).map((x) => x.time)).toEqual([0, 2]);
    expect(c.notes.find((x) => x.pitch === 64)!.enabled).toBe(false);
  });
});

describe('parseAls – Live 10', () => {
  it('defaults missing IsEnabled to true', () => {
    const set = parseAls(
      makeAls({ version: 10, tracks: [{ id: 1, kind: 'midi', name: 'P', clips: [{ time: 0, notes: [n(60, 0, 1)] }] }] }),
    );
    expect(set.creator).toMatch(/Live 10/);
    expect(set.tracks[0].clips[0].notes[0].enabled).toBe(true);
  });
});
