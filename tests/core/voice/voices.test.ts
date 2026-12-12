import { describe, expect, it } from 'vitest';
import type { QNote } from '../../../src/core/quantize/quantize';
import { r, Rational } from '../../../src/core/time/rational';
import { legatoTrim } from '../../../src/core/voice/legato';
import { assignVoices } from '../../../src/core/voice/voices';

const q = (pitch: number, s: Rational, e: Rational, trackId = 't'): QNote => ({ pitch, start: s, end: e, velocity: 100, trackId });
const show = (v: QNote[]) => v.map((n) => `${n.pitch}@${n.start}-${n.end}`);

describe('legatoTrim', () => {
  it('cuts a small legato overlap at the next onset', () => {
    const out = legatoTrim([q(60, r(0), r(6, 5)), q(62, r(1), r(2))], r(1, 2));
    expect(show(out)).toEqual(['60@0-1', '62@1-2']);
  });
  it('keeps an overlap at or above the threshold', () => {
    const out = legatoTrim([q(60, r(0), r(9, 5)), q(62, r(1), r(2))], r(1, 2));
    expect(show(out)).toEqual(['60@0-9/5', '62@1-2']);
  });
});

describe('assignVoices', () => {
  it('keeps equal-length simultaneous notes as one chord (chord mode)', () => {
    const { voices } = assignVoices([q(60, r(0), r(1)), q(64, r(0), r(1))], 'chord');
    expect(voices).toHaveLength(1);
    expect(show(voices[0])).toEqual(['64@0-1', '60@0-1']);
  });
  it('puts an overlapping note with a different end into voice 2', () => {
    const { voices } = assignVoices([q(67, r(0), r(2)), q(60, r(1), r(2))], 'chord');
    expect(voices.map(show)).toEqual([['67@0-2'], ['60@1-2']]);
  });
  it('splits chords into top line and rest (voices mode)', () => {
    const { voices } = assignVoices([q(60, r(0), r(1)), q(64, r(0), r(1)), q(67, r(0), r(1))], 'voices');
    expect(voices.map(show)).toEqual([['67@0-1'], ['64@0-1', '60@0-1']]);
  });
  it('merges unisons from different tracks (a2)', () => {
    const { voices } = assignVoices([q(60, r(0), r(1), 'a'), q(60, r(0), r(1), 'b')], 'a2');
    expect(voices.map(show)).toEqual([['60@0-1']]);
  });
  it('drops a third overlapping layer with a warning', () => {
    const { voices, warnings } = assignVoices([q(72, r(0), r(4)), q(67, r(1), r(4)), q(60, r(2), r(3))], 'chord');
    expect(voices).toHaveLength(2);
    expect(warnings.map((w) => w.code)).toEqual(['voice-overflow']);
  });
  it('reports where divisi begins after a single line', () => {
    const { divAt } = assignVoices([q(60, r(0), r(1)), q(64, r(1), r(2)), q(67, r(1), r(2))], 'chord');
    expect(divAt.map(String)).toEqual(['1']);
  });
});
