/** Verovio wrapper: load MusicXML, page it, render pages to SVG, find the page of a measure (spec §7). */
import type { VerovioToolkit } from 'verovio/esm';

/** MEI <measure n=".." xml:id=".."> → measure number → xml:id (first occurrence wins). */
export function measureIdsFromMei(mei: string): Map<number, string> {
  const out = new Map<number, string>();
  for (const tag of mei.matchAll(/<measure\b[^>]*>/g)) {
    const id = /\bxml:id="([^"]+)"/.exec(tag[0])?.[1];
    const n = /\bn="(\d+)"/.exec(tag[0])?.[1];
    if (id && n && !out.has(Number(n))) out.set(Number(n), id);
  }
  return out;
}

export interface PreviewOptions {
  pageWidth?: number;
  pageHeight?: number;
  scale?: number;
}

export class ScorePreview {
  private ids = new Map<number, string>();
  private pages = 0;

  constructor(
    private tk: VerovioToolkit,
    opts: PreviewOptions = {},
  ) {
    tk.setOptions({
      pageWidth: opts.pageWidth ?? 2100,
      pageHeight: opts.pageHeight ?? 2970,
      scale: opts.scale ?? 35,
      breaks: 'auto',
      footer: 'none',
      svgViewBox: true,
    });
  }

  load(musicxml: string): { pageCount: number } {
    if (!this.tk.loadData(musicxml)) throw new Error('Verovio could not load the MusicXML: ' + this.tk.getLog());
    this.pages = this.tk.getPageCount();
    this.ids = measureIdsFromMei(this.tk.getMEI({ pageNo: 0 }));
    return { pageCount: this.pages };
  }

  svg(page: number): string {
    return this.tk.renderToSVG(Math.min(Math.max(1, page), this.pages));
  }

  pageOfMeasure(n: number): number | null {
    const id = this.ids.get(n);
    if (!id) return null;
    const p = this.tk.getPageWithElement(id);
    return p > 0 ? p : null;
  }
}
