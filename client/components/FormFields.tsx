interface SelectOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

interface SelectFieldProps<T extends string> {
  id: string;
  label: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (nextValue: T) => void;
}

/** Accessible labeled select input field. */
export function SelectField<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: SelectFieldProps<T>) {
  return (
    <div className="field-group">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <select
        id={id}
        className="input-control"
        value={value}
        onChange={(e) => {
          onChange(e.target.value as T);
        }}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface NumberFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: string;
  onChange: (nextValue: number) => void;
}

/** Accessible labeled numeric input field with range constraints. */
export function NumberField({ id, label, value, min, max, step, onChange }: NumberFieldProps) {
  return (
    <div className="field-group">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        className="input-control"
        value={value}
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
      />
    </div>
  );
}

interface RangeSliderFieldProps {
  id: string;
  label: string;
  displayValue: string | number;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (nextValue: number) => void;
}

/** Accessible labeled range slider displaying its formatted live value. */
export function RangeSliderField({
  id,
  label,
  displayValue,
  min,
  max,
  step,
  value,
  onChange,
}: RangeSliderFieldProps) {
  return (
    <div className="field-group">
      <label htmlFor={id} className="field-label">
        {label}: <strong>{displayValue}</strong>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
      />
    </div>
  );
}
