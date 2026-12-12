/** "Porovnat" (spec §9): our MusicXML vs. Míša's corrected export → corrections by category + places. */
import { useState } from 'preact/hooks';
import { CATEGORIES, compareScores, type Category, type CompareReport } from '../../core/compare/compare';
import { readMusicXml, type ReadScore } from '../../core/compare/readMusicXml';

const CAT_CS: Record<Category, string> = {
  spelling: 'pravopis',
  pitch: 'výška',
  rhythm: 'rytmus / délka',
  voices: 'hlasy',
  added: 'přidané noty',
  removed: 'smazané noty',
  marks: 'značky',
};

function FileSlot({ label, onLoad }: { label: string; onLoad: (name: string, s: ReadScore) => void }) {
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
      <span class="button light">{label}</span>
      <input type="file" accept=".musicxml,.xml" hidden onChange={(e) => pick((e.target as HTMLInputElement).files?.[0])} />
      <span>{name || '–'}</span>
      {err && <span class="error">⚠ {err}</span>}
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
    <section class="compare">
      <h2>Porovnat</h2>
      <p class="dim">Náš výstup a Míšova opravená verze (MuseScore → Exportovat → MusicXML). Takty s víc než polovinou změněných výšek se berou jako aranžmá a nepočítají se.</p>
      <div class="slots">
        <FileSlot label="Náš .musicxml" onLoad={(_, s) => setOurs(s)} />
        <FileSlot label="Opravený .musicxml" onLoad={(_, s) => setTheirs(s)} />
      </div>
      {rep && (
        <>
          <table class="cats">
            <tbody>
              {CATEGORIES.map((c) => (
                <tr key={c} class={filter === c ? 'sel' : ''} onClick={() => setFilter(filter === c ? null : c)}>
                  <td>{CAT_CS[c]}</td>
                  <td class="num">{rep.perCategory[c]}</td>
                </tr>
              ))}
              <tr class="dim">
                <td>aranžmá (nepočítá se)</td>
                <td class="num">{rep.arrangement.length} taktů</td>
              </tr>
            </tbody>
          </table>
          {(rep.unpaired.ours.length > 0 || rep.unpaired.theirs.length > 0) && (
            <p class="warn">
              Nespárované party – naše: {rep.unpaired.ours.join(', ') || '–'}; opravené: {rep.unpaired.theirs.join(', ') || '–'}
            </p>
          )}
          <h3>
            Místa {filter ? `– ${CAT_CS[filter]}` : ''} ({items.length})
          </h3>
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
        </>
      )}
    </section>
  );
}
