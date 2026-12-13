import { INSTRUMENTS } from '../instruments/instruments';
import type { Warning } from '../model';
import { DEFAULT_QUANTIZE, type QuantizeSettings } from '../quantize/quantize';
import { Rational } from '../time/rational';
import type { VoiceMode } from '../voice/voices';

export type Status = 'OK' | 'SAMPLE' | 'X';
export type Distribute = 'split' | 'double' | 'octaves';

export interface TrackKey {
  liveId: string;
  name: string;
  groupPath: string[];
}

export interface TrackMapping {
  key: TrackKey;
  status: Status;
  /** PartDef.id */
  targets: string[];
  distribute: Distribute;
  articulation: string | null;
  octaveShift: number;
  keyswitchBelow: number | null;
  voiceMode: VoiceMode;
  /** the user's own note */
  note: string;
  /** why the suggestion left the track out (audio, muted, unrecognized…); reconcile refreshes it from the current suggestion */
  reason?: string;
}

export interface PartDef {
  id: string;
  instrumentId: string;
  name: string;
  abbr: string;
  /** Horn 1, 2 … */
  number?: number;
}

export type RangeEdge = { kind: 'bar'; bar: number } | { kind: 'locator'; name: string };

export interface Settings {
  quantize: QuantizeSettings;
  keyOverride: { fifths: number; mode: 'major' | 'minor' } | null;
  rehearsal: 'letters' | 'locatorNames';
  language: 'en' | 'cs';
  range: { from: RangeEdge; to: RangeEdge | null };
  title: string;
  composer: string;
  arranger: string;
  version: number;
  /** MIDI pitch: below goes to the lower piano staff */
  pianoSplit: number;
}

export interface Profile {
  schema: 1;
  parts: PartDef[];
  tracks: TrackMapping[];
  settings: Settings;
}

export function defaultSettings(): Settings {
  return {
    quantize: { ...DEFAULT_QUANTIZE },
    keyOverride: null,
    rehearsal: 'letters',
    language: 'en',
    range: { from: { kind: 'bar', bar: 1 }, to: null },
    title: '',
    composer: '',
    arranger: '',
    version: 1,
    pianoSplit: 60,
  };
}

export function emptyProfile(): Profile {
  return { schema: 1, parts: [], tracks: [], settings: defaultSettings() };
}

/** Strips the number Live prepends, lower-cases, removes diacritics, collapses spaces. */
export function normalizeName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\d+(\s+|\s*-\s*)/, '');
}

export function serializeProfile(p: Profile): string {
  return JSON.stringify(p, null, 2);
}

const warn = (code: string, message: string): Warning => ({ code, message });

export function parseProfile(json: string): { profile: Profile; warnings: Warning[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { profile: emptyProfile(), warnings: [warn('profile-json', 'The profile file is not valid JSON – profile ignored.')] };
  }
  if (!raw || typeof raw !== 'object') {
    return { profile: emptyProfile(), warnings: [warn('profile-json', 'The profile file does not have the expected structure – profile ignored.')] };
  }
  const r = raw as { schema?: unknown; parts?: unknown; tracks?: unknown; settings?: unknown };
  const warnings: Warning[] = [];
  if (r.schema !== 1) warnings.push(warn('profile-schema', `Unknown profile version (${String(r.schema)}) – loaded what could be read.`));
  if (!Array.isArray(r.parts) || !Array.isArray(r.tracks)) {
    warnings.push(warn('profile-shape', 'The profile is missing its list of parts or tracks.'));
  }
  const rawParts: unknown[] = Array.isArray(r.parts) ? r.parts : [];
  const parts = rawParts.filter(isPartDef);
  if (parts.length < rawParts.length)
    warnings.push(warn('profile-part', `Skipped ${rawParts.length - parts.length} parts with an unknown instrument or a broken entry.`));
  const rawTracks: unknown[] = Array.isArray(r.tracks) ? r.tracks : [];
  const tracks = rawTracks.map(toTrackMapping).filter((t): t is TrackMapping => t !== null);
  if (tracks.length < rawTracks.length)
    warnings.push(warn('profile-track', `Skipped ${rawTracks.length - tracks.length} tracks with a broken entry.`));
  const bad: string[] = [];
  const settings = toSettings(isObj(r.settings) ? r.settings : {}, bad);
  if (bad.length) warnings.push(warn('profile-field', `Invalid profile values replaced with defaults: ${bad.join(', ')}.`));
  return { profile: { schema: 1, parts, tracks, settings }, warnings };
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const isInt = (x: unknown, lo = -Infinity, hi = Infinity): x is number => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
const oneOf = <T extends string>(x: unknown, vals: readonly T[]): x is T => vals.includes(x as T);

function isPartDef(x: unknown): x is PartDef {
  return (
    isObj(x) &&
    isStr(x.id) &&
    isStr(x.instrumentId) &&
    INSTRUMENTS.some((i) => i.id === x.instrumentId) &&
    isStr(x.name) &&
    isStr(x.abbr) &&
    (x.number === undefined || isInt(x.number, 1))
  );
}

/** Track mapping with a valid key; other fields fall back to the suggestion defaults. */
function toTrackMapping(x: unknown): TrackMapping | null {
  if (!isObj(x) || !isObj(x.key)) return null;
  const k = x.key;
  if (!isStr(k.liveId) || !isStr(k.name) || !Array.isArray(k.groupPath) || !k.groupPath.every(isStr)) return null;
  return {
    key: { liveId: k.liveId, name: k.name, groupPath: k.groupPath },
    status: oneOf(x.status, ['OK', 'SAMPLE', 'X'] as const) ? x.status : 'X',
    targets: Array.isArray(x.targets) ? x.targets.filter(isStr) : [],
    distribute: oneOf(x.distribute, ['split', 'double', 'octaves'] as const) ? x.distribute : 'split',
    articulation: isStr(x.articulation) ? x.articulation : null,
    octaveShift: isInt(x.octaveShift, -4, 4) ? x.octaveShift : 0,
    keyswitchBelow: isInt(x.keyswitchBelow, 0, 127) ? x.keyswitchBelow : null,
    voiceMode: oneOf(x.voiceMode, ['chord', 'voices', 'a2'] as const) ? x.voiceMode : 'chord',
    note: isStr(x.note) ? x.note : '',
    ...(isStr(x.reason) && x.reason ? { reason: x.reason } : {}),
  };
}

function isEdge(x: unknown): x is RangeEdge {
  return isObj(x) && ((x.kind === 'bar' && isInt(x.bar, 1)) || (x.kind === 'locator' && isStr(x.name)));
}

function toSettings(s: Obj, bad: string[]): Settings {
  const def = defaultSettings();
  const pick = <T>(name: string, ok: boolean, value: unknown, fallback: T): T => {
    if (value === undefined) return fallback;
    if (ok) return value as T;
    bad.push(name);
    return fallback;
  };
  const q = isObj(s.quantize) ? s.quantize : {};
  const md = isObj(q.minDur) ? q.minDur : null;
  const ko = s.keyOverride;
  const range = s.range;
  return {
    quantize: {
      binaryDiv: pick('quantize.binaryDiv', q.binaryDiv === 4 || q.binaryDiv === 8, q.binaryDiv, def.quantize.binaryDiv),
      triplets: pick('quantize.triplets', typeof q.triplets === 'boolean', q.triplets, def.quantize.triplets),
      swing: pick('quantize.swing', typeof q.swing === 'boolean', q.swing, def.quantize.swing),
      minDur: md && isInt(md.n, 1) && isInt(md.d, 1) ? Rational.of(md.n, md.d) : def.quantize.minDur,
    },
    keyOverride: pick(
      'keyOverride',
      ko === null || (isObj(ko) && isInt(ko.fifths, -7, 7) && oneOf(ko.mode, ['major', 'minor'] as const)),
      ko,
      def.keyOverride,
    ),
    rehearsal: pick('rehearsal', oneOf(s.rehearsal, ['letters', 'locatorNames'] as const), s.rehearsal, def.rehearsal),
    language: pick('language', oneOf(s.language, ['en', 'cs'] as const), s.language, def.language),
    range: pick('range', isObj(range) && isEdge(range.from) && (range.to === null || isEdge(range.to)), range, def.range),
    title: pick('title', isStr(s.title), s.title, def.title),
    composer: pick('composer', isStr(s.composer), s.composer, def.composer),
    arranger: pick('arranger', isStr(s.arranger), s.arranger, def.arranger),
    version: pick('version', isInt(s.version, 1), s.version, def.version),
    pianoSplit: pick('pianoSplit', isInt(s.pianoSplit, 0, 127), s.pianoSplit, def.pianoSplit),
  };
}
