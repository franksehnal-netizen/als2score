/** Notated score model: what the writer serializes. Shared by M2–M5. */
import type { Rational } from '../time/rational';

export type NoteType = 'whole' | 'half' | 'quarter' | 'eighth' | '16th' | '32nd' | '64th';
export type Step = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

export interface SpelledPitch {
  step: Step;
  alter: number;
  octave: number;
  midi: number;
  tieStart?: boolean;
  tieStop?: boolean;
  /** printed accidental, set by the accidental pass */
  accidental?: 'sharp' | 'flat' | 'natural' | 'double-sharp' | 'flat-flat';
  /** percussion display position (replaces pitch) */
  unpitched?: { step: Step; octave: number; notehead?: 'normal' | 'x' };
}

export interface Event {
  kind: 'note' | 'rest';
  pitches: SpelledPitch[];
  duration: Rational;
  type: NoteType;
  dots: 0 | 1;
  wholeMeasureRest?: boolean;
  tuplet?: { actual: 3; normal: 2; start?: boolean; stop?: boolean };
  beams?: ('begin' | 'continue' | 'end' | 'forward hook' | 'backward hook')[];
  /** tremolo strokes (single-note tremolo) */
  tremolo?: number;
  staff: 1 | 2;
  voice: number;
}

export interface Direction {
  /** offset within the measure, beats */
  at: Rational;
  staff: 1 | 2;
  kind: 'tempo' | 'words' | 'rehearsal' | 'technique';
  text?: string;
  bpm?: number;
}

export interface Measure {
  number: number;
  /** set when the meter is (re)stated at this measure */
  timeSig?: [number, number];
  /** set when the key is (re)stated at this measure */
  keyFifths?: number;
  length: Rational;
  voices: Event[][];
  directions: Direction[];
}

export type Clef = { sign: 'G' | 'F' | 'C' | 'percussion'; line: number; octaveChange?: number };
export type Transpose = { diatonic: number; chromatic: number; octaveChange?: number };

export interface PartScore {
  id: string;
  name: string;
  abbr: string;
  staves: 1 | 2;
  clefs: Clef[];
  transpose?: Transpose;
  percussion?: boolean;
  /** 1-line staff for single unpitched instruments */
  staffLines?: number;
  measures: Measure[];
}

export interface PartGroup {
  name: string;
  partIds: string[];
  symbol: 'bracket' | 'brace';
}

export interface Score {
  title: string;
  subtitle?: string;
  composer: string;
  arranger: string;
  parts: PartScore[];
  groups: PartGroup[];
}
