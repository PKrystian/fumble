import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { normalizeSearchText } from '@/data/compendium/searchText';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { SearchField } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';

export interface Option {
  id: string;
  name: string;
  meta?: string;
  group?: string;
  detail?: () => ReactNode;
}

const COLLAPSE_FROM = 40;

export function StepSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={panelClass('flex flex-col gap-4 p-4 sm:p-5')}
    >
      <div>
        <h2 id={id} tabIndex={-1} className="panel-title outline-none">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm text-ink-300">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function ChoiceList({
  legend,
  options,
  value,
  onChange,
  searchLabel,
}: {
  legend: string;
  options: Option[];
  value: string;
  onChange: (id: string) => void;
  searchLabel?: string;
}) {
  const { t } = useT();
  const name = useId();
  const [query, setQuery] = useState('');
  const needle = normalizeSearchText(query.trim());
  const shown = needle
    ? options.filter(
        (option) =>
          option.id === value || normalizeSearchText(option.name).includes(needle),
      )
    : options;
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="sr-only">{legend}</legend>
      {searchLabel && (
        <SearchField
          label={searchLabel}
          placeholder={searchLabel}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onClear={() => setQuery('')}
          clearLabel={t('common.clearSearch')}
        />
      )}
      {shown.length === 0 && (
        <p className="text-sm text-ink-400">{t('creator.noMatches')}</p>
      )}
      <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((option) => {
          const checked = option.id === value;
          return (
            <label
              key={option.id}
              className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 text-sm transition-colors ${
                checked
                  ? 'border-arcane-500 bg-arcane-950/60'
                  : 'border-ink-700 bg-ink-900 hover:border-ink-500'
              }`}
            >
              <input
                type="radio"
                name={name}
                className="mt-1 accent-arcane-500"
                checked={checked}
                onChange={() => onChange(option.id)}
              />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="block font-semibold text-ink-50">{option.name}</span>
                {option.meta && (
                  <span className="block text-xs text-ink-300">{option.meta}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function CheckGroup({
  legend,
  options,
  value,
  max,
  onChange,
  locked = [],
  lockedNote,
  expanded = false,
}: {
  legend: string;
  options: Option[];
  value: string[];
  max: number;
  onChange: (value: string[]) => void;
  locked?: string[];
  lockedNote?: string;
  expanded?: boolean;
}) {
  const { t } = useT();
  const id = useId();
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const full = value.length >= max;
  const groups = [...new Set(options.map((option) => option.group ?? ''))];
  const isOpen = (group: string, index: number) =>
    groups.length < 2 ||
    expanded ||
    (toggled[group] ?? (index === 0 || options.length <= COLLAPSE_FROM));
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold text-ink-100">
        {legend}{' '}
        <span className="font-normal text-ink-300">
          {t('creator.chosen', { count: value.length, max })}
        </span>
      </legend>
      {groups.map((group, index) => {
        const members = options.filter((option) => (option.group ?? '') === group);
        const open = isOpen(group, index);
        const picked = members.filter((option) => value.includes(option.id)).length;
        return (
          <div key={group} className="flex flex-col gap-1">
            {groups.length > 1 && (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`${id}-${index}`}
                className="selection-row flex items-center gap-2 font-semibold"
                onClick={() => setToggled({ ...toggled, [group]: !open })}
              >
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  className={open ? '' : '-rotate-90'}
                />
                {t('creator.group', { name: group, count: members.length })}
                {picked > 0 && (
                  <span className="badge">
                    {t('creator.groupChosen', { count: picked })}
                  </span>
                )}
              </button>
            )}
            {open && (
              <div
                id={`${id}-${index}`}
                className="grid gap-1 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
              >
                {members.map((option) => {
                  const fixed = locked.includes(option.id);
                  const checked = fixed || value.includes(option.id);
                  return (
                    <div key={option.id} className="min-w-0">
                      <label
                        className={`flex min-h-10 items-start gap-2 rounded-lg px-2 py-1.5 text-sm ${
                          fixed || (!checked && full)
                            ? 'cursor-not-allowed text-ink-400'
                            : 'cursor-pointer text-ink-100 hover:bg-ink-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 accent-arcane-500"
                          checked={checked}
                          disabled={fixed || (!checked && full)}
                          onChange={() =>
                            onChange(
                              checked
                                ? value.filter((id) => id !== option.id)
                                : [...value, option.id],
                            )
                          }
                        />
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          {option.name}
                          {fixed && lockedNote && (
                            <span className="block text-xs text-ink-400">
                              {lockedNote}
                            </span>
                          )}
                          {option.meta && !fixed && (
                            <span className="block text-xs text-ink-400">
                              {option.meta}
                            </span>
                          )}
                        </span>
                      </label>
                      {option.detail && (
                        <OptionDetail name={option.name} render={option.detail} />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}

function OptionDetail({ name, render }: { name: string; render: () => ReactNode }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <details
      className="ml-8 text-sm"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="w-fit cursor-pointer text-xs text-arcane-300">
        {t('creator.optionDetail')}
        <span className="sr-only">: {name}</span>
      </summary>
      {open && <div className="py-2">{render()}</div>}
    </details>
  );
}

export function EntryDetail({
  category,
  entry,
}: {
  category: string;
  entry: CompendiumEntryBase | undefined;
}) {
  const { t } = useT();
  if (!entry) return null;
  return (
    <details className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-1 text-sm">
      <summary className="cursor-pointer py-2 font-semibold text-ink-100">
        {t('creator.about', { name: entry.name })}
      </summary>
      <div className="border-t border-ink-700 py-3">
        {getCategory(category)!.renderDetail(entry)}
      </div>
    </details>
  );
}

export function MoreToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  const { t } = useT();
  return (
    <label className="flex min-h-10 items-center gap-2 text-sm text-ink-100">
      <input
        type="checkbox"
        className="accent-arcane-500"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {t('creator.more')}
    </label>
  );
}
