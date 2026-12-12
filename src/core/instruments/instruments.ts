import type { Clef, Transpose } from '../notate/score';
import type { VoiceMode } from '../voice/voices';

export type Family = 'woodwinds' | 'brass' | 'percussion' | 'keyboards' | 'choir' | 'strings';

export interface Instrument {
  id: string;
  en: string;
  abbr: string;
  cs: string;
  csAbbr: string;
  family: Family;
  order: number;
  clefs: Clef[];
  staves: 1 | 2;
  /** Sounding MIDI range [low, high]. */
  range: [number, number];
  transpose?: Transpose;
  percussion?: boolean;
  defaultVoiceMode: VoiceMode;
  /** Pedal-style legato: gaps up to this many beats before the next onset are filled (default 1/4). */
  sustainGap?: number;
  /** Lower-case EN + CZ tokens for auto-suggestion from track names. */
  aliases: string[];
}

const G: Clef = { sign: 'G', line: 2 };
const F: Clef = { sign: 'F', line: 4 };
const ALTO: Clef = { sign: 'C', line: 3 };
const PERC: Clef = { sign: 'percussion', line: 2 };
const GM_PERC: [number, number] = [35, 81];

type Row = Omit<Instrument, 'order' | 'staves'> & { staves?: 1 | 2 };

// Listed in score order: woodwinds → brass → timpani → percussion → harp/keyboards → choir → strings.
const ROWS: Row[] = [
  { id: 'piccolo', en: 'Piccolo', abbr: 'Picc.', cs: 'Pikola', csAbbr: 'Pic.', family: 'woodwinds', clefs: [G], range: [74, 108], transpose: { diatonic: 0, chromatic: 0, octaveChange: 1 }, defaultVoiceMode: 'voices', aliases: ['piccolo', 'picc', 'pikola'] },
  { id: 'flute', en: 'Flute', abbr: 'Fl.', cs: 'Flétna', csAbbr: 'Fl.', family: 'woodwinds', clefs: [G], range: [60, 98], defaultVoiceMode: 'voices', aliases: ['flute', 'flutes', 'fl', 'fletna', 'flétna', 'flétny'] },
  { id: 'oboe', en: 'Oboe', abbr: 'Ob.', cs: 'Hoboj', csAbbr: 'Hob.', family: 'woodwinds', clefs: [G], range: [58, 91], defaultVoiceMode: 'voices', aliases: ['oboe', 'oboes', 'ob', 'hoboj', 'hoboje'] },
  { id: 'clarinet', en: 'Clarinet in B♭', abbr: 'Cl. in B♭', cs: 'Klarinet in B', csAbbr: 'Klar.', family: 'woodwinds', clefs: [G], range: [50, 94], transpose: { diatonic: -1, chromatic: -2 }, defaultVoiceMode: 'voices', aliases: ['clarinet', 'clarinets', 'cl', 'klarinet', 'klarinety'] },
  { id: 'bassoon', en: 'Bassoon', abbr: 'Bsn.', cs: 'Fagot', csAbbr: 'Fag.', family: 'woodwinds', clefs: [F], range: [34, 75], defaultVoiceMode: 'voices', aliases: ['bassoon', 'bassoons', 'bsn', 'fagot', 'fagoty'] },
  { id: 'horn', en: 'Horn in F', abbr: 'Hn. in F', cs: 'Lesní roh in F', csAbbr: 'Lr.', family: 'brass', clefs: [G], range: [34, 77], transpose: { diatonic: -4, chromatic: -7 }, defaultVoiceMode: 'voices', aliases: ['horn', 'horns', 'hn', 'french horn', 'french horns', 'roh', 'rohy', 'lesní roh', 'lesni roh'] },
  { id: 'trumpet', en: 'Trumpet in B♭', abbr: 'Tpt.', cs: 'Trubka in B', csAbbr: 'Tr.', family: 'brass', clefs: [G], range: [52, 82], transpose: { diatonic: -1, chromatic: -2 }, defaultVoiceMode: 'voices', aliases: ['trumpet', 'trumpets', 'tpt', 'trubka', 'trubky'] },
  { id: 'trombone', en: 'Trombone', abbr: 'Tbn.', cs: 'Pozoun', csAbbr: 'Poz.', family: 'brass', clefs: [F], range: [40, 72], defaultVoiceMode: 'voices', aliases: ['trombone', 'trombones', 'tbn', 'pozoun', 'pozouny'] },
  { id: 'bassTrombone', en: 'Bass Trombone', abbr: 'B. Tbn.', cs: 'Basový pozoun', csAbbr: 'B. poz.', family: 'brass', clefs: [F], range: [34, 67], defaultVoiceMode: 'voices', aliases: ['bass trombone', 'basový pozoun', 'basovy pozoun', 'low brass'] },
  { id: 'tuba', en: 'Tuba', abbr: 'Tba.', cs: 'Tuba', csAbbr: 'Tb.', family: 'brass', clefs: [F], range: [28, 58], defaultVoiceMode: 'voices', aliases: ['tuba', 'tubas', 'tuby'] },
  { id: 'timpani', en: 'Timpani', abbr: 'Timp.', cs: 'Tympány', csAbbr: 'Tymp.', family: 'percussion', clefs: [F], range: [38, 57], defaultVoiceMode: 'chord', aliases: ['timpani', 'timp', 'tympány', 'tympany'] },
  { id: 'snare', en: 'Snare Drum', abbr: 'S.D.', cs: 'Malý buben', csAbbr: 'M. b.', family: 'percussion', clefs: [PERC], range: GM_PERC, percussion: true, defaultVoiceMode: 'chord', aliases: ['snare', 'snare drum', 'malý buben', 'maly buben', 'virbl'] },
  { id: 'toms', en: 'Toms', abbr: 'Tom.', cs: 'Tom-tomy', csAbbr: 'Tom.', family: 'percussion', clefs: [PERC], range: GM_PERC, percussion: true, defaultVoiceMode: 'chord', aliases: ['toms', 'tom', 'tom-tom', 'tomy'] },
  { id: 'taiko', en: 'Taiko', abbr: 'Tk.', cs: 'Taiko', csAbbr: 'Tk.', family: 'percussion', clefs: [PERC], range: GM_PERC, percussion: true, defaultVoiceMode: 'chord', aliases: ['taiko', 'hi taiko'] },
  { id: 'tamtam', en: 'Tam-tam', abbr: 'T.-t.', cs: 'Tam-tam', csAbbr: 'T.-t.', family: 'percussion', clefs: [PERC], range: GM_PERC, percussion: true, defaultVoiceMode: 'chord', aliases: ['tamtam', 'tam-tam', 'gong'] },
  { id: 'percussion', en: 'Percussion', abbr: 'Perc.', cs: 'Bicí', csAbbr: 'Bic.', family: 'percussion', clefs: [PERC], range: GM_PERC, percussion: true, defaultVoiceMode: 'chord', aliases: ['percussion', 'perc', 'drums', 'bicí', 'bici'] },
  { id: 'harp', en: 'Harp', abbr: 'Hp.', cs: 'Harfa', csAbbr: 'Hf.', family: 'keyboards', clefs: [G, F], staves: 2, range: [24, 103], defaultVoiceMode: 'chord', aliases: ['harp', 'harfa'] },
  { id: 'piano', en: 'Piano', abbr: 'Pno.', cs: 'Klavír', csAbbr: 'Kl.', family: 'keyboards', clefs: [G, F], staves: 2, range: [21, 108], defaultVoiceMode: 'chord', sustainGap: 2, aliases: ['piano', 'pno', 'klavír', 'klavir'] },
  { id: 'celesta', en: 'Celesta', abbr: 'Cel.', cs: 'Celesta', csAbbr: 'Cel.', family: 'keyboards', clefs: [G, F], staves: 2, range: [60, 108], transpose: { diatonic: 0, chromatic: 0, octaveChange: 1 }, defaultVoiceMode: 'chord', aliases: ['celesta', 'celeste'] },
  { id: 'marimba', en: 'Marimba', abbr: 'Mar.', cs: 'Marimba', csAbbr: 'Mar.', family: 'keyboards', clefs: [G], range: [45, 96], defaultVoiceMode: 'chord', aliases: ['marimba'] },
  { id: 'xylophone', en: 'Xylophone', abbr: 'Xyl.', cs: 'Xylofon', csAbbr: 'Xyl.', family: 'keyboards', clefs: [G], range: [65, 108], transpose: { diatonic: 0, chromatic: 0, octaveChange: 1 }, defaultVoiceMode: 'chord', aliases: ['xylophone', 'xylo', 'xylofon'] },
  { id: 'glockenspiel', en: 'Glockenspiel', abbr: 'Glock.', cs: 'Zvonkohra', csAbbr: 'Zvon.', family: 'keyboards', clefs: [G], range: [79, 108], transpose: { diatonic: 0, chromatic: 0, octaveChange: 2 }, defaultVoiceMode: 'chord', aliases: ['glockenspiel', 'glock', 'zvonkohra'] },
  { id: 'choir', en: 'Choir', abbr: 'Ch.', cs: 'Sbor', csAbbr: 'Sb.', family: 'choir', clefs: [G], range: [40, 81], defaultVoiceMode: 'chord', aliases: ['choir', 'voices', 'sbor'] },
  { id: 'violins', en: 'Violins', abbr: 'Vlns.', cs: 'Housle', csAbbr: 'Hsl.', family: 'strings', clefs: [G], range: [55, 103], defaultVoiceMode: 'chord', aliases: ['violins', 'violin', 'vln', 'vlns', 'housle'] },
  { id: 'violas', en: 'Violas', abbr: 'Vlas.', cs: 'Violy', csAbbr: 'Vla.', family: 'strings', clefs: [ALTO], range: [48, 91], defaultVoiceMode: 'chord', aliases: ['violas', 'viola', 'vla', 'violy'] },
  { id: 'cellos', en: 'Violoncellos', abbr: 'Vcs.', cs: 'Violoncella', csAbbr: 'Vc.', family: 'strings', clefs: [F], range: [36, 79], defaultVoiceMode: 'chord', aliases: ['cellos', 'cello', 'celli', 'violoncellos', 'vc', 'vcs', 'violoncella', 'violoncello', 'cella'] },
  { id: 'basses', en: 'Contrabasses', abbr: 'Cbs.', cs: 'Kontrabasy', csAbbr: 'Kb.', family: 'strings', clefs: [F], range: [28, 67], transpose: { diatonic: 0, chromatic: 0, octaveChange: -1 }, defaultVoiceMode: 'chord', aliases: ['basses', 'bass', 'contrabasses', 'contrabass', 'double bass', 'cb', 'cbs', 'kontrabasy', 'kontrabas'] },
];

export const INSTRUMENTS: Instrument[] = ROWS.map((r, i) => ({ ...r, staves: r.staves ?? 1, order: (i + 1) * 10 }));

const BY_ID = new Map(INSTRUMENTS.map((i) => [i.id, i]));

export function findInstrument(id: string): Instrument {
  const inst = BY_ID.get(id);
  if (!inst) throw new Error(`Unknown instrument: ${id}`);
  return inst;
}
