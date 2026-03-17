import { memo } from 'react';
import {
  SOUND_IDS,
  SOUND_LABELS,
  TRACK_LABELS,
} from '../lib/types';
import type { SoundId, TrackId, TrackSettings } from '../lib/types';

interface TransportProps {
  disabled: boolean;
  status: 'playing' | 'paused' | 'stopped';
  loopEnabled: boolean;
  tracks: Record<TrackId, TrackSettings>;
  trackOrder: TrackId[];
  playheadLabel: string;
  cycleLabel: string;
  onStart: () => void;
  onPause: () => void;
  onStop: () => void;
  onReset: () => void;
  onLoopToggle: (loopEnabled: boolean) => void;
  onMuteToggle: (track: TrackId) => void;
  onVolumeChange: (track: TrackId, volume: number) => void;
  onSoundChange: (track: TrackId, sound: SoundId) => void;
}

const TrackList = memo(function TrackList({
  tracks,
  trackOrder,
  onMuteToggle,
  onVolumeChange,
  onSoundChange,
}: Pick<
  TransportProps,
  'tracks' | 'trackOrder' | 'onMuteToggle' | 'onVolumeChange' | 'onSoundChange'
>) {
  return (
    <div className="track-list">
      {trackOrder.map((track) => (
        <div key={track} className="track-row">
          <div className="track-header">
            <strong>{TRACK_LABELS[track]}</strong>
            <button
              type="button"
              className={tracks[track].muted ? 'mute-button muted' : 'mute-button'}
              onClick={() => onMuteToggle(track)}
            >
              {tracks[track].muted ? 'Muted' : 'On'}
            </button>
          </div>
          <div className="track-controls">
            <label className="track-field">
              <span className="meta-label">Sound</span>
              <select
                className="input"
                value={tracks[track].sound}
                onChange={(event) => onSoundChange(track, event.target.value as SoundId)}
              >
                {SOUND_IDS.map((sound) => (
                  <option key={sound} value={sound}>
                    {SOUND_LABELS[sound]}
                  </option>
                ))}
              </select>
            </label>

            <label className="track-field">
              <span className="meta-label">Volume</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={tracks[track].volume}
                onChange={(event) => onVolumeChange(track, Number.parseFloat(event.target.value))}
              />
            </label>
          </div>
        </div>
      ))}
    </div>
  );
});

export function Transport({
  disabled,
  status,
  loopEnabled,
  tracks,
  trackOrder,
  playheadLabel,
  cycleLabel,
  onStart,
  onPause,
  onStop,
  onReset,
  onLoopToggle,
  onMuteToggle,
  onVolumeChange,
  onSoundChange,
}: TransportProps) {
  return (
    <div className="panel-section">
      <div className="section-header">
        <div>
          <p className="eyebrow">Playback</p>
          <h2>Transport and Mix</h2>
        </div>
        <div className="transport-badge">{status}</div>
      </div>

      <div className="transport-controls">
        <button
          type="button"
          className="primary-button"
          onClick={onStart}
          disabled={disabled || status === 'playing'}
        >
          {status === 'paused' ? 'Resume' : 'Start'}
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={onPause}
          disabled={status !== 'playing'}
        >
          Pause
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={onStop}
          disabled={status === 'stopped'}
        >
          Stop
        </button>
        <button type="button" className="secondary-button" onClick={onReset} disabled={disabled}>
          Reset
        </button>
      </div>

      <div className="transport-meta">
        <div>
          <span className="meta-label">Position</span>
          <strong>{playheadLabel}</strong>
        </div>
        <div>
          <span className="meta-label">Cycle</span>
          <strong>{cycleLabel}</strong>
        </div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={loopEnabled}
            onChange={(event) => onLoopToggle(event.target.checked)}
          />
          <span>Loop cycle</span>
        </label>
      </div>

      <TrackList
        tracks={tracks}
        trackOrder={trackOrder}
        onMuteToggle={onMuteToggle}
        onVolumeChange={onVolumeChange}
        onSoundChange={onSoundChange}
      />

      <p className="hint-text">
        Shortcuts: <code>Space</code> start or pause, <code>S</code> stop, <code>R</code> reset.
      </p>
    </div>
  );
}
