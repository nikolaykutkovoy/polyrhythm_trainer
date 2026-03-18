import { memo } from 'react';
import { MAX_BPM, MIN_BPM } from '../lib/types';
import { PatternInputs } from './PatternInputs';
import type { AppSettings, LayerId, Mode, Preset, SubdivisionKey } from '../lib/types';

interface SubdivisionOption {
  key: SubdivisionKey;
  label: string;
  shortLabel: string;
}

interface LayerFormState {
  id: LayerId;
  base: number;
  pattern: string;
  measureLabel: string;
  defaultPattern: string;
  baseError?: string;
  patternError?: string;
  removable: boolean;
}

interface ControlPanelProps {
  settings: AppSettings;
  presets: Preset[];
  subdivisionOptions: readonly SubdivisionOption[];
  bpmError?: string;
  layerForms: LayerFormState[];
  canAddLayer: boolean;
  onModeChange: (mode: Mode) => void;
  onSubdivisionChange: (subdivision: SubdivisionKey) => void;
  onBpmChange: (value: number) => void;
  onAddLayer: () => void;
  onRemoveLayer: (index: number) => void;
  onBaseChange: (index: number, value: number) => void;
  onPatternChange: (index: number, value: string) => void;
  onPresetSelect: (preset: Preset) => void;
  onTapTempo: () => void;
}

export const ControlPanel = memo(function ControlPanel({
  settings,
  presets,
  subdivisionOptions,
  bpmError,
  layerForms,
  canAddLayer,
  onModeChange,
  onSubdivisionChange,
  onBpmChange,
  onAddLayer,
  onRemoveLayer,
  onBaseChange,
  onPatternChange,
  onPresetSelect,
  onTapTempo,
}: ControlPanelProps) {
  return (
    <div className="panel-section">
      <div className="section-header">
        <div>
          <p className="eyebrow">Settings</p>
          <h2>Cycle and Pattern Model</h2>
        </div>
        <div className="preset-list">
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="preset-chip"
              onClick={() => onPresetSelect(preset)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="control-grid">
        <div className="field field-span">
          <label>Mode</label>
          <div className="segmented-control">
            {(['basic', 'complex'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={settings.mode === mode ? 'segment active' : 'segment'}
                onClick={() => onModeChange(mode)}
              >
                {mode === 'basic' ? 'Basic beats' : 'Complex patterns'}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="subdivision">Shared subdivision</label>
          <select
            id="subdivision"
            className="input"
            value={settings.subdivision}
            onChange={(event) => onSubdivisionChange(event.target.value as SubdivisionKey)}
          >
            {subdivisionOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label} ({option.shortLabel})
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="bpm">Tempo</label>
          <div className="inline-field">
            <input
              id="bpm"
              type="number"
              min={MIN_BPM}
              max={MAX_BPM}
              step={1}
              className={bpmError ? 'input error' : 'input'}
              value={settings.bpm}
              onChange={(event) => onBpmChange(Number.parseInt(event.target.value || '0', 10))}
            />
            <button type="button" className="secondary-button" onClick={onTapTempo}>
              Tap
            </button>
          </div>
          {bpmError ? <p className="field-error">{bpmError}</p> : null}
        </div>
      </div>

      <div className="layer-toolbar">
        <div>
          <span className="meta-label">Layers</span>
          <p className="field-note">Build between 2 and 5 simultaneous rhythm layers.</p>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={onAddLayer}
          disabled={!canAddLayer}
        >
          Add layer
        </button>
      </div>

      <div className="layer-stack">
        {layerForms.map((layer, index) => (
          <div key={layer.id} className="layer-card">
            <div className="layer-card-header">
              <div>
                <strong>{`Layer ${layer.id}`}</strong>
                <p className="field-note">{`Measure ${layer.measureLabel}`}</p>
              </div>
              {layer.removable ? (
                <button
                  type="button"
                  className="mute-button"
                  onClick={() => onRemoveLayer(index)}
                >
                  Remove
                </button>
              ) : null}
            </div>

            <div className="layer-card-grid">
              <div className="field">
                <label htmlFor={`base-${layer.id.toLowerCase()}`}>Beats / measure</label>
                <input
                  id={`base-${layer.id.toLowerCase()}`}
                  type="number"
                  min={2}
                  step={1}
                  className={layer.baseError ? 'input error' : 'input'}
                  value={layer.base}
                  onChange={(event) =>
                    onBaseChange(index, Number.parseInt(event.target.value || '0', 10))
                  }
                />
                {layer.baseError ? <p className="field-error">{layer.baseError}</p> : null}
              </div>

              {settings.mode === 'complex' ? (
                <PatternInputs
                  layerId={layer.id}
                  pattern={layer.pattern}
                  error={layer.patternError}
                  measureLabel={layer.measureLabel}
                  placeholder={layer.defaultPattern}
                  onChange={(value) => onPatternChange(index, value)}
                />
              ) : (
                <div className="basic-note">
                  <p>Basic mode plays this layer only on each measure downbeat.</p>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <p className="hint-text">
        Presets load two-layer starting points. In complex mode, patterns use additive note values
        like <code>3/8+3/8+2/8</code> or <code>1/4+1/4+1/2</code>.
      </p>
    </div>
  );
});
