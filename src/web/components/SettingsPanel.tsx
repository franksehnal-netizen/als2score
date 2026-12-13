/** Step 2 of the UI (spec §7): quantize grid, triplets, swing, key, marks, range, title block, language. */
import type { ComponentChildren } from 'preact';
import type { RangeEdge, Settings } from '../../core/map/profile';
import type { Locator } from '../../core/model';
import { keyName } from '../../core/notate/keyEstimate';

export { keyName };

interface Props {
  settings: Settings;
  locators: Locator[];
  onChange: (s: Settings) => void;
}

const KEYS = [-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7].flatMap((f) => [
  { v: `${f}:major`, label: keyName(f, 'major') },
  { v: `${f}:minor`, label: keyName(f, 'minor') },
]);

function EdgeInput({ edge, locators, allowEnd, onChange }: { edge: RangeEdge | null; locators: Locator[]; allowEnd: boolean; onChange: (e: RangeEdge | null) => void }) {
  const kind = edge ? edge.kind : 'end';
  const setKind = (k: string) => {
    if (k === 'end') onChange(null);
    else if (k === 'bar') onChange({ kind: 'bar', bar: 1 });
    else if (locators.length) onChange({ kind: 'locator', name: locators[0].name });
  };
  return (
    <span class="edge">
      <select value={kind} onChange={(e) => setKind((e.target as HTMLSelectElement).value)}>
        <option value="bar">Takt</option>
        {locators.length > 0 && <option value="locator">Lokátor</option>}
        {allowEnd && <option value="end">Konec</option>}
      </select>
      {edge?.kind === 'bar' && (
        <input
          type="number"
          min={1}
          value={edge.bar}
          onChange={(e) => onChange({ kind: 'bar', bar: Math.max(1, Number((e.target as HTMLInputElement).value) || 1) })}
        />
      )}
      {edge?.kind === 'locator' && (
        <select value={edge.name} onChange={(e) => onChange({ kind: 'locator', name: (e.target as HTMLSelectElement).value })}>
          {locators.map((l, i) => (
            <option key={i} value={l.name}>
              {l.name}
            </option>
          ))}
        </select>
      )}
    </span>
  );
}

const edgeText = (e: RangeEdge | null, end: string) => (!e ? end : e.kind === 'bar' ? `t. ${e.bar}` : e.name);

/** One-line summary for the folded "Nastavení" row: "1/16 · trioly · tónina auto · t. 1 – konec". */
export function notationSummary(s: Settings): string {
  const rhythm = [s.quantize.triplets && 'trioly', s.quantize.swing && 'swing'].filter(Boolean).join(', ') || 'bez triol';
  const key = s.keyOverride ? keyName(s.keyOverride.fifths, s.keyOverride.mode) : 'tónina auto';
  return `${s.quantize.binaryDiv === 8 ? '1/32' : '1/16'} · ${rhythm} · ${key} · ${edgeText(s.range.from, 't. 1')} – ${edgeText(s.range.to, 'konec')}`;
}

/** Summary for the folded "Titulní strana" row; `null` title = missing. */
export function titleSummary(s: Settings): { text: string; missing: boolean } {
  const rest = `v${s.version} · ${s.language === 'cs' ? 'česky' : 'anglicky'}`;
  return s.title.trim() ? { text: `${s.title.trim()} · ${rest}`, missing: false } : { text: `chybí titul · ${rest}`, missing: true };
}

export function SettingsPanel({ settings: s, locators, onChange, part }: Props & { part: 'notation' | 'title' }) {
  const set = (patch: Partial<Settings>) => onChange({ ...s, ...patch });
  const q = (patch: Partial<Settings['quantize']>) => set({ quantize: { ...s.quantize, ...patch } });
  const text = (k: 'title' | 'composer' | 'arranger', placeholder = '') => (
    <input value={s[k]} placeholder={placeholder} onChange={(e) => set({ [k]: (e.target as HTMLInputElement).value } as Partial<Settings>)} />
  );
  const field = (label: string, control: ComponentChildren, cls = 'field') => (
    <label class={cls}>
      <span class="field-label">{label}</span>
      {control}
    </label>
  );
  const sw = (label: string, checked: boolean, on: (v: boolean) => void) => (
    <label class="switch">
      <input type="checkbox" checked={checked} onChange={(e) => on((e.target as HTMLInputElement).checked)} />
      <span class="switch-track">
        <span class="switch-thumb" />
      </span>
      {label}
    </label>
  );
  if (part === 'title')
    return (
      <div class="settings">
        {field('Titul', text('title', 'Název skladby'), 'field wide')}
        {field('Hudba', text('composer'))}
        {field('Aranž', text('arranger'))}
        {field(
          'Verze',
          <input
            type="number"
            min={1}
            value={s.version}
            onChange={(e) => set({ version: Math.max(1, Math.round(Number((e.target as HTMLInputElement).value) || 1)) })}
          />,
        )}
        {field(
          'Jazyk partitury',
          <select value={s.language} onChange={(e) => set({ language: (e.target as HTMLSelectElement).value as Settings['language'] })}>
            <option value="en">Angličtina</option>
            <option value="cs">Čeština</option>
          </select>,
        )}
      </div>
    );
  return (
    <div class="settings">
      {field(
        'Kvantizační mřížka',
        <select value={s.quantize.binaryDiv} onChange={(e) => q({ binaryDiv: Number((e.target as HTMLSelectElement).value) as 4 | 8 })}>
          <option value={4}>1/16</option>
          <option value={8}>1/32</option>
        </select>,
      )}
      <div class="field rhythm">
        <span class="field-label">Rytmus</span>
        <div class="field switches">
          {sw('Trioly', s.quantize.triplets, (v) => q({ triplets: v }))}
          {sw('Swing', s.quantize.swing, (v) => q({ swing: v }))}
        </div>
      </div>
      <label class="field">
        <span class="field-label">Tónina</span>
        <select
          value={s.keyOverride ? `${s.keyOverride.fifths}:${s.keyOverride.mode}` : 'auto'}
          onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value;
            if (v === 'auto') return set({ keyOverride: null });
            const [f, mode] = v.split(':');
            set({ keyOverride: { fifths: Number(f), mode: mode as 'major' | 'minor' } });
          }}
        >
          <option value="auto">Automaticky</option>
          {KEYS.map((k) => (
            <option key={k.v} value={k.v}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      {field(
        'Zkušební značky',
        <select value={s.rehearsal} onChange={(e) => set({ rehearsal: (e.target as HTMLSelectElement).value as Settings['rehearsal'] })}>
          <option value="letters">Písmena A, B, C…</option>
          <option value="locatorNames">Jména lokátorů</option>
        </select>,
      )}
      <div class="field">
        <span class="field-label">Od</span>
        <EdgeInput edge={s.range.from} locators={locators} allowEnd={false} onChange={(from) => from && set({ range: { ...s.range, from } })} />
      </div>
      <div class="field">
        <span class="field-label">Do</span>
        <EdgeInput edge={s.range.to} locators={locators} allowEnd onChange={(to) => set({ range: { ...s.range, to } })} />
      </div>
    </div>
  );
}
