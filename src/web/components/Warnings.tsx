/** Warning list (spec §7), grouped by kind; a warning with a measure jumps the preview there. */
import type { Warning } from '../../core/model';
import { groupWarnings } from '../warningGroups';

interface Props {
  warnings: Warning[];
  onJump: (measure: number) => void;
}

/** Small groups of real problems start open; large or informational ones start folded. */
const OPEN_MAX = 5;

export function Warnings({ warnings, onJump }: Props) {
  const groups = groupWarnings(warnings);
  return (
    <section class="warnings">
      <div class="card-head">
        <h2 class="card-title">Warnings</h2>
        <span class="dim">{warnings.length}</span>
      </div>
      {!groups.length && <p class="none">No warnings.</p>}
      {groups.map((g) => (
        <details key={g.code} class={g.info ? 'wgroup info' : 'wgroup'} open={!g.info && g.items.length <= OPEN_MAX}>
          <summary>
            <span class="dot" />
            <span class="lbl">{g.label}</span>
            <span class="count">{g.items.length}</span>
          </summary>
          <ul>
            {g.items.map((w, i) => {
              const where = [w.part ?? w.track, w.measure !== undefined ? `bar ${w.measure}` : null].filter(Boolean).join(' ');
              return (
                <li
                  key={i}
                  class={w.measure !== undefined ? 'jump' : ''}
                  title={w.measure !== undefined ? `${w.code} – click to jump to the bar` : w.code}
                  onClick={() => w.measure !== undefined && onJump(w.measure)}
                >
                  {where && <b>{where}: </b>}
                  {w.message}
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </section>
  );
}
