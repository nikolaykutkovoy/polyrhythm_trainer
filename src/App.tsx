import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { ControlPanel } from './components/ControlPanel';
import { RhythmGrid } from './components/RhythmGrid';
import { Transport } from './components/Transport';
import { clamp, isPositiveInteger } from './lib/math';
import { AudioEngine } from './lib/audioEngine';
import {
  createUniformPattern,
  validatePatternForMeasure,
} from './lib/patternParser';
import { buildTimeline } from './lib/timelineBuilder';
import type {
  AppSettings,
  ParsedPattern,
  PlayheadSnapshot,
  Preset,
  SoundId,
  SubdivisionKey,
  TrackId,
} from './lib/types';

const STORAGE_KEY = 'polyrhythm-trainer-settings-v1';

const SUBDIVISION_OPTIONS = [
  { key: 'half', label: 'Half note', shortLabel: '1/2', denominator: 2 },
  { key: 'quarter', label: 'Quarter note', shortLabel: '1/4', denominator: 4 },
  { key: 'eighth', label: '8th note', shortLabel: '1/8', denominator: 8 },
  { key: 'sixteenth', label: '16th note', shortLabel: '1/16', denominator: 16 },
] as const;

const PRESETS: Preset[] = [
  { label: '3 vs 4', baseA: 3, baseB: 4 },
  { label: '5 vs 4', baseA: 5, baseB: 4 },
  { label: '7 vs 3', baseA: 7, baseB: 3 },
  { label: '4 vs 6', baseA: 4, baseB: 6 },
];

const DEFAULT_TRACKS = {
  A: { muted: false, volume: 0.94, sound: 'cowbell' },
  B: { muted: false, volume: 0.9, sound: 'woodblock' },
  subdivision: { muted: false, volume: 0.45, sound: 'click' },
} as const;

const DEFAULT_SETTINGS: AppSettings = {
  mode: 'basic',
  subdivision: 'quarter',
  bpm: 80,
  baseA: 3,
  baseB: 4,
  patternA: createUniformPattern(3, 4),
  patternB: createUniformPattern(4, 4),
  loop: true,
  tracks: {
    A: { ...DEFAULT_TRACKS.A },
    B: { ...DEFAULT_TRACKS.B },
    subdivision: { ...DEFAULT_TRACKS.subdivision },
  },
};

type ValidationErrors = Partial<
  Record<'bpm' | 'baseA' | 'baseB' | 'patternA' | 'patternB', string>
>;

function getSubdivisionDefinition(subdivision: SubdivisionKey) {
  return SUBDIVISION_OPTIONS.find((option) => option.key === subdivision) ?? SUBDIVISION_OPTIONS[1];
}

function normalizePatternText(pattern: string): string {
  return pattern.replace(/\s+/g, '');
}

function syncDefaultPattern(
  currentPattern: string,
  oldBase: number,
  oldSubdivisionDenominator: number,
  newBase: number,
  newSubdivisionDenominator: number,
): string {
  const normalizedCurrent = normalizePatternText(currentPattern);
  const normalizedOldDefault = normalizePatternText(
    createUniformPattern(oldBase, oldSubdivisionDenominator),
  );

  if (!normalizedCurrent || normalizedCurrent === normalizedOldDefault) {
    return createUniformPattern(newBase, newSubdivisionDenominator);
  }

  return currentPattern;
}

function sanitizeStoredSettings(rawValue: string | null): AppSettings {
  if (!rawValue) {
    return DEFAULT_SETTINGS;
  }

  try {
    const parsed = JSON.parse(rawValue) as Partial<AppSettings>;
    const subdivision =
      SUBDIVISION_OPTIONS.find((option) => option.key === parsed.subdivision)?.key ??
      DEFAULT_SETTINGS.subdivision;
    const subdivisionDenominator = getSubdivisionDefinition(subdivision).denominator;
    const baseA = Number.isFinite(parsed.baseA) ? Number(parsed.baseA) : DEFAULT_SETTINGS.baseA;
    const baseB = Number.isFinite(parsed.baseB) ? Number(parsed.baseB) : DEFAULT_SETTINGS.baseB;

    return {
      mode: parsed.mode === 'complex' ? 'complex' : 'basic',
      subdivision,
      bpm: Number.isFinite(parsed.bpm) ? Number(parsed.bpm) : DEFAULT_SETTINGS.bpm,
      baseA,
      baseB,
      patternA:
        typeof parsed.patternA === 'string'
          ? parsed.patternA
          : createUniformPattern(baseA, subdivisionDenominator),
      patternB:
        typeof parsed.patternB === 'string'
          ? parsed.patternB
          : createUniformPattern(baseB, subdivisionDenominator),
      loop: typeof parsed.loop === 'boolean' ? parsed.loop : DEFAULT_SETTINGS.loop,
      tracks: {
        A: {
          ...DEFAULT_TRACKS.A,
          ...(parsed.tracks?.A ?? {}),
        },
        B: {
          ...DEFAULT_TRACKS.B,
          ...(parsed.tracks?.B ?? {}),
        },
        subdivision: {
          ...DEFAULT_TRACKS.subdivision,
          ...(parsed.tracks?.subdivision ?? {}),
        },
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() =>
    sanitizeStoredSettings(
      typeof window === 'undefined' ? null : window.localStorage.getItem(STORAGE_KEY),
    ),
  );
  const [transportStatus, setTransportStatus] = useState<'playing' | 'paused' | 'stopped'>(
    'stopped',
  );
  const [playheadSnapshot, setPlayheadSnapshot] = useState<PlayheadSnapshot>({
    status: 'stopped',
    stepFloat: 0,
    stepIndex: 0,
    progress: 0,
    positionSeconds: 0,
  });
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioEngineRef = useRef<AudioEngine | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const previousTimelineKeyRef = useRef<string>('');

  const subdivisionDefinition = getSubdivisionDefinition(settings.subdivision);
  const subdivisionDenominator = subdivisionDefinition.denominator;
  const defaultPatternA = useMemo(
    () => createUniformPattern(settings.baseA, subdivisionDenominator),
    [settings.baseA, subdivisionDenominator],
  );
  const defaultPatternB = useMemo(
    () => createUniformPattern(settings.baseB, subdivisionDenominator),
    [settings.baseB, subdivisionDenominator],
  );

  const validation = useMemo(() => {
    const errors: ValidationErrors = {};
    let parsedPatternA: ParsedPattern | undefined;
    let parsedPatternB: ParsedPattern | undefined;

    if (!Number.isFinite(settings.bpm) || settings.bpm < 20 || settings.bpm > 320) {
      errors.bpm = 'Enter a BPM between 20 and 320.';
    }

    if (!isPositiveInteger(settings.baseA) || settings.baseA < 2) {
      errors.baseA = 'Layer A must be an integer of 2 or more.';
    }

    if (!isPositiveInteger(settings.baseB) || settings.baseB < 2) {
      errors.baseB = 'Layer B must be an integer of 2 or more.';
    }

    if (settings.mode === 'complex' && !errors.baseA) {
      const result = validatePatternForMeasure(
        settings.patternA,
        settings.baseA,
        subdivisionDenominator,
      );

      if (!result.ok) {
        errors.patternA = result.error;
      } else {
        parsedPatternA = result.parsed;
      }
    }

    if (settings.mode === 'complex' && !errors.baseB) {
      const result = validatePatternForMeasure(
        settings.patternB,
        settings.baseB,
        subdivisionDenominator,
      );

      if (!result.ok) {
        errors.patternB = result.error;
      } else {
        parsedPatternB = result.parsed;
      }
    }

    return {
      errors,
      parsedPatternA,
      parsedPatternB,
      hasErrors: Object.keys(errors).length > 0,
    };
  }, [settings, subdivisionDenominator]);

  const timeline = useMemo(() => {
    if (validation.hasErrors) {
      return null;
    }

    return buildTimeline({
      mode: settings.mode,
      subdivision: settings.subdivision,
      subdivisionDenominator,
      bpm: settings.bpm,
      baseA: settings.baseA,
      baseB: settings.baseB,
      patternA: validation.parsedPatternA,
      patternB: validation.parsedPatternB,
    });
  }, [settings, subdivisionDenominator, validation]);

  const timelineKey = useMemo(() => {
    if (!timeline) {
      return 'invalid';
    }

    return [
      timeline.mode,
      timeline.subdivision,
      timeline.bpm,
      timeline.layerA.base,
      timeline.layerB.base,
      timeline.totalSteps,
      settings.patternA,
      settings.patternB,
    ].join('|');
  }, [settings.patternA, settings.patternB, timeline]);

  useEffect(() => {
    const engine = new AudioEngine({
      onEnded: () => {
        setTransportStatus('stopped');
        setPlayheadSnapshot({
          status: 'stopped',
          stepFloat: 0,
          stepIndex: 0,
          progress: 0,
          positionSeconds: 0,
        });
      },
    });

    audioEngineRef.current = engine;
    return () => {
      engine.destroy();
      audioEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    const engine = audioEngineRef.current;

    if (!engine) {
      return;
    }

    engine.setTrackSettings(settings.tracks);
    engine.setLoop(settings.loop);
  }, [settings.loop, settings.tracks]);

  useEffect(() => {
    const engine = audioEngineRef.current;

    if (!engine) {
      return;
    }

    if (previousTimelineKeyRef.current && previousTimelineKeyRef.current !== timelineKey) {
      engine.stop();
      setTransportStatus('stopped');
      setPlayheadSnapshot(engine.getSnapshot());
    }

    engine.setTimeline(timeline);
    setPlayheadSnapshot(engine.getSnapshot());
    previousTimelineKeyRef.current = timelineKey;
  }, [timeline, timelineKey]);

  useEffect(() => {
    if (transportStatus !== 'playing') {
      return;
    }

    let frameId = 0;

    const tick = () => {
      const engine = audioEngineRef.current;

      if (!engine) {
        return;
      }

      const snapshot = engine.getSnapshot();
      setPlayheadSnapshot(snapshot);

      if (snapshot.status !== 'playing') {
        setTransportStatus(snapshot.status);
        return;
      }

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [transportStatus]);

  const syncSnapshotFromEngine = useCallback(() => {
    const snapshot = audioEngineRef.current?.getSnapshot();

    if (snapshot) {
      setPlayheadSnapshot(snapshot);
      setTransportStatus(snapshot.status);
    }
  }, []);

  const handleStart = useCallback(async () => {
    if (!timeline || validation.hasErrors) {
      return;
    }

    try {
      setAudioError(null);
      await audioEngineRef.current?.start();
      syncSnapshotFromEngine();
      setTransportStatus('playing');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to start the Web Audio engine.';
      setAudioError(message);
    }
  }, [timeline, validation.hasErrors, syncSnapshotFromEngine]);

  const handlePause = useCallback(() => {
    audioEngineRef.current?.pause();
    syncSnapshotFromEngine();
  }, [syncSnapshotFromEngine]);

  const handleStop = useCallback(() => {
    audioEngineRef.current?.stop();
    setTransportStatus('stopped');
    setPlayheadSnapshot({
      status: 'stopped',
      stepFloat: 0,
      stepIndex: 0,
      progress: 0,
      positionSeconds: 0,
    });
  }, []);

  const handleReset = useCallback(() => {
    handleStop();
  }, [handleStop]);

  const handleModeChange = useCallback((mode: 'basic' | 'complex') => {
    setSettings((current) => ({
      ...current,
      mode,
      patternA:
        mode === 'complex' && !current.patternA.trim()
          ? createUniformPattern(current.baseA, getSubdivisionDefinition(current.subdivision).denominator)
          : current.patternA,
      patternB:
        mode === 'complex' && !current.patternB.trim()
          ? createUniformPattern(current.baseB, getSubdivisionDefinition(current.subdivision).denominator)
          : current.patternB,
    }));
  }, []);

  const handleSubdivisionChange = useCallback((subdivision: SubdivisionKey) => {
    setSettings((current) => {
      const oldSubdivisionDenominator = getSubdivisionDefinition(current.subdivision).denominator;
      const newSubdivisionDenominator = getSubdivisionDefinition(subdivision).denominator;

      return {
        ...current,
        subdivision,
        patternA:
          current.mode === 'complex'
            ? syncDefaultPattern(
                current.patternA,
                current.baseA,
                oldSubdivisionDenominator,
                current.baseA,
                newSubdivisionDenominator,
              )
            : current.patternA,
        patternB:
          current.mode === 'complex'
            ? syncDefaultPattern(
                current.patternB,
                current.baseB,
                oldSubdivisionDenominator,
                current.baseB,
                newSubdivisionDenominator,
              )
            : current.patternB,
      };
    });
  }, []);

  const handleBpmChange = useCallback((value: number) => {
    setSettings((current) => ({
      ...current,
      bpm: value,
    }));
  }, []);

  const handleBaseChange = useCallback((layer: 'A' | 'B', value: number) => {
    setSettings((current) => {
      const denominator = getSubdivisionDefinition(current.subdivision).denominator;

      if (layer === 'A') {
        return {
          ...current,
          baseA: value,
          patternA:
            current.mode === 'complex'
              ? syncDefaultPattern(
                  current.patternA,
                  current.baseA,
                  denominator,
                  Math.max(value, 1),
                  denominator,
                )
              : current.patternA,
        };
      }

      return {
        ...current,
        baseB: value,
        patternB:
          current.mode === 'complex'
            ? syncDefaultPattern(
                current.patternB,
                current.baseB,
                denominator,
                Math.max(value, 1),
                denominator,
              )
            : current.patternB,
      };
    });
  }, []);

  const handlePatternChange = useCallback((layer: 'A' | 'B', value: string) => {
    setSettings((current) => ({
      ...current,
      ...(layer === 'A' ? { patternA: value } : { patternB: value }),
    }));
  }, []);

  const handlePresetSelect = useCallback((preset: Preset) => {
    setSettings((current) => {
      const denominator = getSubdivisionDefinition(current.subdivision).denominator;

      return {
        ...current,
        baseA: preset.baseA,
        baseB: preset.baseB,
        patternA: createUniformPattern(preset.baseA, denominator),
        patternB: createUniformPattern(preset.baseB, denominator),
      };
    });
  }, []);

  const handleLoopToggle = useCallback((loop: boolean) => {
    setSettings((current) => ({
      ...current,
      loop,
    }));
  }, []);

  const handleMuteToggle = useCallback((track: TrackId) => {
    setSettings((current) => ({
      ...current,
      tracks: {
        ...current.tracks,
        [track]: {
          ...current.tracks[track],
          muted: !current.tracks[track].muted,
        },
      },
    }));
  }, []);

  const handleTrackVolumeChange = useCallback((track: TrackId, volume: number) => {
    setSettings((current) => ({
      ...current,
      tracks: {
        ...current.tracks,
        [track]: {
          ...current.tracks[track],
          volume: clamp(volume, 0, 1),
        },
      },
    }));
  }, []);

  const handleTrackSoundChange = useCallback(
    (track: TrackId, sound: SoundId) => {
      setSettings((current) => ({
        ...current,
        tracks: {
          ...current.tracks,
          [track]: {
            ...current.tracks[track],
            sound,
          },
        },
      }));
    },
    [],
  );

  const handleTapTempo = useCallback(() => {
    const now = performance.now();
    const recentTaps =
      now - (tapTimesRef.current[tapTimesRef.current.length - 1] ?? 0) > 2400
        ? []
        : tapTimesRef.current.filter((time) => now - time <= 2400);

    recentTaps.push(now);
    tapTimesRef.current = recentTaps.slice(-6);

    if (tapTimesRef.current.length < 2) {
      return;
    }

    const intervals = tapTimesRef.current
      .slice(1)
      .map((time, index) => time - tapTimesRef.current[index]);
    const averageInterval = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
    const nextBpm = clamp(Math.round(60000 / averageInterval), 20, 320);

    setSettings((current) => ({
      ...current,
      bpm: nextBpm,
    }));
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTypingTarget =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (isTypingTarget) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();

        if (transportStatus === 'playing') {
          handlePause();
        } else {
          void handleStart();
        }

        return;
      }

      if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        handleStop();
      }

      if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        handleReset();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handlePause, handleReset, handleStart, handleStop, transportStatus]);

  const cycleSummary = timeline
    ? `${timeline.cyclePulses} ${subdivisionDefinition.label.toLowerCase()} pulses`
    : `${settings.baseA} vs ${settings.baseB}`;
  const playheadLabel = timeline
    ? `Step ${playheadSnapshot.stepIndex + 1} / ${timeline.totalSteps}  Pulse ${Math.floor(
        playheadSnapshot.stepFloat / timeline.stepsPerPulse,
      ) + 1} / ${timeline.cyclePulses}`
    : 'Not available';
  const validationMessages = Object.values(validation.errors).filter(
    (message): message is string => Boolean(message),
  );

  return (
    <div className="app-shell">
      <header className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Chrome-friendly Web Audio practice app</p>
          <h1>Polyrhythm Trainer</h1>
          <p>
            Two repeating meters, one normalized master timeline. Build shared cycles, validate
            additive patterns, and practice against a stable click scheduler.
          </p>
        </div>

        <div className="hero-metrics">
          <div className="metric-card">
            <span className="meta-label">Cycle</span>
            <strong>{cycleSummary}</strong>
          </div>
          <div className="metric-card">
            <span className="meta-label">Layer A</span>
            <strong>
              {timeline ? `${timeline.layerA.measureCount} x ${timeline.layerA.timeSignatureLabel}` : '--'}
            </strong>
          </div>
          <div className="metric-card">
            <span className="meta-label">Layer B</span>
            <strong>
              {timeline ? `${timeline.layerB.measureCount} x ${timeline.layerB.timeSignatureLabel}` : '--'}
            </strong>
          </div>
          <div className="metric-card">
            <span className="meta-label">Resolution</span>
            <strong>{timeline ? `1/${timeline.masterDenominator}` : '--'}</strong>
          </div>
        </div>
      </header>

      <main className="app-grid">
        <section className="panel">
          <ControlPanel
            settings={settings}
            presets={PRESETS}
            subdivisionOptions={[...SUBDIVISION_OPTIONS]}
            errors={validation.errors}
            measureLabelA={`${settings.baseA}/${subdivisionDenominator}`}
            measureLabelB={`${settings.baseB}/${subdivisionDenominator}`}
            defaultPatternA={defaultPatternA}
            defaultPatternB={defaultPatternB}
            onModeChange={handleModeChange}
            onSubdivisionChange={handleSubdivisionChange}
            onBpmChange={handleBpmChange}
            onBaseChange={handleBaseChange}
            onPatternChange={handlePatternChange}
            onPresetSelect={handlePresetSelect}
            onTapTempo={handleTapTempo}
          />
        </section>

        <section className="panel">
          <Transport
            disabled={!timeline || validation.hasErrors}
            status={transportStatus}
            loopEnabled={settings.loop}
            tracks={settings.tracks}
            playheadLabel={playheadLabel}
            cycleLabel={timeline ? `${timeline.totalDurationSeconds.toFixed(2)} s` : '--'}
            onStart={() => {
              void handleStart();
            }}
            onPause={handlePause}
            onStop={handleStop}
            onReset={handleReset}
            onLoopToggle={handleLoopToggle}
            onMuteToggle={handleMuteToggle}
            onVolumeChange={handleTrackVolumeChange}
            onSoundChange={handleTrackSoundChange}
          />
        </section>

        <section className="panel panel-wide">
          <div className="section-header">
            <div>
              <p className="eyebrow">Visualization</p>
              <h2>Shared Cycle Grid</h2>
            </div>
            <div className="transport-badge">{timeline ? `${timeline.totalSteps} steps` : 'No timeline'}</div>
          </div>

          {audioError ? <div className="message error-message">{audioError}</div> : null}
          {validationMessages.length > 0 ? (
            <div className="message warning-message">
              {validationMessages.map((message) => (
                <p key={message}>{message}</p>
              ))}
            </div>
          ) : null}

          <RhythmGrid timeline={timeline} playheadStepFloat={playheadSnapshot.stepFloat} />
        </section>
      </main>
    </div>
  );
}
