import { describe, expect, it } from 'vitest';
import type { LiveSet } from '../../../src/core/model';
import { rehearsalMarks, resolveRange, tempoDirections } from '../../../src/core/notate/directions';
import { MeterMap } from '../../../src/core/notate/meter';
import { Rational } from '../../../src/core/time/rational';

const R = (n: number) => Rational.of(n);
const meter = (end = 200) => new MeterMap([], { startBeat: R(0), endBeat: R(end) });

describe('tempoDirections', () => {
  it('Review Focus 5: value valid at range start, then the jump', () => {
    const tempo = [{ time: 0, bpm: 127 }, { time: 64, bpm: 127 }, { time: 64, bpm: 135 }];
    const d = tempoDirections(tempo, R(32), R(128));
    const out = new MeterMap([], { startBeat: R(32), endBeat: R(128) });
    expect(d.map((x) => [x.kind, x.bpm, out.measureAt(x.at)])).toEqual([
      ['tempo', 127, 1],
      ['tempo', 135, 9],
    ]);
  });

  it('a ramp writes rit. at its start and the target tempo at its end', () => {
    const tempo = [{ time: 0, bpm: 120 }, { time: 16, bpm: 120 }, { time: 32, bpm: 100 }];
    const d = tempoDirections(tempo, R(0), R(64));
    expect(d.map((x) => [x.at.toNumber(), x.kind, x.kind === 'tempo' ? x.bpm : x.text])).toEqual([
      [0, 'tempo', 120],
      [16, 'words', 'rit.'],
      [32, 'tempo', 100],
    ]);
  });

  it('rising ramp writes accel.; bpm is rounded', () => {
    const d = tempoDirections([{ time: 0, bpm: 99.6 }, { time: 8, bpm: 120.2 }], R(0), R(32));
    expect(d.map((x) => (x.kind === 'tempo' ? x.bpm : x.text))).toEqual([100, 'accel.', 120]);
  });

  it('interpolates inside a ramp at the range start', () => {
    const d = tempoDirections([{ time: 0, bpm: 100 }, { time: 16, bpm: 120 }], R(8), R(32));
    expect(d[0]).toMatchObject({ kind: 'tempo', bpm: 110 });
  });
});

describe('rehearsalMarks', () => {
  it('letters on barlines; start of range unmarked; off-beat snaps and collisions move on', () => {
    const locs = [{ time: 0, name: 'Intro' }, { time: 32, name: 'Verse' }, { time: 33.5, name: 'Hit' }];
    const r = rehearsalMarks(locs, meter(), 'letters', R(0), R(100));
    expect(r.directions.map((d) => [d.text, meter().measureAt(d.at)])).toEqual([
      ['A', 9],
      ['B', 10],
    ]);
    expect(r.warnings.map((w) => w.code).sort()).toEqual(['rehearsal-collision', 'rehearsal-offbeat']);
    expect(r.directions.every((d) => d.kind === 'rehearsal')).toBe(true);
  });

  it('locatorNames mode uses the locator text; out-of-range locators are skipped', () => {
    const r = rehearsalMarks([{ time: 16, name: 'Chorus' }, { time: 400, name: 'Late' }], meter(), 'locatorNames', R(0), R(100));
    expect(r.directions.map((d) => d.text)).toEqual(['Chorus']);
  });

  it('letters continue past Z with AA', () => {
    const locs = Array.from({ length: 28 }, (_, i) => ({ time: (i + 1) * 4, name: `L${i}` }));
    const r = rehearsalMarks(locs, meter(), 'letters', R(0), R(200));
    expect(r.directions.slice(24).map((d) => d.text)).toEqual(['Y', 'Z', 'AA', 'AB']);
  });
});

describe('resolveRange', () => {
  const set = {
    tracks: [
      {
        id: '1', kind: 'midi', name: 'x', groupId: null, groupPath: [], muted: false, index: 0,
        clips: [{ time: 0, currentStart: 0, currentEnd: 90, loop: { start: 0, end: 90, startRelative: 0, on: false }, disabled: false, notes: [] }],
      },
    ],
    locators: [{ time: 40, name: 'B' }, { time: 18, name: 'Off' }],
  } as unknown as LiveSet;

  it('default: bar 1 to the end of the last clip', () => {
    const r = resolveRange(set, meter(), { from: { kind: 'bar', bar: 1 }, to: null });
    expect([r.startBeat.toNumber(), r.endBeat.toNumber(), r.warnings]).toEqual([0, 90, []]);
  });

  it('from locator B to bar 20; numbering restarts at 1', () => {
    const r = resolveRange(set, meter(), { from: { kind: 'locator', name: 'B' }, to: { kind: 'bar', bar: 20 } });
    expect([r.startBeat.toNumber(), r.endBeat.toNumber()]).toEqual([40, 80]);
    const out = new MeterMap([], r);
    expect(out.measureAt(r.startBeat)).toBe(1);
  });

  it('off-barline locator aligns to the previous barline with a warning', () => {
    const r = resolveRange(set, meter(), { from: { kind: 'locator', name: 'Off' }, to: null });
    expect(r.startBeat.toNumber()).toBe(16);
    expect(r.warnings.map((w) => w.code)).toEqual(['range-offbar']);
  });

  it('missing locator falls back to the default with a warning', () => {
    const r = resolveRange(set, meter(), { from: { kind: 'locator', name: 'Nope' }, to: null });
    expect(r.startBeat.toNumber()).toBe(0);
    expect(r.warnings.map((w) => w.code)).toEqual(['range-locator-missing']);
  });
});
