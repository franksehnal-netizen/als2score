/** Voice assignment on one staff: at most two voices; a chord = notes with identical start and end. */
import type { Warning } from '../model';
import type { QNote } from '../quantize/quantize';
import type { Rational } from '../time/rational';

export type VoiceMode = 'chord' | 'voices' | 'a2';

interface Chord {
  start: Rational;
  end: Rational;
  notes: QNote[];
}

export function assignVoices(
  input: QNote[],
  mode: VoiceMode,
): { voices: QNote[][]; warnings: Warning[]; divAt: Rational[] } {
  const warnings: Warning[] = [];
  let notes = [...input].sort((a, b) => a.start.cmp(b.start) || b.pitch - a.pitch);
  // unisons (same pitch, start, end) from different tracks are one note
  notes = notes.filter(
    (n, i) => !notes.slice(0, i).some((m) => m.pitch === n.pitch && m.start.eq(n.start) && m.end.eq(n.end)),
  );
  // chords: same start and end, highest first; chords with the same start ordered by top pitch
  const chords: Chord[] = [];
  for (const n of notes) {
    const c = chords.find((c) => c.start.eq(n.start) && c.end.eq(n.end));
    if (c) c.notes.push(n);
    else chords.push({ start: n.start, end: n.end, notes: [n] });
  }
  const units: Chord[] = [];
  for (const c of chords) {
    if (mode === 'voices' && c.notes.length > 1) {
      units.push({ ...c, notes: [c.notes[0]] }, { ...c, notes: c.notes.slice(1) });
    } else units.push(c);
  }
  units.sort((a, b) => a.start.cmp(b.start) || b.notes[0].pitch - a.notes[0].pitch);

  const voices: QNote[][] = [[], []];
  const busyUntil: (Rational | null)[] = [null, null];
  for (const u of units) {
    const slot = busyUntil.findIndex((b) => b === null || b.le(u.start));
    if (slot < 0) {
      warnings.push({
        code: 'voice-overflow',
        message: `Third simultaneous layer dropped (${u.notes.map((n) => n.pitch).join(', ')})`,
        beat: u.start.toNumber(),
        track: u.notes[0].trackId,
      });
      continue;
    }
    voices[slot].push(...u.notes);
    busyUntil[slot] = u.end;
  }

  // divisi: first chord in voice 1 after a single-note stretch
  const divAt: Rational[] = [];
  let prevSingle = true;
  for (const c of chords.filter((c) => voices[0].includes(c.notes[0]))) {
    const isChord = voices[0].filter((n) => n.start.eq(c.start) && n.end.eq(c.end)).length > 1;
    if (isChord && prevSingle && mode === 'chord') divAt.push(c.start);
    prevSingle = !isChord;
  }
  return { voices: voices[1].length ? voices : [voices[0]], warnings, divAt };
}
