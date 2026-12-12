import { describe, expect, it } from 'vitest';
import { emptyProfile } from '../../src/core/map/profile';
import { loadProfile, saveProfile, storageKey } from '../../src/web/storage';

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => (m.has(k) ? m.get(k)! : null),
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

describe('profile storage', () => {
  it('round-trips a profile under als2score:profile:<setName>', () => {
    const st = fakeStorage();
    const p = emptyProfile();
    p.parts.push({ id: 'violins', instrumentId: 'violins', name: 'Violins', abbr: 'Vlns.' });
    p.settings.title = 'Global Expansion';
    p.settings.quantize.triplets = false;
    saveProfile('Global Expansion v03', p, st);
    expect(st.getItem(storageKey('Global Expansion v03'))).not.toBeNull();
    expect(storageKey('X')).toBe('als2score:profile:X');
    const back = loadProfile('Global Expansion v03', st)!;
    expect(back.parts).toEqual(p.parts);
    expect(back.settings.title).toBe('Global Expansion');
    expect(back.settings.quantize.triplets).toBe(false);
    expect(back.settings.quantize.minDur.eq(p.settings.quantize.minDur)).toBe(true);
  });

  it('returns null for a missing key', () => {
    expect(loadProfile('nothing', fakeStorage())).toBeNull();
  });

  it('returns null for corrupted JSON', () => {
    const st = fakeStorage();
    st.setItem(storageKey('bad'), '{not json');
    expect(loadProfile('bad', st)).toBeNull();
  });
});
