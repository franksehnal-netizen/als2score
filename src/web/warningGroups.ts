/** Warning list grouped by code: problems to fix first, plain information (what was left out on purpose) last. */
import type { Warning } from '../core/model';

const LABELS: Record<string, string> = {
  'track-failed': 'Track not processed',
  'part-failed': 'Part not written',
  invariant: 'Internal notation error',
  'unknown-part': 'Track points to a missing part',
  'title-missing': 'Title missing',
  'out-of-range': 'Notes out of instrument range',
  'perc-unmapped': 'Percussion not in the GM map',
  'voice-overflow': 'Third simultaneous layer dropped',
  'overlap-dropped': 'Overlapping layers – note dropped',
  'split-overflow': 'Chord has more notes than targets',
  'octaves-not-octave': 'Octave split is not an octave',
  roll: 'Roll – write by hand',
  'perc-dense': 'Dense percussion',
  'm1-overlap': 'Overlap in bar 1',
  'meter-offbar': 'Time signature off the barline',
  'range-offbar': 'Range off the barline',
  'range-locator-missing': 'Range locator missing',
  'range-held': 'Note held across the range start',
  'rehearsal-collision': 'Rehearsal mark collision',
  'rehearsal-offbeat': 'Locator off the barline',
  'key-auto': 'Key chosen automatically',
  'note-merged': 'Merged notes of the same pitch',
  keyswitch: 'Removed keyswitches',
  'note-disabled': 'Deactivated notes skipped',
  'clip-disabled': 'Deactivated clips skipped',
};

/** Order of the groups; unknown codes sit after the listed problems, before the info block. */
const PROBLEMS = Object.keys(LABELS).slice(0, Object.keys(LABELS).indexOf('key-auto'));
const INFO = ['key-auto', 'note-merged', 'keyswitch', 'note-disabled', 'clip-disabled'];

export interface WarningGroup {
  code: string;
  label: string;
  info: boolean;
  items: Warning[];
}

export function groupWarnings(warnings: Warning[]): WarningGroup[] {
  const byCode = new Map<string, Warning[]>();
  for (const w of warnings) byCode.set(w.code, [...(byCode.get(w.code) ?? []), w]);
  const rank = (c: string) => (INFO.includes(c) ? 1000 + INFO.indexOf(c) : PROBLEMS.includes(c) ? PROBLEMS.indexOf(c) : 500);
  return [...byCode.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([code, items]) => ({
      code,
      label: LABELS[code] ?? code,
      info: INFO.includes(code),
      items: [...items].sort((a, b) => (a.measure ?? 0) - (b.measure ?? 0)),
    }));
}
