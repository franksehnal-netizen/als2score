/** Raw Live Set model, as parsed from .als. Times are in beats (quarter notes), floats. */

export interface Warning {
  code: string;
  /** Czech, user-facing */
  message: string;
  track?: string;
  part?: string;
  measure?: number;
  beat?: number;
}

export interface MidiNote {
  pitch: number;
  /** relative to clip content start, beats */
  time: number;
  duration: number;
  velocity: number;
  enabled: boolean;
}

export interface Clip {
  /** arrangement position, beats */
  time: number;
  currentStart: number;
  currentEnd: number;
  loop: { start: number; end: number; startRelative: number; on: boolean };
  disabled: boolean;
  notes: MidiNote[];
}

export interface Track {
  id: string;
  kind: 'midi' | 'audio' | 'group' | 'return';
  name: string;
  groupId: string | null;
  /** outermost group first */
  groupPath: string[];
  muted: boolean;
  clips: Clip[];
  /** position in the set's track list */
  index: number;
}

export interface TempoPoint {
  time: number;
  bpm: number;
}
export interface TimeSigPoint {
  time: number;
  num: number;
  den: number;
}
export interface Locator {
  time: number;
  name: string;
}

export interface LiveSet {
  creator: string;
  tracks: Track[];
  tempo: TempoPoint[];
  timeSigs: TimeSigPoint[];
  locators: Locator[];
  scale: { root: number; name: string } | null;
  warnings: Warning[];
}
