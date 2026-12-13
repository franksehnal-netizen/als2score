import { describe, expect, it } from 'vitest';
import { emptyProfile, type TrackMapping } from '../../src/core/map/profile';
import { reconcile, type TrackSummary } from '../../src/web/reconcile';

const tr = (id: string, name: string, groupPath: string[] = []): TrackSummary => ({ id, name, groupPath, noteCount: 1, muted: false });
const mp = (liveId: string, name: string, targets: string[], groupPath: string[] = []): TrackMapping => ({
  key: { liveId, name, groupPath },
  status: targets.length ? 'OK' : 'X',
  targets,
  distribute: 'split',
  articulation: null,
  octaveShift: 0,
  keyswitchBelow: null,
  voiceMode: 'chord',
  note: '',
});

describe('reconcile', () => {
  it('keeps stored mappings (re-keyed to the current set), adds suggested ones for new tracks, reports missing', () => {
    const stored = emptyProfile();
    stored.parts = [{ id: 'violins', instrumentId: 'violins', name: 'Violins', abbr: 'Vlns.' }];
    stored.tracks = [mp('10', '33 Violins Melody', ['violins']), mp('99', 'Gone Track', [])];
    stored.settings.title = 'GE';

    const suggested = emptyProfile();
    suggested.parts = [
      { id: 'violins', instrumentId: 'violins', name: 'Violins', abbr: 'Vlns.' },
      { id: 'flute', instrumentId: 'flute', name: 'Flute', abbr: 'Fl.' },
    ];
    suggested.tracks = [mp('11', '34 Violins Melody', ['violins']), mp('12', 'Flute', ['flute'])];

    // track renumbered by Live (33 → 34) and got a new Id: matched by normalized name
    const tracks = [tr('11', '34 Violins Melody'), tr('12', 'Flute')];
    const r = reconcile(stored, suggested, tracks);

    expect(r.profile.settings.title).toBe('GE');
    expect(r.profile.tracks.map((m) => m.key.liveId)).toEqual(['11', '12']);
    expect(r.profile.tracks[0].targets).toEqual(['violins']);
    expect(r.profile.tracks[0].key.name).toBe('34 Violins Melody');
    expect(r.profile.tracks[1].targets).toEqual(['flute']);
    expect(r.profile.parts.map((p) => p.id)).toEqual(['violins', 'flute']);
    expect(r.added).toEqual(['12']);
    expect(r.missing.map((m) => m.key.name)).toEqual(['Gone Track']);
  });

  it('takes the reason from the suggestion and drops auto reasons older versions saved as the note', () => {
    const stored = emptyProfile();
    stored.tracks = [
      { ...mp('1', 'Dulcimer', []), note: 'nerozpoznaný nástroj' },
      { ...mp('2', 'Harp', []), note: 'ask Míša' },
    ];
    const suggested = emptyProfile();
    suggested.tracks = [
      { ...mp('1', 'Dulcimer', []), reason: 'unrecognized instrument' },
      { ...mp('2', 'Harp', []), reason: 'unrecognized instrument' },
    ];
    const r = reconcile(stored, suggested, [tr('1', 'Dulcimer'), tr('2', 'Harp')]);
    expect(r.profile.tracks.map((m) => [m.note, m.reason])).toEqual([
      ['', 'unrecognized instrument'],
      ['ask Míša', 'unrecognized instrument'],
    ]);
  });
});
