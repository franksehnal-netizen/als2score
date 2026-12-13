/** Legato patches overlap notes on purpose; a small overlap is cut at the next onset. */
import { beatLength, type MeterMap } from '../notate/meter';
import type { QNote } from '../quantize/quantize';
import { Rational } from '../time/rational';

export function legatoTrim(notes: QNote[], maxOverlap: Rational): QNote[] {
  const sorted = [...notes].sort((a, b) => a.start.cmp(b.start) || b.pitch - a.pitch);
  return sorted.map((n, i) => {
    const next = sorted.slice(i + 1).find((m) => m.start.gt(n.start));
    if (!next || next.pitch === n.pitch || !n.end.gt(next.start)) return n;
    return n.end.sub(next.start).lt(maxOverlap) ? { ...n, end: next.start } : n;
  });
}

/**
 * A note ending inside a beat, with nothing starting in the rest of that beat (same staff), is held to
 * the beat end when the gap is at most `maxGap` (eighth + eighth rest → quarter; 4.75 → barline).
 * Baseline: Míša fills 115 vs keeps 20 for gaps ≤ 1/2 beat, but keeps 36 vs 14 for 3/4-beat gaps.
 */
export function beatEndFill(notes: QNote[], meter: MeterMap, maxGap: Rational): QNote[] {
  const spans = meter.measures();
  const onsets = notes.map((n) => n.start);
  return notes.map((n) => {
    const m = spans.find((s) => n.end.gt(s.start) && n.end.lt(s.start.add(s.length)));
    if (!m) return n; // ends on a barline or outside the range
    const beat = beatLength(m.num, m.den);
    const rel = n.end.sub(m.start).div(beat);
    if (rel.d === 1) return n; // already on a beat
    const beatEnd = m.start.add(beat.mul(Rational.of(rel.floor() + 1)));
    if (beatEnd.sub(n.end).gt(maxGap)) return n;
    if (onsets.some((o) => !o.lt(n.end) && o.lt(beatEnd))) return n;
    return { ...n, end: beatEnd };
  });
}

/**
 * Played-short notes are written legato: a gap of at most `maxGap` before the next onset (any pitch,
 * same staff) is filled. Baseline: Míša fills ≤1/16 gaps everywhere and pedal gaps (≤2 beats) in piano.
 */
export function legatoFill(notes: QNote[], maxGap: Rational): QNote[] {
  const onsets = [...new Map(notes.map((n) => [n.start.toString(), n.start])).values()].sort((a, b) => a.cmp(b));
  return notes.map((n) => {
    // only the very next onset counts: a note held over another voice's onset is a voicing question (notateStaff)
    const next = onsets.find((o) => o.gt(n.start));
    if (!next || !next.gt(n.end) || next.sub(n.end).gt(maxGap)) return n;
    return { ...n, end: next };
  });
}
