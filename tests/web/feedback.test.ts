import { describe, expect, it } from 'vitest';
import { emptyProfile } from '../../src/core/map/profile';
import { feedbackBundle } from '../../src/web/feedback';

describe('feedbackBundle', () => {
  it('names the file by date and carries profile, warnings and note – no notes or .als', () => {
    const p = emptyProfile();
    p.settings.title = 'GE';
    const b = feedbackBundle({
      appVersion: '0.1.0',
      now: new Date(2026, 11, 12, 13, 5),
      setName: 'GE v03',
      profile: p,
      warnings: [{ code: 'x', message: 'm', measure: 3 }],
      note: 'Violy t. 12 chybí',
    });
    expect(b.fileName).toBe('als2score-poznamka-2026-12-12.json');
    const j = JSON.parse(b.json);
    expect(Object.keys(j).sort()).toEqual(['appVersion', 'date', 'note', 'profile', 'setName', 'warnings']);
    expect(j.setName).toBe('GE v03');
    expect(j.profile.settings.title).toBe('GE');
    expect(j.profile.settings.quantize.minDur).toEqual({ n: 1, d: 4 });
    expect(j.warnings).toHaveLength(1);
    expect(j.note).toBe('Violy t. 12 chybí');
    expect(j.date.startsWith('2026-12-12')).toBe(true);
  });
});
