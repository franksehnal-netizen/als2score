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
    <div class="warnings">
      <h3>Varování ({warnings.length})</h3>
      {groups.map((g) => (
        <details key={g.code} class={g.info ? 'wgroup info' : 'wgroup'} open={!g.info && g.items.length <= OPEN_MAX}>
          <summary>
            {g.info ? 'ℹ' : '⚠'} {g.label} <span class="count">{g.items.length}</span>
          </summary>
          <ul>
            {g.items.map((w, i) => {
              const where = [w.part ?? w.track, w.measure !== undefined ? `t. ${w.measure}` : null].filter(Boolean).join(' ');
              return (
                <li
                  key={i}
                  class={w.measure !== undefined ? 'jump' : ''}
                  title={w.code}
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
    </div>
  );
}
