import type { LiveSet, Track } from '../model';
import { normalizeName, type Profile, type TrackMapping } from './profile';

/** Tracks that can carry a part mapping (not groups or returns). */
export function mappableTracks(set: LiveSet): Track[] {
  return set.tracks.filter((t) => t.kind === 'midi' || t.kind === 'audio');
}

const groupKey = (path: string[]) => path.map(normalizeName).join('/');

/**
 * Pairs profile mappings with tracks of a (possibly newer) set, §6.2:
 * (1) Live Id + same name, (2) name + group path, (3) name alone when unique on both sides.
 */
export function matchTracks(
  profile: Profile,
  set: LiveSet,
): { pairs: { mapping: TrackMapping; track: Track }[]; missing: TrackMapping[]; added: Track[] } {
  const tracks = mappableTracks(set);
  const pairOf = new Map<TrackMapping, Track>();
  const used = new Set<Track>();
  const free = () => profile.tracks.filter((m) => !pairOf.has(m));
  const freeTracks = () => tracks.filter((t) => !used.has(t));
  const link = (m: TrackMapping, t: Track) => {
    pairOf.set(m, t);
    used.add(t);
  };

  for (const m of profile.tracks) {
    const t = tracks.find((x) => !used.has(x) && x.id === m.key.liveId && normalizeName(x.name) === normalizeName(m.key.name));
    if (t) link(m, t);
  }

  const uniquePass = (key: (name: string, path: string[]) => string) => {
    const ms = free();
    const ts = freeTracks();
    for (const m of ms) {
      const k = key(m.key.name, m.key.groupPath);
      const sameM = ms.filter((x) => key(x.key.name, x.key.groupPath) === k);
      const sameT = ts.filter((x) => key(x.name, x.groupPath) === k);
      if (sameM.length === 1 && sameT.length === 1) link(m, sameT[0]);
    }
  };
  uniquePass((name, path) => `${normalizeName(name)}|${groupKey(path)}`);
  uniquePass((name) => normalizeName(name));

  return {
    pairs: profile.tracks.filter((m) => pairOf.has(m)).map((m) => ({ mapping: m, track: pairOf.get(m)! })),
    missing: free(),
    added: freeTracks(),
  };
}
