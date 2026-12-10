/** Arrangement clips → absolute notes (beats, float). */
import type { Track, Warning } from '../model';

export interface RawNote {
  pitch: number;
  start: number;
  end: number;
  velocity: number;
  trackId: string;
}

const EPS = 1e-9;

export function expandClips(track: Track): { notes: RawNote[]; warnings: Warning[] } {
  const notes: RawNote[] = [];
  const warnings: Warning[] = [];
  for (const clip of track.clips) {
    const arrStart = clip.currentStart;
    const arrEnd = clip.currentEnd;
    // content position that sounds at arrStart (loop off: start marker = LoopStart)
    const contentStart = clip.loop.on ? clip.loop.start + clip.loop.startRelative : clip.loop.start;
    for (const n of clip.notes) {
      const s = arrStart + (n.time - contentStart);
      if (s < arrStart - EPS || s >= arrEnd - EPS) continue;
      notes.push({ pitch: n.pitch, start: s, end: Math.min(s + n.duration, arrEnd), velocity: n.velocity, trackId: track.id });
    }
  }
  notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  return { notes, warnings };
}
