/** "Porovnat" (spec §9): our MusicXML vs. Míša's corrected export → corrections by category + places. */
import { useState } from 'preact/hooks';
import { CATEGORIES, compareScores, type Category, type CompareReport } from '../../core/compare/compare';
import { readMusicXml, type ReadScore } from '../../core/compare/readMusicXml';

const CAT_CS: Record<Category, string> = {
  spelling: 'Pravopis',
  pitch: 'Výška',
  rhythm: 'Rytmus / délka',
  voices: 'Hlasy',
  added: 'Přidané noty',
  removed: 'Smazané noty',
  marks: 'Značky',
};

function FileSlot({ label, hint, onLoad }: { label: string; hint: string; onLoad: (name: string, s: ReadScore) => void }) {
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      onLoad(f.name, readMusicXml(await f.text()));
      setName(f.name);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <label class="slot">
      <span class="eyebrow">{label}</span>
      <span class={name ? 'fname' : 'fname empty'}>{name || hint}</span>
      <span class="button">{name ? 'Vyměnit' : 'Vybrat .musicxml'}</span>
      <input type="file" accept=".musicxml,.xml" hidden onChange={(e) => pick((e.target as HTMLInputElement).files?.[0])} />
      {err && <span class="error">{err}</span>}
    </label>
  );
}

export function ComparePage() {
  const [ours, setOurs] = useState<ReadScore | null>(null);
  const [theirs, setTheirs] = useState<ReadScore | null>(null);
  const [filter, setFilter] = useState<Category | null>(null);
  const rep: CompareReport | null = ours && theirs ? compareScores(ours, theirs) : null;
  const items = rep ? rep.items.filter((i) => !filter || i.category === filter) : [];
  return (
    <div class="compare">
      <section class="card">
        <h2 class="card-title">Porovnat s opravenou verzí</h2>
        <p class="lead dim">
          Náš výstup a Míšova opravená verze (MuseScore → Exportovat → MusicXML). Takty s víc než polovinou změněných výšek se berou jako aranžmá a
          nepočítají se.
        </p>
        <div class="slots">
          <FileSlot label="Náš výstup" hint="Soubor z als2score" onLoad={(_, s) => setOurs(s)} />
          <FileSlot label="Opravená verze" hint="Export z MuseScore" onLoad={(_, s) => setTheirs(s)} />
        </div>
      </section>
      {rep && (
        <>
          {(rep.unpaired.ours.length > 0 || rep.unpaired.theirs.length > 0) && (
            <p class="msg warn">
              Nespárované party – naše: {rep.unpaired.ours.join(', ') || '–'}; opravené: {rep.unpaired.theirs.join(', ') || '–'}
            </p>
          )}
          <div class="compare-grid">
            <section class="card">
              <div class="card-head">
                <h2 class="card-title">Opravy podle druhu</h2>
              </div>
              <ul class="cats">
                {CATEGORIES.map((c) => (
                  <li key={c} class={filter === c ? 'sel' : ''} onClick={() => setFilter(filter === c ? null : c)}>
                    <span>{CAT_CS[c]}</span>
                    <span class="num">{rep.perCategory[c]}</span>
                  </li>
                ))}
                <li class="static">
                  <span>Aranžmá (nepočítá se)</span>
                  <span class="num">{rep.arrangement.length} taktů</span>
                </li>
              </ul>
            </section>
            <section class="card">
              <div class="card-head">
                <h2 class="card-title">Místa{filter ? ` – ${CAT_CS[filter]}` : ''}</h2>
                <span class="dim">{items.length}</span>
              </div>
              <ul class="places">
                {items.slice(0, 2000).map((i, k) => (
                  <li key={k}>
                    <b>
                      {i.part} t. {i.measure}
                    </b>{' '}
                    <span class="dim">{CAT_CS[i.category]}</span> {i.detail}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
