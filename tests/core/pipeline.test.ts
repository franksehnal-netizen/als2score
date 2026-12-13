import { describe, expect, it } from 'vitest';
import type { MidiNote } from '../../src/core/model';
import { suggestProfile } from '../../src/core/map/suggest';
import { parseAls } from '../../src/core/parse/parseAls';
import { extendShortNotes, runPipeline } from '../../src/core/pipeline';
import type { QNote } from '../../src/core/quantize/quantize';
import { Rational } from '../../src/core/time/rational';
import { makeAls } from '../helpers/makeAls';
import { xsdErrors } from '../helpers/xsd';

const n = (pitch: number, time: number, duration: number): MidiNote => ({ pitch, time, duration, velocity: 100, enabled: true });
const clip = (notes: MidiNote[]) => [{ time: 0, currentEnd: 16, loop: { start: 0, end: 16, on: false }, notes }];

function fixture() {
  const set = parseAls(
    makeAls({
      version: 12,
      tempo: 120,
      tempoEnvelope: [
        { time: 0, value: 120 },
        { time: 8, value: 120 },
        { time: 8, value: 100 },
      ],
      locators: [
        { time: 4, name: 'A' },
        { time: 8, name: 'B' },
      ],
      tracks: [
        { id: 1, kind: 'group', name: '10 BRASS' },
        {
          id: 2, kind: 'midi', name: '11 Brass Stacatto', groupId: 1,
          clips: clip([
            n(0, 0, 0.1), n(67, 0, 1), n(64, 0, 1), n(60, 0, 1),
            n(72, 2, 1),
            n(2, 4, 0.1), n(69, 4, 1), n(65, 4, 1), n(62, 4, 1),
          ]),
        },
        { id: 3, kind: 'group', name: '20 STRINGS' },
        { id: 4, kind: 'midi', name: '21 Violins Pizz', groupId: 3, clips: clip([0, 1, 2, 3].map((t) => n(67, t, 0.25))) },
        { id: 5, kind: 'midi', name: '22 Violins Trem', groupId: 3, clips: clip([n(67, 8, 4)]) },
        { id: 6, kind: 'midi', name: '30 Piano', clips: clip([n(48, 0, 2), n(76, 0, 2), n(79, 2, 2), n(43, 2, 2)]) },
      ],
    }),
  );
  const profile = suggestProfile(set);
  const tpt = (num: number) => ({ id: `tpt${num}`, instrumentId: 'trumpet', name: 'Trumpet in B♭', abbr: 'Tpt.', number: num });
  const piano = profile.parts.find((p) => p.instrumentId === 'piano')!;
  const violins = { ...profile.parts.find((p) => p.instrumentId === 'violins')!, number: 1 };
  profile.parts = [tpt(2), tpt(3), { id: 'tbn1', instrumentId: 'trombone', name: 'Trombone', abbr: 'Tbn.', number: 1 }, piano, violins];
  const brass = profile.tracks.find((t) => t.key.name === '11 Brass Stacatto')!;
  Object.assign(brass, { status: 'OK', targets: ['tpt2', 'tpt3', 'tbn1'], distribute: 'split', keyswitchBelow: 36, voiceMode: 'voices' });
  profile.settings.title = 'Pipeline Test';
  return { set, profile };
}

describe('runPipeline', () => {
  const { set, profile } = fixture();
  const r = runPipeline(set, profile);

  it('writes the five parts in profile (orchestral) order with display names', () => {
    expect(r.score.parts.map((p) => p.name)).toEqual(['Trumpet in B♭ 2', 'Trumpet in B♭ 3', 'Trombone 1', 'Piano', 'Violins I']);
    expect(r.fileName).toBe('ZlinCity_MUS_PipelineTest_FullScore_v01.musicxml');
  });

  it('removes keyswitches with a warning and splits the brass chord top-down', () => {
    expect(r.warnings.some((w) => w.code === 'keyswitch')).toBe(true);
    const firstPitches = (i: number) =>
      r.score.parts[i].measures[0].voices[0].find((e) => e.kind === 'note')!.pitches.map((p) => p.midi);
    // trumpets are written a major second up
    expect(firstPitches(0)).toEqual([69]);
    expect(firstPitches(1)).toEqual([66]);
    expect(firstPitches(2)).toEqual([60]);
  });

  it('writes pizz. / trem. techniques, piano on two staves, transposition', () => {
    expect(r.musicxml).toContain('<words>pizz.</words>');
    expect(r.musicxml).toContain('<words>trem.</words>');
    expect(r.musicxml).toContain('<staves>2</staves>');
    expect(r.musicxml).toContain('<chromatic>-2</chromatic>');
    expect(r.musicxml).toContain('<tremolo type="single">3</tremolo>');
  });

  it('writes tempo marks and rehearsal letters on the first part', () => {
    const top = r.score.parts[0].measures;
    expect(top[0].directions.find((d) => d.kind === 'tempo')?.bpm).toBe(120);
    expect(top[2].directions.find((d) => d.kind === 'tempo')?.bpm).toBe(100);
    expect(top[1].directions.find((d) => d.kind === 'rehearsal')?.text).toBe('A');
    expect(top[2].directions.find((d) => d.kind === 'rehearsal')?.text).toBe('B');
  });

  it('has no invariant warnings and validates against the XSD', async () => {
    expect(r.warnings.filter((w) => w.code === 'invariant')).toEqual([]);
    expect(await xsdErrors(r.musicxml)).toEqual([]);
  });

  it('keeps a part without notes as rests', () => {
    const p2 = fixture();
    p2.profile.parts.push({ id: 'fl', instrumentId: 'flute', name: 'Flute', abbr: 'Fl.' });
    const r2 = runPipeline(p2.set, p2.profile);
    const fl = r2.score.parts.find((p) => p.name === 'Flute')!;
    expect(fl.measures.length).toBe(r2.score.parts[0].measures.length);
    expect(fl.measures.every((m) => m.voices[0].every((e) => e.kind === 'rest'))).toBe(true);
  });
});

describe('runPipeline – key', () => {
  // D major material: D F# A, A C# E, G B D
  const dMajor = [62, 66, 69, 69, 73, 76, 67, 71, 74].map((p, i) => n(p, Math.floor(i / 3) * 2, 2));
  const build = (scale?: { root: number; nameIndex: number }) => {
    const set = parseAls(makeAls({ version: 12, tempo: 120, scale, tracks: [{ id: 1, kind: 'midi', name: 'Violins', clips: clip(dMajor) }] }));
    const profile = suggestProfile(set);
    profile.tracks.forEach((t) => (t.status = 'OK'));
    return runPipeline(set, profile);
  };
  const fifths = (r: ReturnType<typeof runPipeline>) => r.score.parts[0].measures[0].keyFifths;

  it("treats Live's default C major scale as unknown and estimates the key", () => {
    const r = build({ root: 0, nameIndex: 0 });
    expect(fifths(r)).toBe(2);
    expect(r.warnings.find((w) => w.code === 'key-auto')?.message).toMatch(/D major/);
  });
  it('honours a non-default Live scale', () => {
    expect(fifths(build({ root: 9, nameIndex: 0 }))).toBe(3);
  });
});

describe('runPipeline – range start', () => {
  it('keeps a note held across the range start, cut to the start, with a warning', () => {
    const set = parseAls(makeAls({ version: 12, tempo: 120, tracks: [{ id: 1, kind: 'midi', name: 'Violins', clips: clip([n(67, 6, 8)]) }] }));
    const profile = suggestProfile(set);
    profile.tracks.forEach((t) => (t.status = 'OK'));
    profile.settings.range = { from: { kind: 'bar', bar: 3 }, to: { kind: 'bar', bar: 4 } };
    const r = runPipeline(set, profile);
    const m = r.score.parts[0].measures;
    expect(m[0].voices[0][0].kind).toBe('note');
    expect(m[1].voices[0][0].kind).toBe('note');
    expect(r.warnings.some((w) => w.code === 'range-held')).toBe(true);
  });
});

describe('runPipeline – off-grid tempo automation', () => {
  it('keeps <divisions> small when tempo points are off the note grid', () => {
    const set = parseAls(
      makeAls({
        version: 12,
        tempo: 120,
        tempoEnvelope: [
          { time: 0, value: 120 },
          { time: 5.1237, value: 120 },
          { time: 9.7311, value: 96 },
          { time: 11.0417, value: 131 },
          { time: 13.3779, value: 88 },
        ],
        tracks: [{ id: 1, kind: 'midi', name: 'Violins', clips: clip([n(67, 0, 16)]) }],
      }),
    );
    const profile = suggestProfile(set);
    profile.tracks.forEach((t) => (t.status = 'OK'));
    const r = runPipeline(set, profile);
    const div = Number(/<divisions>(\d+)<\/divisions>/.exec(r.musicxml)![1]);
    expect(div).toBeLessThanOrEqual(48);
    expect(r.musicxml).toMatch(/accel\.|rit\./);
  });
});

describe('runPipeline – triplet timing outside quarter-beat meters', () => {
  for (const ts of [[6, 8], [2, 2], [3, 8]] as [number, number][]) {
    it(`writes only representable binary values in ${ts[0]}/${ts[1]}`, () => {
      const third = 1 / 3;
      const set = parseAls(
        makeAls({ version: 12, tempo: 120, timeSig: ts, tracks: [{ id: 1, kind: 'midi', name: 'Violins', clips: clip([n(67, 0, third), n(69, third, third), n(71, 2 * third, third), n(72, 1, 1)]) }] }),
      );
      const profile = suggestProfile(set);
      profile.tracks.forEach((t) => (t.status = 'OK'));
      const r = runPipeline(set, profile);
      const events = r.score.parts[0].measures.flatMap((m) => m.voices.flat());
      for (const e of events) {
        expect(e.duration.d % 3, `duration ${e.duration.n}/${e.duration.d}`).not.toBe(0);
        expect(e.tuplet).toBeUndefined();
      }
    });
  }
});

describe('extendShortNotes', () => {
  const q = (pitch: number, s: number, e: number): QNote => ({ pitch, start: Rational.fromFloat(s, 96), end: Rational.fromFloat(e, 96), velocity: 100, trackId: 't' });
  it('lengthens short notes to the next onset, at most one beat', () => {
    const out = extendShortNotes([q(67, 0, 0.25), q(67, 0.5, 0.75), q(67, 3, 3.25)], Rational.of(1));
    expect(out.map((x) => [x.start.toNumber(), x.end.toNumber()])).toEqual([
      [0, 0.5],
      [0.5, 1.5],
      [3, 4],
    ]);
  });
  it('chord tones keep a common end', () => {
    const out = extendShortNotes([q(67, 0, 0.25), q(64, 0, 0.25), q(67, 2, 2.25)], Rational.of(1));
    expect(out.slice(0, 2).map((x) => x.end.toNumber())).toEqual([1, 1]);
  });
});

describe('runPipeline beat-end fill', () => {
  it('an eighth followed by an eighth rest is written as a quarter', () => {
    const set = parseAls(makeAls({ version: 12, tempo: 120, tracks: [{ id: 1, kind: 'midi', name: 'Violins', clips: clip([n(67, 1, 0.5), n(69, 2, 1)]) }] }));
    const profile = suggestProfile(set);
    profile.tracks.forEach((t) => (t.status = 'OK'));
    const evs = runPipeline(set, profile).score.parts[0].measures[0].voices[0].map((e) => `${e.kind === 'rest' ? 'r' : 'n'}:${e.duration.toString()}`);
    expect(evs).toEqual(['r:1', 'n:1', 'n:1', 'r:1']);
  });
});

describe('runPipeline percussion durations', () => {
  it('a single-line hit keeps its one-beat cap (no legato tie into a sixteenth)', () => {
    const set = parseAls(makeAls({ version: 12, tempo: 120, tracks: [{ id: 1, kind: 'midi', name: '40 Tam-tam', clips: clip([n(52, 0, 0.125), n(52, 1.25, 0.125)]) }] }));
    const profile = suggestProfile(set);
    const tt = profile.tracks.find((t) => t.key.name === '40 Tam-tam')!;
    Object.assign(tt, { status: 'OK', targets: [profile.parts[0].id] });
    const part = runPipeline(set, profile).score.parts[0];
    expect(profile.parts[0].instrumentId).toBe('tamtam');
    const evs = part.measures[0].voices[0].map((e) => `${e.kind === 'rest' ? 'r' : 'n'}:${e.duration.toString()}`);
    expect(evs.slice(0, 2)).toEqual(['n:1', 'r:1/4']);
  });
});

describe('runPipeline warning locations', () => {
  const { set, profile } = fixture();
  const r = runPipeline(set, profile);

  it('names the track, not its Live id, in note-level warnings', () => {
    expect(r.warnings.find((w) => w.code === 'keyswitch')?.track).toBe('11 Brass Stacatto');
    const ids = new Set(set.tracks.map((t) => t.id));
    expect(r.warnings.filter((w) => w.track !== undefined && ids.has(w.track) && !set.tracks.some((t) => t.name === w.track))).toEqual([]);
  });

  it('warns when the title is empty (score and file would be called "Score")', () => {
    expect(r.warnings.some((w) => w.code === 'title-missing')).toBe(false);
    const p2 = { ...profile, settings: { ...profile.settings, title: '' } };
    expect(runPipeline(set, p2).warnings.some((w) => w.code === 'title-missing')).toBe(true);
  });
});
