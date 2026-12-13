/**
 * Score-wide directions: range selection, tempo marks, rehearsal marks.
 * Returned Direction.at is an ABSOLUTE beat; score assembly converts it to measure + offset.
 */
import type { RangeEdge, Settings } from '../map/profile';
import type { LiveSet, Locator, TempoPoint, Warning } from '../model';
import { Rational } from '../time/rational';
import type { MeterMap } from './meter';
import type { Direction } from './score';

const EPS = 1e-6;
const MAX_DEN = 960;
const rat = (x: number) => Rational.fromFloat(x, MAX_DEN);
/** Tempo marks land on a 1/16 grid: automation points are drawn freehand, marks only need to be readable. */
const MARK_GRID = 4;
const snapMark = (x: number) => Rational.of(Math.round(x * MARK_GRID), MARK_GRID);

/** Absolute bar number (Live numbering) whose barline is at or before `beat`, with that barline. */
function barAtOrBefore(meter: MeterMap, beat: number): { bar: number; at: Rational } {
  let bar = 1;
  while (meter.barToBeat(bar + 1).toNumber() <= beat + EPS) bar++;
  return { bar, at: meter.barToBeat(bar) };
}

function nearestBarline(meter: MeterMap, beat: number): { bar: number; at: Rational; exact: boolean } {
  const prev = barAtOrBefore(meter, beat);
  const next = meter.barToBeat(prev.bar + 1);
  const dPrev = beat - prev.at.toNumber();
  const dNext = next.toNumber() - beat;
  const exact = dPrev < EPS;
  return dNext < dPrev ? { bar: prev.bar + 1, at: next, exact } : { ...prev, exact };
}

function lastClipEnd(set: LiveSet): number {
  let end = 0;
  for (const t of set.tracks) if (t.kind === 'midi') for (const c of t.clips) if (!c.disabled) end = Math.max(end, c.currentEnd);
  return end;
}

export function resolveRange(
  set: LiveSet,
  meter: MeterMap,
  range: Settings['range'],
): { startBeat: Rational; endBeat: Rational; warnings: Warning[] } {
  const warnings: Warning[] = [];
  const edge = (e: RangeEdge, isEnd: boolean): Rational | null => {
    if (e.kind === 'bar') return meter.barToBeat(isEnd ? e.bar + 1 : e.bar);
    const loc = set.locators.find((l) => l.name === e.name);
    if (!loc) {
      warnings.push({ code: 'range-locator-missing', message: `Locator "${e.name}" is not in the set – default range used` });
      return null;
    }
    const prev = barAtOrBefore(meter, loc.time);
    if (loc.time - prev.at.toNumber() > EPS)
      warnings.push({
        code: 'range-offbar',
        message: `Locator "${e.name}" is not on a barline – range aligned to the previous barline (bar ${prev.bar})`,
        beat: loc.time,
      });
    return prev.at;
  };
  const startBeat = edge(range.from, false) ?? meter.barToBeat(1);
  const endBeat = (range.to && edge(range.to, true)) ?? rat(lastClipEnd(set));
  return { startBeat, endBeat, warnings };
}

function tempoAt(points: TempoPoint[], t: number): number {
  let v = points[0].bpm;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.time > t + EPS) {
      const q = points[i - 1];
      if (q && p.time - q.time > EPS) v = q.bpm + ((p.bpm - q.bpm) * (t - q.time)) / (p.time - q.time);
      return v;
    }
    v = p.bpm;
  }
  return v;
}

export function tempoDirections(tempo: TempoPoint[], startBeat: Rational, endBeat: Rational): Direction[] {
  if (!tempo.length) return [];
  const pts = [...tempo].sort((a, b) => a.time - b.time);
  const s = startBeat.toNumber();
  const e = endBeat.toNumber();
  const out: Direction[] = [];
  let last = Math.round(tempoAt(pts, s));
  out.push({ at: startBeat, staff: 1, kind: 'tempo', bpm: last });
  const mark = (t: number, bpm: number) => {
    const b = Math.round(bpm);
    if (b === last) return;
    const at = snapMark(t);
    const i = out.findIndex((d) => d.kind === 'tempo' && d.at.eq(at));
    if (i >= 0) out[i] = { ...out[i], bpm: b };
    else out.push({ at, staff: 1, kind: 'tempo', bpm: b });
    last = b;
  };
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (Math.round(a.bpm) === Math.round(b.bpm)) continue;
    if (b.time - a.time < EPS) {
      if (a.time >= s - EPS && a.time < e - EPS) mark(a.time, b.bpm);
      continue;
    }
    // ramp a → b
    if (b.time <= s + EPS || a.time >= e - EPS) continue;
    const from = Math.max(a.time, s);
    if (b.time > from + EPS) out.push({ at: snapMark(from), staff: 1, kind: 'words', text: b.bpm < a.bpm ? 'rit.' : 'accel.' });
    if (b.time < e - EPS) mark(b.time, b.bpm);
  }
  return out.sort((x, y) => x.at.cmp(y.at));
}

const letter = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : letter(Math.floor(i / 26) - 1) + letter(i % 26));

export function rehearsalMarks(
  locators: Locator[],
  meter: MeterMap,
  mode: Settings['rehearsal'],
  startBeat: Rational,
  endBeat: Rational,
): { directions: Direction[]; warnings: Warning[] } {
  const warnings: Warning[] = [];
  const directions: Direction[] = [];
  const s = startBeat.toNumber();
  const e = endBeat.toNumber();
  const taken = new Set<number>();
  taken.add(barAtOrBefore(meter, s).bar); // the range start is measure 1: never marked
  const inRange = [...locators].filter((l) => l.time >= s - EPS && l.time < e - EPS).sort((a, b) => a.time - b.time);
  for (const l of inRange) {
    let { bar, at, exact } = nearestBarline(meter, l.time);
    if (!exact)
      warnings.push({
        code: 'rehearsal-offbeat',
        message: `Locator "${l.name}" is off the barline – mark snapped to the bar`,
        beat: l.time,
      });
    if (Math.abs(l.time - s) < EPS) continue;
    if (taken.has(bar)) {
      while (taken.has(bar)) bar++;
      at = meter.barToBeat(bar);
      warnings.push({
        code: 'rehearsal-collision',
        message: `Locator "${l.name}" would land on a bar with another mark – moved one bar later`,
        beat: l.time,
      });
    }
    if (at.toNumber() >= e - EPS) continue;
    taken.add(bar);
    directions.push({ at, staff: 1, kind: 'rehearsal', text: mode === 'letters' ? letter(directions.length) : l.name });
  }
  return { directions, warnings };
}
