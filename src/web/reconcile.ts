/** Fits a stored/imported profile onto the tracks of the currently open set (spec §6.2). */
import { matchTracks } from '../core/map/matchTracks';
import { isAutoReasonNote } from '../core/map/suggest';
import type { Profile, TrackMapping } from '../core/map/profile';
import type { LiveSet, Locator, Track } from '../core/model';

export interface TrackSummary {
  id: string;
  name: string;
  groupPath: string[];
  noteCount: number;
  muted: boolean;
}

/** What the Worker sends to the UI instead of the (large) LiveSet. Only mappable tracks, in set order. */
export interface LiveSetSummary {
  name: string;
  tracks: TrackSummary[];
  locators: Locator[];
}

function asSet(tracks: TrackSummary[]): LiveSet {
  return {
    creator: '',
    tempo: [],
    timeSigs: [],
    locators: [],
    scale: null,
    warnings: [],
    tracks: tracks.map(
      (t, index): Track => ({ ...t, kind: 'midi', groupId: null, clips: [], index }),
    ),
  };
}

/**
 * Stored mappings are paired with the set's tracks (Id → name + groups → name) and re-keyed to them;
 * tracks without a stored mapping get the suggested one. Mappings that found no track are reported as missing.
 */
export function reconcile(
  stored: Profile,
  suggested: Profile,
  tracks: TrackSummary[],
): { profile: Profile; added: string[]; missing: TrackMapping[] } {
  const set = asSet(tracks);
  const { pairs, missing } = matchTracks(stored, set);
  const byTrack = new Map(pairs.map((p) => [p.track.id, p.mapping]));
  const suggestedBy = new Map(matchTracks(suggested, set).pairs.map((p) => [p.track.id, p.mapping]));

  const parts = [...stored.parts];
  const partIds = new Set(parts.map((p) => p.id));
  const added: string[] = [];
  const out: TrackMapping[] = [];
  for (const t of tracks) {
    const key = { liveId: t.id, name: t.name, groupPath: [...t.groupPath] };
    const m = byTrack.get(t.id);
    const s = suggestedBy.get(t.id);
    if (m) {
      // the reason is always the current suggestion's; a reason an older version left in `note` goes
      out.push({ ...m, key, note: isAutoReasonNote(m.note) ? '' : m.note, reason: s?.reason });
      continue;
    }
    if (!s) continue;
    added.push(t.id);
    out.push({ ...s, key });
    for (const id of s.targets) {
      const def = suggested.parts.find((p) => p.id === id);
      if (def && !partIds.has(id)) {
        parts.push(def);
        partIds.add(id);
      }
    }
  }
  return { profile: { ...stored, parts, tracks: out }, added, missing };
}
