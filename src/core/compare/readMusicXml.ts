/** Reads a partwise MusicXML into a flat per-measure note list for comparison (spec §9). Pitches are SOUNDING. */
import { Rational } from '../time/rational';
import { child, children, childText, parseXmlTree, type XNode } from '../xml/xmlTree';

export interface ReadNote {
  voice: number;
  staff: number;
  onset: Rational;
  duration: Rational;
  /** sounding MIDI pitch; null for rests. Unpitched percussion: display position, untransposed. */
  midi: number | null;
  step?: string;
  alter?: number;
  tie?: string;
}

export interface ReadMeasure {
  number: number;
  notes: ReadNote[];
  marks: string[];
}

export interface ReadScore {
  parts: { name: string; measures: ReadMeasure[] }[];
}

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midiOf = (step: string, alter: number, octave: number) => (octave + 1) * 12 + (STEP[step] ?? 0) + alter;
const int = (s: string | undefined, d: number) => {
  const v = s === undefined ? NaN : parseInt(s, 10);
  return Number.isFinite(v) ? v : d;
};

function marksOf(dir: XNode): string[] {
  const out: string[] = [];
  for (const dt of children(dir, 'direction-type'))
    for (const c of dt.children) {
      if (c.name === 'words' && c.text) out.push(`words:${c.text}`);
      else if (c.name === 'rehearsal' && c.text) out.push(`rehearsal:${c.text}`);
      else if (c.name === 'metronome') out.push(`tempo:${childText(c, 'per-minute') ?? ''}`);
    }
  return out;
}

export function readMusicXml(text: string): ReadScore {
  const root = parseXmlTree(text);
  if (root.name !== 'score-partwise') throw new Error(`Očekáváno <score-partwise>, nalezeno <${root.name}>`);
  const names = new Map<string, string>();
  const partList = child(root, 'part-list');
  for (const sp of partList ? children(partList, 'score-part') : []) names.set(sp.attrs.id, childText(sp, 'part-name') ?? sp.attrs.id);

  const parts = children(root, 'part').map((part) => {
    let divisions = 1;
    let shift = 0;
    const measures = children(part, 'measure').map((m, mi): ReadMeasure => {
      let cursor = Rational.of(0);
      let lastOnset = cursor;
      const notes: ReadNote[] = [];
      const marks: string[] = [];
      for (const el of m.children) {
        if (el.name === 'attributes') {
          divisions = int(childText(el, 'divisions'), divisions);
          const tr = child(el, 'transpose');
          if (tr) shift = int(childText(tr, 'chromatic'), 0) + 12 * int(childText(tr, 'octave-change'), 0);
        } else if (el.name === 'backup' || el.name === 'forward') {
          const d = Rational.of(int(childText(el, 'duration'), 0), divisions);
          cursor = el.name === 'backup' ? cursor.sub(d) : cursor.add(d);
        } else if (el.name === 'direction') marks.push(...marksOf(el));
        else if (el.name === 'note') {
          if (child(el, 'grace') || child(el, 'cue')) continue;
          const duration = Rational.of(int(childText(el, 'duration'), 0), divisions);
          const isChord = !!child(el, 'chord');
          const onset = isChord ? lastOnset : cursor;
          const pitch = child(el, 'pitch');
          const unpitched = child(el, 'unpitched');
          const note: ReadNote = { voice: int(childText(el, 'voice'), 1), staff: int(childText(el, 'staff'), 1), onset, duration, midi: null };
          if (pitch) {
            note.step = childText(pitch, 'step');
            note.alter = Number(childText(pitch, 'alter') ?? 0);
            note.midi = midiOf(note.step ?? 'C', note.alter, int(childText(pitch, 'octave'), 4)) + shift;
          } else if (unpitched) {
            note.step = childText(unpitched, 'display-step');
            note.midi = midiOf(note.step ?? 'C', 0, int(childText(unpitched, 'display-octave'), 4));
          }
          const ties = children(el, 'tie').map((t) => t.attrs.type).filter(Boolean).sort();
          if (ties.length) note.tie = ties.join(',');
          notes.push(note);
          if (!isChord) {
            lastOnset = cursor;
            cursor = cursor.add(duration);
          }
        }
      }
      return { number: int(m.attrs.number, mi + 1), notes, marks };
    });
    return { name: names.get(part.attrs.id) ?? part.attrs.id, measures };
  });
  return { parts };
}
