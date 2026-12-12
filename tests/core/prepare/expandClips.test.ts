import { describe, expect, it } from 'vitest';
import type { Clip, MidiNote, Track } from '../../../src/core/model';
import { expandClips } from '../../../src/core/prepare/expandClips';

const note = (pitch: number, time: number, duration: number, enabled = true): MidiNote => ({
  pitch,
  time,
  duration,
  velocity: 100,
  enabled,
});
const clip = (c: Partial<Clip> & { time: number; currentEnd: number }): Clip => ({
  currentStart: c.time,
  loop: { start: 0, end: c.currentEnd - c.time, startRelative: 0, on: false },
  disabled: false,
  notes: [],
  ...c,
});
const track = (clips: Clip[]): Track => ({
  id: 't1',
  kind: 'midi',
  name: 'T',
  groupId: null,
  groupPath: [],
  muted: false,
  clips,
  index: 0,
});

describe('expandClips', () => {
  it('offsets by the start marker and trims to the arrangement end (loop off)', () => {
    const { notes } = expandClips(
      track([
        clip({ time: 8, currentEnd: 12, loop: { start: 2, end: 6, startRelative: 0, on: false }, notes: [note(60, 3, 4), note(62, 1, 1)] }),
      ]),
    );
    expect(notes.map((n) => [n.pitch, n.start, n.end])).toEqual([[60, 9, 12]]);
  });

  it('repeats loop content from LoopStart+StartRelative until the clip ends', () => {
    const { notes } = expandClips(
      track([
        clip({
          time: 0,
          currentEnd: 5,
          loop: { start: 0, end: 2, startRelative: 1, on: true },
          notes: [note(60, 0, 0.25), note(62, 1.5, 0.25)],
        }),
      ]),
    );
    expect(notes.map((n) => n.start)).toEqual([0.5, 1, 2.5, 3, 4.5]);
  });

  it('cuts a note at the loop end', () => {
    const { notes } = expandClips(
      track([clip({ time: 0, currentEnd: 4, loop: { start: 0, end: 2, startRelative: 0, on: true }, notes: [note(60, 1.5, 1)] })]),
    );
    expect(notes.map((n) => [n.start, n.end])).toEqual([
      [1.5, 2],
      [3.5, 4],
    ]);
  });

  it('skips disabled notes and clips with warnings', () => {
    const { notes, warnings } = expandClips(
      track([
        clip({ time: 0, currentEnd: 4, notes: [note(60, 0, 1), note(64, 1, 1, false)] }),
        clip({ time: 4, currentEnd: 8, disabled: true, notes: [note(67, 0, 1)] }),
      ]),
    );
    expect(notes.map((n) => n.pitch)).toEqual([60]);
    expect(warnings.map((w) => w.code).sort()).toEqual(['clip-disabled', 'note-disabled']);
  });
});
