/** Notes of one staff → measures: voices, metric decomposition, spelling, beams, accidentals. */
import type { Warning } from '../model';
import type { QNote } from '../quantize/quantize';
import type { Rational } from '../time/rational';
import { legatoFill } from '../voice/legato';
import { assignVoices, type VoiceMode } from '../voice/voices';
import { applyAccidentals } from './accidentals';
import { beamVoice } from './beams';
import { fillVoice, type VoiceNote } from './durations';
import type { Key } from './keyEstimate';
import { beatLength, type MeterMap } from './meter';
import type { Event, Measure } from './score';
import { spell, spellOne } from './spelling';

export interface StaffOptions {
  voiceMode: VoiceMode;
  staff?: 1 | 2;
  /** first voice number on this staff (1 for staff 1, 5 for staff 2 – MuseScore convention) */
  firstVoice?: number;
  /** notate the key signature into the first measure */
  writeKey?: boolean;
  /** fill gaps up to this many beats to the next onset of the same voice (after voice assignment) */
  fillGap?: Rational;
}

/** Group a voice's notes into chords (same start/end) with spellings from the melodic top line. */
export function toVoiceNotes(notes: QNote[], key: Key): VoiceNote[] {
  const chords: VoiceNote[] = [];
  for (const n of [...notes].sort((a, b) => a.start.cmp(b.start) || b.pitch - a.pitch)) {
    const c = chords.find((c) => c.start.eq(n.start) && c.end.eq(n.end));
    if (c) c.pitches.push(n.pitch);
    else chords.push({ start: n.start, end: n.end, pitches: [n.pitch], tremolo: n.tremolo });
  }
  const top = spell(
    chords.map((c) => c.pitches[0]),
    key,
  );
  chords.forEach((c, i) => (c.spellings = c.pitches.map((p, k) => (k === 0 ? top[i] : spellOne(p, key, null)))));
  return chords;
}

/** One staff's voices for every measure. */
export function notateStaff(
  notes: QNote[],
  meter: MeterMap,
  key: Key,
  o: StaffOptions,
): { voicesByMeasure: Event[][][]; warnings: Warning[]; divAt: Rational[] } {
  const assigned = assignVoices(notes, o.voiceMode);
  const { warnings, divAt } = assigned;
  // per-voice legato: a note reaches the next onset of its own voice (no overlap possible within a voice)
  const voices = o.fillGap ? assigned.voices.map((v) => legatoFill(v, o.fillGap!)) : assigned.voices;
  const vnotes = voices.map((v) => toVoiceNotes(v, key));
  const staff = o.staff ?? 1;
  const first = o.firstVoice ?? (staff === 2 ? 5 : 1);
  const voicesByMeasure = meter.measures().map((m) =>
    vnotes
      .map((vn, vi) => {
        const evs = fillVoice(vn, m, { staff, voice: first + vi });
        beamVoice(evs, beatLength(m.num, m.den));
        return evs;
      })
      // a secondary voice with nothing in this measure is not written (MuseScore convention)
      .filter((evs, vi) => vi === 0 || !evs[0]?.wholeMeasureRest),
  );
  return { voicesByMeasure, warnings, divAt };
}

/** Single-staff part. */
export function notatePart(
  notes: QNote[],
  meter: MeterMap,
  key: Key,
  o: StaffOptions,
): { measures: Measure[]; warnings: Warning[]; divAt: Rational[] } {
  const { voicesByMeasure, warnings, divAt } = notateStaff(notes, meter, key, o);
  let prevSig = '';
  const measures = meter.measures().map((m, i) => {
    const sig = `${m.num}/${m.den}`;
    const voices = voicesByMeasure[i];
    applyAccidentals(voices, key.fifths);
    const measure: Measure = {
      number: m.number,
      length: m.length,
      voices,
      directions: [],
      ...(sig !== prevSig ? { timeSig: [m.num, m.den] as [number, number] } : {}),
      ...(i === 0 && o.writeKey !== false ? { keyFifths: key.fifths } : {}),
    };
    prevSig = sig;
    return measure;
  });
  return { measures, warnings, divAt };
}
