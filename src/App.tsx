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
import {
  DEFAULT_TRACKS,
  LAYER_IDS,
  MAX_BPM,
  MAX_LAYER_COUNT,
  MIN_BPM,
  MIN_LAYER_COUNT,
  SOUND_IDS,
  TRACK_IDS,
} from './lib/types';
import type {
  AppSettings,
  LayerSettings,
  ParsedPattern,
  PlayheadSnapshot,
  Preset,
  SoundId,
  SubdivisionKey,
  TrackId,
  TrackSettings,
} from './lib/types';

const STORAGE_KEY = 'polyrhythm-trainer-settings-v1';

const DEFAULT_LAYER_BASES = [3, 4] as const;

const SUBDIVISION_OPTIONS = [
  { key: 'half', label: 'Half note', shortLabel: '1/2', denominator: 2 },
  { key: 'quarter', label: 'Quarter note', shortLabel: '1/4', denominator: 4 },
  { key: 'eighth', label: '8th note', shortLabel: '1/8', denominator: 8 },
  { key: 'sixteenth', label: '16th note', shortLabel: '1/16', denominator: 16 },
] as const;

const PRESETS: Preset[] = [
  { label: '3 vs 4', bases: [3, 4] },
  { label: '5 vs 4', bases: [5, 4] },
  { label: '7 vs 3', bases: [7, 3] },
  { label: '4 vs 6', bases: [4, 6] },
];

type StoredSettings = Partial<AppSettings> & {
  baseA?: unknown;
  baseB?: unknown;
  patternA?: unknown;
  patternB?: unknown;
  layers?: Array<Partial<LayerSettings>>;
  tracks?: Partial<Record<TrackId, Partial<TrackSettings>>>;
};

interface LayerFieldErrors {
  base?: string;
  pattern?: string;
}

interface ValidationErrors {
  bpm?: string;
  layers: LayerFieldErrors[];
}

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

function cloneTrackSettings(source: Record<TrackId, TrackSettings>): Record<TrackId, TrackSettings> {
  return Object.fromEntries(
    TRACK_IDS.map((trackId) => [trackId, { ...source[trackId] }]),
  ) as Record<TrackId, TrackSettings>;
}

function isSoundId(value: unknown): value is SoundId {
  return typeof value === 'string' && SOUND_IDS.includes(value as SoundId);
}

function getDefaultBaseForIndex(index: number): number {
  const explicitDefault = DEFAULT_LAYER_BASES[index];

  if (explicitDefault) {
    return explicitDefault;
  }

  return DEFAULT_LAYER_BASES[DEFAULT_LAYER_BASES.length - 1] + (index - DEFAULT_LAYER_BASES.length + 1);
}

function createLayerSettings(base: number, subdivisionDenominator: number): LayerSettings {
  return {
    base,
    pattern: createUniformPattern(base, subdivisionDenominator),
  };
}

function buildLayersFromBases(
  bases: readonly number[],
  subdivisionDenominator: number,
): LayerSettings[] {
  return bases.slice(0, MAX_LAYER_COUNT).map((base) => createLayerSettings(base, subdivisionDenominator));
}

function createDefaultSettings(): AppSettings {
  return {
    mode: 'basic',
    subdivision: 'quarter',
    bpm: 80,
    layers: buildLayersFromBases(DEFAULT_LAYER_BASES, 4),
    loop: true,
    tracks: cloneTrackSettings(DEFAULT_TRACKS),
  };
}

function sanitizeTrackSettings(
  rawTracks: StoredSettings['tracks'],
): Record<TrackId, TrackSettings> {
  return Object.fromEntries(
    TRACK_IDS.map((trackId) => {
      const defaults = DEFAULT_TRACKS[trackId];
      const rawTrack = rawTracks?.[trackId];

      return [
        trackId,
        {
          muted: typeof rawTrack?.muted === 'boolean' ? rawTrack.muted : defaults.muted,
          volume: Number.isFinite(rawTrack?.volume)
            ? clamp(Number(rawTrack?.volume), 0, 1)
            : defaults.volume,
          sound: isSoundId(rawTrack?.sound) ? rawTrack.sound : defaults.sound,
        },
      ];
    }),
  ) as Record<TrackId, TrackSettings>;
}

function sanitizeStoredLayers(
  parsed: StoredSettings,
  subdivisionDenominator: number,
): LayerSettings[] {
  const rawLayers = Array.isArray(parsed.layers)
    ? parsed.layers
    : [
        { base: parsed.baseA, pattern: parsed.patternA },
        { base: parsed.baseB, pattern: parsed.patternB },
      ];

  const normalizedLayers = rawLayers
    .filter((layer) => Boolean(layer) && typeof layer === 'object')
    .slice(0, MAX_LAYER_COUNT)
    .map((layer, index) => {
      const typedLayer = layer as { base?: unknown; pattern?: unknown };
      const defaultBase = getDefaultBaseForIndex(index);
      const candidateBase = Number.isFinite(typedLayer.base) ? Number(typedLayer.base) : defaultBase;
      const base = isPositiveInteger(candidateBase) && candidateBase >= 2 ? candidateBase : defaultBase;

      return {
        base,
        pattern:
          typeof typedLayer.pattern === 'string'
            ? typedLayer.pattern
            : createUniformPattern(base, subdivisionDenominator),
      };
    });

  while (normalizedLayers.length < MIN_LAYER_COUNT) {
    normalizedLayers.push(
      createLayerSettings(getDefaultBaseForIndex(normalizedLayers.length), subdivisionDenominator),
    );
  }

  return normalizedLayers;
}

function sanitizeStoredSettings(rawValue: string | null): AppSettings {
  const defaultSettings = createDefaultSettings();

  if (!rawValue) {
    return defaultSettings;
  }

  try {
    const parsed = JSON.parse(rawValue) as StoredSettings;
    const subdivision =
      SUBDIVISION_OPTIONS.find((option) => option.key === parsed.subdivision)?.key ??
      defaultSettings.subdivision;
    const subdivisionDenominator = getSubdivisionDefinition(subdivision).denominator;

    return {
      mode: parsed.mode === 'complex' ? 'complex' : 'basic',
      subdivision,
      bpm: Number.isFinite(parsed.bpm)
        ? clamp(Number(parsed.bpm), MIN_BPM, MAX_BPM)
        : defaultSettings.bpm,
      layers: sanitizeStoredLayers(parsed, subdivisionDenominator),
      loop: typeof parsed.loop === 'boolean' ? parsed.loop : defaultSettings.loop,
      tracks: sanitizeTrackSettings(parsed.tracks),
    };
  } catch {
    return defaultSettings;
  }
}

function shiftTrackSettingsForLayerRemoval(
  tracks: Record<TrackId, TrackSettings>,
  removedLayerIndex: number,
  nextLayerCount: number,
): Record<TrackId, TrackSettings> {
  const nextTracks = cloneTrackSettings(tracks);

  for (let layerIndex = removedLayerIndex; layerIndex < LAYER_IDS.length; layerIndex += 1) {
    const currentId = LAYER_IDS[layerIndex];
    const nextId = LAYER_IDS[layerIndex + 1];

    nextTracks[currentId] =
      layerIndex < nextLayerCount && nextId
        ? { ...tracks[nextId] }
        : { ...DEFAULT_TRACKS[currentId] };
  }

  nextTracks.subdivision = { ...tracks.subdivision };
  return nextTracks;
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
  const activeLayerIds = useMemo(
    () => settings.layers.map((_, index) => LAYER_IDS[index]),
    [settings.layers.length],
  );
  const defaultPatterns = useMemo(
    () => settings.layers.map((layer) => createUniformPattern(layer.base, subdivisionDenominator)),
    [settings.layers, subdivisionDenominator],
  );

  const validation = useMemo(() => {
    const errors: ValidationErrors = {
      layers: settings.layers.map(() => ({})),
    };
    const parsedPatterns: Array<ParsedPattern | undefined> = settings.layers.map(() => undefined);

    if (!Number.isFinite(settings.bpm) || settings.bpm < MIN_BPM || settings.bpm > MAX_BPM) {
      errors.bpm = `Enter a BPM between ${MIN_BPM} and ${MAX_BPM}.`;
    }

    settings.layers.forEach((layer, index) => {
      if (!isPositiveInteger(layer.base) || layer.base < 2) {
        errors.layers[index].base = 'Beats per measure must be an integer of 2 or more.';
        return;
      }

      if (settings.mode !== 'complex') {
        return;
      }

      const result = validatePatternForMeasure(
        layer.pattern,
        layer.base,
        subdivisionDenominator,
      );

      if (!result.ok) {
        errors.layers[index].pattern = result.error;
        return;
      }

      parsedPatterns[index] = result.parsed;
    });

    return {
      errors,
      parsedPatterns,
      hasErrors:
        Boolean(errors.bpm) ||
        errors.layers.some((layerErrors) => Boolean(layerErrors.base || layerErrors.pattern)),
    };
  }, [settings.bpm, settings.layers, settings.mode, subdivisionDenominator]);

  const timeline = useMemo(() => {
    if (validation.hasErrors) {
      return null;
    }

    return buildTimeline({
      mode: settings.mode,
      subdivision: settings.subdivision,
      subdivisionDenominator,
      bpm: settings.bpm,
      layers: settings.layers.map((layer, index) => ({
        id: activeLayerIds[index],
        base: layer.base,
        pattern: validation.parsedPatterns[index],
      })),
    });
  }, [
    activeLayerIds,
    settings.bpm,
    settings.layers,
    settings.mode,
    settings.subdivision,
    subdivisionDenominator,
    validation,
  ]);

  const timelineKey = useMemo(() => {
    if (!timeline) {
      return 'invalid';
    }

    return [
      timeline.mode,
      timeline.subdivision,
      timeline.bpm,
      timeline.totalSteps,
      ...settings.layers.map(
        (layer, index) => `${activeLayerIds[index]}:${layer.base}:${layer.pattern}`,
      ),
    ].join('|');
  }, [activeLayerIds, settings.layers, timeline]);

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
      layers: current.layers.map((layer) => ({
        ...layer,
        pattern:
          mode === 'complex' && !layer.pattern.trim()
            ? createUniformPattern(
                layer.base,
                getSubdivisionDefinition(current.subdivision).denominator,
              )
            : layer.pattern,
      })),
    }));
  }, []);

  const handleSubdivisionChange = useCallback((subdivision: SubdivisionKey) => {
    setSettings((current) => {
      const oldSubdivisionDenominator = getSubdivisionDefinition(current.subdivision).denominator;
      const newSubdivisionDenominator = getSubdivisionDefinition(subdivision).denominator;

      return {
        ...current,
        subdivision,
        layers: current.layers.map((layer) => ({
          ...layer,
          pattern:
            current.mode === 'complex'
              ? syncDefaultPattern(
                  layer.pattern,
                  layer.base,
                  oldSubdivisionDenominator,
                  layer.base,
                  newSubdivisionDenominator,
                )
              : layer.pattern,
        })),
      };
    });
  }, []);

  const handleBpmChange = useCallback((value: number) => {
    setSettings((current) => ({
      ...current,
      bpm: value,
    }));
  }, []);

  const handleAddLayer = useCallback(() => {
    setSettings((current) => {
      if (current.layers.length >= MAX_LAYER_COUNT) {
        return current;
      }

      const denominator = getSubdivisionDefinition(current.subdivision).denominator;
      const nextTrackId = LAYER_IDS[current.layers.length];

      if (!nextTrackId) {
        return current;
      }

      const nextBase = Math.max(
        2,
        (current.layers[current.layers.length - 1]?.base ?? getDefaultBaseForIndex(current.layers.length)) + 1,
      );

      return {
        ...current,
        layers: [...current.layers, createLayerSettings(nextBase, denominator)],
        tracks: {
          ...current.tracks,
          [nextTrackId]: { ...DEFAULT_TRACKS[nextTrackId] },
        },
      };
    });
  }, []);

  const handleRemoveLayer = useCallback((index: number) => {
    setSettings((current) => {
      if (current.layers.length <= MIN_LAYER_COUNT || index < MIN_LAYER_COUNT) {
        return current;
      }

      const nextLayers = current.layers.filter((_, layerIndex) => layerIndex !== index);

      return {
        ...current,
        layers: nextLayers,
        tracks: shiftTrackSettingsForLayerRemoval(current.tracks, index, nextLayers.length),
      };
    });
  }, []);

  const handleBaseChange = useCallback((index: number, value: number) => {
    setSettings((current) => {
      const denominator = getSubdivisionDefinition(current.subdivision).denominator;

      return {
        ...current,
        layers: current.layers.map((layer, layerIndex) => {
          if (layerIndex !== index) {
            return layer;
          }

          return {
            ...layer,
            base: value,
            pattern:
              current.mode === 'complex'
                ? syncDefaultPattern(
                    layer.pattern,
                    layer.base,
                    denominator,
                    Math.max(value, 1),
                    denominator,
                  )
                : layer.pattern,
          };
        }),
      };
    });
  }, []);

  const handlePatternChange = useCallback((index: number, value: string) => {
    setSettings((current) => ({
      ...current,
      layers: current.layers.map((layer, layerIndex) =>
        layerIndex === index ? { ...layer, pattern: value } : layer,
      ),
    }));
  }, []);

  const handlePresetSelect = useCallback((preset: Preset) => {
    setSettings((current) => {
      const denominator = getSubdivisionDefinition(current.subdivision).denominator;

      return {
        ...current,
        layers: buildLayersFromBases(preset.bases, denominator),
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
    const nextBpm = clamp(Math.round(60000 / averageInterval), MIN_BPM, MAX_BPM);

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

  const layerForms = useMemo(
    () =>
      settings.layers.map((layer, index) => ({
        id: activeLayerIds[index],
        base: layer.base,
        pattern: layer.pattern,
        measureLabel: `${layer.base}/${subdivisionDenominator}`,
        defaultPattern: defaultPatterns[index],
        baseError: validation.errors.layers[index]?.base,
        patternError: validation.errors.layers[index]?.pattern,
        removable: index >= MIN_LAYER_COUNT,
      })),
    [activeLayerIds, defaultPatterns, settings.layers, subdivisionDenominator, validation.errors.layers],
  );

  const activeTrackOrder = useMemo(
    () => [...activeLayerIds, 'subdivision'] as TrackId[],
    [activeLayerIds],
  );
  const cycleSummary = timeline
    ? `${timeline.cyclePulses} ${subdivisionDefinition.label.toLowerCase()} pulses`
    : settings.layers.map((layer, index) => `${activeLayerIds[index]}:${layer.base}`).join(' • ');
  const pulseNumber = timeline
    ? Math.min(
        Math.floor(playheadSnapshot.stepFloat / timeline.stepsPerPulse),
        Math.max(timeline.cyclePulses - 1, 0),
      ) + 1
    : 0;
  const playheadLabel = timeline
    ? `Step ${playheadSnapshot.stepIndex + 1} / ${timeline.totalSteps}  Pulse ${pulseNumber} / ${timeline.cyclePulses}`
    : 'Not available';
  const validationMessages = [
    ...(validation.errors.bpm ? [validation.errors.bpm] : []),
    ...validation.errors.layers.flatMap((layerErrors, index) =>
      [layerErrors.base, layerErrors.pattern]
        .filter((message): message is string => Boolean(message))
        .map((message) => `Layer ${activeLayerIds[index]}: ${message}`),
    ),
  ];

  return (
    <div className="app-shell">
      <header className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Chrome-friendly Web Audio practice app</p>
          <h1>Polyrhythm Trainer</h1>
          <p>
            Up to five repeating meters, one normalized master timeline. Build shared cycles,
            validate additive patterns, and separate every layer with its own metronome voice.
          </p>
        </div>

        <div className="hero-metrics">
          <div className="metric-card">
            <span className="meta-label">Cycle</span>
            <strong>{cycleSummary}</strong>
          </div>
          <div className="metric-card">
            <span className="meta-label">Layers</span>
            <strong>{settings.layers.length} active</strong>
          </div>
          <div className="metric-card">
            <span className="meta-label">Mode</span>
            <strong>{settings.mode === 'complex' ? 'Pattern onsets' : 'Measure downbeats'}</strong>
          </div>
          <div className="metric-card">
            <span className="meta-label">Resolution</span>
            <strong>{timeline ? `1/${timeline.masterDenominator}` : `1/${subdivisionDenominator}`}</strong>
          </div>
        </div>
      </header>

      <main className="app-grid">
        <section className="panel">
          <ControlPanel
            settings={settings}
            presets={PRESETS}
            subdivisionOptions={SUBDIVISION_OPTIONS}
            bpmError={validation.errors.bpm}
            layerForms={layerForms}
            canAddLayer={settings.layers.length < MAX_LAYER_COUNT}
            onModeChange={handleModeChange}
            onSubdivisionChange={handleSubdivisionChange}
            onBpmChange={handleBpmChange}
            onAddLayer={handleAddLayer}
            onRemoveLayer={handleRemoveLayer}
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
            trackOrder={activeTrackOrder}
            playheadLabel={playheadLabel}
            cycleLabel={
              timeline
                ? `${timeline.totalDurationSeconds.toFixed(2)} s across ${timeline.layers.length} layers`
                : '--'
            }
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
