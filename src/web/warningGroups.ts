/** Warning list grouped by code: problems to fix first, plain information (what was left out on purpose) last. */
import type { Warning } from '../core/model';

const LABELS: Record<string, string> = {
  'track-failed': 'Stopa se nezpracovala',
  'part-failed': 'Part se nezapsal',
  invariant: 'Vnitřní chyba zápisu',
  'unknown-part': 'Stopa míří na neexistující part',
  'title-missing': 'Chybí titul',
  'out-of-range': 'Noty mimo rozsah nástroje',
  'perc-unmapped': 'Bicí bez místa v GM mapě',
  'voice-overflow': 'Třetí souběžná vrstva vynechána',
  'overlap-dropped': 'Souběh vrstev – nota vynechána',
  'split-overflow': 'Akord má víc tónů než cílů',
  'octaves-not-octave': 'Rozdělení v oktávách není oktáva',
  roll: 'Víření – zapsat ručně',
  'perc-dense': 'Hustý zápis bicích',
  'm1-overlap': 'Překryv v 1. taktu',
  'meter-offbar': 'Změna taktu mimo taktovou čáru',
  'range-offbar': 'Rozsah mimo taktovou čáru',
  'range-locator-missing': 'Lokátor rozsahu chybí',
  'range-held': 'Nota přesahuje začátek rozsahu',
  'rehearsal-collision': 'Kolize zkušebních značek',
  'rehearsal-offbeat': 'Lokátor mimo taktovou čáru',
  'key-auto': 'Tónina zvolena automaticky',
  'note-merged': 'Sloučené noty stejné výšky',
  keyswitch: 'Odstraněné keyswitche',
  'note-disabled': 'Vypnuté noty vynechány',
  'clip-disabled': 'Vypnuté klipy vynechány',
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
