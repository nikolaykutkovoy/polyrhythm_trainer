import { mod } from './math';
import {
  DEFAULT_TRACKS,
  TRACK_IDS,
} from './types';
import type {
  PlayheadSnapshot,
  TimelineEvent,
  TimelineModel,
  TrackId,
  TrackSettings,
} from './types';

interface AudioEngineOptions {
  onEnded?: () => void;
}

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SECONDS = 0.15;

const TRACK_TUNING: Record<TrackId, number> = {
  A: 1.12,
  B: 0.96,
  C: 1.28,
  D: 0.82,
  E: 1.46,
  subdivision: 1.24,
};

function cloneTrackSettings(source: Record<TrackId, TrackSettings>): Record<TrackId, TrackSettings> {
  return Object.fromEntries(
    TRACK_IDS.map((trackId) => [trackId, { ...source[trackId] }]),
  ) as Record<TrackId, TrackSettings>;
}

export class AudioEngine {
  private context: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timerId: number | null = null;
  private timeline: TimelineModel | null = null;
  private eventsByStep = new Map<number, TimelineEvent[]>();
  private status: 'playing' | 'paused' | 'stopped' = 'stopped';
  private loopEnabled = true;
  private trackSettings = cloneTrackSettings(DEFAULT_TRACKS);
  private transportAnchorContextTime = 0;
  private transportAnchorOffsetSeconds = 0;
  private nextStepIndex = 0;
  private nextStepTime = 0;

  constructor(private readonly options: AudioEngineOptions = {}) {}

  setTimeline(timeline: TimelineModel | null): void {
    this.timeline = timeline;
    this.eventsByStep = new Map<number, TimelineEvent[]>();

    if (!timeline) {
      this.stop();
      return;
    }

    for (const event of timeline.audioEvents) {
      const bucket = this.eventsByStep.get(event.stepIndex) ?? [];
      bucket.push(event);
      this.eventsByStep.set(event.stepIndex, bucket);
    }

    if (this.transportAnchorOffsetSeconds >= timeline.totalDurationSeconds) {
      this.transportAnchorOffsetSeconds = 0;
    }
  }

  setTrackSettings(trackSettings: Record<TrackId, TrackSettings>): void {
    this.trackSettings = cloneTrackSettings(trackSettings);
  }

  setLoop(loopEnabled: boolean): void {
    if (this.loopEnabled === loopEnabled) {
      return;
    }

    if (this.context && this.timeline && this.status === 'playing') {
      const currentOffsetSeconds = this.getCurrentOffsetSeconds(this.context.currentTime);
      this.loopEnabled = loopEnabled;
      this.transportAnchorOffsetSeconds = loopEnabled
        ? mod(currentOffsetSeconds, this.timeline.totalDurationSeconds)
        : Math.min(currentOffsetSeconds, this.timeline.totalDurationSeconds);
      const stepFloat = this.transportAnchorOffsetSeconds / this.timeline.stepDurationSeconds;
      this.transportAnchorContextTime = this.context.currentTime;
      this.nextStepIndex = Math.ceil(stepFloat - 1e-9);
      this.nextStepTime =
        this.context.currentTime +
        (this.nextStepIndex - stepFloat) * this.timeline.stepDurationSeconds;
      return;
    }

    this.loopEnabled = loopEnabled;
  }

  async start(): Promise<void> {
    if (!this.timeline || this.status === 'playing') {
      return;
    }

    const context = this.ensureAudioContext();
    await context.resume();

    if (!this.loopEnabled && this.transportAnchorOffsetSeconds >= this.timeline.totalDurationSeconds) {
      this.transportAnchorOffsetSeconds = 0;
    }

    const stepFloat = this.transportAnchorOffsetSeconds / this.timeline.stepDurationSeconds;
    this.nextStepIndex = Math.ceil(stepFloat - 1e-9);
    const stepsUntilNext = this.nextStepIndex - stepFloat;
    this.transportAnchorContextTime = context.currentTime;
    this.nextStepTime = context.currentTime + stepsUntilNext * this.timeline.stepDurationSeconds;
    this.status = 'playing';
    this.startScheduler();
  }

  pause(): void {
    if (!this.context || this.status !== 'playing') {
      return;
    }

    this.transportAnchorOffsetSeconds = this.getCurrentOffsetSeconds(this.context.currentTime);
    this.status = 'paused';
    this.clearScheduler();
  }

  stop(): void {
    this.clearScheduler();
    this.status = 'stopped';
    this.transportAnchorOffsetSeconds = 0;
    this.nextStepIndex = 0;
    this.nextStepTime = 0;
  }

  getSnapshot(): PlayheadSnapshot {
    if (!this.timeline) {
      return {
        status: this.status,
        stepFloat: 0,
        stepIndex: 0,
        progress: 0,
        positionSeconds: 0,
      };
    }

    const positionSeconds =
      this.context && this.status === 'playing'
        ? this.getCurrentOffsetSeconds(this.context.currentTime)
        : this.transportAnchorOffsetSeconds;

    const normalizedSeconds = this.loopEnabled
      ? mod(positionSeconds, this.timeline.totalDurationSeconds)
      : Math.min(positionSeconds, this.timeline.totalDurationSeconds);
    const stepFloat = normalizedSeconds / this.timeline.stepDurationSeconds;
    const cappedStepFloat = this.loopEnabled
      ? stepFloat % this.timeline.totalSteps
      : Math.min(stepFloat, this.timeline.totalSteps);
    const maxStepIndex = Math.max(this.timeline.totalSteps - 1, 0);
    const stepIndex = Math.min(Math.floor(cappedStepFloat), maxStepIndex);

    return {
      status: this.status,
      stepFloat: cappedStepFloat,
      stepIndex,
      progress:
        this.timeline.totalDurationSeconds === 0
          ? 0
          : normalizedSeconds / this.timeline.totalDurationSeconds,
      positionSeconds: normalizedSeconds,
    };
  }

  destroy(): void {
    this.stop();

    if (this.context && this.context.state !== 'closed') {
      void this.context.close();
    }
  }

  private ensureAudioContext(): AudioContext {
    if (this.context) {
      return this.context;
    }

    const AudioContextConstructor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextConstructor) {
      throw new Error('Web Audio API is not available in this browser.');
    }

    this.context = new AudioContextConstructor();
    return this.context;
  }

  private startScheduler(): void {
    this.clearScheduler();
    this.scheduler();
    this.timerId = window.setInterval(() => this.scheduler(), LOOKAHEAD_MS);
  }

  private clearScheduler(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private scheduler(): void {
    if (!this.context || !this.timeline || this.status !== 'playing') {
      return;
    }

    while (this.nextStepTime < this.context.currentTime + SCHEDULE_AHEAD_SECONDS) {
      if (!this.loopEnabled && this.nextStepIndex >= this.timeline.totalSteps) {
        break;
      }

      const stepInCycle = this.nextStepIndex % this.timeline.totalSteps;
      const stepEvents = this.eventsByStep.get(stepInCycle) ?? [];

      for (const event of stepEvents) {
        this.scheduleClick(event, this.nextStepTime);
      }

      this.nextStepIndex += 1;
      this.nextStepTime += this.timeline.stepDurationSeconds;
    }

    if (
      !this.loopEnabled &&
      this.nextStepIndex >= this.timeline.totalSteps &&
      this.context.currentTime >= this.nextStepTime
    ) {
      this.finishPlayback();
    }
  }

  private finishPlayback(): void {
    this.stop();
    this.options.onEnded?.();
  }

  private getCurrentOffsetSeconds(currentContextTime: number): number {
    if (!this.timeline) {
      return 0;
    }

    const elapsedSeconds = Math.max(0, currentContextTime - this.transportAnchorContextTime);
    const rawOffset = this.transportAnchorOffsetSeconds + elapsedSeconds;

    if (this.loopEnabled) {
      return mod(rawOffset, this.timeline.totalDurationSeconds);
    }

    return Math.min(rawOffset, this.timeline.totalDurationSeconds);
  }

  private scheduleClick(event: TimelineEvent, startTime: number): void {
    if (!this.context) {
      return;
    }

    const trackState = this.trackSettings[event.layer];

    if (!trackState || trackState.muted || trackState.volume <= 0) {
      return;
    }

    const accentBoost = 0.82 + event.accent * 0.42;
    const outputGain = trackState.volume * accentBoost;

    switch (trackState.sound) {
      case 'kick':
        this.playKick(event.layer, startTime, outputGain);
        return;
      case 'snare':
        this.playSnare(event.layer, startTime, outputGain);
        return;
      case 'cowbell':
        this.playCowbell(event.layer, startTime, outputGain);
        return;
      case 'woodblock':
        this.playWoodblock(event.layer, startTime, outputGain);
        return;
      case 'bongo':
        this.playBongo(event.layer, startTime, outputGain);
        return;
      case 'tom':
        this.playTom(event.layer, startTime, outputGain);
        return;
      case 'clap':
        this.playClap(startTime, outputGain);
        return;
      case 'click':
      default:
        this.playClickTone(event.layer, startTime, outputGain);
    }
  }

  private playClickTone(layer: TrackId, startTime: number, outputGain: number): void {
    if (!this.context) {
      return;
    }

    const oscillator = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const gainNode = this.context.createGain();
    const baseFrequency = 760 * TRACK_TUNING[layer];
    const peakGain = Math.max(outputGain * (layer === 'subdivision' ? 0.07 : 0.12), 0.0001);

    oscillator.type = layer === 'subdivision' ? 'sine' : 'triangle';
    oscillator.frequency.setValueAtTime(baseFrequency * 1.45, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(baseFrequency, startTime + 0.02);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFrequency * 1.8, startTime);
    filter.Q.setValueAtTime(8, startTime);

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.0012);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);

    oscillator.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.context.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + 0.065);
  }

  private playWoodblock(layer: TrackId, startTime: number, outputGain: number): void {
    if (!this.context) {
      return;
    }

    const oscillator = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const gainNode = this.context.createGain();
    const baseFrequency = 980 * TRACK_TUNING[layer];

    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(baseFrequency, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(baseFrequency * 0.74, startTime + 0.05);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFrequency * 1.45, startTime);
    filter.Q.setValueAtTime(12, startTime);

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(outputGain * 0.11, 0.0001), startTime + 0.001);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.05);

    oscillator.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.context.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + 0.07);
  }

  private playCowbell(layer: TrackId, startTime: number, outputGain: number): void {
    if (!this.context) {
      return;
    }

    const high = this.context.createOscillator();
    const low = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const gainNode = this.context.createGain();
    const baseFrequency = 620 * TRACK_TUNING[layer];

    high.type = 'square';
    low.type = 'square';
    high.frequency.setValueAtTime(baseFrequency * 1.9, startTime);
    low.frequency.setValueAtTime(baseFrequency * 1.28, startTime);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFrequency * 2.2, startTime);
    filter.Q.setValueAtTime(4.5, startTime);

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(outputGain * 0.085, 0.0001), startTime + 0.001);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.08);

    high.connect(filter);
    low.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.context.destination);
    high.start(startTime);
    low.start(startTime);
    high.stop(startTime + 0.1);
    low.stop(startTime + 0.1);
  }

  private playKick(layer: TrackId, startTime: number, outputGain: number): void {
    if (!this.context) {
      return;
    }

    const oscillator = this.context.createOscillator();
    const gainNode = this.context.createGain();
    const baseFrequency = 118 * TRACK_TUNING[layer];

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(baseFrequency * 1.6, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(baseFrequency * 0.52, startTime + 0.11);

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(outputGain * 0.2, 0.0001), startTime + 0.002);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.14);

    oscillator.connect(gainNode);
    gainNode.connect(this.context.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + 0.18);
  }

  private playSnare(layer: TrackId, startTime: number, outputGain: number): void {
    if (!this.context) {
      return;
    }

    const noiseSource = this.context.createBufferSource();
    const noiseFilter = this.context.createBiquadFilter();
    const noiseGain = this.context.createGain();
    const toneOscillator = this.context.createOscillator();
    const toneGain = this.context.createGain();
    const noiseBuffer = this.getNoiseBuffer();
    const bodyFrequency = 210 * TRACK_TUNING[layer];

    noiseSource.buffer = noiseBuffer;
    noiseFilter.type = 'highpass';
    noiseFilter.frequency.setValueAtTime(1500, startTime);
    noiseGain.gain.setValueAtTime(0.0001, startTime);
    noiseGain.gain.exponentialRampToValueAtTime(Math.max(outputGain * 0.16, 0.0001), startTime + 0.001);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);

    toneOscillator.type = 'triangle';
    toneOscillator.frequency.setValueAtTime(bodyFrequency, startTime);
    toneOscillator.frequency.exponentialRampToValueAtTime(bodyFrequency * 0.68, startTime + 0.07);
    toneGain.gain.setValueAtTime(0.0001, startTime);
    toneGain.gain.exponentialRampToValueAtTime(Math.max(outputGain * 0.055, 0.0001), startTime + 0.001);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.06);

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.context.destination);

    toneOscillator.connect(toneGain);
    toneGain.connect(this.context.destination);

    noiseSource.start(startTime);
    noiseSource.stop(startTime + 0.11);
    toneOscillator.start(startTime);
    toneOscillator.stop(startTime + 0.08);
  }

  private playBongo(layer: TrackId, startTime: number, outputGain: number): void {
    if (!this.context) {
      return;
    }

    const fundamental = this.context.createOscillator();
    const overtone = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const gainNode = this.context.createGain();
    const baseFrequency = 360 * TRACK_TUNING[layer];

    fundamental.type = 'sine';
    overtone.type = 'triangle';
    fundamental.frequency.setValueAtTime(baseFrequency * 1.35, startTime);
    fundamental.frequency.exponentialRampToValueAtTime(baseFrequency * 0.96, startTime + 0.07);
    overtone.frequency.setValueAtTime(baseFrequency * 2.2, startTime);
    overtone.frequency.exponentialRampToValueAtTime(baseFrequency * 1.42, startTime + 0.06);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFrequency * 1.85, startTime);
    filter.Q.setValueAtTime(7.5, startTime);

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(outputGain * 0.13, 0.0001), startTime + 0.0015);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.1);

    fundamental.connect(filter);
    overtone.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.context.destination);
    fundamental.start(startTime);
    overtone.start(startTime);
    fundamental.stop(startTime + 0.12);
    overtone.stop(startTime + 0.1);
  }

  private playTom(layer: TrackId, startTime: number, outputGain: number): void {
    if (!this.context) {
      return;
    }

    const oscillator = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const gainNode = this.context.createGain();
    const baseFrequency = 180 * TRACK_TUNING[layer];

    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(baseFrequency * 1.8, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(baseFrequency * 0.64, startTime + 0.14);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(baseFrequency * 6, startTime);
    filter.Q.setValueAtTime(2.2, startTime);

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(outputGain * 0.18, 0.0001), startTime + 0.002);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.18);

    oscillator.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.context.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + 0.22);
  }

  private playClap(startTime: number, outputGain: number): void {
    if (!this.context) {
      return;
    }

    const noiseSource = this.context.createBufferSource();
    const highpass = this.context.createBiquadFilter();
    const bandpass = this.context.createBiquadFilter();
    const gainNode = this.context.createGain();

    noiseSource.buffer = this.getNoiseBuffer();

    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(1300, startTime);

    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(2400, startTime);
    bandpass.Q.setValueAtTime(0.9, startTime);

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(outputGain * 0.13, 0.0001), startTime + 0.001);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.012);
    gainNode.gain.setValueAtTime(Math.max(outputGain * 0.1, 0.0001), startTime + 0.016);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.028);
    gainNode.gain.setValueAtTime(Math.max(outputGain * 0.075, 0.0001), startTime + 0.034);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.075);

    noiseSource.connect(highpass);
    highpass.connect(bandpass);
    bandpass.connect(gainNode);
    gainNode.connect(this.context.destination);

    noiseSource.start(startTime);
    noiseSource.stop(startTime + 0.09);
  }

  private getNoiseBuffer(): AudioBuffer {
    if (!this.context) {
      throw new Error('Audio context is not ready.');
    }

    if (this.noiseBuffer) {
      return this.noiseBuffer;
    }

    const length = Math.max(1, Math.floor(this.context.sampleRate * 0.2));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);

    for (let index = 0; index < length; index += 1) {
      data[index] = Math.random() * 2 - 1;
    }

    this.noiseBuffer = buffer;
    return buffer;
  }
}
