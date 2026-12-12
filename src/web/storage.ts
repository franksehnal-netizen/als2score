/** Profile persistence in the browser (spec §6.2: localStorage, key = set name). */
import { parseProfile, serializeProfile, type Profile } from '../core/map/profile';

export const storageKey = (setName: string) => `als2score:profile:${setName}`;

const defaultStorage = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);

export function saveProfile(setName: string, p: Profile, storage: Storage | null = defaultStorage()): void {
  try {
    storage?.setItem(storageKey(setName), serializeProfile(p));
  } catch {
    /* quota exceeded or storage disabled – profile simply isn't remembered */
  }
}

export function loadProfile(setName: string, storage: Storage | null = defaultStorage()): Profile | null {
  const json = storage?.getItem(storageKey(setName));
  if (json == null) return null;
  const { profile, warnings } = parseProfile(json);
  return warnings.some((w) => w.code === 'profile-json') ? null : profile;
}
