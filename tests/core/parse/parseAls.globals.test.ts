import { describe, expect, it } from 'vitest';
import { parseAls } from '../../../src/core/parse/parseAls';
import { makeAls } from '../../helpers/makeAls';

describe('parseAls – tempo', () => {
  it('uses Manual tempo without automation', () => {
    expect(parseAls(makeAls({ version: 12, tempo: 130, tracks: [] })).tempo).toEqual([{ time: 0, bpm: 130 }]);
  });
  it('maps the sentinel event to time 0 (Live 10 MasterTrack)', () => {
    const s = parseAls(
      makeAls({
        version: 10,
        tempo: 120,
        tracks: [],
        tempoEnvelope: [
          { time: -63072000, value: 127 },
          { time: 64, value: 127 },
          { time: 64, value: 135 },
        ],
      }),
    );
    expect(s.tempo).toEqual([
      { time: 0, bpm: 127 },
      { time: 64, bpm: 127 },
      { time: 64, bpm: 135 },
    ]);
  });
  it('reads MainTrack automation (Live 12)', () => {
    const s = parseAls(makeAls({ version: 12, tempo: 100, tracks: [], tempoEnvelope: [{ time: -63072000, value: 136 }] }));
    expect(s.tempo).toEqual([{ time: 0, bpm: 136 }]);
  });
});

describe('parseAls – time signatures', () => {
  it('decodes the default time signature', () => {
    expect(parseAls(makeAls({ version: 12, timeSig: [6, 8], tracks: [] })).timeSigs).toEqual([{ time: 0, num: 6, den: 8 }]);
  });
  it('reads time signature changes and drops repeats', () => {
    const s = parseAls(
      makeAls({
        version: 12,
        tracks: [],
        timeSigEnvelope: [
          { time: -63072000, num: 4, den: 4 },
          { time: 8, num: 3, den: 4 },
          { time: 11, num: 3, den: 4 },
          { time: 14, num: 6, den: 8 },
        ],
      }),
    );
    expect(s.timeSigs).toEqual([
      { time: 0, num: 4, den: 4 },
      { time: 8, num: 3, den: 4 },
      { time: 14, num: 6, den: 8 },
    ]);
  });
});

describe('parseAls – locators and scale', () => {
  it('sorts locators by time', () => {
    const s = parseAls(
      makeAls({
        version: 12,
        tracks: [],
        locators: [
          { time: 32, name: 'B' },
          { time: 0, name: 'A' },
        ],
      }),
    );
    expect(s.locators).toEqual([
      { time: 0, name: 'A' },
      { time: 32, name: 'B' },
    ]);
  });
  it('returns null scale when the set is not in key', () => {
    expect(parseAls(makeAls({ version: 12, tracks: [] })).scale).toBeNull();
    expect(parseAls(makeAls({ version: 10, tracks: [] })).scale).toBeNull();
  });
  it('reads Live 12 scale when in key', () => {
    expect(parseAls(makeAls({ version: 12, tracks: [], scale: { root: 2, nameIndex: 1 } })).scale).toEqual({
      root: 2,
      name: 'Minor',
    });
  });
});
