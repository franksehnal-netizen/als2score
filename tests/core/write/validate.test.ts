import { describe, expect, it } from 'vitest';
import type { Event, Score } from '../../../src/core/notate/score';
import { Rational } from '../../../src/core/time/rational';
import { validateScore } from '../../../src/core/write/validate';

const whole = Rational.of(4);
const rest = (staff: 1 | 2, voice: number): Event => ({ kind: 'rest', pitches: [], duration: whole, type: 'whole', dots: 0, wholeMeasureRest: true, staff, voice });
const note = (staff: 1 | 2, voice: number, tie: 'start' | 'stop'): Event => ({
  kind: 'note',
  pitches: [{ step: 'C', alter: 0, octave: 3, midi: 48, ...(tie === 'start' ? { tieStart: true } : { tieStop: true }) }],
  duration: whole,
  type: 'whole',
  dots: 0,
  staff,
  voice,
});

describe('validateScore ties', () => {
  it('pairs ties by voice number even when a secondary voice appears only in one measure', () => {
    const score: Score = {
      title: '', composer: '', arranger: '', groups: [],
      parts: [
        {
          id: 'P1', name: 'Piano', abbr: 'Pno.', staves: 2, clefs: [{ sign: 'G', line: 2 }, { sign: 'F', line: 4 }],
          measures: [
            { number: 1, length: whole, voices: [[rest(1, 1)], [note(2, 5, 'start')]], directions: [] },
            { number: 2, length: whole, voices: [[rest(1, 1)], [rest(1, 2)], [note(2, 5, 'stop')]], directions: [] },
          ],
        },
      ],
    };
    expect(validateScore(score)).toEqual([]);
  });
});
