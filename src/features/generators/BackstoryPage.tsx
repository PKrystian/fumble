import { useId, useState, type ReactNode } from 'react';
import { Check, Copy, Dices, NotebookPen } from 'lucide-react';
import { stripMarkup } from '@/data/transform/util';
import { NumberField, Panel } from '@/features/character/fields';
import { characterLabel } from '@/features/statgen/model';
import { parseMarkup } from '@/features/compendium/markup';
import { Button, Select } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { AddToNotesDialog } from './AddToNotesDialog';
import { useBackstoryStore } from './backstoryStore';
import { DataStatusNotice } from './DataStatus';
import {
  BACKGROUNDS,
  CHARISMA_RANGE,
  CLASSES,
  generateLife,
  lifeSummary,
  lifeText,
  lineText,
  loadLifeTables,
  RACES,
  type LifeLine,
  type LifeRace,
  type LifeTables,
} from './lifegen';
import { useLocalizedData } from './useLocalizedData';

function Lines({ tables, lines }: { tables: LifeTables; lines: LifeLine[] }) {
  const { t, locale } = useT();
  return (
    <ul className="flex flex-col gap-2">
      {lines.map((entry, index) => {
        const text = lineText(tables, entry);
        return (
          <li key={`${entry.label}-${index}`} className="text-sm leading-6 text-ink-200">
            <span className="font-semibold text-ink-50">
              {t(`backstory.labels.${entry.label}`, { number: entry.number ?? 0 })}
              {text ? ':' : ''}
            </span>{' '}
            {parseMarkup(text, locale)}
            {entry.children && (
              <div className="mt-2 border-l border-ink-700 pl-4">
                <Lines tables={tables} lines={entry.children} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 text-sm">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children}
    </div>
  );
}

function Backstory({ tables }: { tables: LifeTables }) {
  const { t, locale } = useT();
  const races = RACES.map((race, index) => ({
    race,
    label: tables.race!.rows[index]!.text[0] ?? race,
  })).sort((a, b) => a.label.localeCompare(b.label, locale));
  const byCaption = (keys: readonly string[], kind: string) =>
    [...keys].sort((a, b) =>
      tables[`${kind}-${a}`]!.caption.localeCompare(
        tables[`${kind}-${b}`]!.caption,
        locale,
      ),
    );
  const options = useBackstoryStore((state) => state.options);
  const result = useBackstoryStore((state) => state.result);
  const setOptions = useBackstoryStore((state) => state.setOptions);
  const setResult = useBackstoryStore((state) => state.setResult);
  const raceId = useId();
  const backgroundId = useId();
  const classId = useId();
  const ageId = useId();
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null);
  const text = result
    ? lifeText(
        tables,
        result,
        (key, number) => t(`backstory.labels.${key}`, { number: number ?? 0 }),
        stripMarkup,
      )
    : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setFailed(false);
    } catch {
      setCopied(false);
      setFailed(true);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Panel title={t('backstory.options')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field id={raceId} label={t('backstory.labels.race')}>
            <Select
              id={raceId}
              value={options.race}
              onChange={(event) =>
                setOptions({ race: event.target.value as LifeRace | '' })
              }
            >
              <option value="">{t('backstory.random')}</option>
              {races.map(({ race, label }) => (
                <option key={race} value={race}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field id={backgroundId} label={t('backstory.labels.background')}>
            <Select
              id={backgroundId}
              value={options.background}
              onChange={(event) => setOptions({ background: event.target.value })}
            >
              <option value="">{t('backstory.random')}</option>
              {byCaption(BACKGROUNDS, 'background').map((background) => (
                <option key={background} value={background}>
                  {tables[`background-${background}`]!.caption}
                </option>
              ))}
            </Select>
          </Field>
          <Field id={classId} label={t('backstory.labels.class')}>
            <Select
              id={classId}
              value={options.className}
              onChange={(event) => setOptions({ className: event.target.value })}
            >
              <option value="">{t('backstory.random')}</option>
              {byCaption(CLASSES, 'class').map((className) => (
                <option key={className} value={className}>
                  {tables[`class-${className}`]!.caption}
                </option>
              ))}
            </Select>
          </Field>
          <Field id={ageId} label={t('backstory.labels.age')}>
            <Select
              id={ageId}
              value={options.age === null ? '' : String(options.age)}
              onChange={(event) =>
                setOptions({
                  age: event.target.value === '' ? null : Number(event.target.value),
                })
              }
            >
              <option value="">{t('backstory.random')}</option>
              {tables['life-events-by-age']!.rows.map((row, index) => (
                <option key={row.min} value={String(index)}>
                  {row.text[0]}
                </option>
              ))}
            </Select>
          </Field>
          <NumberField
            label={t('backstory.charisma')}
            value={options.charisma}
            min={CHARISMA_RANGE.min}
            max={CHARISMA_RANGE.max}
            onChange={(charisma) => setOptions({ charisma })}
          />
        </div>
        <p className="text-sm text-ink-400">{t('backstory.help')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            onClick={() => {
              setResult(generateLife(tables, options));
              setCopied(false);
              setNotice(null);
            }}
          >
            <Dices size={16} aria-hidden="true" />
            {t('backstory.generate')}
          </Button>
          <Button disabled={!result} onClick={copy}>
            {copied ? (
              <Check size={16} aria-hidden="true" />
            ) : (
              <Copy size={16} aria-hidden="true" />
            )}
            {t(copied ? 'generators.copied' : 'backstory.copy')}
          </Button>
          <Button disabled={!result} onClick={() => setAdding(true)}>
            <NotebookPen size={16} aria-hidden="true" />
            {t('backstory.notes.open')}
          </Button>
        </div>
        <div role="status" className="text-sm">
          {failed && (
            <p role="alert" className="notice notice-error">
              {t('common.clipboardError')}
            </p>
          )}
          {notice && (
            <span className="text-ink-300">
              {notice.text}{' '}
              <Link to={`/character/${notice.id}?tab=notes`} className="document-link">
                {t('statgen.apply.openCharacter')}
              </Link>
            </span>
          )}
        </div>
      </Panel>

      {result ? (
        <>
          <p className="text-sm text-ink-300">
            {t('backstory.summary', lifeSummary(tables, result))}
          </p>
          <Panel title={t('backstory.labels.origins')}>
            <Lines tables={tables} lines={result.origins} />
          </Panel>
          <Panel title={t('backstory.labels.decisions')}>
            <Lines tables={tables} lines={result.decisions} />
          </Panel>
          <Panel title={t('backstory.labels.events')}>
            <Lines tables={tables} lines={result.events} />
          </Panel>
          <p className="text-sm text-ink-400">
            {t('backstory.source')}{' '}
            <Link to="/books/xge" className="document-link">
              {t('backstory.sourceLink')}
            </Link>
          </p>
        </>
      ) : (
        <p className="text-sm text-ink-400">{t('backstory.empty')}</p>
      )}
      {adding && (
        <AddToNotesDialog
          text={text}
          onAdded={(character) => {
            setAdding(false);
            setNotice({
              id: character.id,
              text: t('backstory.notes.done', { name: characterLabel(character, t) }),
            });
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}

export function BackstoryPage() {
  const { t } = useT();
  useSeo(t('seo.pageTitles.backstory'), t('seo.pageDescriptions.backstory'));
  const { status, data, retry } = useLocalizedData(loadLifeTables);

  return (
    <div className="page-shell">
      <header className="mb-6">
        <h1 className="page-title">{t('backstory.title')}</h1>
        <p className="page-description">{t('backstory.description')}</p>
      </header>
      <DataStatusNotice status={status} retry={retry} />
      {data && <Backstory tables={data} />}
    </div>
  );
}
