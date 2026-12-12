/** Keyboard (piano, harp, celesta) split onto two staves. */
import type { QNote } from '../quantize/quantize';

const BAND = 2;
const MAX_SPAN = 14;

export function splitHands(notes: QNote[], split = 60): { rh: QNote[]; lh: QNote[] } {
  const rh: QNote[] = [];
  const lh: QNote[] = [];
  const sorted = [...notes].sort((a, b) => a.start.cmp(b.start) || b.pitch - a.pitch);
  let prev: { pitch: number; right: boolean }[] = [];

  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j < sorted.length && sorted[j].start.eq(sorted[i].start)) j++;
    const group = sorted.slice(i, j);
    i = j;

    const side = new Map<QNote, boolean>();
    for (const n of group) {
      if (n.pitch >= split + BAND + 1) side.set(n, true);
      else if (n.pitch <= split - BAND - 1) side.set(n, false);
    }
    for (const n of group) {
      if (side.has(n)) continue;
      // hysteresis: hand of the nearest-pitch note at the previous onset, else of a clear note in this chord
      const ref = prev.length ? prev : group.filter((m) => side.has(m)).map((m) => ({ pitch: m.pitch, right: side.get(m)! }));
      const near = ref.reduce<{ pitch: number; right: boolean } | null>(
        (best, r) => (!best || Math.abs(r.pitch - n.pitch) < Math.abs(best.pitch - n.pitch) ? r : best),
        null,
      );
      side.set(n, near ? near.right : n.pitch >= split);
    }
    // a hand cannot stretch more than MAX_SPAN: RH gives its low tones to LH, LH its high tones to RH
    const right = group.filter((n) => side.get(n));
    while (right.length > 1 && right[0].pitch - right[right.length - 1].pitch > MAX_SPAN) side.set(right.pop()!, false);
    const left = group.filter((n) => !side.get(n));
    while (left.length > 1 && left[0].pitch - left[left.length - 1].pitch > MAX_SPAN) side.set(left.shift()!, true);

    for (const n of group) (side.get(n) ? rh : lh).push(n);
    prev = group.map((n) => ({ pitch: n.pitch, right: side.get(n)! }));
  }
  return { rh, lh };
}
