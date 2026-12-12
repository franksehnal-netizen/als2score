/**
 * `als2score regress [--config local/config.json] [--dir local/regress] [--dry]`
 * config.pairs: { name; set (path or key of config.sets); profile; reference? (path or key of config.references); partMap? }[]
 * Per pair: runPipeline with the profile → compareScores against the reference MusicXML. Writes
 * <dir>/<stamp>.json (+ <dir>/<stamp>/<name>.musicxml) and diffs against the latest earlier run:
 * growing notation corrections (arrangement excluded) → exit code 1.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareScores } from '../core/compare/compare';
import { readMusicXml } from '../core/compare/readMusicXml';
import { diffRuns, summarize, type RegressRun } from '../core/compare/regress';
import { parseProfile } from '../core/map/profile';
import { parseAls } from '../core/parse/parseAls';
import { runPipeline } from '../core/pipeline';

interface Pair {
  name: string;
  set: string;
  profile: string;
  reference?: string;
  partMap?: Record<string, string>;
}

interface Config {
  sets?: Record<string, string>;
  references?: Record<string, string>;
  pairs?: Pair[];
}

const CAT_CS: Record<string, string> = { spelling: 'pravopis', pitch: 'výška', rhythm: 'rytmus', voices: 'hlasy', added: 'přidáno', removed: 'smazáno', marks: 'značky' };

/** Returns the process exit code. */
export function regress(args: string[], arg: (name: string) => string | undefined): number {
  const cfgPath = arg('--config') ?? 'local/config.json';
  const dir = arg('--dir') ?? 'local/regress';
  const dry = args.includes('--dry');
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8')) as Config;
  if (!cfg.pairs?.length) throw new Error(`${cfgPath}: chybí "pairs"`);

  const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  const run: RegressRun = { date: new Date().toISOString(), pairs: {} };
  for (const p of cfg.pairs) {
    const setPath = cfg.sets?.[p.set] ?? p.set;
    const parsed = parseProfile(readFileSync(p.profile, 'utf8'));
    for (const w of parsed.warnings) console.log(`  ⚠ ${p.name} profil ${w.code}: ${w.message}`);
    const r = runPipeline(parseAls(new Uint8Array(readFileSync(setPath))), parsed.profile);
    if (!dry) {
      mkdirSync(join(dir, stamp), { recursive: true });
      writeFileSync(join(dir, stamp, `${p.name}.musicxml`), r.musicxml, 'utf8');
    }
    const refPath = p.reference && (cfg.references?.[p.reference] ?? p.reference);
    if (!refPath) {
      console.log(`${p.name}: bez reference – jen vygenerováno (${r.score.parts.length} partů)`);
      continue;
    }
    const rep = compareScores(readMusicXml(r.musicxml), readMusicXml(readFileSync(refPath, 'utf8')), p.partMap ?? {});
    const s = summarize(rep);
    run.pairs[p.name] = s;
    console.log(`\n== ${p.name}: ${s.total} oprav zápisu, aranžmá ${s.arrangement} taktů`);
    console.log('   ' + Object.entries(s.perCategory).map(([c, n]) => `${CAT_CS[c]} ${n}`).join(' · '));
    if (s.unpaired.ours.length || s.unpaired.theirs.length)
      console.log(`   nespárováno – naše: ${s.unpaired.ours.join(', ') || '–'}; reference: ${s.unpaired.theirs.join(', ') || '–'}`);
    console.log(`   nejvíc oprav: ${s.top.map((t) => `${t.part} t. ${t.measure} (${t.count})`).join('; ') || '–'}`);
  }

  const prevName = existsSync(dir)
    ? readdirSync(dir).filter((f) => /^\d{4}-.*\.json$/.test(f) && f < `${stamp}.json`).sort().at(-1)
    : undefined;
  const prev = prevName ? (JSON.parse(readFileSync(join(dir, prevName), 'utf8')) as RegressRun) : null;
  const d = diffRuns(prev, run);
  console.log(`\nproti ${prevName ?? '–'}:`);
  for (const l of d.lines) console.log(`  ${l}`);
  if (!dry) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${stamp}.json`), JSON.stringify(run, null, 2), 'utf8');
    console.log(`→ ${join(dir, `${stamp}.json`)}`);
  }
  return d.regressed ? 1 : 0;
}
