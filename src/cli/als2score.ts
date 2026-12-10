/**
 * als2score CLI (Node). Same core as the web app.
 *   info  <set.als>
 *   score <set.als> --track <name|id> --out <file.musicxml>
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseAls } from '../core/parse/parseAls';
import { expandClips } from '../core/prepare/expandClips';
import { quantizeNaive } from '../core/quantize/quantize';
import { buildSimpleScore } from '../core/notate/simple';
import { writeMusicXml } from '../core/write/musicxml';
import type { LiveSet } from '../core/model';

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

function score(path: string, args: string[]) {
  const sel = arg(args, '--track');
  const out = arg(args, '--out');
  if (!sel || !out) throw new Error('score: chybí --track nebo --out');
  const set = load(path);
  const track = set.tracks.find((t) => t.id === sel || t.name === sel);
  if (!track) throw new Error(`stopa nenalezena: ${sel}`);
  const ts = set.timeSigs[0];
  const { notes } = expandClips(track);
  const { score, warnings } = buildSimpleScore(quantizeNaive(notes), {
    title: track.name,
    partName: track.name,
    timeSig: [ts.num, ts.den],
  });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, writeMusicXml(score), 'utf8');
  console.log(`${out}: ${score.parts[0].measures.length} taktů, ${notes.length} not, varování ${warnings.length}`);
}

const [cmd, file, ...rest] = process.argv.slice(2);
try {
  if (cmd === 'info' && file) info(file);
  else if (cmd === 'score' && file) score(file, rest);
  else {
    console.error('použití: als2score info <set.als> | score <set.als> --track <název|id> --out <soubor.musicxml>');
    process.exit(2);
  }
} catch (e) {
  console.error(`chyba: ${(e as Error).message}`);
  process.exit(1);
}
