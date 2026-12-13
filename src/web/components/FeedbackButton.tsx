/** Header button "Poznámka pro vývoj" (spec §7/§9): saves a JSON bundle Frank/Míša send back to the developer. */
import { useState } from 'preact/hooks';
import type { Profile } from '../../core/map/profile';
import type { Warning } from '../../core/model';
import { download } from '../download';
import { feedbackBundle } from '../feedback';

interface Props {
  setName: string;
  profile: Profile;
  warnings: Warning[];
}

export function FeedbackButton({ setName, profile, warnings }: Props) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const save = () => {
    const b = feedbackBundle({ appVersion: __APP_VERSION__, now: new Date(), setName, profile, warnings, note });
    download(b.fileName, b.json, 'application/json');
    setOpen(false);
    setNote('');
  };
  return (
    <span class="feedback">
      <button class="link" onClick={() => setOpen(!open)}>
        Poznámka pro vývoj
      </button>
      {open && (
        <div class="feedback-pop">
          <p class="dim">Co je špatně a kde (part, takt)? Uloží se profil, varování a tahle poznámka – žádné noty ani .als.</p>
          <textarea rows={5} value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} />
          <div class="row">
            <button onClick={() => setOpen(false)}>Zrušit</button>
            <button class="primary" onClick={save} disabled={!note.trim()}>
              Uložit poznámku
            </button>
          </div>
        </div>
      )}
    </span>
  );
}
