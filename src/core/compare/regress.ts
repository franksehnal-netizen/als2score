/**
 * Regression bookkeeping (Task 26): one run = a compare summary per reference pair; a run regresses
 * when a pair's notation corrections (all categories, arrangement bars excluded) grow vs. the previous run.
 */
import { CATEGORIES, type Category, type CompareReport } from './compare';

export interface PairSummary {
  perCategory: Record<Category, number>;
  /** sum of perCategory – arrangement bars are not corrections of the notation */
  total: number;
  arrangement: number;
  unpaired: { ours: string[]; theirs: string[] };
  /** measures with the most correction items */
  top: { part: string; measure: number; count: number }[];
}

export interface RegressRun {
  date: string;
  pairs: Record<string, PairSummary>;
}

export function summarize(rep: CompareReport, topN = 5): PairSummary {
  const counts = new Map<string, { part: string; measure: number; count: number }>();
  for (const it of rep.items) {
    const k = `${it.part}\u0000${it.measure}`;
    const c = counts.get(k) ?? { part: it.part, measure: it.measure, count: 0 };
    c.count++;
    counts.set(k, c);
  }
  const top = [...counts.values()].sort((a, b) => b.count - a.count || a.measure - b.measure).slice(0, topN);
  return {
    perCategory: { ...rep.perCategory },
    total: CATEGORIES.reduce((s, c) => s + rep.perCategory[c], 0),
    arrangement: rep.arrangement.length,
    unpaired: { ours: [...rep.unpaired.ours], theirs: [...rep.unpaired.theirs] },
    top,
  };
}

export function diffRuns(prev: RegressRun | null, cur: RegressRun): { regressed: boolean; lines: string[] } {
  if (!prev) return { regressed: false, lines: [`baseline (žádný předchozí běh): ${Object.entries(cur.pairs).map(([k, s]) => `${k} ${s.total}`).join(', ')}`] };
  let regressed = false;
  const lines: string[] = [];
  for (const [name, s] of Object.entries(cur.pairs)) {
    const p = prev.pairs[name];
    if (!p) {
      lines.push(`${name}: nový pár (${s.total})`);
      continue;
    }
    const rose = CATEGORIES.filter((c) => s.perCategory[c] > p.perCategory[c]).map((c) => `${c} +${s.perCategory[c] - p.perCategory[c]}`);
    const worse = s.total > p.total;
    if (worse) regressed = true;
    lines.push(`${worse ? '✗' : '✓'} ${name}: ${p.total} → ${s.total}${rose.length ? ` (${rose.join(', ')})` : ''}`);
  }
  return { regressed, lines };
}
