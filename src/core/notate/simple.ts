/**
 * M1 skeleton notation: one part, one voice, fixed meter. Greedy aligned decomposition into
 * plain values with ties. Superseded by the M2 notation core (durations/tuplets/voices).
 */
import type { Warning } from '../model';
import type { QNote } from '../quantize/quantize';
import { Rational, R0 } from '../time/rational';
import { naiveSpell, noteTypeOf, PLAIN_VALUES } from './noteType';
import type { Event, Measure, Score, SpelledPitch } from './score';

export interface SimpleOptions {
  title: string;
  partName: string;
  timeSig: [number, number];
  measures?: number;
}

/** Split [pos, pos+len) into plain values aligned to their own size. */
export function alignedPieces(pos: Rational, len: Rational): Rational[] {
  const out: Rational[] = [];
  let p = pos;
  let rem = len;
  while (rem.gt(R0)) {
    const v = PLAIN_VALUES.find((v) => v.le(rem) && p.div(v).d === 1) ?? rem;
    out.push(v);
    p = p.add(v);
    rem = rem.sub(v);
  }
  return out;
}

export function buildSimpleScore(notes: QNote[], o: SimpleOptions): { score: Score; warnings: Warning[] } {
  const warnings: Warning[] = [];
  const mLen = Rational.of(o.timeSig[0] * 4, o.timeSig[1]);
  // chords: same start & end; anything overlapping a previous chord keeps only the highest line
  const chords: { start: Rational; end: Rational; pitches: number[] }[] = [];
  for (const n of [...notes].sort((a, b) => a.start.cmp(b.start) || b.pitch - a.pitch)) {
    const last = chords[chords.length - 1];
    if (last && last.start.eq(n.start) && last.end.eq(n.end)) {
      if (!last.pitches.includes(n.pitch)) last.pitches.push(n.pitch);
      continue;
    }
    if (last && n.start.lt(last.end)) {
      warnings.push({ code: 'm1-overlap', message: `Overlapping note dropped (pitch ${n.pitch})`, beat: n.start.toNumber() });
      continue;
    }
    chords.push({ start: n.start, end: n.end, pitches: [n.pitch] });
  }
  const lastEnd = chords.length ? chords[chords.length - 1].end : R0;
  const count = o.measures ?? Math.max(1, Math.ceil(lastEnd.div(mLen).toNumber()));

  const measures: Measure[] = [];
  for (let i = 0; i < count; i++) {
    const mStart = mLen.mul(Rational.of(i));
    const mEnd = mStart.add(mLen);
    const events: Event[] = [];
    let pos = mStart;
    const push = (kind: 'note' | 'rest', from: Rational, to: Rational, pitches: number[], tieIn: boolean, tieOut: boolean) => {
      const pieces = alignedPieces(from.sub(mStart), to.sub(from));
      pieces.forEach((d, k) => {
        const t = noteTypeOf(d)!;
        const ps: SpelledPitch[] = pitches.map((m) => ({
          ...naiveSpell(m),
          tieStop: kind === 'note' && (k > 0 || tieIn) ? true : undefined,
          tieStart: kind === 'note' && (k < pieces.length - 1 || tieOut) ? true : undefined,
        }));
        events.push({ kind, pitches: ps, duration: d, type: t.type, dots: t.dots, staff: 1, voice: 1 });
      });
    };
    for (const c of chords) {
      if (c.end.le(mStart) || c.start.ge(mEnd)) continue;
      const s = Rational.max(c.start, mStart);
      const e = Rational.min(c.end, mEnd);
      if (s.gt(pos)) push('rest', pos, s, [], false, false);
      push('note', s, e, c.pitches, c.start.lt(mStart), c.end.gt(mEnd));
      pos = e;
    }
    if (pos.eq(mStart)) {
      events.push({ kind: 'rest', pitches: [], duration: mLen, type: 'whole', dots: 0, wholeMeasureRest: true, staff: 1, voice: 1 });
    } else if (pos.lt(mEnd)) push('rest', pos, mEnd, [], false, false);
    measures.push({
      number: i + 1,
      timeSig: i === 0 ? o.timeSig : undefined,
      keyFifths: i === 0 ? 0 : undefined,
      length: mLen,
      voices: [events],
      directions: [],
    });
  }
  return {
    score: {
      title: o.title,
      composer: '',
      arranger: '',
      parts: [{ id: 'P1', name: o.partName, abbr: o.partName, staves: 1, clefs: [{ sign: 'G', line: 2 }], measures }],
      groups: [],
    },
    warnings,
  };
}
