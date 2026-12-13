/**
 * Arrangement clips → absolute notes (beats, float).
 * Live semantics (verified, docs/notes/als-format.md): CurrentStart/CurrentEnd are arrangement
 * positions; content plays from LoopStart+StartRelative (loop on, wrapping LoopEnd→LoopStart)
 * or linearly from LoopStart (loop off = start marker).
 */
import type { Clip, MidiNote, Track, Warning } from '../model';

export interface RawNote {
  pitch: number;
  start: number;
  end: number;
  velocity: number;
  trackId: string;
}

const EPS = 1e-9;

/** Arrangement segments: [arrStart, arrEnd) plays content [cFrom, cFrom + len). */
function segments(clip: Clip): { arr: number; from: number; to: number }[] {
  const arrStart = clip.currentStart;
  const total = clip.currentEnd - clip.currentStart;
  const { start, end, startRelative, on } = clip.loop;
  if (!on || end - start <= EPS) return [{ arr: arrStart, from: start, to: start + total }];
  const segs: { arr: number; from: number; to: number }[] = [];
  let pos = start + startRelative;
  let t = 0;
  while (t < total - EPS) {
    const segEnd = pos < end - EPS ? end : pos + (end - start); // start marker past loop end: play one loop length
    const len = Math.min(segEnd - pos, total - t);
    segs.push({ arr: arrStart + t, from: pos, to: pos + len });
    t += len;
    pos = start;
  }
  return segs;
}

export function expandClips(track: Track): { notes: RawNote[]; warnings: Warning[] } {
  const notes: RawNote[] = [];
  const warnings: Warning[] = [];
  for (const clip of track.clips) {
    if (clip.disabled) {
      if (clip.notes.length)
        warnings.push({
          code: 'clip-disabled',
          message: `Deactivated clip (${clip.notes.length} notes) skipped`,
          track: track.name,
          beat: clip.currentStart,
        });
      continue;
    }
    const disabled = clip.notes.filter((n) => !n.enabled);
    if (disabled.length)
      warnings.push({
        code: 'note-disabled',
        message: `Deactivated notes skipped: ${disabled.length}`,
        track: track.name,
        beat: clip.currentStart,
      });
    const enabled: MidiNote[] = clip.notes.filter((n) => n.enabled);
    for (const seg of segments(clip)) {
      for (const n of enabled) {
        if (n.time < seg.from - EPS || n.time >= seg.to - EPS) continue;
        const s = seg.arr + (n.time - seg.from);
        const segArrEnd = seg.arr + (seg.to - seg.from);
        notes.push({ pitch: n.pitch, start: s, end: Math.min(s + n.duration, segArrEnd), velocity: n.velocity, trackId: track.id });
      }
    }
  }
  notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  return { notes, warnings };
}
