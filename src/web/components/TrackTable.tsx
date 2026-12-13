/** Step 1 of the UI (spec §7): tracks grouped by Live groups → status / parts / distribute / note. */
import { INSTRUMENTS } from '../../core/instruments/instruments';
import type { Distribute, PartDef, Profile, Status, TrackMapping } from '../../core/map/profile';
import type { TrackSummary } from '../reconcile';

interface Props {
  tracks: TrackSummary[];
  profile: Profile;
  added: Set<string>;
  onChange: (p: Profile) => void;
}

/** Status values stay Míša's OK / SAMPLE / X (spec §3.1.1); the labels say what they do. */
const STATUSES: { v: Status; label: string }[] = [
  { v: 'OK', label: 'In score' },
  { v: 'SAMPLE', label: 'Sample only' },
  { v: 'X', label: 'Excluded' },
];
const DISTRIBUTES: { v: Distribute; label: string }[] = [
  { v: 'split', label: 'split' },
  { v: 'double', label: 'double' },
  { v: 'octaves', label: 'octaves' },
];

function newPart(profile: Profile, instrumentId: string): PartDef {
  const inst = INSTRUMENTS.find((i) => i.id === instrumentId)!;
  const same = profile.parts.filter((p) => p.instrumentId === instrumentId);
  if (!same.length) return { id: inst.id, instrumentId, name: inst.en, abbr: inst.abbr };
  let n = same.length + 1;
  while (profile.parts.some((p) => p.id === `${inst.id}-${n}`)) n++;
  return { id: `${inst.id}-${n}`, instrumentId, name: inst.en, abbr: inst.abbr, number: n };
}

export function partLabel(p: PartDef): string {
  return p.number ? `${p.abbr} ${p.number}` : p.abbr;
}

function PartPicker({ m, profile, update }: { m: TrackMapping; profile: Profile; update: (m: TrackMapping, parts?: PartDef[]) => void }) {
  const toggle = (id: string) =>
    update({ ...m, targets: m.targets.includes(id) ? m.targets.filter((x) => x !== id) : [...m.targets, id] });
  const add = (instrumentId: string) => {
    if (!instrumentId) return;
    const p = newPart(profile, instrumentId);
    update({ ...m, status: 'OK', targets: [...m.targets, p.id] }, [...profile.parts, p]);
  };
  const summary = m.targets.length
    ? m.targets.map((id) => profile.parts.find((p) => p.id === id)).filter(Boolean).map((p) => partLabel(p!)).join(', ')
    : '–';
  return (
    <details class="picker">
      <summary>{summary}</summary>
      <div class="picker-body">
        {profile.parts.map((p) => (
          <label key={p.id}>
            <input type="checkbox" checked={m.targets.includes(p.id)} onChange={() => toggle(p.id)} /> {partLabel(p)} <span class="dim">{p.name}</span>
          </label>
        ))}
        <select value="" onChange={(e) => add((e.target as HTMLSelectElement).value)}>
          <option value="">+ new part…</option>
          {INSTRUMENTS.map((i) => (
            <option key={i.id} value={i.id}>
              {i.en} / {i.cs}
            </option>
          ))}
        </select>
      </div>
    </details>
  );
}

export function TrackTable({ tracks, profile, added, onChange }: Props) {
  const byId = new Map(profile.tracks.map((m) => [m.key.liveId, m]));
  const update = (m: TrackMapping, parts?: PartDef[]) =>
    onChange({ ...profile, parts: parts ?? profile.parts, tracks: profile.tracks.map((x) => (x.key.liveId === m.key.liveId ? m : x)) });

  const groups: { path: string; rows: TrackSummary[] }[] = [];
  for (const t of tracks) {
    const path = t.groupPath.join(' › ') || '(no group)';
    const g = groups[groups.length - 1];
    if (g && g.path === path) g.rows.push(t);
    else groups.push({ path, rows: [t] });
  }

  return (
    <table class="tracks sm">
      <thead>
        <tr>
          <th>Track</th>
          <th title="In score = written out · Sample only = stays in the recording, not in the score · Excluded = left out">Status</th>
          <th>Parts</th>
          <th>Distribute</th>
          <th>Note</th>
        </tr>
      </thead>
      {groups.map((g) => (
        <tbody key={g.path}>
          <tr class="group">
            <td colSpan={5}>{g.path}</td>
          </tr>
          {g.rows.map((t) => {
            const m = byId.get(t.id);
            if (!m) return null;
            return (
              <tr key={t.id} class={`st-${m.status}`}>
                <td class="tname">
                  {t.name}
                  {t.muted && <span class="tag">mute</span>}
                  {added.has(t.id) && <span class="tag new">new</span>}
                  <span class="dim"> {t.noteCount} notes</span>
                  {m.status !== 'OK' && m.reason && <span class="reason">{m.reason}</span>}
                </td>
                <td class="c-status">
                  <select value={m.status} aria-label="Status" onChange={(e) => update({ ...m, status: (e.target as HTMLSelectElement).value as Status })}>
                    {STATUSES.map((s) => (
                      <option key={s.v} value={s.v}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td class="c-parts">
                  <PartPicker m={m} profile={profile} update={update} />
                </td>
                <td class={m.targets.length < 2 ? 'c-dist none' : 'c-dist'}>
                  {m.targets.length < 2 ? (
                    <span class="dim">–</span>
                  ) : (
                    <select
                      aria-label="Distribute"
                      value={m.distribute}
                      onChange={(e) => update({ ...m, distribute: (e.target as HTMLSelectElement).value as Distribute })}
                    >
                      {DISTRIBUTES.map((d) => (
                        <option key={d.v} value={d.v}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
                <td class="c-note">
                  <input class="note" placeholder="Note" aria-label="Note" value={m.note} onChange={(e) => update({ ...m, note: (e.target as HTMLInputElement).value })} />
                </td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </table>
  );
}
