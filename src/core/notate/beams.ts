/** Beaming by beat: consecutive notes (eighth or shorter) inside one beat share a beam. */
import { Rational } from '../time/rational';
import type { Event, NoteType } from './score';

const LEVELS: Partial<Record<NoteType, number>> = { eighth: 1, '16th': 2, '32nd': 3, '64th': 4 };

export function beamVoice(events: Event[], beatLen: Rational): void {
  let pos = Rational.of(0);
  let group: Event[] = [];
  let groupBeat = -1;
  const flush = () => {
    if (group.length >= 2) {
      const lv = group.map((e) => LEVELS[e.type] ?? 0);
      const maxL = Math.max(...lv);
      group.forEach((e, i) => {
        const beams: NonNullable<Event['beams']> = [];
        for (let L = 1; L <= maxL; L++) {
          if (lv[i] < L) break;
          const prev = i > 0 && lv[i - 1] >= L;
          const next = i < group.length - 1 && lv[i + 1] >= L;
          if (L === 1) beams.push(i === 0 ? 'begin' : i === group.length - 1 ? 'end' : 'continue');
          else if (prev && next) beams.push('continue');
          else if (next) beams.push('begin');
          else if (prev) beams.push('end');
          else beams.push(i === 0 ? 'forward hook' : 'backward hook');
        }
        e.beams = beams;
      });
    }
    group = [];
  };
  for (const e of events) {
    const startBeat = pos.div(beatLen).floor();
    const end = pos.add(e.duration);
    const endsInBeat = end.le(Rational.of(startBeat + 1).mul(beatLen));
    const beamable = e.kind === 'note' && LEVELS[e.type] !== undefined && endsInBeat;
    if (!beamable || startBeat !== groupBeat) flush();
    if (beamable) {
      group.push(e);
      groupBeat = startBeat;
    }
    pos = end;
  }
  flush();
}
