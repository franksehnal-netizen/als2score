/** One voice in one measure → notes/rests with written values, ties and beat-bounded triplets. */
import { Rational, R0 } from '../time/rational';
import type { MeasureSpan } from './meter';
import { beatLength } from './meter';
import { naiveSpell, noteTypeOf } from './noteType';
import type { Event, SpelledPitch } from './score';
import { alignedPieces } from './simple';
import { TRIPLET_SCALE, tripletBeats } from './tuplets';

export interface VoiceNote {
  start: Rational;
  end: Rational;
  pitches: number[];
  tremolo?: boolean;
  /** precomputed spelling, aligned with pitches (overrides FillOptions.spell) */
  spellings?: Omit<SpelledPitch, 'tieStart' | 'tieStop'>[];
}

export interface FillOptions {
  staff?: 1 | 2;
  voice?: number;
  /** pitch → spelled pitch (defaults to naive sharps) */
  spell?: (midi: number) => Omit<SpelledPitch, 'tieStart' | 'tieStop'>;
}

export interface Piece {
  /** sounding duration */
  d: Rational;
  /** written as a triplet member (written value = d × 3/2) */
  tuplet: boolean;
}

/**
 * Split [s, e) (measure-relative) into written pieces following the meter.
 * `note`: a sounding note (not a rest) may use the standard 4/4 syncopations Míša writes whole:
 * a (dotted) half on beat 2 across the half-bar, and a quarter on an offbeat eighth.
 */
export function metricPieces(s: Rational, e: Rational, m: MeasureSpan, triplets: Set<number> = new Set(), note = false): Piece[] {
  const beat = beatLength(m.num, m.den);
  const four = m.num === 4 && m.den === 4;
  const half = four ? Rational.of(2) : null;
  const out: Piece[] = [];
  let pos = s;
  while (pos.lt(e)) {
    const beatIdx = pos.div(beat).floor();
    const nextBeat = Rational.of(beatIdx + 1).mul(beat);
    const offbeat8 = pos.sub(Rational.of(beatIdx).mul(beat)).eq(beat.div(Rational.of(2)));
    if (note && four && offbeat8 && pos.eq(s) && e.sub(pos).eq(beat) && !triplets.has(beatIdx) && !triplets.has(beatIdx + 1)) {
      out.push({ d: beat, tuplet: false });
      pos = e;
      continue;
    }
    if (triplets.has(beatIdx)) {
      const to = Rational.min(e, nextBeat);
      const written = to.sub(pos).mul(TRIPLET_SCALE);
      const relPos = pos.sub(Rational.of(beatIdx).mul(beat)).mul(TRIPLET_SCALE);
      const parts = noteTypeOf(written) ? [written] : alignedPieces(relPos, written);
      for (const w of parts) out.push({ d: w.div(TRIPLET_SCALE), tuplet: true });
      pos = to;
      continue;
    }
    if (pos.div(beat).d === 1) {
      // longest run of whole binary beats with a representable value
      let best: Rational | null = null;
      for (let c = pos.add(beat); c.le(e); c = c.add(beat)) {
        if (triplets.has(c.sub(beat).div(beat).floor())) break;
        const d = c.sub(pos);
        const syncHalf = note && pos.eq(beat) && pos.eq(s);
        const crossesHalf = half && !pos.eq(R0) && pos.lt(half) && c.gt(half) && !syncHalf;
        if (noteTypeOf(d) && !crossesHalf) best = d;
      }
      if (best) {
        out.push({ d: best, tuplet: false });
        pos = pos.add(best);
        continue;
      }
    }
    const to = Rational.min(e, nextBeat);
    const d = to.sub(pos);
    if (noteTypeOf(d)) out.push({ d, tuplet: false });
    else for (const p of alignedPieces(pos, d)) out.push({ d: p, tuplet: false });
    pos = to;
  }
  return out;
}

export function fillVoice(notes: VoiceNote[], m: MeasureSpan, o: FillOptions = {}): Event[] {
  const staff = o.staff ?? 1;
  const voice = o.voice ?? 1;
  const spell = o.spell ?? naiveSpell;
  const mEnd = m.start.add(m.length);
  const inMeasure = [...notes].sort((a, b) => a.start.cmp(b.start)).filter((n) => n.end.gt(m.start) && n.start.lt(mEnd));
  const triplets = tripletBeats(
    inMeasure.flatMap((n) => [n.start, n.end]),
    m,
  );
  const events: Event[] = [];
  const emit = (kind: 'note' | 'rest', s: Rational, e: Rational, n?: VoiceNote) => {
    const pieces = metricPieces(s, e, m, triplets, kind === 'note');
    pieces.forEach((p, k) => {
      const written = p.tuplet ? p.d.mul(TRIPLET_SCALE) : p.d;
      const t = noteTypeOf(written);
      const tieIn = !!n && (k > 0 || n.start.lt(m.start.add(s)));
      const tieOut = !!n && (k < pieces.length - 1 || n.end.gt(m.start.add(e)));
      const pitches: SpelledPitch[] = (n?.pitches ?? []).map((pp, pi) => ({
        ...(n?.spellings?.[pi] ?? spell(pp)),
        tieStop: tieIn || undefined,
        tieStart: tieOut || undefined,
      }));
      events.push({
        kind,
        pitches,
        duration: p.d,
        type: t?.type ?? 'quarter',
        dots: t?.dots ?? 0,
        staff,
        voice,
        ...(p.tuplet ? { tuplet: { actual: 3 as const, normal: 2 as const } } : {}),
        ...(n?.tremolo ? { tremolo: 3 } : {}),
      });
    });
  };
  let pos = R0;
  for (const n of inMeasure) {
    const s = Rational.max(n.start, m.start).sub(m.start);
    const e = Rational.min(n.end, mEnd).sub(m.start);
    if (s.lt(pos)) continue; // caller guarantees a monophonic voice
    if (s.gt(pos)) emit('rest', pos, s);
    emit('note', s, e, n);
    pos = e;
  }
  if (!events.length)
    return [{ kind: 'rest', pitches: [], duration: m.length, type: 'whole', dots: 0, wholeMeasureRest: true, staff, voice }];
  if (pos.lt(m.length)) emit('rest', pos, m.length);
  markTupletGroups(events, m);
  return events;
}

/** Mark start/stop of each triplet group; groups never cross a beat. */
function markTupletGroups(events: Event[], m: MeasureSpan) {
  const beat = beatLength(m.num, m.den);
  let pos = R0;
  let open: Event | null = null;
  let groupBeat = -1;
  for (const e of events) {
    const b = pos.div(beat).floor();
    if (e.tuplet) {
      if (!open || b !== groupBeat) {
        if (open) open.tuplet!.stop = true;
        e.tuplet.start = true;
        groupBeat = b;
      }
      open = e;
    } else if (open) {
      open.tuplet!.stop = true;
      open = null;
    }
    pos = pos.add(e.duration);
  }
  if (open) open.tuplet!.stop = true;
}
