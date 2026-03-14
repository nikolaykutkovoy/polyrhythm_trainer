interface PatternInputsProps {
  patternA: string;
  patternB: string;
  errorA?: string;
  errorB?: string;
  measureLabelA: string;
  measureLabelB: string;
  placeholderA: string;
  placeholderB: string;
  onChange: (layer: 'A' | 'B', value: string) => void;
}

export function PatternInputs({
  patternA,
  patternB,
  errorA,
  errorB,
  measureLabelA,
  measureLabelB,
  placeholderA,
  placeholderB,
  onChange,
}: PatternInputsProps) {
  return (
    <div className="pattern-stack">
      <div className="field field-span">
        <label htmlFor="pattern-a">Pattern A</label>
        <input
          id="pattern-a"
          type="text"
          className={errorA ? 'input error' : 'input'}
          value={patternA}
          placeholder={placeholderA}
          onChange={(event) => onChange('A', event.target.value)}
        />
        <small className="field-note">Must sum to {measureLabelA}.</small>
        {errorA ? <p className="field-error">{errorA}</p> : null}
      </div>

      <div className="field field-span">
        <label htmlFor="pattern-b">Pattern B</label>
        <input
          id="pattern-b"
          type="text"
          className={errorB ? 'input error' : 'input'}
          value={patternB}
          placeholder={placeholderB}
          onChange={(event) => onChange('B', event.target.value)}
        />
        <small className="field-note">Must sum to {measureLabelB}.</small>
        {errorB ? <p className="field-error">{errorB}</p> : null}
      </div>

      <p className="hint-text">
        Add note values with <code>+</code>, for example <code>3/8+3/8+2/8</code> or{' '}
        <code>1/4+1/4+1/2</code>.
      </p>
    </div>
  );
}
