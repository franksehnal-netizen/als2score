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
