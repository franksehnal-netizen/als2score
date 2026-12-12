import type { LiveSet, MidiNote } from '../../../src/core/model';
import { parseAls } from '../../../src/core/parse/parseAls';
import { makeAls, type AlsTrackSpec } from '../../helpers/makeAls';

export const n = (pitch: number, time = 0, duration = 1): MidiNote => ({ pitch, time, duration, velocity: 100, enabled: true });
export const withNotes = { clips: [{ time: 0, notes: [n(60)] }] };

export function liveSet(tracks: AlsTrackSpec[]): LiveSet {
  return parseAls(makeAls({ version: 12, tracks }));
}
