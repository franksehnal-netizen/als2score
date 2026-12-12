/**
 * als2score CLI (Node). Same core as the web app.
 *   info  <set.als>
 *   score <set.als> --track <name|id> --out <file.musicxml>
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseAls } from '../core/parse/parseAls';
import { expandClips } from '../core/prepare/expandClips';
import { DEFAULT_QUANTIZE, quantize } from '../core/quantize/quantize';
import { estimateKey, keyFromScale } from '../core/notate/keyEstimate';
import { MeterMap } from '../core/notate/meter';
import { notatePart } from '../core/notate/part';
import type { Score } from '../core/notate/score';
import { Rational } from '../core/time/rational';
import { legatoTrim } from '../core/voice/legato';
import { writeMusicXml } from '../core/write/musicxml';
import { validateScore } from '../core/write/validate';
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
  const { notes, warnings: w1 } = expandClips(track);
  const { notes: q, warnings: w2 } = quantize(notes, DEFAULT_QUANTIZE);
  const qn = legatoTrim(q, Rational.of(1, 2));
  const key = (set.scale && keyFromScale(set.scale)) ?? estimateKey(qn);
  const lastEnd = qn.reduce((a, n) => Rational.max(a, n.end), Rational.of(4));
  const meter = new MeterMap(set.timeSigs, { startBeat: Rational.of(0), endBeat: lastEnd });
  const { measures, warnings: w3 } = notatePart(qn, meter, key, { voiceMode: 'chord' });
  const score: Score = {
    title: track.name,
    composer: '',
    arranger: '',
    groups: [],
    parts: [{ id: 'P1', name: track.name, abbr: track.name, staves: 1, clefs: [{ sign: 'G', line: 2 }], measures }],
  };
  const warnings = [...w1, ...w2, ...w3, ...meter.warnings, ...validateScore(score)];
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, writeMusicXml(score), 'utf8');
  console.log(`${out}: ${score.parts[0].measures.length} taktů, ${notes.length} not, tónina ${key.fifths} ${key.mode}, varování ${warnings.length}`);
  for (const w of warnings.slice(0, 10)) console.log(`  ⚠ ${w.code}: ${w.message}`);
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
