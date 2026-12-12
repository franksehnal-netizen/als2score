/** als2score single page (spec §7): open .als → tracks → settings → (preview, download: Task 23). */
import { useEffect, useRef, useState } from 'preact/hooks';
import { parseProfile, serializeProfile, type Profile, type TrackMapping } from '../core/map/profile';
import type { Warning } from '../core/model';
import { SettingsPanel } from './components/SettingsPanel';
import { TrackTable } from './components/TrackTable';
import { reconcile, type LiveSetSummary } from './reconcile';
import { loadProfile, saveProfile } from './storage';
import type { WorkerRequest, WorkerResponse } from './worker';

const DEBOUNCE_MS = 300;

interface Rendered {
  musicxml: string;
  fileName: string;
  warnings: Warning[];
}

export function App() {
  const worker = useRef<Worker | null>(null);
  const renderId = useRef(0);
  const [set, setSet] = useState<LiveSetSummary | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [missing, setMissing] = useState<TrackMapping[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Rendered | null>(null);

  const send = (m: WorkerRequest, transfer: Transferable[] = []) => worker.current?.postMessage(m, transfer);

  useEffect(() => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const r = ev.data;
      if (r.type === 'error') {
        setBusy(null);
        setError(r.message);
      } else if (r.type === 'parsed') {
        const suggested = parseProfile(r.suggestedJson).profile;
        const stored = loadProfile(r.set.name);
        if (stored) {
          const rec = reconcile(stored, suggested, r.set.tracks);
          setProfile(rec.profile);
          setAdded(new Set(rec.added));
          setMissing(rec.missing);
        } else {
          setProfile(suggested);
          setAdded(new Set());
          setMissing([]);
        }
        setSet(r.set);
        setBusy(null);
      } else if (r.type === 'rendered') {
        if (r.id !== renderId.current) return; // a newer render is on its way
        setBusy(null);
        setResult({ musicxml: r.musicxml, fileName: r.fileName, warnings: r.warnings });
      }
    };
    w.onerror = (e) => {
      setBusy(null);
      setError(e.message || 'Chyba ve Workeru');
    };
    worker.current = w;
    return () => w.terminate();
  }, []);

  // profile change → remember it, then re-render after a short pause
  useEffect(() => {
    if (!set || !profile) return;
    saveProfile(set.name, profile);
    const id = ++renderId.current;
    const t = setTimeout(() => {
      setBusy('Sázím partituru…');
      setError(null);
      send({ type: 'render', id, profileJson: serializeProfile(profile) });
    }, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [set, profile]);

  const open = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setResult(null);
    setSet(null);
    setProfile(null);
    setBusy(`Načítám ${file.name}…`);
    const bytes = await file.arrayBuffer();
    send({ type: 'parse', name: file.name.replace(/\.als$/i, ''), bytes }, [bytes]);
  };

  return (
    <div class="app">
      <header>
        <h1>als2score</h1>
        <label class="button">
          Otevřít .als
          <input type="file" accept=".als" hidden onChange={(e) => open((e.target as HTMLInputElement).files?.[0])} />
        </label>
        {set && <span class="setname">{set.name}</span>}
        {busy && <span class="busy">{busy}</span>}
      </header>
      {error && <p class="error">⚠ {error}</p>}
      {!set && !busy && <p class="hint">Otevři Live Set (.als). Vše se zpracuje v prohlížeči, soubor nikam neodchází.</p>}
      {set && profile && (
        <>
          <section>
            <h2>1 Stopy</h2>
            {missing.length > 0 && (
              <p class="warn">Stopy z uloženého profilu, které v setu chybí: {missing.map((m) => m.key.name).join(', ')}</p>
            )}
            <TrackTable tracks={set.tracks} profile={profile} added={added} onChange={setProfile} />
          </section>
          <section>
            <h2>2 Nastavení</h2>
            <SettingsPanel settings={profile.settings} locators={set.locators} onChange={(s) => setProfile({ ...profile, settings: s })} />
          </section>
          <section>
            <h2>3 Výsledek</h2>
            {result ? (
              <p>
                {result.fileName} – {profile.parts.length} partů, varování: {result.warnings.length}
              </p>
            ) : (
              <p class="dim">…</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
