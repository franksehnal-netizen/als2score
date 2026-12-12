/** Percussion staves: display positions instead of pitches, roll / density warnings. */
import type { Instrument } from '../instruments/instruments';
import type { Warning } from '../model';
import type { QNote } from '../quantize/quantize';
import { Rational } from '../time/rational';
import type { MeterMap } from './meter';
import type { Measure, Step } from './score';

export interface PercDisplay {
  step: Step;
  octave: number;
  notehead?: 'normal' | 'x';
}

const KIT: [number[], PercDisplay][] = [
  [[35, 36], { step: 'F', octave: 4 }],
  [[38, 40], { step: 'C', octave: 5 }],
  [[42, 44, 46], { step: 'G', octave: 5, notehead: 'x' }],
  [[49, 57], { step: 'A', octave: 5, notehead: 'x' }],
];
const UNMAPPED: PercDisplay = { step: 'E', octave: 4 };
/** MuseScore draws a one-line staff at the F5 position (verified by render, 2026-12-12) */
const ONE_LINE: PercDisplay = { step: 'F', octave: 5 };
const HIT_MAX = Rational.of(1);
/** canonical pitch for single-line instruments (all hits are one sound) */
const SINGLE_PITCH = 71;

export function percussionPart(
  notes: QNote[],
  inst: Instrument,
): { notes: QNote[]; displayMap: Map<number, PercDisplay>; staffLines: 1 | 5; warnings: Warning[] } {
  const displayMap = new Map<number, PercDisplay>();
  const warnings: Warning[] = [];
  if (inst.id !== 'percussion') {
    const out: QNote[] = [];
    for (const n of [...notes].sort((a, b) => a.start.cmp(b.start))) {
      const same = out.find((m) => m.start.eq(n.start));
      if (same) {
        if (n.end.gt(same.end)) same.end = n.end;
      } else out.push({ ...n, pitch: SINGLE_PITCH });
    }
    // one sound: a hit is written until the next one (at most one beat), never past it
    for (let i = 0; i < out.length; i++) {
      const next = out[i + 1]?.start;
      let end = out[i].start.add(HIT_MAX);
      if (next && next.lt(end)) end = next;
      out[i].end = end;
    }
    displayMap.set(SINGLE_PITCH, ONE_LINE);
    return { notes: out, displayMap, staffLines: 1, warnings };
  }
  for (const p of new Set(notes.map((n) => n.pitch))) {
    const hit = KIT.find(([ps]) => ps.includes(p));
    displayMap.set(p, hit ? hit[1] : UNMAPPED);
    if (!hit)
      warnings.push({
        code: 'perc-unmapped',
        message: `Bicí: výška ${p} nemá místo v GM mapě – zapsána na E4, upravit ručně`,
        track: notes.find((n) => n.pitch === p)!.trackId,
      });
  }
  return { notes: notes.map((n) => ({ ...n })), displayMap, staffLines: 5, warnings };
}

/** Replace spelled pitches with percussion display positions (after the accidental pass). */
export function applyPercussionDisplay(measures: Measure[], displayMap: Map<number, PercDisplay>): void {
  for (const m of measures)
    for (const v of m.voices)
      for (const e of v)
        for (const p of e.pitches) {
          p.unpitched = displayMap.get(p.midi) ?? UNMAPPED;
          delete p.accidental;
        }
}

const ROLL_IOI = Rational.of(1, 4);
const ROLL_MIN = 4;
const DENSE = 16;

export function detectRolls(notes: QNote[], meter: MeterMap): Warning[] {
  const warnings: Warning[] = [];
  const byPitch = new Map<number, QNote[]>();
  for (const n of notes) byPitch.set(n.pitch, [...(byPitch.get(n.pitch) ?? []), n]);
  for (const [pitch, ns] of byPitch) {
    ns.sort((a, b) => a.start.cmp(b.start));
    let runStart = 0;
    for (let i = 1; i <= ns.length; i++) {
      const continues = i < ns.length && ns[i].start.sub(ns[i - 1].start).le(ROLL_IOI);
      if (continues) continue;
      if (i - runStart >= ROLL_MIN) {
        const at = ns[runStart].start;
        warnings.push({
          code: 'roll',
          message: `Víření (${i - runStart} úderů výšky ${pitch}) – zapsat jako tremolo ručně`,
          measure: meter.measureAt(at),
          beat: at.toNumber(),
          track: ns[runStart].trackId,
        });
      }
      runStart = i;
    }
  }
  const perMeasure = new Map<number, number>();
  for (const n of notes) {
    const m = meter.measureAt(n.start);
    perMeasure.set(m, (perMeasure.get(m) ?? 0) + 1);
  }
  for (const [measure, count] of [...perMeasure].sort((a, b) => a[0] - b[0]))
    if (count > DENSE)
      warnings.push({ code: 'perc-dense', message: `Takt ${measure}: ${count} úderů – zjednodušit ručně`, measure });
  return warnings.sort((a, b) => (a.measure ?? 0) - (b.measure ?? 0));
}
