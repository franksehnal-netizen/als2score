import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Profile } from '../../src/core/map/profile';
import { suggestProfile } from '../../src/core/map/suggest';
import { parseAls } from '../../src/core/parse/parseAls';
import { runPipeline } from '../../src/core/pipeline';
import { localConfig } from '../helpers/localConfig';

describe.skipIf(!localConfig)('real sets (local/config.json)', () => {
  for (const [name, path] of Object.entries(localConfig?.sets ?? {})) {
    it(`parses ${name}`, () => {
      const t0 = performance.now();
      const set = parseAls(new Uint8Array(readFileSync(path)));
      const ms = performance.now() - t0;
      expect(ms).toBeLessThan(10_000);
      const withNotes = set.tracks.filter((t) => t.kind === 'midi' && t.clips.some((c) => c.notes.length > 0));
      expect(withNotes.length).toBeGreaterThan(0);
      expect(set.tempo[0].bpm).toBeGreaterThan(0);
      expect(set.timeSigs[0].time).toBe(0);
    });
  }
});

const PIPELINE_SETS: [string, (p: Profile) => void][] = [
  ['globalExpansion', () => {}],
  [
    'swing',
    (p) => {
      // generic "Kontakt 7" names: nothing to recognise, so map unrecognised note tracks to a piano part
      p.settings.quantize.swing = true;
      p.parts.push({ id: 'piano', instrumentId: 'piano', name: 'Piano', abbr: 'Pno.' });
      for (const t of p.tracks)
        if (t.reason === 'unrecognized instrument') Object.assign(t, { status: 'OK', targets: ['piano'], reason: undefined });
    },
  ],
];

describe.skipIf(!localConfig)('real sets – full pipeline with the suggested profile', () => {
  for (const [name, tweak] of PIPELINE_SETS) {
    const path = localConfig?.sets[name];
    it.skipIf(!path)(`${name}: finishes < 30 s without invariant warnings`, () => {
      const set = parseAls(new Uint8Array(readFileSync(path!)));
      const profile = suggestProfile(set);
      tweak(profile);
      const t0 = performance.now();
      const r = runPipeline(set, profile);
      expect(performance.now() - t0).toBeLessThan(30_000);
      expect(r.score.parts.length).toBeGreaterThan(0);
      expect(r.warnings.filter((w) => w.code === 'invariant')).toEqual([]);
      expect(r.warnings.filter((w) => w.code === 'part-failed')).toEqual([]);
    }, 60_000);
  }
});
