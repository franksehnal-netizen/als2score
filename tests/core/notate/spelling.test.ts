import { describe, expect, it } from 'vitest';
import { estimateKey, keyFromScale } from '../../../src/core/notate/keyEstimate';
import { spell } from '../../../src/core/notate/spelling';
import type { QNote } from '../../../src/core/quantize/quantize';
import { r } from '../../../src/core/time/rational';

const name = (p: { step: string; alter: number; octave: number }) =>
  `${p.step}${p.alter === 1 ? '#' : p.alter === -1 ? 'b' : p.alter === 0 ? '' : `(${p.alter})`}${p.octave}`;
const major = (fifths: number) => ({ fifths, mode: 'major' as const });
const minor = (fifths: number) => ({ fifths, mode: 'minor' as const });

describe('spell', () => {
  it('uses the key signature: F major B♭', () => {
    expect(spell([70], major(-1)).map(name)).toEqual(['Bb4']);
  });
  it('raises the leading tone in minor: D minor C♯', () => {
    expect(spell([61], minor(-1)).map(name)).toEqual(['C#4']);
  });
  it('spells ascending chromatic steps with sharps', () => {
    expect(spell([60, 61, 62], major(0)).map(name)).toEqual(['C4', 'C#4', 'D4']);
  });
  it('spells descending chromatic steps with flats', () => {
    expect(spell([62, 61, 60], major(0)).map(name)).toEqual(['D4', 'Db4', 'C4']);
  });
  it('keeps octave correct around B♯/C♭', () => {
    expect(spell([60], major(7)).map(name)).toEqual(['B#3']);
    expect(spell([71], major(-7)).map(name)).toEqual(['Cb5']);
  });
  it('chooses E♭ over D♯ out of context in C major', () => {
    expect(spell([63], major(0)).map(name)).toEqual(['Eb4']);
  });
});

describe('key', () => {
  const qn = (pitch: number, s: number, d = 1): QNote => ({ pitch, start: r(s), end: r(s + d), velocity: 100, trackId: 't' });
  it('estimates D minor from scale and triads', () => {
    const notes = [62, 64, 65, 67, 69, 70, 61, 62, 62, 65, 69, 62, 65, 69, 57, 61, 64, 62].map((p, i) => qn(p, i, p === 62 ? 2 : 1));
    expect(estimateKey(notes)).toEqual(minor(-1));
  });
  it('estimates C major', () => {
    const notes = [60, 62, 64, 65, 67, 69, 71, 72, 60, 64, 67, 60, 65, 69, 67, 71, 74, 60].map((p, i) => qn(p, i, p % 12 === 0 ? 2 : 1));
    expect(estimateKey(notes)).toEqual(major(0));
  });
  it('maps Live scale information', () => {
    expect(keyFromScale({ root: 2, name: 'Minor' })).toEqual(minor(-1));
    expect(keyFromScale({ root: 9, name: 'Major' })).toEqual(major(3));
    expect(keyFromScale({ root: 0, name: 'Dorian' })).toBeNull();
  });
});
