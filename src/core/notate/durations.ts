/** One voice in one measure → notes/rests with written values and ties (metric decomposition). */
import { Rational, R0 } from '../time/rational';
import type { MeasureSpan } from './meter';
import { beatLength } from './meter';
import { noteTypeOf } from './noteType';
import type { Event, SpelledPitch } from './score';
import { naiveSpell } from './noteType';
import { alignedPieces } from './simple';

export interface VoiceNote {
  start: Rational;
  end: Rational;
  pitches: number[];
  tremolo?: boolean;
}

export interface FillOptions {
  staff?: 1 | 2;
  voice?: number;
  /** pitch → spelled pitch (defaults to naive sharps) */
  spell?: (midi: number) => Omit<SpelledPitch, 'tieStart' | 'tieStop'>;
}

/** Split [s, e) (measure-relative) into written pieces following the meter. */
export function metricPieces(s: Rational, e: Rational, m: MeasureSpan): Rational[] {
  const beat = beatLength(m.num, m.den);
  const half = m.num === 4 && m.den === 4 ? Rational.of(2) : null;
  const out: Rational[] = [];
  let pos = s;
  while (pos.lt(e)) {
    const onBeat = pos.div(beat).d === 1;
    if (onBeat) {
      // longest run of whole beats with a representable value
      let best: Rational | null = null;
      for (let c = pos.add(beat); c.le(e); c = c.add(beat)) {
        const d = c.sub(pos);
        const crossesHalf = half && !pos.eq(R0) && pos.lt(half) && c.gt(half);
        if (noteTypeOf(d) && !crossesHalf) best = d;
      }
      if (best) {
        out.push(best);
        pos = pos.add(best);
        continue;
      }
    }
    // within one beat
    const nextBeat = Rational.of(pos.div(beat).floor() + 1).mul(beat);
    const to = Rational.min(e, nextBeat);
    const d = to.sub(pos);
    if (noteTypeOf(d)) out.push(d);
    else out.push(...alignedPieces(pos, d));
    pos = to;
  }
  return out;
}

export function fillVoice(notes: VoiceNote[], m: MeasureSpan, o: FillOptions = {}): Event[] {
  const staff = o.staff ?? 1;
  const voice = o.voice ?? 1;
  const spell = o.spell ?? naiveSpell;
  const mEnd = m.start.add(m.length);
  const events: Event[] = [];
  const emit = (kind: 'note' | 'rest', s: Rational, e: Rational, n?: VoiceNote) => {
    const pieces = metricPieces(s, e, m);
    let pos = s;
    pieces.forEach((d, k) => {
      const t = noteTypeOf(d);
      const tieIn = !!n && (k > 0 || n.start.lt(m.start.add(s)));
      const tieOut = !!n && (k < pieces.length - 1 || n.end.gt(m.start.add(e)));
      const pitches: SpelledPitch[] = (n?.pitches ?? []).map((p) => ({
        ...spell(p),
        tieStop: tieIn || undefined,
        tieStart: tieOut || undefined,
      }));
      events.push({
        kind,
        pitches,
        duration: d,
        type: t?.type ?? 'quarter',
        dots: t?.dots ?? 0,
        staff,
        voice,
        ...(n?.tremolo ? { tremolo: 3 } : {}),
      });
      pos = pos.add(d);
    });
  };
  let pos = R0;
  for (const n of [...notes].sort((a, b) => a.start.cmp(b.start))) {
    if (n.end.le(m.start) || n.start.ge(mEnd)) continue;
    const s = Rational.max(n.start, m.start).sub(m.start);
    const e = Rational.min(n.end, mEnd).sub(m.start);
    if (s.lt(pos)) continue; // overlapping input: caller guarantees a monophonic voice
    if (s.gt(pos)) emit('rest', pos, s);
    emit('note', s, e, n);
    pos = e;
  }
  if (pos.eq(R0) && !events.length)
    return [{ kind: 'rest', pitches: [], duration: m.length, type: 'whole', dots: 0, wholeMeasureRest: true, staff, voice }];
  if (pos.lt(m.length)) emit('rest', pos, m.length);
  return events;
}
