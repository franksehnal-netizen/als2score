import { INSTRUMENTS, type Instrument } from '../instruments/instruments';
import type { LiveSet, Track } from '../model';
import { expandClips } from '../prepare/expandClips';
import { suggestKeyswitchBelow } from '../prepare/filters';
import { mappableTracks } from './matchTracks';
import { emptyProfile, normalizeName, type PartDef, type Profile, type TrackMapping } from './profile';

const ARTICULATIONS = ['con sord', 'pizz', 'trem', 'stacc', 'spicc', 'sus', 'legato', 'marc'];
const EXCLUDE = new Set(['fx', 'amb', 'ambient', 'pad', 'riser']);

/** Reasons the suggestion gives for leaving a track out, plus the Czech wording older profiles saved into `note`. */
export const AUTO_REASONS = ['audio track (no MIDI)', 'muted track', 'track without notes', 'FX / ambient / pad', 'unrecognized instrument'];
const LEGACY_REASONS = ['zvuková stopa (bez MIDI)', 'ztlumená stopa', 'stopa bez not', 'efekt / ambient / pad', 'nerozpoznaný nástroj'];
/** true for a `note` that is only an auto reason written by an older version, not the user's own text */
export const isAutoReasonNote = (note: string) => AUTO_REASONS.includes(note) || LEGACY_REASONS.includes(note);

const tokens = (s: string) => normalizeName(s).split(/[^a-z0-9]+/).filter(Boolean);
const containsPhrase = (toks: string[], phrase: string[]) =>
  toks.some((_, i) => phrase.every((p, j) => toks[i + j] === p));

/** Aliases as token lists, longest first, so 'bass trombone' wins over 'trombone'. */
const ALIASES: { inst: Instrument; toks: string[] }[] = INSTRUMENTS.flatMap((inst) =>
  inst.aliases.map((a) => ({ inst, toks: tokens(a) })),
).sort((a, b) => b.toks.length - a.toks.length);

function findInstrumentIn(names: string[]): Instrument | null {
  for (const name of names) {
    const toks = tokens(name);
    const hit = ALIASES.find((a) => containsPhrase(toks, a.toks));
    if (hit) return hit.inst;
  }
  return null;
}

const HANDS: Record<string, string> = { rh: 'rh', prava: 'rh', lh: 'lh', leva: 'lh' };

function findArticulation(name: string): string | null {
  const toks = tokens(name);
  const hand = toks.find((t) => HANDS[t]);
  if (hand) return HANDS[hand];
  for (const a of ARTICULATIONS) {
    const parts = a.split(' ');
    if (parts.length > 1 ? containsPhrase(toks, parts) : toks.some((t) => t.startsWith(a))) return a;
  }
  return null;
}

const hasNotes = (t: Track) => t.clips.some((c) => !c.disabled && c.notes.some((n) => n.enabled));

/** Auto-suggestion of a mapping profile from track and group names (§6.2). */
export function suggestProfile(set: LiveSet): Profile {
  const profile = emptyProfile();
  const parts = new Map<string, PartDef>();

  for (const t of mappableTracks(set)) {
    const m: TrackMapping = {
      key: { liveId: t.id, name: t.name, groupPath: [...t.groupPath] },
      status: 'X',
      targets: [],
      distribute: 'split',
      articulation: findArticulation(t.name),
      octaveShift: 0,
      keyswitchBelow: null,
      voiceMode: 'chord',
      note: '',
    };
    const inst = findInstrumentIn([t.name, ...[...t.groupPath].reverse()]);
    if (t.kind !== 'midi') m.reason = 'audio track (no MIDI)';
    else if (t.muted) m.reason = 'muted track';
    else if (!hasNotes(t)) m.reason = 'track without notes';
    else if ([t.name, ...t.groupPath].some((s) => tokens(s).some((x) => EXCLUDE.has(x)))) m.reason = 'FX / ambient / pad';
    else if (!inst) m.reason = 'unrecognized instrument';
    else {
      if (!parts.has(inst.id)) parts.set(inst.id, { id: inst.id, instrumentId: inst.id, name: inst.en, abbr: inst.abbr });
      m.status = 'OK';
      m.targets = [inst.id];
      m.voiceMode = inst.defaultVoiceMode;
      if (!inst.percussion) m.keyswitchBelow = suggestKeyswitchBelow(expandClips(t).notes, inst);
    }
    profile.tracks.push(m);
  }

  const order = new Map(INSTRUMENTS.map((i) => [i.id, i.order]));
  profile.parts = [...parts.values()].sort((a, b) => order.get(a.instrumentId)! - order.get(b.instrumentId)!);
  return profile;
}
