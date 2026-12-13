/** Step 3 (spec §7): Verovio SVG preview with paging; `jump` moves to the page holding a measure. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PreviewRequest, PreviewResponse } from '../previewWorker';

interface Props {
  musicxml: string | null;
  jump: { measure: number; seq: number } | null;
}

export function Preview({ musicxml, jump }: Props) {
  const worker = useRef<Worker | null>(null);
  const reqId = useRef(0);
  const [svg, setSvg] = useState('');
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = (m: PreviewRequest extends infer R ? (R extends PreviewRequest ? Omit<R, 'id'> : never) : never) => {
    const id = ++reqId.current;
    setBusy(true);
    worker.current?.postMessage({ ...m, id } as PreviewRequest);
  };

  useEffect(() => {
    const w = new Worker(new URL('../previewWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent<PreviewResponse>) => {
      const r = ev.data;
      if (r.id !== reqId.current) return;
      setBusy(false);
      if (r.type === 'error') return setError(r.message);
      setError(null);
      setSvg(r.svg);
      if (r.type === 'loaded') {
        setPageCount(r.pageCount);
        setPage(1);
      } else setPage(r.page);
    };
    worker.current = w;
    return () => w.terminate();
  }, []);

  useEffect(() => {
    if (!musicxml) return;
    setPageCount(0); // page/measure requests wait for the new score
    send({ type: 'load', musicxml });
  }, [musicxml]);

  useEffect(() => {
    if (jump && pageCount) send({ type: 'measure', measure: jump.measure });
  }, [jump]);

  const go = (p: number) => p >= 1 && p <= pageCount && p !== page && send({ type: 'page', page: p });

  return (
    <div class="preview">
      <div class="pager">
        <button onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Předchozí strana">
          ‹
        </button>
        <span class="pageno">{pageCount ? `${page} / ${pageCount}` : '–'}</span>
        <button onClick={() => go(page + 1)} disabled={page >= pageCount} aria-label="Další strana">
          ›
        </button>
        {busy && <span class="busy">kreslím náhled…</span>}
        {error && <span class="error">{error}</span>}
      </div>
      <div class="page" dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
}
