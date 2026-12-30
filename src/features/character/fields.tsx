import { useContext, useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { inputClass, panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { PanelFrameContext, parseDecimal, parseWholeNumber } from './panelFrame';

function FieldLabel({ text, hidden }: { text: string; hidden?: boolean | undefined }) {
  return <span className={hidden ? 'sr-only' : 'field-label'}>{text}</span>;
}

interface TextFieldProps {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  wrap?: boolean;
}

export function TextField({
  label,
  hideLabel,
  value,
  onChange,
  placeholder,
  wrap,
}: TextFieldProps) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      <FieldLabel text={label} hidden={hideLabel} />
      {wrap ? (
        <textarea
          rows={1}
          className={inputClass('block field-sizing-content max-h-60 resize-y')}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value.replace(/\s*\n\s*/g, ' '))}
        />
      ) : (
        <input
          type="text"
          className={inputClass()}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </label>
  );
}

interface NumberFieldProps {
  label: string;
  hideLabel?: boolean;
  phoneLabel?: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  className?: string;
  inputClassName?: string;
  hint?: ReactNode;
  decimal?: boolean;
  commitOnBlur?: boolean;
}

export function NumberField({
  label,
  hideLabel,
  phoneLabel,
  value,
  onChange,
  min,
  max,
  className,
  inputClassName,
  hint,
  decimal = false,
  commitOnBlur = false,
}: NumberFieldProps) {
  const { t } = useT();
  const id = useId();
  const parse = decimal ? parseDecimal : parseWholeNumber;
  const [draft, setDraft] = useState<string | null>(null);
  const [keptValue, setKeptValue] = useState<number | null>(null);
  const shown = draft ?? (Number.isFinite(value) ? String(value) : '');
  const invalid = draft !== null && parse(draft, min, max) === null;
  const commit = (text: string) => {
    const next = parse(text, min, max);
    if (next !== null && next !== value) onChange(next);
  };
  const kept = draft === null && keptValue !== null && Object.is(keptValue, value);
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [invalid || kept ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`flex min-w-0 flex-col gap-1 text-sm ${className ?? ''}`.trim()}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'field-label'}>
        {label}
      </label>
      {phoneLabel && (
        <span aria-hidden="true" className="field-label sm:hidden">
          {phoneLabel}
        </span>
      )}
      <input
        id={id}
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
        autoComplete="off"
        className={inputClass(`tabular-nums ${inputClassName ?? ''}`.trim())}
        value={shown}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy || undefined}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          setKeptValue(null);
          if (!commitOnBlur) commit(text);
        }}
        onKeyDown={(event) => {
          if (commitOnBlur && event.key === 'Enter') commit(shown);
        }}
        onBlur={() => {
          if (commitOnBlur) commit(shown);
          if (invalid) setKeptValue(value);
          setDraft(null);
        }}
      />
      {invalid && (
        <span id={errorId} className="text-xs text-red-300">
          {t(
            decimal
              ? 'character.sheet.validation.decimalRange'
              : 'character.sheet.validation.range',
            { min, max },
          )}
        </span>
      )}
      {kept && (
        <span id={errorId} role="status" className="text-xs text-red-300">
          {t(
            decimal
              ? 'character.sheet.validation.decimalKept'
              : 'character.sheet.validation.kept',
            { min, max },
          )}
        </span>
      )}
      {hint && (
        <span id={hintId} className="text-xs text-ink-400">
          {hint}
        </span>
      )}
    </div>
  );
}

interface TextAreaProps {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
}

export function TextArea({
  label,
  hideLabel,
  value,
  onChange,
  rows = 4,
  placeholder,
}: TextAreaProps) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      <FieldLabel text={label} hidden={hideLabel} />
      <textarea
        className={inputClass('resize-y')}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

interface PanelProps {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}

export function Panel({ title, children, action }: PanelProps) {
  const frame = useContext(PanelFrameContext);
  const headingId = useId();
  const bodyId = useId();
  const collapsed = Boolean(frame?.collapsible && frame.collapsed);

  return (
    <section
      aria-labelledby={headingId}
      className={panelClass('flex min-w-0 flex-col gap-3 p-4')}
    >
      <header className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="panel-title min-w-0 break-words">
          {frame?.collapsible ? (
            <button
              type="button"
              className="panel-toggle"
              aria-expanded={!collapsed}
              aria-controls={bodyId}
              onClick={frame.toggle}
            >
              <ChevronDown
                size={16}
                aria-hidden="true"
                className={collapsed ? '-rotate-90' : ''}
              />
              {title}
            </button>
          ) : (
            title
          )}
        </h2>
        {(action || frame?.layoutMenu) && (
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1">
            {action}
            {frame?.layoutMenu}
          </div>
        )}
      </header>
      {!collapsed && (
        <div id={bodyId} className="flex min-w-0 flex-col gap-3">
          {children}
        </div>
      )}
    </section>
  );
}
