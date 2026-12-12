/// <reference lib="webworker" />
/**
 * Parsing and rendering off the main thread (spec §5/§7). The LiveSet stays here (tens of MB);
 * the UI gets a LiveSetSummary. Profiles travel as JSON because structured clone drops the
 * Rational prototype (quantize.minDur).
 */
import { mappableTracks } from '../core/map/matchTracks';
import { parseProfile, serializeProfile } from '../core/map/profile';
import { suggestProfile } from '../core/map/suggest';
import type { LiveSet, Warning } from '../core/model';
import { parseAls } from '../core/parse/parseAls';
import { runPipeline } from '../core/pipeline';
import type { LiveSetSummary } from './reconcile';

export type WorkerRequest =
  | { type: 'parse'; name: string; bytes: ArrayBuffer }
  | { type: 'render'; id: number; profileJson: string };

export type WorkerResponse =
  | { type: 'parsed'; set: LiveSetSummary; suggestedJson: string }
  | { type: 'rendered'; id: number; musicxml: string; fileName: string; warnings: Warning[] }
  /** id: the render that failed (absent for parse errors) */
  | { type: 'error'; message: string; id?: number };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let set: LiveSet | null = null;

function summarize(name: string, s: LiveSet): LiveSetSummary {
  return {
    name,
    locators: s.locators,
    tracks: mappableTracks(s).map((t) => ({
      id: t.id,
      name: t.name,
      groupPath: t.groupPath,
      muted: t.muted,
      noteCount: t.clips.filter((c) => !c.disabled).reduce((n, c) => n + c.notes.filter((x) => x.enabled).length, 0),
    })),
  };
}

const post = (r: WorkerResponse) => ctx.postMessage(r);

ctx.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  try {
    if (msg.type === 'parse') {
      set = parseAls(new Uint8Array(msg.bytes));
      post({ type: 'parsed', set: summarize(msg.name, set), suggestedJson: serializeProfile(suggestProfile(set)) });
    } else if (msg.type === 'render') {
      if (!set) throw new Error('Není otevřený žádný set.');
      const { profile, warnings: pw } = parseProfile(msg.profileJson);
      const r = runPipeline(set, profile);
      post({ type: 'rendered', id: msg.id, musicxml: r.musicxml, fileName: r.fileName, warnings: [...pw, ...r.warnings] });
    }
  } catch (e) {
    post({ type: 'error', message: (e as Error).message || String(e), ...(msg.type === 'render' ? { id: msg.id } : {}) });
  }
};
