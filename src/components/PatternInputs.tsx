import type { LayerId } from '../lib/types';

interface PatternInputsProps {
  layerId: LayerId;
  pattern: string;
  error?: string;
  measureLabel: string;
  placeholder: string;
  onChange: (value: string) => void;
}

export function PatternInputs({
  layerId,
  pattern,
  error,
  measureLabel,
  placeholder,
  onChange,
}: PatternInputsProps) {
  return (
    <div className="field field-span">
      <label htmlFor={`pattern-${layerId.toLowerCase()}`}>Pattern</label>
      <input
        id={`pattern-${layerId.toLowerCase()}`}
        type="text"
        className={error ? 'input error' : 'input'}
        value={pattern}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
      <small className="field-note">Must sum to {measureLabel}.</small>
      {error ? <p className="field-error">{error}</p> : null}
    </div>
  );
}
