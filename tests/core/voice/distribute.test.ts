import { describe, expect, it } from 'vitest';
import type { QNote } from '../../../src/core/quantize/quantize';
import { Rational } from '../../../src/core/time/rational';
import { distribute, mergeTracksIntoPart } from '../../../src/core/voice/distribute';

const R = (n: number, d = 1) => Rational.of(n, d);
const q = (pitch: number, start: number, end: number, trackId = 't'): QNote => ({
  pitch,
  start: R(start),
  end: R(end),
  velocity: 100,
  trackId,
});
const pitches = (ns: QNote[] | undefined) => (ns ?? []).map((n) => n.pitch);

describe('distribute', () => {
  it('split: chord top-down to targets, single note only to the first', () => {
    const r = distribute([q(67, 0, 1), q(64, 0, 1), q(60, 0, 1), q(72, 1, 2)], ['tpt2', 'tpt3', 'tbn1'], 'split');
    expect(pitches(r.byPart.get('tpt2'))).toEqual([67, 72]);
    expect(pitches(r.byPart.get('tpt3'))).toEqual([64]);
    expect(pitches(r.byPart.get('tbn1'))).toEqual([60]);
    expect(r.warnings).toEqual([]);
  });

  it('split: more tones than targets → last target gets the rest as a chord', () => {
    const r = distribute([q(72, 0, 1), q(67, 0, 1), q(64, 0, 1), q(60, 0, 1)], ['a', 'b'], 'split');
    expect(pitches(r.byPart.get('a'))).toEqual([72]);
    expect(pitches(r.byPart.get('b'))).toEqual([67, 64, 60]);
    expect(r.warnings.map((w) => w.code)).toEqual(['split-overflow']);
  });

  it('double: every note to every target', () => {
    const r = distribute([q(60, 0, 1), q(64, 0, 1)], ['a', 'b'], 'double');
    expect(pitches(r.byPart.get('a'))).toEqual([60, 64]);
    expect(pitches(r.byPart.get('b'))).toEqual([60, 64]);
  });

  it('octaves: top to first, bottom to second; non-octave interval warns', () => {
    const r = distribute([q(72, 0, 1), q(60, 0, 1)], ['vln1', 'vln2'], 'octaves');
    expect(pitches(r.byPart.get('vln1'))).toEqual([72]);
    expect(pitches(r.byPart.get('vln2'))).toEqual([60]);
    expect(r.warnings).toEqual([]);
    const w = distribute([q(72, 0, 1), q(69, 0, 1)], ['vln1', 'vln2'], 'octaves');
    expect(w.warnings.map((x) => x.code)).toEqual(['octaves-not-octave']);
  });

  it('notes are copied, not shared between targets', () => {
    const r = distribute([q(60, 0, 1)], ['a', 'b'], 'double');
    expect(r.byPart.get('a')![0]).not.toBe(r.byPart.get('b')![0]);
  });
});

describe('mergeTracksIntoPart', () => {
  it('technique change between non-overlapping tracks inserts pizz. / trem. and tremolo flags', () => {
    const r = mergeTracksIntoPart(
      [
        { trackId: 'p', priority: 0, articulation: 'pizz', notes: [q(67, 0, 1, 'p'), q(69, 2, 3, 'p')] },
        { trackId: 'tr', priority: 1, articulation: 'trem', notes: [q(67, 4, 8, 'tr')] },
      ],
      'chord',
    );
    expect(r.directions.map((d) => [d.at.toNumber(), d.text])).toEqual([
      [0, 'pizz.'],
      [4, 'trem.'],
    ]);
    expect(r.notes.filter((n) => n.tremolo).map((n) => n.start.toNumber())).toEqual([4]);
    expect(r.notes.find((n) => n.trackId === 'p')!.tremolo).toBeFalsy();
    expect(r.warnings).toEqual([]);
  });

  it('returning from pizz to a plain track writes arco', () => {
    const r = mergeTracksIntoPart(
      [
        { trackId: 'p', priority: 0, articulation: 'pizz', notes: [q(67, 0, 1, 'p')] },
        { trackId: 'a', priority: 1, articulation: null, notes: [q(67, 4, 5, 'a')] },
      ],
      'chord',
    );
    expect(r.directions.map((d) => d.text)).toEqual(['pizz.', 'arco']);
  });

  it('overlap that fits two voices is merged without technique text', () => {
    const r = mergeTracksIntoPart(
      [
        { trackId: 'a', priority: 0, articulation: null, notes: [q(72, 0, 4, 'a')] },
        { trackId: 'b', priority: 1, articulation: 'pizz', notes: [q(60, 0, 1, 'b'), q(62, 1, 2, 'b')] },
      ],
      'chord',
    );
    expect(r.notes).toHaveLength(3);
    expect(r.warnings).toEqual([]);
    expect(r.directions).toEqual([]);
  });

  it('three simultaneous tracks with different rhythms: worst priority dropped', () => {
    const r = mergeTracksIntoPart(
      [
        { trackId: 'a', priority: 0, articulation: null, notes: [q(76, 0, 4, 'a')] },
        { trackId: 'b', priority: 1, articulation: null, notes: [q(67, 0, 2, 'b'), q(69, 2, 4, 'b')] },
        { trackId: 'c', priority: 2, articulation: null, notes: [q(60, 0, 1, 'c'), q(62, 1, 3, 'c'), q(64, 3, 4, 'c')] },
      ],
      'chord',
    );
    expect(r.notes.map((n) => n.trackId).sort()).toEqual(['a', 'b', 'b']);
    expect(r.warnings.length).toBeGreaterThan(0);
    expect(new Set(r.warnings.map((w) => w.code))).toEqual(new Set(['overlap-dropped']));
    expect(r.warnings.every((w) => w.track === 'c')).toBe(true);
  });
});
