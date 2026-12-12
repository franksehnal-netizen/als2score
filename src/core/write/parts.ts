/** Part naming, part-list groups and the output file name. */
import { findInstrument, type Family } from '../instruments/instruments';
import type { PartDef } from '../map/profile';
import type { PartGroup } from '../notate/score';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

/** Display name and abbreviation: strings number with roman numerals (Violins I), others arabic (Horn in F 2). */
export function partNames(part: PartDef, language: 'en' | 'cs'): { name: string; abbr: string } {
  const inst = findInstrument(part.instrumentId);
  const custom = part.name !== inst.en || part.abbr !== inst.abbr;
  const name = language === 'cs' && !custom ? inst.cs : part.name;
  const abbr = language === 'cs' && !custom ? inst.csAbbr : part.abbr;
  if (part.number === undefined) return { name, abbr };
  const num = inst.family === 'strings' ? ROMAN[part.number] ?? String(part.number) : String(part.number);
  return { name: `${name} ${num}`, abbr: `${abbr} ${part.number}` };
}

const FAMILY_NAME: Record<Family, string> = {
  woodwinds: 'Woodwinds',
  brass: 'Brass',
  percussion: 'Percussion',
  keyboards: 'Keyboards',
  choir: 'Choir',
  strings: 'Strings',
};

/** Brackets over consecutive parts of one family; 2-staff keyboards get a brace of their own. */
export function buildPartGroups(parts: PartDef[]): PartGroup[] {
  const groups: PartGroup[] = [];
  let open: PartGroup | null = null;
  let openFamily: Family | null = null;
  for (const p of parts) {
    const inst = findInstrument(p.instrumentId);
    if (inst.staves === 2) {
      groups.push({ name: '', partIds: [p.id], symbol: 'brace' });
      open = null;
      openFamily = null;
      continue;
    }
    if (open && openFamily === inst.family) open.partIds.push(p.id);
    else {
      open = { name: FAMILY_NAME[inst.family], partIds: [p.id], symbol: 'bracket' };
      openFamily = inst.family;
      groups.push(open);
    }
  }
  return groups;
}

export function outputFileName(title: string, version: number): string {
  const camel = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('');
  return `ZlinCity_MUS_${camel}_FullScore_v${String(version).padStart(2, '0')}.musicxml`;
}
