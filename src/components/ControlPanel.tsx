import { PatternInputs } from './PatternInputs';
import type { AppSettings, Mode, Preset, SubdivisionKey } from '../lib/types';

interface SubdivisionOption {
  key: SubdivisionKey;
  label: string;
  shortLabel: string;
}

interface ControlPanelProps {
  settings: AppSettings;
  presets: Preset[];
  subdivisionOptions: SubdivisionOption[];
  errors: Partial<Record<'bpm' | 'baseA' | 'baseB' | 'patternA' | 'patternB', string>>;
  measureLabelA: string;
  measureLabelB: string;
  defaultPatternA: string;
  defaultPatternB: string;
  onModeChange: (mode: Mode) => void;
  onSubdivisionChange: (subdivision: SubdivisionKey) => void;
  onBpmChange: (value: number) => void;
  onBaseChange: (layer: 'A' | 'B', value: number) => void;
  onPatternChange: (layer: 'A' | 'B', value: string) => void;
  onPresetSelect: (preset: Preset) => void;
  onTapTempo: () => void;
}

export function ControlPanel({
  settings,
  presets,
  subdivisionOptions,
  errors,
  measureLabelA,
  measureLabelB,
  defaultPatternA,
  defaultPatternB,
  onModeChange,
  onSubdivisionChange,
  onBpmChange,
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
              min={20}
              max={320}
              step={1}
              className={errors.bpm ? 'input error' : 'input'}
              value={settings.bpm}
              onChange={(event) => onBpmChange(Number.parseInt(event.target.value || '0', 10))}
            />
            <button type="button" className="secondary-button" onClick={onTapTempo}>
              Tap
            </button>
          </div>
          {errors.bpm ? <p className="field-error">{errors.bpm}</p> : null}
        </div>

        <div className="field">
          <label htmlFor="base-a">Layer A beats / measure</label>
          <input
            id="base-a"
            type="number"
            min={2}
            step={1}
            className={errors.baseA ? 'input error' : 'input'}
            value={settings.baseA}
            onChange={(event) => onBaseChange('A', Number.parseInt(event.target.value || '0', 10))}
          />
          {errors.baseA ? <p className="field-error">{errors.baseA}</p> : null}
        </div>

        <div className="field">
          <label htmlFor="base-b">Layer B beats / measure</label>
          <input
            id="base-b"
            type="number"
            min={2}
            step={1}
            className={errors.baseB ? 'input error' : 'input'}
            value={settings.baseB}
            onChange={(event) => onBaseChange('B', Number.parseInt(event.target.value || '0', 10))}
          />
          {errors.baseB ? <p className="field-error">{errors.baseB}</p> : null}
        </div>
      </div>

      {settings.mode === 'complex' ? (
        <PatternInputs
          patternA={settings.patternA}
          patternB={settings.patternB}
          errorA={errors.patternA}
          errorB={errors.patternB}
          measureLabelA={measureLabelA}
          measureLabelB={measureLabelB}
          placeholderA={defaultPatternA}
          placeholderB={defaultPatternB}
          onChange={onPatternChange}
        />
      ) : (
        <div className="basic-note">
          <p>
            Basic mode clicks the downbeat of each repeating measure. The subdivision lane carries
            the constant pulse underneath it.
          </p>
        </div>
      )}
    </div>
  );
}
