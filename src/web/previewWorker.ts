/// <reference lib="webworker" />
/** Verovio in its own Worker: rendering a full orchestral score takes seconds and must not freeze the UI. */
import createVerovioModule from 'verovio/wasm';
import { VerovioToolkit } from 'verovio/esm';
import { ScorePreview } from './preview/scorePreview';

export type PreviewRequest =
  | { type: 'load'; id: number; musicxml: string }
  | { type: 'page'; id: number; page: number }
  | { type: 'measure'; id: number; measure: number };

export type PreviewResponse =
  | { type: 'loaded'; id: number; pageCount: number; svg: string }
  | { type: 'page'; id: number; page: number; svg: string }
  | { type: 'error'; id: number; message: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let preview: Promise<ScorePreview> | null = null;
const get = () => (preview ??= createVerovioModule().then((m) => new ScorePreview(new VerovioToolkit(m))));

ctx.onmessage = async (ev: MessageEvent<PreviewRequest>) => {
  const msg = ev.data;
  try {
    const p = await get();
    if (msg.type === 'load') {
      const { pageCount } = p.load(msg.musicxml);
      ctx.postMessage({ type: 'loaded', id: msg.id, pageCount, svg: p.svg(1) } satisfies PreviewResponse);
    } else {
      const page = msg.type === 'page' ? msg.page : p.pageOfMeasure(msg.measure);
      if (page === null) throw new Error(`Bar ${msg.type === 'measure' ? msg.measure : ''} is not in the preview.`);
      ctx.postMessage({ type: 'page', id: msg.id, page, svg: p.svg(page) } satisfies PreviewResponse);
    }
  } catch (e) {
    ctx.postMessage({ type: 'error', id: msg.id, message: (e as Error).message || String(e) } satisfies PreviewResponse);
  }
};
