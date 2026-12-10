/** Builds a minimal synthetic .als (gzip XML) with the element layout verified on Live 10.1.43 / 12.4.16. */
import { gzipSync, strToU8 } from 'fflate';
import type { MidiNote } from '../../src/core/model';

export interface AlsClipSpec {
  /** arrangement start (= CurrentStart) */
  time: number;
  /** arrangement end, default time + 4 */
  currentEnd?: number;
  loop?: { start: number; end: number; startRelative?: number; on: boolean };
  disabled?: boolean;
  notes?: MidiNote[];
}
export interface AlsTrackSpec {
  id: number;
  kind: 'midi' | 'group' | 'audio';
  name: string;
  groupId?: number;
  muted?: boolean;
  clips?: AlsClipSpec[];
  /** clips placed in take lanes (not played) */
  takeLaneClips?: AlsClipSpec[];
  /** clips placed in session slots (ignored) */
  sessionClips?: AlsClipSpec[];
}
export interface AlsSpec {
  version: 10 | 12;
  tempo?: number;
  /** encoded like Live: (num-1) + 99*log2(den) */
  timeSig?: [number, number];
  tracks: AlsTrackSpec[];
  locators?: { time: number; name: string }[];
  /** Live 12: root + scale index (0 Major, 1 Minor); inKey true */
  scale?: { root: number; nameIndex: number };
  tempoEnvelope?: { time: number; value: number }[];
  timeSigEnvelope?: { time: number; num: number; den: number }[];
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const v = (tag: string, value: string | number | boolean) => `<${tag} Value="${esc(String(value))}" />`;

export const encodeTimeSig = (num: number, den: number) => num - 1 + 99 * Math.log2(den);

function clipXml(c: AlsClipSpec, id: number): string {
  const end = c.currentEnd ?? c.time + 4;
  const loop = c.loop ?? { start: 0, end: end - c.time, on: false };
  const byPitch = new Map<number, MidiNote[]>();
  for (const n of c.notes ?? []) byPitch.set(n.pitch, [...(byPitch.get(n.pitch) ?? []), n]);
  let kt = 0;
  const keyTracks = [...byPitch.entries()]
    .map(
      ([pitch, ns]) =>
        `<KeyTrack Id="${kt++}"><Notes>${ns
          .map(
            (n) =>
              `<MidiNoteEvent Time="${n.time}" Duration="${n.duration}" Velocity="${n.velocity}" OffVelocity="64"${
                n.enabled === undefined ? '' : ` IsEnabled="${n.enabled}"`
              } />`,
          )
          .join('')}</Notes>${v('MidiKey', pitch)}</KeyTrack>`,
    )
    .join('');
  return `<MidiClip Id="${id}" Time="${c.time}">${v('LomId', 0)}${v('CurrentStart', c.time)}${v('CurrentEnd', end)}<Loop>${v(
    'LoopStart',
    loop.start,
  )}${v('LoopEnd', loop.end)}${v('StartRelative', loop.startRelative ?? 0)}${v('LoopOn', loop.on)}${v(
    'OutMarker',
    loop.end,
  )}</Loop>${v('Name', '')}<TimeSignature><TimeSignatures><RemoteableTimeSignature Id="0">${v('Numerator', 4)}${v(
    'Denominator',
    4,
  )}${v('Time', 0)}</RemoteableTimeSignature></TimeSignatures></TimeSignature>${v('Disabled', !!c.disabled)}<Notes><KeyTracks>${keyTracks}</KeyTracks></Notes></MidiClip>`;
}

function trackXml(t: AlsTrackSpec): string {
  const tag = t.kind === 'midi' ? 'MidiTrack' : t.kind === 'group' ? 'GroupTrack' : 'AudioTrack';
  let cid = 1;
  const clips = (t.clips ?? []).map((c) => clipXml(c, cid++)).join('');
  const takes = (t.takeLaneClips ?? []).length
    ? `<TakeLanes><TakeLanes><TakeLane Id="0"><ClipAutomation><Events>${t.takeLaneClips!
        .map((c) => clipXml(c, cid++))
        .join('')}</Events></ClipAutomation></TakeLane></TakeLanes></TakeLanes>`
    : '';
  const session = (t.sessionClips ?? []).map((c) => clipXml(c, cid++)).join('');
  const seq =
    t.kind === 'midi'
      ? `<MainSequencer><ClipSlotList><ClipSlot Id="0"><ClipSlot><Value>${session}</Value></ClipSlot></ClipSlot></ClipSlotList><ClipTimeable><ArrangerAutomation><Events>${clips}</Events></ArrangerAutomation></ClipTimeable></MainSequencer>`
      : '';
  return `<${tag} Id="${t.id}">${v('LomId', 0)}<Name>${v('EffectiveName', t.name)}${v('UserName', t.name)}</Name>${v(
    'TrackGroupId',
    t.groupId ?? -1,
  )}${takes}<DeviceChain><Mixer><Speaker>${v('Manual', !t.muted)}</Speaker></Mixer>${seq}</DeviceChain></${tag}>`;
}

export function makeAlsXml(spec: AlsSpec): string {
  const creator = spec.version === 12 ? 'Ableton Live 12.4.16' : 'Ableton Live 10.1.43';
  const main = spec.version === 12 ? 'MainTrack' : 'MasterTrack';
  const ts = spec.timeSig ?? [4, 4];
  const tempoEnv = spec.tempoEnvelope?.length
    ? `<AutomationEnvelope Id="0"><EnvelopeTarget>${v('PointeeId', 8)}</EnvelopeTarget><Automation><Events>${spec.tempoEnvelope
        .map((e, i) => `<FloatEvent Id="${i}" Time="${e.time}" Value="${e.value}" />`)
        .join('')}</Events></Automation></AutomationEnvelope>`
    : '';
  const tsEnv = spec.timeSigEnvelope?.length
    ? `<AutomationEnvelope Id="1"><EnvelopeTarget>${v('PointeeId', 10)}</EnvelopeTarget><Automation><Events>${spec.timeSigEnvelope
        .map((e, i) => `<EnumEvent Id="${i}" Time="${e.time}" Value="${encodeTimeSig(e.num, e.den)}" />`)
        .join('')}</Events></Automation></AutomationEnvelope>`
    : '';
  const scale =
    spec.version === 12
      ? `<ScaleInformation>${v('Root', spec.scale?.root ?? 0)}${v('Name', spec.scale?.nameIndex ?? 0)}</ScaleInformation>${v(
          'InKey',
          !!spec.scale,
        )}`
      : `<ScaleInformation>${v('RootNote', 0)}${v('Name', 'Major')}</ScaleInformation>`;
  const locs = (spec.locators ?? [])
    .map((l, i) => `<Locator Id="${i}">${v('LomId', 0)}${v('Time', l.time)}${v('Name', l.name)}${v('Annotation', '')}</Locator>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<Ableton MajorVersion="5" MinorVersion="12.0_12402" Creator="${creator}" Revision="x"><LiveSet>${v('NextPointeeId', 100)}<Tracks>${spec.tracks
    .map(trackXml)
    .join('')}</Tracks><${main}><AutomationEnvelopes><Envelopes>${tempoEnv}${tsEnv}</Envelopes></AutomationEnvelopes><DeviceChain><Mixer><Tempo>${v(
    'LomId',
    0,
  )}${v('Manual', spec.tempo ?? 120)}<AutomationTarget Id="8"><LockEnvelope Value="0" /></AutomationTarget></Tempo><TimeSignature>${v(
    'LomId',
    0,
  )}${v('Manual', encodeTimeSig(ts[0], ts[1]))}<AutomationTarget Id="10"><LockEnvelope Value="0" /></AutomationTarget></TimeSignature></Mixer></DeviceChain></${main}>${scale}<Locators><Locators>${locs}</Locators></Locators></LiveSet></Ableton>`;
}

export function makeAls(spec: AlsSpec): Uint8Array {
  return gzipSync(strToU8(makeAlsXml(spec)));
}
