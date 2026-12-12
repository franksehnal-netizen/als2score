/** Step 2 of the UI (spec §7): quantize grid, triplets, swing, key, marks, range, title block, language. */
import type { RangeEdge, Settings } from '../../core/map/profile';
import type { Locator } from '../../core/model';

interface Props {
  settings: Settings;
  locators: Locator[];
  onChange: (s: Settings) => void;
}

const MAJOR = ['Ces', 'Ges', 'Des', 'As', 'Es', 'B', 'F', 'C', 'G', 'D', 'A', 'E', 'H', 'Fis', 'Cis'];
const MINOR = ['as', 'es', 'b', 'f', 'c', 'g', 'd', 'a', 'e', 'h', 'fis', 'cis', 'gis', 'dis', 'ais'];

export function keyName(fifths: number, mode: 'major' | 'minor'): string {
  return mode === 'major' ? `${MAJOR[fifths + 7]} dur` : `${MINOR[fifths + 7]} moll`;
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
        <option value="bar">takt</option>
        {locators.length > 0 && <option value="locator">lokátor</option>}
        {allowEnd && <option value="end">konec</option>}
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

export function SettingsPanel({ settings: s, locators, onChange }: Props) {
  const set = (patch: Partial<Settings>) => onChange({ ...s, ...patch });
  const q = (patch: Partial<Settings['quantize']>) => set({ quantize: { ...s.quantize, ...patch } });
  const text = (k: 'title' | 'composer' | 'arranger', placeholder = '') => (
    <input value={s[k]} placeholder={placeholder} onChange={(e) => set({ [k]: (e.target as HTMLInputElement).value } as Partial<Settings>)} />
  );
  return (
    <div class="settings">
      <label>
        mřížka{' '}
        <select value={s.quantize.binaryDiv} onChange={(e) => q({ binaryDiv: Number((e.target as HTMLSelectElement).value) as 4 | 8 })}>
          <option value={4}>1/16</option>
          <option value={8}>1/32</option>
        </select>
      </label>
      <label>
        <input type="checkbox" checked={s.quantize.triplets} onChange={(e) => q({ triplets: (e.target as HTMLInputElement).checked })} /> trioly
      </label>
      <label>
        <input type="checkbox" checked={s.quantize.swing} onChange={(e) => q({ swing: (e.target as HTMLInputElement).checked })} /> swing
      </label>
      <label>
        tónina{' '}
        <select
          value={s.keyOverride ? `${s.keyOverride.fifths}:${s.keyOverride.mode}` : 'auto'}
          onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value;
            if (v === 'auto') return set({ keyOverride: null });
            const [f, mode] = v.split(':');
            set({ keyOverride: { fifths: Number(f), mode: mode as 'major' | 'minor' } });
          }}
        >
          <option value="auto">auto</option>
          {KEYS.map((k) => (
            <option key={k.v} value={k.v}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        značky{' '}
        <select value={s.rehearsal} onChange={(e) => set({ rehearsal: (e.target as HTMLSelectElement).value as Settings['rehearsal'] })}>
          <option value="letters">písmena A, B, C…</option>
          <option value="locatorNames">jména lokátorů</option>
        </select>
      </label>
      <label>
        od <EdgeInput edge={s.range.from} locators={locators} allowEnd={false} onChange={(from) => from && set({ range: { ...s.range, from } })} />
      </label>
      <label>
        do <EdgeInput edge={s.range.to} locators={locators} allowEnd onChange={(to) => set({ range: { ...s.range, to } })} />
      </label>
      <label>titul {text('title', 'název skladby')}</label>
      <label>hudba {text('composer')}</label>
      <label>aranž {text('arranger')}</label>
      <label>
        verze{' '}
        <input
          type="number"
          min={1}
          value={s.version}
          onChange={(e) => set({ version: Math.max(1, Math.round(Number((e.target as HTMLInputElement).value) || 1)) })}
        />
      </label>
      <label>
        jazyk{' '}
        <select value={s.language} onChange={(e) => set({ language: (e.target as HTMLSelectElement).value as Settings['language'] })}>
          <option value="en">EN</option>
          <option value="cs">CZ</option>
        </select>
      </label>
    </div>
  );
}
