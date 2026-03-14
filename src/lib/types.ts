export type Mode = 'basic' | 'complex';

export type SubdivisionKey = 'half' | 'quarter' | 'eighth' | 'sixteenth';

export type TrackId = 'A' | 'B' | 'subdivision';

export type EventType = 'beat' | 'pattern' | 'subdivision';

export type SoundId = 'click' | 'woodblock' | 'cowbell' | 'kick' | 'snare';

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
  id: 'A' | 'B';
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
  layerA: LayerTimeline;
  layerB: LayerTimeline;
  subdivisionSteps: number[];
  alignmentSteps: number[];
  audioEvents: TimelineEvent[];
}

export interface TrackSettings {
  muted: boolean;
  volume: number;
  sound: SoundId;
}

export interface AppSettings {
  mode: Mode;
  subdivision: SubdivisionKey;
  bpm: number;
  baseA: number;
  baseB: number;
  patternA: string;
  patternB: string;
  loop: boolean;
  tracks: Record<TrackId, TrackSettings>;
}

export interface Preset {
  label: string;
  baseA: number;
  baseB: number;
}

export interface TimelineBuildInput {
  mode: Mode;
  subdivision: SubdivisionKey;
  subdivisionDenominator: number;
  bpm: number;
  baseA: number;
  baseB: number;
  patternA?: ParsedPattern;
  patternB?: ParsedPattern;
}

export interface PlayheadSnapshot {
  status: 'playing' | 'paused' | 'stopped';
  stepFloat: number;
  stepIndex: number;
  progress: number;
  positionSeconds: number;
}
