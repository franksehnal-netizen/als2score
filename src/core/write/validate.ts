/** Structural invariants of a notated score. Violations become warnings, never exceptions. */
import type { Warning } from '../model';
import { beatLength } from '../notate/meter';
import type { Event, Score } from '../notate/score';
import { Rational } from '../time/rational';

export function validateScore(score: Score): Warning[] {
  const w: Warning[] = [];
  const bad = (part: string, measure: number, message: string) =>
    w.push({ code: 'invariant', message: `Notation error: ${message}`, part, measure });
  for (const p of score.parts) {
    let ts: [number, number] = [4, 4];
    /** per voice number: pitches awaiting a tie stop */
    const pendingTies = new Map<number, Set<number>>();
    for (const m of p.measures) {
      if (m.timeSig) ts = m.timeSig;
      const beat = beatLength(ts[0], ts[1]);
      m.voices.forEach((voice, vi) => {
        const sum = voice.reduce((a, e) => a.add(e.duration), Rational.of(0));
        if (!sum.eq(m.length)) bad(p.name, m.number, `voice ${vi + 1} has length ${sum} instead of ${m.length}`);
        // triplet groups stay within one beat
        let pos = Rational.of(0);
        let gStart: Rational | null = null;
        for (const e of voice) {
          if (e.tuplet?.start) gStart = pos;
          pos = pos.add(e.duration);
          if (e.tuplet?.stop && gStart) {
            const b = gStart.div(beat).floor();
            if (pos.gt(Rational.of(b + 1).mul(beat))) bad(p.name, m.number, 'triplet crosses the beat');
            gStart = null;
          }
        }
        // ties pair with the next note event of the same voice number (voice slots shift when a secondary voice is omitted)
        const vno = voice[0]?.voice ?? vi;
        let pending = pendingTies.get(vno) ?? new Set<number>();
        for (const e of voice) pending = checkTies(e, pending, () => bad(p.name, m.number, 'unmatched tie'));
        pendingTies.set(vno, pending);
      });
    }
    for (const [, s] of pendingTies) if (s.size) bad(p.name, p.measures.length, 'tie at the end of the part');
  }
  return w;
}

function checkTies(e: Event, pending: Set<number>, fail: () => void): Set<number> {
  if (e.kind === 'rest') {
    if (pending.size) fail();
    return new Set();
  }
  for (const midi of pending) if (!e.pitches.some((p) => p.midi === midi && p.tieStop)) fail();
  return new Set(e.pitches.filter((p) => p.tieStart).map((p) => p.midi));
}
