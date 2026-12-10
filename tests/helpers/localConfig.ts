/** Paths to real (non-public) sets live outside git in local/config.json. Tests using them are skipped without it. */
import { existsSync, readFileSync } from 'node:fs';

export interface LocalConfig {
  sets: Record<string, string>;
  references: Record<string, string>;
}

const PATH = new URL('../../local/config.json', import.meta.url);

export const localConfig: LocalConfig | null = existsSync(PATH) ? JSON.parse(readFileSync(PATH, 'utf8')) : null;
