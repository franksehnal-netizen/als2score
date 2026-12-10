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

/** Live 12 stores the scale as an index; Live 10/11 as a name. */
const SCALE_NAMES: Record<string, string> = { '0': 'Major', '1': 'Minor' };

/** Live encodes a meter as (num-1) + 99*log2(den), e.g. 201 = 4/4 (derived, docs/notes/als-format.md). */
export function decodeTimeSig(value: number): { num: number; den: number } {
  const denExp = Math.floor(value / 99);
  return { num: (value % 99) + 1, den: 2 ** denExp };
}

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

  const g = {
    tempo: { manual: 120, target: '' as string | undefined },
    timeSig: { manual: 201, target: '' as string | undefined },
    scaleRoot: 0,
    scaleName: '',
    inKey: false,
  };
  const envelopes = new Map<string, { time: number; value: number }[]>();
  let envEvents: { time: number; value: number }[] | null = null;
  let envPointee: string | undefined;
  let locator: { time: number; name: string } | null = null;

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
    if (depth >= 3 && (stack[2] === 'MainTrack' || stack[2] === 'MasterTrack')) {
      // MainTrack/DeviceChain/Mixer/{Tempo|TimeSignature}/{Manual|AutomationTarget}
      if (depth === 7 && stack[3] === 'DeviceChain' && stack[4] === 'Mixer') {
        const which = stack[5] === 'Tempo' ? g.tempo : stack[5] === 'TimeSignature' ? g.timeSig : null;
        if (which && name === 'Manual') which.manual = num(a.Value);
        else if (which && name === 'AutomationTarget') which.target = a.Id;
      }
      // MainTrack/AutomationEnvelopes/Envelopes/AutomationEnvelope/{EnvelopeTarget/PointeeId | Automation/Events/*Event}
      else if (depth === 6 && name === 'AutomationEnvelope') envEvents = [];
      else if (depth === 8 && name === 'PointeeId' && stack[6] === 'EnvelopeTarget') envPointee = a.Value;
      else if (depth === 9 && (name === 'FloatEvent' || name === 'EnumEvent') && envEvents)
        envEvents.push({ time: num(a.Time), value: num(a.Value) });
      return;
    }
    if (depth === 5 && stack[2] === 'Locators' && name === 'Locator') locator = { time: 0, name: '' };
    else if (depth === 6 && locator && stack[4] === 'Locator') {
      if (name === 'Time') locator.time = num(a.Value);
      else if (name === 'Name') locator.name = a.Value ?? '';
    } else if (depth === 4 && stack[2] === 'ScaleInformation') {
      if (name === 'Root' || name === 'RootNote') g.scaleRoot = num(a.Value);
      else if (name === 'Name') g.scaleName = a.Value ?? '';
    } else if (depth === 3 && name === 'InKey') g.inKey = bool(a.Value);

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
    if (depth === 6 && name === 'AutomationEnvelope' && envEvents) {
      if (envPointee !== undefined) envelopes.set(envPointee, envEvents);
      envEvents = null;
      envPointee = undefined;
    } else if (depth === 5 && name === 'Locator' && locator) {
      set.locators.push(locator);
      locator = null;
    }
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

  // tempo map
  const tempoEnv = g.tempo.target ? envelopes.get(g.tempo.target) : undefined;
  set.tempo = tempoEnv?.length
    ? tempoEnv.map((e) => ({ time: Math.max(0, e.time), bpm: e.value })).sort((x, y) => x.time - y.time)
    : [{ time: 0, bpm: g.tempo.manual }];
  // time signatures; repeats of the same meter are dropped
  const tsEnv = g.timeSig.target ? envelopes.get(g.timeSig.target) : undefined;
  const tsRaw = tsEnv?.length ? tsEnv : [{ time: 0, value: g.timeSig.manual }];
  for (const e of [...tsRaw].sort((x, y) => x.time - y.time)) {
    const { num: n, den } = decodeTimeSig(e.value);
    const last = set.timeSigs[set.timeSigs.length - 1];
    if (last && last.num === n && last.den === den) continue;
    set.timeSigs.push({ time: Math.max(0, e.time), num: n, den });
  }
  set.locators.sort((x, y) => x.time - y.time);
  if (g.inKey) set.scale = { root: g.scaleRoot, name: SCALE_NAMES[g.scaleName] ?? g.scaleName };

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
