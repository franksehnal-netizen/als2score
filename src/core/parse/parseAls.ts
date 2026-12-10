/**
 * .als (gzip XML) → LiveSet. Streaming SAX: only the paths we need are captured, so
 * multi-MB plugin state in device chains costs parse time but no memory.
 * Element layout verified on Live 10.1.43 and 12.4.16 (see docs/notes/als-format.md).
 */
import { gunzipSync } from 'fflate';
import { SaxesParser } from 'saxes';
import type { Clip, LiveSet, MidiNote, Track } from '../model';

const TRACK_TAGS: Record<string, Track['kind']> = {
  MidiTrack: 'midi',
  AudioTrack: 'audio',
  GroupTrack: 'group',
  ReturnTrack: 'return',
};

const num = (s: string | undefined, def = 0) => (s === undefined ? def : Number(s));
const bool = (s: string | undefined) => s === 'true';

export function parseAlsXml(xml: string): LiveSet {
  const set: LiveSet = { creator: '', tracks: [], tempo: [], timeSigs: [], locators: [], scale: null, warnings: [] };
  const stack: string[] = [];
  const groupOf = new Map<string, string | null>();

  let track: Track | null = null;
  let clip: Clip | null = null;
  let clipDepth = -1;
  let keyNotes: Omit<MidiNote, 'pitch'>[] = [];
  let keyPitch: number | null = null;

  const p = new SaxesParser({ xmlns: false });
  p.on('error', (e) => {
    throw e;
  });
  p.on('opentag', (tag) => {
    const name = tag.name;
    const a = tag.attributes as Record<string, string>;
    stack.push(name);
    const depth = stack.length; // Ableton=1, LiveSet=2, Tracks=3, <Track>=4

    if (depth === 1) {
      set.creator = a.Creator ?? '';
      return;
    }
    if (depth === 4 && stack[2] === 'Tracks' && TRACK_TAGS[name]) {
      track = {
        id: a.Id,
        kind: TRACK_TAGS[name],
        name: '',
        groupId: null,
        groupPath: [],
        muted: false,
        clips: [],
        index: set.tracks.length,
      };
      return;
    }
    if (!track) return;

    // track-level fields
    if (depth === 6 && stack[4] === 'Name' && name === 'EffectiveName') track.name = a.Value ?? '';
    else if (depth === 5 && name === 'TrackGroupId') track.groupId = a.Value === '-1' ? null : a.Value;
    else if (depth === 8 && stack[4] === 'DeviceChain' && stack[5] === 'Mixer' && stack[6] === 'Speaker' && name === 'Manual')
      track.muted = a.Value === 'false';
    // arrangement clip: Track/DeviceChain/MainSequencer/ClipTimeable/ArrangerAutomation/Events/MidiClip
    else if (
      name === 'MidiClip' &&
      depth === 10 &&
      stack[4] === 'DeviceChain' &&
      stack[5] === 'MainSequencer' &&
      stack[6] === 'ClipTimeable' &&
      stack[7] === 'ArrangerAutomation'
    ) {
      const t = num(a.Time);
      clip = {
        time: t,
        currentStart: t,
        currentEnd: t,
        loop: { start: 0, end: 0, startRelative: 0, on: false },
        disabled: false,
        notes: [],
      };
      clipDepth = depth;
    } else if (clip) {
      const rel = depth - clipDepth;
      if (rel === 1) {
        if (name === 'CurrentStart') clip.currentStart = num(a.Value);
        else if (name === 'CurrentEnd') clip.currentEnd = num(a.Value);
        else if (name === 'Disabled') clip.disabled = bool(a.Value);
      } else if (rel === 2 && stack[clipDepth] === 'Loop') {
        if (name === 'LoopStart') clip.loop.start = num(a.Value);
        else if (name === 'LoopEnd') clip.loop.end = num(a.Value);
        else if (name === 'StartRelative') clip.loop.startRelative = num(a.Value);
        else if (name === 'LoopOn') clip.loop.on = bool(a.Value);
      } else if (stack[clipDepth] === 'Notes' && stack[clipDepth + 1] === 'KeyTracks') {
        // Notes/KeyTracks/KeyTrack(rel 3)/{Notes/MidiNoteEvent (rel 5), MidiKey (rel 4)}
        if (rel === 3 && name === 'KeyTrack') {
          keyNotes = [];
          keyPitch = null;
        } else if (rel === 4 && name === 'MidiKey') keyPitch = num(a.Value);
        else if (rel === 5 && name === 'MidiNoteEvent')
          keyNotes.push({
            time: num(a.Time),
            duration: num(a.Duration),
            velocity: num(a.Velocity),
            enabled: a.IsEnabled === undefined ? true : bool(a.IsEnabled),
          });
      }
    }
  });
  p.on('closetag', (tag) => {
    const depth = stack.length;
    const name = tag.name;
    if (clip) {
      if (depth === clipDepth + 3 && name === 'KeyTrack' && keyPitch !== null) {
        for (const kn of keyNotes) clip.notes.push({ pitch: keyPitch, ...kn });
        keyNotes = [];
      } else if (depth === clipDepth) {
        clip.notes.sort((x, y) => x.time - y.time || x.pitch - y.pitch);
        track!.clips.push(clip);
        clip = null;
        clipDepth = -1;
      }
    }
    if (depth === 4 && track && TRACK_TAGS[name]) {
      groupOf.set(track.id, track.groupId);
      set.tracks.push(track);
      track = null;
    }
    stack.pop();
  });

  p.write(xml).close();

  const byId = new Map(set.tracks.map((t) => [t.id, t]));
  for (const t of set.tracks) {
    const path: string[] = [];
    const seen = new Set<string>();
    let g = t.groupId;
    while (g && byId.has(g) && !seen.has(g)) {
      seen.add(g);
      path.unshift(byId.get(g)!.name);
      g = byId.get(g)!.groupId;
    }
    t.groupPath = path;
  }
  return set;
}

export function parseAls(bytes: Uint8Array): LiveSet {
  const xml = new TextDecoder('utf-8').decode(gunzipSync(bytes));
  return parseAlsXml(xml);
}
