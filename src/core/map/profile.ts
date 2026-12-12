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
  note: string;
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
    return { profile: emptyProfile(), warnings: [warn('profile-json', 'Soubor profilu není platný JSON – profil ignorován.')] };
  }
  if (!raw || typeof raw !== 'object') {
    return { profile: emptyProfile(), warnings: [warn('profile-json', 'Soubor profilu nemá očekávanou strukturu – profil ignorován.')] };
  }
  const r = raw as Partial<Profile> & { schema?: unknown };
  const warnings: Warning[] = [];
  if (r.schema !== 1) warnings.push(warn('profile-schema', `Neznámá verze profilu (${String(r.schema)}) – načteno, co šlo.`));
  const parts = Array.isArray(r.parts) ? r.parts : [];
  const tracks = Array.isArray(r.tracks) ? r.tracks : [];
  if (!Array.isArray(r.parts) || !Array.isArray(r.tracks)) {
    warnings.push(warn('profile-shape', 'Profilu chybí seznam partů nebo stop.'));
  }
  const def = defaultSettings();
  const s = (r.settings ?? {}) as Partial<Settings>;
  const q = (s.quantize ?? {}) as Partial<QuantizeSettings> & { minDur?: { n: number; d: number } };
  const settings: Settings = {
    ...def,
    ...s,
    quantize: {
      ...def.quantize,
      ...q,
      minDur: q.minDur && Number.isInteger(q.minDur.n) && Number.isInteger(q.minDur.d) && q.minDur.d !== 0
        ? Rational.of(q.minDur.n, q.minDur.d)
        : def.quantize.minDur,
    },
  };
  return { profile: { schema: 1, parts, tracks, settings }, warnings };
}
