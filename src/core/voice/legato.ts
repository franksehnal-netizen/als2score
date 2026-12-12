/** Legato patches overlap notes on purpose; a small overlap is cut at the next onset. */
import type { QNote } from '../quantize/quantize';
import type { Rational } from '../time/rational';

export function legatoTrim(notes: QNote[], maxOverlap: Rational): QNote[] {
  const sorted = [...notes].sort((a, b) => a.start.cmp(b.start) || b.pitch - a.pitch);
  return sorted.map((n, i) => {
    const next = sorted.slice(i + 1).find((m) => m.start.gt(n.start));
    if (!next || next.pitch === n.pitch || !n.end.gt(next.start)) return n;
    return n.end.sub(next.start).lt(maxOverlap) ? { ...n, end: next.start } : n;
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
