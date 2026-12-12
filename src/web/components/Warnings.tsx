/** Warning list (spec §7); a warning with a measure jumps the preview there. */
import type { Warning } from '../../core/model';

interface Props {
  warnings: Warning[];
  onJump: (measure: number) => void;
}

export function Warnings({ warnings, onJump }: Props) {
  const sorted = [...warnings].sort((a, b) => (a.measure ?? 0) - (b.measure ?? 0));
  return (
    <div class="warnings">
      <h3>Varování ({warnings.length})</h3>
      <ul>
        {sorted.map((w, i) => {
          const where = [w.part ?? w.track, w.measure !== undefined ? `t. ${w.measure}` : null].filter(Boolean).join(' ');
          return (
            <li
              key={i}
              class={w.measure !== undefined ? 'jump' : ''}
              title={w.code}
              onClick={() => w.measure !== undefined && onJump(w.measure)}
            >
              ⚠ {where && <b>{where}: </b>}
              {w.message}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
