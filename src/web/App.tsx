/** als2score single page (spec §7): open .als → tracks → settings → preview + warnings → download. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { parseProfile, serializeProfile, type Profile, type TrackMapping } from '../core/map/profile';
import type { Warning } from '../core/model';
import aeLogo from './assets/ae-logo-white.png';
import { download } from './download';
import { ComparePage } from './components/ComparePage';
import { FeedbackButton } from './components/FeedbackButton';
import { Preview } from './components/Preview';
import { notationSummary, SettingsPanel, titleSummary } from './components/SettingsPanel';
import { Warnings } from './components/Warnings';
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
  const [jump, setJump] = useState<{ measure: number; seq: number } | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const suggestedRef = useRef<Profile | null>(null);
  const [view, setView] = useState<'score' | 'compare'>('score');
  const [dragOver, setDragOver] = useState(false);
  const [tracksOpen, setTracksOpen] = useState(false);

  const send = (m: WorkerRequest, transfer: Transferable[] = []) => worker.current?.postMessage(m, transfer);

  useEffect(() => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const r = ev.data;
      if (r.type === 'error') {
        if (r.id !== undefined && r.id !== renderId.current) return; // error of a superseded render
        setBusy(null);
        setError(r.message);
        if (r.id !== undefined) setResult(null); // don't offer the previous score for download
      } else if (r.type === 'parsed') {
        const suggested = parseProfile(r.suggestedJson).profile;
        suggestedRef.current = suggested;
        const stored = loadProfile(r.set.name);
        if (stored) {
          const rec = reconcile(stored, suggested, r.set.tracks);
          setProfile(rec.profile);
          setAdded(new Set(rec.added));
          setMissing(rec.missing);
          setTracksOpen(rec.added.length > 0 || rec.missing.length > 0); // a known set opens folded unless it changed
        } else {
          setProfile(suggested);
          setAdded(new Set());
          setMissing([]);
          setTracksOpen(true); // first time: check the suggested mapping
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
      setError(e.message || 'Worker error');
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
      setBusy('Engraving score…');
      setError(null);
      send({ type: 'render', id, profileJson: serializeProfile(profile) });
    }, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [set, profile]);

  const open = async (file: File | undefined) => {
    if (!file) return;
    renderId.current++; // results of renders for the previous set are now stale
    setError(null);
    setResult(null);
    setSet(null);
    setProfile(null);
    setInfo(null);
    setBusy(`Loading ${file.name}…`);
    const bytes = await file.arrayBuffer();
    send({ type: 'parse', name: file.name.replace(/\.als$/i, ''), bytes }, [bytes]);
  };

  const exportProfile = () => {
    if (set && profile) download(`${set.name}.als2score.json`, serializeProfile(profile), 'application/json');
  };

  const importProfile = async (file: File | undefined) => {
    if (!file || !set || !suggestedRef.current) return;
    const { profile: imported, warnings } = parseProfile(await file.text());
    if (warnings.some((w) => w.code === 'profile-json')) return setError(warnings[0].message);
    const rec = reconcile(imported, suggestedRef.current, set.tracks);
    setProfile(rec.profile);
    setAdded(new Set(rec.added));
    setMissing(rec.missing);
    setInfo(
      [`Profile ${file.name} loaded: new tracks ${rec.added.length}, missing ${rec.missing.length}.`, ...warnings.map((w) => w.message)].join(' '),
    );
  };

  const pickFile = (e: Event) => open((e.target as HTMLInputElement).files?.[0]);
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    if (!/\.als$/i.test(f.name)) return setError(`${f.name} is not a Live Set (.als).`);
    setView('score');
    open(f);
  };
  const showDownload = view === 'score' && !!result;

  return (
    <div
      class={showDownload ? 'app has-dl' : 'app'}
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragOver) setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDragOver(false);
      }}
      onDrop={onDrop}
    >
      <header>
        <h1 class="wordmark">als2score</h1>
        <nav class="tabs">
          <button class={view === 'score' ? 'tab on' : 'tab'} onClick={() => setView('score')}>
            Convert
          </button>
          <button class={view === 'compare' ? 'tab on' : 'tab'} onClick={() => setView('compare')}>
            Compare
          </button>
        </nav>
        <div class="h-right">
          {busy && view === 'score' && <span class="busy">{busy}</span>}
          {set && view === 'score' && (
            <label class="button">
              Open .als
              <input type="file" accept=".als" hidden onChange={pickFile} />
            </label>
          )}
          {showDownload && (
            <span class="dl-bar">
              <button
                class="primary"
                title={result.fileName}
                onClick={() => download(result.fileName, result.musicxml, 'application/vnd.recordare.musicxml+xml')}
              >
                Download MusicXML
              </button>
            </span>
          )}
        </div>
      </header>
      <main hidden={view !== 'score'}>
        {error && <p class="msg error">{error}</p>}
        {!set && !busy && (
          <section class={dragOver ? 'card drop over' : 'card drop'}>
            <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
            <h2>Drop a Live Set here</h2>
            <p>Turns an Ableton Live Set (.als) into a MusicXML score – open it in MuseScore, Sibelius or Dorico.</p>
            <span class="or">or</span>
            <label class="button md">
              Choose .als file
              <input type="file" accept=".als" hidden onChange={pickFile} />
            </label>
            <div class="steps">
              <span><b>1</b> tracks → parts</span>
              <span><b>2</b> settings</span>
              <span><b>3</b> preview and warnings</span>
              <span><b>4</b> download</span>
            </div>
            <p class="fine">Everything runs in your browser – the file never leaves your computer.</p>
          </section>
        )}
        {set && profile && (
          <>
            <section class="card panel">
              <div class="setcard">
                <div class="title">
                  <p class="eyebrow">Live set</p>
                  <h2 class="setname">{set.name}</h2>
                </div>
                <div class="actions">
                  <button class="link" onClick={exportProfile} title="Saves the track mapping and settings to .json">
                    Save profile
                  </button>
                  <label class="button link" title="Loads the track mapping and settings from .json">
                    Load profile
                    <input type="file" accept=".json" hidden onChange={(e) => importProfile((e.target as HTMLInputElement).files?.[0])} />
                  </label>
                  <FeedbackButton setName={set.name} profile={profile} warnings={result?.warnings ?? []} />
                </div>
              </div>
              {info && <p class="msg info">{info}</p>}
              <details class="row" open={tracksOpen} onToggle={(e) => setTracksOpen((e.target as HTMLDetailsElement).open)}>
                <summary>
                  <span class="row-label">Tracks</span>
                  <span class="row-value">{trackSummary(set, profile)}</span>
                </summary>
                <div class="row-body">
                  {missing.length > 0 && (
                    <p class="msg warn">Tracks from the saved profile that are missing in the set: {missing.map((m) => m.key.name).join(', ')}</p>
                  )}
                  <div class="table-wrap">
                    <TrackTable tracks={set.tracks} profile={profile} added={added} onChange={setProfile} />
                  </div>
                </div>
              </details>
              <details class="row">
                <summary>
                  <span class="row-label">Settings</span>
                  <span class="row-value">{notationSummary(profile.settings)}</span>
                </summary>
                <div class="row-body">
                  <SettingsPanel part="notation" settings={profile.settings} locators={set.locators} onChange={(s) => setProfile({ ...profile, settings: s })} />
                </div>
              </details>
              <details class="row">
                <summary>
                  <span class="row-label">Title page</span>
                  <span class="row-value">
                    {titleSummary(profile.settings).missing && <span class="dot" />}
                    {titleSummary(profile.settings).text}
                  </span>
                </summary>
                <div class="row-body">
                  <SettingsPanel part="title" settings={profile.settings} locators={set.locators} onChange={(s) => setProfile({ ...profile, settings: s })} />
                </div>
              </details>
            </section>
            <section class="card result">
              <div class="preview-col">
                <div class="card-head">
                  <h2 class="card-title">Preview</h2>
                  {result && <span class="dim">{result.fileName}</span>}
                </div>
                <Preview musicxml={result?.musicxml ?? null} jump={jump} />
              </div>
              <Warnings warnings={result?.warnings ?? []} onJump={(measure) => setJump({ measure, seq: Date.now() })} />
            </section>
          </>
        )}
      </main>
      {view === 'compare' && (
        <main>
          <ComparePage />
        </main>
      )}
      <footer class="site-footer">
        <div class="footer-main">
          <div class="footer-brand">
            <img class="footer-logo" src={aeLogo} alt="Acoustic Empire" />
            <p class="footer-claim">At Acoustic Empire we are passionate about high-quality acoustic solutions that make your music shine.</p>
          </div>
          <div class="footer-col">
            <h2 class="footer-h">als2score</h2>
            <p>Converts an Ableton Live Set into a MusicXML score. Everything runs in your browser – the file never leaves your computer.</p>
          </div>
        </div>
        <div class="footer-bottom">
          <div class="footer-bottom-group">
            <span>© 2026 Acoustic Empire s.r.o.</span>
          </div>
          <div class="footer-bottom-group footer-bottom-end">
            <span class="footer-version">v{__APP_VERSION__}</span>
            <span>Made in Czech Republic</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** "24 tracks · 18 in score · 9 parts" – what the folded track card holds. */
function trackSummary(set: LiveSetSummary, profile: Profile): string {
  const used = profile.tracks.filter((m) => m.status === 'OK' && m.targets.length).length;
  const parts = profile.parts.length;
  return `${set.tracks.length} tracks · ${used} in score · ${parts} ${parts === 1 ? 'part' : 'parts'}`;
}
