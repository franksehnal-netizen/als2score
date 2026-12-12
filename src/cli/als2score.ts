/**
 * als2score CLI (Node). Same core as the web app.
 *   info  <set.als>
 *   score <set.als> [--profile <p.json>] [--out <dir>]   (no profile → auto-suggest, saved next to the output)
 *   suggest <set.als> --out <p.json>
 *   compare <ours.musicxml> <theirs.musicxml> [--map <map.json>] [--out <report.json>]
 *   regress [--config local/config.json] [--dir local/regress] [--dry]   (see regress.ts)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { CATEGORIES, compareScores, type CompareReport } from '../core/compare/compare';
import { readMusicXml } from '../core/compare/readMusicXml';
import { parseProfile, serializeProfile, type Profile } from '../core/map/profile';
import { suggestProfile } from '../core/map/suggest';
import type { LiveSet } from '../core/model';
import { parseAls } from '../core/parse/parseAls';
import { runPipeline } from '../core/pipeline';
import { regress } from './regress';

function arg(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function load(path: string): LiveSet {
  return parseAls(new Uint8Array(readFileSync(path)));
}

function info(path: string) {
  const set = load(path);
  console.log(`${set.creator}`);
  console.log(`tempo: ${set.tempo.map((t) => `${t.time}:${t.bpm}`).join(' ')}`);
  console.log(`takty: ${set.timeSigs.map((t) => `${t.time}:${t.num}/${t.den}`).join(' ')}`);
  console.log(`tónina: ${set.scale ? `${set.scale.root} ${set.scale.name}` : '–'}`);
  console.log(`lokátory: ${set.locators.map((l) => `${+l.time.toFixed(2)} ${l.name}`).join(' | ')}`);
  console.log('id\tdruh\tskupina\tnázev\tclipy\tnoty\tztlumeno');
  for (const t of set.tracks) {
    const notes = t.clips.reduce((a, c) => a + c.notes.length, 0);
    console.log(`${t.id}\t${t.kind}\t${t.groupPath.join(' > ')}\t${t.name}\t${t.clips.length}\t${notes}\t${t.muted ? 'ano' : ''}`);
  }
}

/** Title from the set file name: "Zlin_City_Global Expansion_v03.als" → "Global Expansion". */
function titleFromPath(path: string): string {
  return basename(path, extname(path))
    .replace(/^\[[^\]]*\]_?/, '')
    .replace(/^Zl[ií]n[ _]City[ _-]*/i, '')
    .replace(/[ _-]*v\d+$/i, '')
    .replace(/_/g, ' ')
    .trim();
}

function suggestFor(path: string, set: LiveSet): Profile {
  const p = suggestProfile(set);
  p.settings.title = titleFromPath(path);
  return p;
}

function score(path: string, args: string[]) {
  const outDir = arg(args, '--out') ?? 'out';
  const profilePath = arg(args, '--profile');
  const set = load(path);
  let profile: Profile;
  if (profilePath) {
    const parsed = parseProfile(readFileSync(profilePath, 'utf8'));
    for (const w of parsed.warnings) console.log(`  ⚠ ${w.code}: ${w.message}`);
    profile = parsed.profile;
  } else profile = suggestFor(path, set);
  const title = arg(args, '--title');
  if (title) profile.settings.title = title;
  const t0 = performance.now();
  const r = runPipeline(set, profile);
  const ms = Math.round(performance.now() - t0);
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, r.fileName);
  writeFileSync(out, r.musicxml, 'utf8');
  if (!profilePath) {
    writeFileSync(`${out}.profile.json`, serializeProfile(profile), 'utf8');
    console.log(`profil (auto-návrh): ${out}.profile.json`);
  }
  const counts = new Map<string, number>();
  for (const w of r.warnings) counts.set(w.code, (counts.get(w.code) ?? 0) + 1);
  console.log(`${out}: ${r.score.parts.length} partů, ${r.score.parts[0]?.measures.length ?? 0} taktů, ${ms} ms`);
  console.log(`varování ${r.warnings.length}: ${[...counts].map(([c, k]) => `${c} ${k}`).join(', ') || '–'}`);
}

function suggest(path: string, args: string[]) {
  const out = arg(args, '--out');
  if (!out) throw new Error('suggest: chybí --out');
  const profile = suggestFor(path, load(path));
  mkdirSync(dirname(out) || '.', { recursive: true });
  writeFileSync(out, serializeProfile(profile), 'utf8');
  const ok = profile.tracks.filter((t) => t.status === 'OK').length;
  console.log(`${out}: ${profile.parts.length} partů, ${ok}/${profile.tracks.length} stop OK`);
  for (const t of profile.tracks) console.log(`  ${t.status}\t${t.key.name}\t${t.targets.join(',') || t.note}${t.articulation ? `\t(${t.articulation})` : ''}`);
}

const CAT_CS: Record<string, string> = { spelling: 'pravopis', pitch: 'výška', rhythm: 'rytmus', voices: 'hlasy', added: 'přidáno', removed: 'smazáno', marks: 'značky' };

export function printReport(rep: CompareReport): void {
  for (const c of CATEGORIES) console.log(`${CAT_CS[c].padEnd(10)} ${rep.perCategory[c]}`);
  console.log(`${'aranžmá'.padEnd(10)} ${rep.arrangement.length} taktů (nepočítá se)`);
  if (rep.unpaired.ours.length || rep.unpaired.theirs.length)
    console.log(`nespárované party – naše: ${rep.unpaired.ours.join(', ') || '–'}; opravené: ${rep.unpaired.theirs.join(', ') || '–'}`);
}

function compare(oursPath: string, args: string[]) {
  const theirsPath = args[0];
  if (!theirsPath || theirsPath.startsWith('--')) throw new Error('chybí druhý soubor (opravená verze)');
  const mapPath = arg(args, '--map');
  const map = mapPath ? (JSON.parse(readFileSync(mapPath, 'utf8')) as Record<string, string>) : {};
  const rep = compareScores(readMusicXml(readFileSync(oursPath, 'utf8')), readMusicXml(readFileSync(theirsPath, 'utf8')), map);
  const out = arg(args, '--out') ?? 'report.json';
  writeFileSync(out, JSON.stringify(rep, null, 2), 'utf8');
  printReport(rep);
  console.log(`→ ${out}`);
}

const [cmd, file, ...rest] = process.argv.slice(2);
try {
  if (cmd === 'regress') {
    const all = process.argv.slice(3);
    process.exitCode = regress(all, (n) => arg(all, n));
  } else if (cmd === 'info' && file) info(file);
  else if (cmd === 'score' && file) score(file, rest);
  else if (cmd === 'suggest' && file) suggest(file, rest);
  else if (cmd === 'compare' && file) compare(file, rest);
  else {
    console.error('použití: als2score info <set.als> | score <set.als> [--profile <p.json>] [--out <složka>] | suggest <set.als> --out <p.json> | compare <naše.musicxml> <opravené.musicxml> [--map map.json] [--out report.json] | regress [--config local/config.json] [--dry]');
    process.exit(2);
  }
} catch (e) {
  console.error(`chyba: ${(e as Error).message}`);
  process.exit(1);
}
