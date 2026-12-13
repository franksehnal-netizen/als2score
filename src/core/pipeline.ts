/** End-to-end: Live Set + mapping profile → Score → MusicXML (spec §5). */
import { findInstrument, type Instrument } from './instruments/instruments';
import { matchTracks } from './map/matchTracks';
import type { PartDef, Profile, TrackMapping } from './map/profile';
import type { LiveSet, Track, Warning } from './model';
import { rehearsalMarks, resolveRange, tempoDirections } from './notate/directions';
import { estimateKey, keyFromScale, keyName, type Key } from './notate/keyEstimate';
import { MeterMap, type MeasureSpan } from './notate/meter';
import { notateStaff } from './notate/part';
import { applyPercussionDisplay, detectRolls, percussionPart } from './notate/percussion';
import type { Direction, Event, Measure, PartScore, Score } from './notate/score';
import { transposeKey } from './notate/spelling';
import { applyAccidentals } from './notate/accidentals';
import { expandClips, type RawNote } from './prepare/expandClips';
import { applyOctaveShift, checkRange, removeKeyswitches } from './prepare/filters';
import { quantize, type QNote } from './quantize/quantize';
import { Rational } from './time/rational';
import { distribute, mergeTracksIntoPart, type TrackStream } from './voice/distribute';
import { beatEndFill, legatoFill, legatoTrim } from './voice/legato';
import { splitHands } from './voice/pianoSplit';
import type { VoiceMode } from './voice/voices';
import { writeMusicXml } from './write/musicxml';
import { buildPartGroups, outputFileName, partNames } from './write/parts';
import { validateScore } from './write/validate';

const MAX_DEN = 960;
const rat = (x: number) => Rational.fromFloat(x, MAX_DEN);
/** raw notes starting this much before the range start are kept for quantization */
const RANGE_SLACK = 1 / 16;
const LEGATO_MAX_OVERLAP = Rational.of(1, 2);
/** gaps up to a 1/16 before the next onset are written legato (instrument sustainGap overrides) */
const LEGATO_FILL_GAP = 1 / 4;
/** a rest of at most half a beat before the next beat is absorbed by the note (beatEndFill) */
const BEAT_END_GAP = Rational.of(1, 2);
const SHORT_ARTICULATIONS =new Set(['pizz', 'stacc', 'spicc']);
const SHORT_CAP = Rational.of(1);

/** Short (pizz/stacc) notes are lengthened to the next onset, at most `cap`, so they don't read as rest clutter. */
export function extendShortNotes(notes: QNote[], cap: Rational): QNote[] {
  const starts = [...new Set(notes.map((n) => n.start.toNumber()))].sort((a, b) => a - b);
  const startOf = new Map(notes.map((n) => [n.start.toNumber(), n.start]));
  return notes.map((n) => {
    const idx = starts.indexOf(n.start.toNumber());
    const next = idx + 1 < starts.length ? startOf.get(starts[idx + 1])! : null;
    let target = n.start.add(cap);
    if (next && next.lt(target)) target = next;
    return target.gt(n.end) ? { ...n, end: target } : n;
  });
}

/** Notes held into the range from before it start at the range start (counted in `held`). */
function clipRaw(notes: RawNote[], s: number, e: number): { notes: RawNote[]; held: number } {
  let held = 0;
  const out: RawNote[] = [];
  for (const n of notes) {
    if (n.start >= e) continue;
    if (n.start >= s - RANGE_SLACK) out.push(n.end > e ? { ...n, end: e } : n);
    else if (n.end > s + RANGE_SLACK) {
      held++;
      out.push({ ...n, start: s, end: Math.min(n.end, e) });
    }
  }
  return { notes: out, held };
}

function clipQ(notes: QNote[], s: Rational, e: Rational): QNote[] {
  return notes.filter((n) => !n.start.lt(s) && n.start.lt(e)).map((n) => (n.end.gt(e) ? { ...n, end: e } : n));
}

function lastClipEnd(set: LiveSet): number {
  let end = 4;
  for (const t of set.tracks) if (t.kind === 'midi') for (const c of t.clips) if (!c.disabled) end = Math.max(end, c.currentEnd);
  return end;
}

/** Track → quantized, range-clipped notes ready for distribution. */
function prepareTrack(
  track: Track,
  m: TrackMapping,
  profile: Profile,
  s: Rational,
  e: Rational,
  meter: MeterMap,
): { notes: QNote[]; warnings: Warning[] } {
  const { notes: raw0, warnings } = expandClips(track);
  let raw = applyOctaveShift(raw0, m.octaveShift);
  const ks = removeKeyswitches(raw, m.keyswitchBelow);
  const clipped = clipRaw(ks.notes, s.toNumber(), e.toNumber());
  raw = clipped.notes;
  if (clipped.held)
    warnings.push({
      code: 'range-held',
      message: `Track "${track.name}": ${clipped.held} notes held across the range start – written from the range start`,
      track: track.name,
    });
  const q = quantize(raw, profile.settings.quantize, (b) => meter.quarterBeatAt(b));
  let notes = legatoTrim(q.notes, LEGATO_MAX_OVERLAP);
  if (m.articulation && SHORT_ARTICULATIONS.has(m.articulation)) notes = extendShortNotes(notes, SHORT_CAP);
  return { notes: clipQ(notes, s, e), warnings: [...warnings, ...ks.warnings, ...q.warnings] };
}

interface PartInput {
  part: PartDef;
  streams: TrackStream[];
  voiceMode: VoiceMode | null;
}

function placeDirection(measures: Measure[], spans: MeasureSpan[], d: Direction): void {
  const i = spans.findIndex((sp) => !d.at.lt(sp.start) && d.at.lt(sp.start.add(sp.length)));
  if (i < 0) return;
  measures[i].directions.push({ ...d, at: d.at.sub(spans[i].start) });
}

function assembleMeasures(staves: Event[][][][], meter: MeterMap, keyFifths: number, accidentals: boolean): Measure[] {
  let prevSig = '';
  return meter.measures().map((m, i) => {
    const voices: Event[][] = [];
    for (const staff of staves) {
      const v = staff[i];
      if (accidentals) applyAccidentals(v, keyFifths);
      voices.push(...v);
    }
    const sig = `${m.num}/${m.den}`;
    const measure: Measure = {
      number: m.number,
      length: m.length,
      voices,
      directions: [],
      ...(sig !== prevSig ? { timeSig: [m.num, m.den] as [number, number] } : {}),
      ...(i === 0 ? { keyFifths } : {}),
    };
    prevSig = sig;
    return measure;
  });
}

function buildPart(
  input: PartInput,
  xmlId: string,
  inst: Instrument,
  profile: Profile,
  meter: MeterMap,
  key: Key,
): { part: PartScore; warnings: Warning[] } {
  const { part, streams } = input;
  const warnings: Warning[] = [];
  const names = partNames(part, profile.settings.language);
  const voiceMode = input.voiceMode ?? inst.defaultVoiceMode;
  const fillGap = rat(inst.sustainGap ?? LEGATO_FILL_GAP);
  // legato twice: on the staff (shapes chords/voices) and per voice (a held note over another voice's onset)
  const fill = (ns: QNote[]) => legatoFill(ns, fillGap);
  // pitched staves also hold a note to the beat end over a short rest (percussion sets its own hit lengths)
  const fillPitched = (ns: QNote[]) => beatEndFill(fill(ns), meter, BEAT_END_GAP);
  const vf = { fillGap };
  const base: Omit<PartScore, 'measures'> = {
    id: xmlId,
    name: names.name,
    abbr: names.abbr,
    staves: inst.staves,
    clefs: inst.clefs,
    ...(inst.transpose ? { transpose: inst.transpose } : {}),
    ...(inst.percussion ? { percussion: true } : {}),
  };

  if (inst.percussion) {
    const all = fill(streams.flatMap((s) => s.notes));
    const pp = percussionPart(all, inst);
    warnings.push(...pp.warnings, ...detectRolls(all, meter).map((w) => ({ ...w, part: names.name })));
    const st = notateStaff(pp.notes, meter, { fifths: 0, mode: 'major' }, { voiceMode: 'chord' }); // no per-voice fill: percussionPart sets hit lengths
    warnings.push(...st.warnings);
    const measures = assembleMeasures([st.voicesByMeasure], meter, 0, false);
    applyPercussionDisplay(measures, pp.displayMap);
    return { part: { ...base, ...(pp.staffLines === 1 ? { staffLines: 1 } : {}), measures }, warnings };
  }

  let notes: QNote[];
  let techniques: { at: Rational; text: string }[] = [];
  if (inst.staves === 2) notes = streams.flatMap((s) => s.notes);
  else {
    const merged = mergeTracksIntoPart(streams, voiceMode);
    notes = merged.notes;
    techniques = merged.directions;
    warnings.push(...merged.warnings.map((w) => ({ ...w, part: names.name })));
  }
  warnings.push(...checkRange(notes, inst, names.name, meter));

  const t = inst.transpose;
  const shift = t ? t.chromatic + 12 * (t.octaveChange ?? 0) : 0;
  const written = shift ? notes.map((n) => ({ ...n, pitch: n.pitch - shift })) : notes;
  const wKey: Key = t ? { fifths: transposeKey(key.fifths, t), mode: key.mode } : key;

  let staves: Event[][][][];
  if (inst.staves === 2) {
    const hand = new Map(streams.map((s) => [s.trackId, s.articulation]));
    const rhFixed = written.filter((n) => hand.get(n.trackId) === 'rh');
    const lhFixed = written.filter((n) => hand.get(n.trackId) === 'lh');
    const rest = written.filter((n) => hand.get(n.trackId) !== 'rh' && hand.get(n.trackId) !== 'lh');
    const sp = splitHands(rest, profile.settings.pianoSplit - shift);
    const rh = notateStaff(fillPitched([...rhFixed, ...sp.rh]), meter, wKey, { voiceMode, staff: 1, ...vf });
    const lh = notateStaff(fillPitched([...lhFixed, ...sp.lh]), meter, wKey, { voiceMode, staff: 2, firstVoice: 5, ...vf });
    warnings.push(...rh.warnings, ...lh.warnings);
    staves = [rh.voicesByMeasure, lh.voicesByMeasure];
  } else {
    const st = notateStaff(fillPitched(written), meter, wKey, { voiceMode, ...vf });
    warnings.push(...st.warnings);
    staves = [st.voicesByMeasure];
  }
  const measures = assembleMeasures(staves, meter, wKey.fifths, true);
  const spans = meter.measures();
  for (const d of techniques) placeDirection(measures, spans, { at: d.at, staff: 1, kind: 'technique', text: d.text });
  return { part: { ...base, measures }, warnings };
}

function restPart(base: { id: string; name: string; abbr: string; inst: Instrument }, meter: MeterMap): PartScore {
  const st = notateStaff([], meter, { fifths: 0, mode: 'major' }, { voiceMode: 'chord' });
  const staves = base.inst.staves === 2 ? [st.voicesByMeasure, notateStaff([], meter, { fifths: 0, mode: 'major' }, { voiceMode: 'chord', staff: 2, firstVoice: 5 }).voicesByMeasure] : [st.voicesByMeasure];
  return {
    id: base.id,
    name: base.name,
    abbr: base.abbr,
    staves: base.inst.staves,
    clefs: base.inst.clefs,
    ...(base.inst.transpose ? { transpose: base.inst.transpose } : {}),
    measures: assembleMeasures(staves, meter, 0, false),
  };
}

export function runPipeline(
  set: LiveSet,
  profile: Profile,
): { score: Score; musicxml: string; fileName: string; warnings: Warning[] } {
  const warnings: Warning[] = [...set.warnings];
  const settings = profile.settings;

  const provisional = new MeterMap(set.timeSigs, { startBeat: Rational.of(0), endBeat: rat(lastClipEnd(set)) });
  const range = resolveRange(set, provisional, settings.range);
  warnings.push(...range.warnings);
  const { startBeat, endBeat } = range;
  const meter = new MeterMap(set.timeSigs, { startBeat, endBeat });
  warnings.push(...meter.warnings);

  const partIds = new Set(profile.parts.map((p) => p.id));
  const inputs = new Map<string, PartInput>(profile.parts.map((p) => [p.id, { part: p, streams: [], voiceMode: null }]));
  const { pairs } = matchTracks(profile, set);
  for (const { mapping: m, track } of pairs) {
    if (m.status !== 'OK' || !m.targets.length) continue;
    const targets = m.targets.filter((id) => partIds.has(id));
    if (targets.length < m.targets.length)
      warnings.push({ code: 'unknown-part', message: `Track "${track.name}" points to a part that does not exist`, track: track.name });
    if (!targets.length) continue;
    try {
      const prep = prepareTrack(track, m, profile, startBeat, endBeat, meter);
      warnings.push(...prep.warnings.map((w) => ({ ...w, track: w.track ?? track.name })));
      const dist = distribute(prep.notes, targets, m.distribute);
      warnings.push(...dist.warnings.map((w) => ({ ...w, track: track.name })));
      const priority = profile.tracks.indexOf(m);
      for (const id of targets) {
        const input = inputs.get(id)!;
        input.streams.push({ trackId: track.id, priority, articulation: m.articulation, notes: dist.byPart.get(id) ?? [] });
        if (input.voiceMode === null) input.voiceMode = m.voiceMode;
      }
    } catch (e) {
      warnings.push({ code: 'track-failed', message: `Track "${track.name}" could not be processed: ${(e as Error).message}`, track: track.name });
    }
  }

  const pitched = [...inputs.values()]
    .filter((i) => !findInstrument(i.part.instrumentId).percussion)
    .flatMap((i) => i.streams.flatMap((s) => s.notes));
  const fromScale = set.scale && keyFromScale(set.scale);
  const key: Key = settings.keyOverride ?? fromScale ?? estimateKey(pitched);
  if (!settings.keyOverride)
    warnings.push({
      code: 'key-auto',
      message: `Key auto: ${keyName(key.fifths, key.mode)} (${fromScale ? 'from the scale in Live' : 'estimated from the notes'}) – change it in Settings`,
    });

  const xmlIds = new Map(profile.parts.map((p, i) => [p.id, `P${i + 1}`]));
  const parts: PartScore[] = profile.parts.map((p) => {
    const inst = findInstrument(p.instrumentId);
    const id = xmlIds.get(p.id)!;
    try {
      const r = buildPart(inputs.get(p.id)!, id, inst, profile, meter, key);
      const partName = partNames(p, settings.language).name;
      warnings.push(...r.warnings.map((w) => ({ ...w, part: w.part ?? partName })));
      return r.part;
    } catch (e) {
      const names = partNames(p, settings.language);
      warnings.push({ code: 'part-failed', message: `Part ${names.name} could not be written: ${(e as Error).message}`, part: names.name });
      return restPart({ id, ...names, inst }, meter);
    }
  });

  if (parts.length) {
    const spans = meter.measures();
    const rm = rehearsalMarks(set.locators, meter, settings.rehearsal, startBeat, endBeat);
    warnings.push(...rm.warnings);
    for (const d of [...tempoDirections(set.tempo, startBeat, endBeat), ...rm.directions]) placeDirection(parts[0].measures, spans, d);
  }

  const score: Score = {
    title: settings.title || 'Score',
    composer: settings.composer,
    arranger: settings.arranger,
    parts,
    groups: buildPartGroups(profile.parts).map((g) => ({ ...g, partIds: g.partIds.map((id) => xmlIds.get(id)!) })),
  };
  if (!settings.title.trim())
    warnings.push({ code: 'title-missing', message: 'No title – the score and the file are both named "Score". Fill it in under Title page.' });
  warnings.push(...validateScore(score));
  // note-level warnings carry the Live track id; the user needs the track name
  const trackName = new Map(set.tracks.map((t) => [t.id, t.name]));
  for (const w of warnings) {
    if (w.track !== undefined && trackName.has(w.track)) w.track = trackName.get(w.track);
    if (w.measure === undefined && w.beat !== undefined && w.beat >= startBeat.toNumber() && w.beat < endBeat.toNumber())
      w.measure = meter.measureAt(rat(w.beat));
  }
  return { score, musicxml: writeMusicXml(score), fileName: outputFileName(score.title, settings.version), warnings };
}
