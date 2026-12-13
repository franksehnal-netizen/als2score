/**
 * Our score vs. Míša's corrected export (spec §9): corrections by category, with measures that
 * look re-arranged (share of changed pitches > ARRANGEMENT_SHARE) set aside and not counted.
 */
import { normalizeName } from '../map/profile';
import type { ReadMeasure, ReadNote, ReadScore } from './readMusicXml';

export type Category = 'spelling' | 'pitch' | 'rhythm' | 'voices' | 'added' | 'removed' | 'marks';
export const CATEGORIES: Category[] = ['spelling', 'pitch', 'rhythm', 'voices', 'added', 'removed', 'marks'];
export const ARRANGEMENT_SHARE = 0.5;

export interface CompareItem {
  category: Category;
  part: string;
  measure: number;
  detail: string;
}

export interface CompareReport {
  perCategory: Record<Category, number>;
  arrangement: { part: string; measure: number }[];
  items: CompareItem[];
  /** parts without a counterpart (by normalized name or partMap) */
  unpaired: { ours: string[]; theirs: string[] };
}

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const ACC: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' };
const pname = (n: ReadNote) =>
  n.step !== undefined ? `${n.step}${ACC[n.alter ?? 0] ?? ''}${Math.floor((n.midi ?? 0) / 12) - 1}` : `${NAMES[(n.midi ?? 0) % 12]}${Math.floor((n.midi ?? 0) / 12) - 1}`;
/** part-name key: our ♭/♯ vs MuseScore's b/#, Live-style normalization */
const partKey = (name: string) => normalizeName(name.replace(/♭/g, 'b').replace(/♯/g, '#'));
const beat = (n: ReadNote) => `beat ${+(n.onset.toNumber() + 1).toFixed(3)}`;

function compareMeasure(a: ReadMeasure | undefined, b: ReadMeasure | undefined, part: string, number: number) {
  const A = (a?.notes ?? []).filter((n) => n.midi !== null);
  const B = (b?.notes ?? []).filter((n) => n.midi !== null);
  const items: CompareItem[] = [];
  const add = (category: Category, detail: string) => items.push({ category, part, measure: number, detail });
  const usedB = new Set<ReadNote>();
  const restA: ReadNote[] = [];

  for (const x of A) {
    const y = B.find((n) => !usedB.has(n) && n.midi === x.midi && n.onset.eq(x.onset));
    if (!y) {
      restA.push(x);
      continue;
    }
    usedB.add(y);
    if (x.step !== y.step || (x.alter ?? 0) !== (y.alter ?? 0)) add('spelling', `${pname(x)} → ${pname(y)} (${beat(x)})`);
    if (!x.duration.eq(y.duration)) add('rhythm', `${pname(x)} length ${x.duration.toString()} → ${y.duration.toString()} (${beat(x)})`);
    if (x.voice !== y.voice || x.staff !== y.staff) add('voices', `${pname(x)} voice ${x.voice}/${x.staff} → ${y.voice}/${y.staff} (${beat(x)})`);
  }

  let changed = 0;
  const left: ReadNote[] = [];
  for (const x of restA) {
    // same pitch elsewhere in the bar → moved (rhythm); same onset, other pitch → pitch
    const moved = B.filter((n) => !usedB.has(n) && n.midi === x.midi).sort(
      (p, q) => Math.abs(p.onset.toNumber() - x.onset.toNumber()) - Math.abs(q.onset.toNumber() - x.onset.toNumber()),
    )[0];
    if (moved) {
      usedB.add(moved);
      add('rhythm', `${pname(x)} moved ${beat(x)} → ${beat(moved)}`);
      continue;
    }
    left.push(x);
  }
  for (const x of left) {
    const y = B.find((n) => !usedB.has(n) && n.onset.eq(x.onset));
    if (y) {
      usedB.add(y);
      changed++;
      add('pitch', `${pname(x)} → ${pname(y)} (${beat(x)})`);
    } else {
      changed++;
      add('removed', `${pname(x)} (${beat(x)}) missing in the corrected version`);
    }
  }
  for (const y of B)
    if (!usedB.has(y)) {
      changed++;
      add('added', `${pname(y)} (${beat(y)}) added`);
    }

  const ma = [...(a?.marks ?? [])];
  for (const mk of b?.marks ?? []) {
    const i = ma.indexOf(mk);
    if (i >= 0) ma.splice(i, 1);
    else add('marks', `added ${mk}`);
  }
  for (const mk of ma) add('marks', `removed ${mk}`);

  const total = Math.max(A.length, B.length);
  const arrangement = total > 0 && changed / total > ARRANGEMENT_SHARE;
  return { items: arrangement ? [] : items, arrangement };
}

export function compareScores(ours: ReadScore, theirs: ReadScore, partMap: Record<string, string> = {}): CompareReport {
  const perCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  const report: CompareReport = { perCategory, arrangement: [], items: [], unpaired: { ours: [], theirs: [] } };
  const freeTheirs = new Set(theirs.parts);
  const pairs: [ReadScore['parts'][number], ReadScore['parts'][number]][] = [];
  const unpairedOurs: ReadScore['parts'] = [];

  for (const p of ours.parts) {
    const mapped = partMap[p.name];
    const q = mapped !== undefined
      ? [...freeTheirs].find((t) => t.name === mapped)
      : (() => {
          const same = [...freeTheirs].filter((t) => partKey(t.name) === partKey(p.name));
          return same.length === 1 ? same[0] : undefined;
        })();
    if (q) {
      freeTheirs.delete(q);
      pairs.push([p, q]);
    } else unpairedOurs.push(p);
  }
  report.unpaired = { ours: unpairedOurs.map((p) => p.name), theirs: [...freeTheirs].map((p) => p.name) };

  for (const [p, q] of pairs) {
    const byNum = (ms: ReadMeasure[]) => new Map(ms.map((m) => [m.number, m]));
    const ma = byNum(p.measures);
    const mb = byNum(q.measures);
    const nums = [...new Set([...ma.keys(), ...mb.keys()])].sort((x, y) => x - y);
    for (const n of nums) {
      const r = compareMeasure(ma.get(n), mb.get(n), p.name, n);
      if (r.arrangement) report.arrangement.push({ part: p.name, measure: n });
      for (const it of r.items) {
        perCategory[it.category]++;
        report.items.push(it);
      }
    }
  }
  return report;
}
