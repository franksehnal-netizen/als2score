/** N:M mapping: one track → several parts (distribute), several tracks → one part (merge). */
import type { Distribute } from '../map/profile';
import type { Warning } from '../model';
import type { QNote } from '../quantize/quantize';
import type { Rational } from '../time/rational';
import { assignVoices, type VoiceMode } from './voices';

const copy = (n: QNote): QNote => ({ ...n });

function groupByStart(notes: QNote[]): QNote[][] {
  const sorted = [...notes].sort((a, b) => a.start.cmp(b.start) || b.pitch - a.pitch);
  const groups: QNote[][] = [];
  for (const n of sorted) {
    const g = groups[groups.length - 1];
    if (g && g[0].start.eq(n.start)) g.push(n);
    else groups.push([n]);
  }
  return groups;
}

export function distribute(
  notes: QNote[],
  targets: string[],
  mode: Distribute,
): { byPart: Map<string, QNote[]>; warnings: Warning[] } {
  const byPart = new Map<string, QNote[]>(targets.map((t) => [t, []]));
  const warnings: Warning[] = [];
  if (!targets.length) return { byPart, warnings };
  if (mode === 'double' || targets.length === 1) {
    for (const t of targets) byPart.set(t, notes.map(copy));
    return { byPart, warnings };
  }
  const use = mode === 'octaves' ? targets.slice(0, 2) : targets;
  for (const g of groupByStart(notes)) {
    const last = use.length - 1;
    g.forEach((n, i) => byPart.get(use[Math.min(i, last)])!.push(copy(n)));
    if (g.length > use.length) {
      warnings.push({
        code: 'split-overflow',
        message: `Chord has ${g.length} notes but only ${use.length} targets – the rest goes as a chord to the last part`,
        beat: g[0].start.toNumber(),
        track: g[0].trackId,
      });
    }
    if (mode === 'octaves' && g.length >= 2 && (g[0].pitch - g[g.length - 1].pitch) % 12 !== 0) {
      warnings.push({
        code: 'octaves-not-octave',
        message: `Split in octaves, but the interval of ${g[0].pitch - g[g.length - 1].pitch} semitones is not an octave`,
        beat: g[0].start.toNumber(),
        track: g[0].trackId,
      });
    }
  }
  return { byPart, warnings };
}

export interface TrackStream {
  trackId: string;
  /** lower = wins (order in the profile) */
  priority: number;
  articulation: string | null;
  notes: QNote[];
}

/** Articulations that are written as technique text; leaving them writes the return text. */
const TECHNIQUE: Record<string, { on: string; off: string }> = {
  pizz: { on: 'pizz.', off: 'arco' },
  trem: { on: 'trem.', off: 'ord.' },
  'con sord': { on: 'con sord.', off: 'senza sord.' },
};
const techOf = (a: string | null) => (a && TECHNIQUE[a] ? a : null);

const overlaps = (a: QNote, b: QNote) => a.start.lt(b.end) && b.start.lt(a.end);
const fits = (notes: QNote[], mode: VoiceMode) =>
  !assignVoices(notes, mode).warnings.some((w) => w.code === 'voice-overflow');

export function mergeTracksIntoPart(
  streams: TrackStream[],
  mode: VoiceMode,
): { notes: QNote[]; directions: { at: Rational; text: string }[]; warnings: Warning[] } {
  const warnings: Warning[] = [];
  const techByTrack = new Map<string, string | null>();
  let accepted: QNote[] = [];

  for (const s of [...streams].sort((a, b) => a.priority - b.priority)) {
    const tech = techOf(s.articulation);
    techByTrack.set(s.trackId, tech);
    const own = s.notes.map((n) => ({ ...n, ...(tech ? { technique: tech } : {}), ...(tech === 'trem' ? { tremolo: true } : {}) }));
    if (fits([...accepted, ...own], mode)) {
      accepted = [...accepted, ...own];
      continue;
    }
    for (const n of own) {
      const near = accepted.filter((m) => overlaps(m, n));
      if (fits([...near, n], mode)) accepted.push(n);
      else
        warnings.push({
          code: 'overlap-dropped',
          message: `More than two overlapping layers – note ${n.pitch} from the lower-priority track dropped`,
          beat: n.start.toNumber(),
          track: s.trackId,
        });
    }
  }

  const notes = accepted.sort((a, b) => a.start.cmp(b.start) || b.pitch - a.pitch);
  const directions: { at: Rational; text: string }[] = [];
  let current: string | null = null;
  for (const n of notes) {
    const tech = techByTrack.get(n.trackId) ?? null;
    if (tech === current) continue;
    const concurrent = notes.some(
      (m) => m.trackId !== n.trackId && (techByTrack.get(m.trackId) ?? null) !== tech && overlaps(m, n),
    );
    if (concurrent) continue;
    const text = tech ? TECHNIQUE[tech].on : TECHNIQUE[current!].off;
    if (!directions.some((d) => d.at.eq(n.start) && d.text === text)) directions.push({ at: n.start, text });
    current = tech;
  }
  return { notes, directions, warnings };
}
