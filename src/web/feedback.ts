/** "Poznámka pro vývoj" bundle (spec §9): profile + warnings + free note, never notes or the .als itself. */
import { serializeProfile, type Profile } from '../core/map/profile';
import type { Warning } from '../core/model';

const pad = (n: number) => String(n).padStart(2, '0');

export function feedbackBundle(a: {
  appVersion: string;
  now: Date;
  setName: string;
  profile: Profile;
  warnings: Warning[];
  note: string;
}): { fileName: string; json: string } {
  const day = `${a.now.getFullYear()}-${pad(a.now.getMonth() + 1)}-${pad(a.now.getDate())}`;
  const body = {
    appVersion: a.appVersion,
    date: a.now.toISOString(),
    setName: a.setName,
    profile: JSON.parse(serializeProfile(a.profile)),
    warnings: a.warnings,
    note: a.note,
  };
  return { fileName: `als2score-poznamka-${day}.json`, json: JSON.stringify(body, null, 2) };
}
