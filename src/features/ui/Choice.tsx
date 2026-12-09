import { useId } from 'react';

export function Choice<T extends string | number>({
  legend,
  values,
  value,
  label,
  onChange,
}: {
  legend: string;
  values: readonly T[];
  value: T;
  label: (value: T) => string;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-semibold text-ink-100">{legend}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {values.map((item) => (
          <label
            key={item}
            className="flex min-h-10 items-center gap-2 text-sm text-ink-100"
          >
            <input
              type="radio"
              name={name}
              className="accent-arcane-500"
              checked={item === value}
              onChange={() => onChange(item)}
            />
            {label(item)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
