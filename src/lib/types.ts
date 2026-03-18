export type Mode = 'basic' | 'complex';

export type SubdivisionKey = 'half' | 'quarter' | 'eighth' | 'sixteenth';

export const LAYER_IDS = ['A', 'B', 'C', 'D', 'E'] as const;

export const TRACK_IDS = [...LAYER_IDS, 'subdivision'] as const;

export const MIN_LAYER_COUNT = 2;

export const MAX_LAYER_COUNT = LAYER_IDS.length;

export const MIN_BPM = 20;

export const MAX_BPM = 640;

export type LayerId = (typeof LAYER_IDS)[number];

export type TrackId = (typeof TRACK_IDS)[number];

export type EventType = 'beat' | 'pattern' | 'subdivision';

export const SOUND_IDS = [
  'click',
  'woodblock',
  'cowbell',
  'kick',
  'snare',
  'bongo',
  'tom',
  'clap',
] as const;

export type SoundId = (typeof SOUND_IDS)[number];

export interface Rational {
  numerator: number;
  denominator: number;
}

export interface PatternSegment extends Rational {
  token: string;
}

export interface ParsedPattern {
  input: string;
  segments: PatternSegment[];
  onsetFractions: Rational[];
  total: Rational;
  normalized: string;
}

export interface PatternValidationResult {
  ok: boolean;
  parsed?: ParsedPattern;
  error?: string;
  expected?: Rational;
}

export interface TimelineEvent {
  id: string;
  stepIndex: number;
  layer: TrackId;
  type: EventType;
  accent: number;
  isBarStart: boolean;
  pulseIndex: number;
  measureIndex: number;
}

export interface LayerTimeline {
  id: LayerId;
  base: number;
  measureCount: number;
  measureSteps: number;
  beatSteps: number[];
  barSteps: number[];
  patternSteps: number[];
  activeSteps: number[];
  timeSignatureLabel: string;
}

export interface TimelineModel {
  mode: Mode;
  bpm: number;
  subdivision: SubdivisionKey;
  subdivisionDenominator: number;
  masterDenominator: number;
  cyclePulses: number;
  stepsPerPulse: number;
  totalSteps: number;
  totalDurationSeconds: number;
  stepDurationSeconds: number;
  layers: LayerTimeline[];
  subdivisionSteps: number[];
  alignmentSteps: number[];
  audioEvents: TimelineEvent[];
}

export interface LayerSettings {
  base: number;
  pattern: string;
}

export interface TrackSettings {
  muted: boolean;
  volume: number;
  sound: SoundId;
}

export const TRACK_LABELS: Record<TrackId, string> = {
  A: 'Layer A',
  B: 'Layer B',
  C: 'Layer C',
  D: 'Layer D',
  E: 'Layer E',
  subdivision: 'Subdivision',
};

export const SOUND_LABELS: Record<SoundId, string> = {
  click: 'Click',
  woodblock: 'Woodblock',
  cowbell: 'Cowbell',
  kick: 'Kick',
  snare: 'Snare',
  bongo: 'Bongo',
  tom: 'Tom',
  clap: 'Clap',
};

export const DEFAULT_TRACKS: Record<TrackId, TrackSettings> = {
  A: { muted: false, volume: 0.94, sound: 'cowbell' },
  B: { muted: false, volume: 0.9, sound: 'woodblock' },
  C: { muted: false, volume: 0.88, sound: 'bongo' },
  D: { muted: false, volume: 0.84, sound: 'tom' },
  E: { muted: false, volume: 0.8, sound: 'clap' },
  subdivision: { muted: false, volume: 0.45, sound: 'click' },
};

export interface AppSettings {
  mode: Mode;
  subdivision: SubdivisionKey;
  bpm: number;
  layers: LayerSettings[];
  loop: boolean;
  tracks: Record<TrackId, TrackSettings>;
}

export interface Preset {
  label: string;
  bases: number[];
}

export interface TimelineBuildLayerInput {
  id: LayerId;
  base: number;
  pattern?: ParsedPattern;
}

export interface TimelineBuildInput {
  mode: Mode;
  subdivision: SubdivisionKey;
  subdivisionDenominator: number;
  bpm: number;
  layers: TimelineBuildLayerInput[];
}

export interface PlayheadSnapshot {
  status: 'playing' | 'paused' | 'stopped';
  stepFloat: number;
  stepIndex: number;
  progress: number;
  positionSeconds: number;
}
