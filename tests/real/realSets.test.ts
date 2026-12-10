import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAls } from '../../src/core/parse/parseAls';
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
