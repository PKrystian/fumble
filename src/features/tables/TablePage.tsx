import { useId, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ClipboardPaste,
  Copy,
  Dices,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import { NumberField, Panel } from '@/features/character/fields';
import { parseMarkup } from '@/features/compendium/markup';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, IconButton, Select, TextInput } from '@/features/ui/primitives';
import { inputClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import {
  diceCoverage,
  diceLabel,
  parseRows,
  rangesShifted,
  rangeLabel,
  ROLL_COUNTS,
  rowsText,
  tableDice,
  tableRanges,
  TEXT_LIMIT,
  WEIGHT_RANGE,
  type RandomTable,
  type TableResult,
} from './model';
import { useTablesStore } from './store';
import { TableDialog } from './TableDialog';
import { TablesDataNotice } from './TablesDataNotice';
import { brokenReferences, linkedTables } from './roll';
import { ShareButton } from '@/features/share/ShareButton';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function PasteDialog({ table, onClose }: { table: RandomTable; onClose: () => void }) {
  const { t } = useT();
  const formId = useId();
  const textId = useId();
  const [text, setText] = useState('');
  const [append, setAppend] = useState(true);
  const rows = parseRows(text, () => crypto.randomUUID());

  const submit = (event: FormEvent) => {
    event.preventDefault();
    useTablesStore.getState().replaceRows(table.id, rows, append);
    onClose();
  };

  return (
    <FormDialog
      draft={text}
      title={t('tables.paste.title')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary" disabled={!rows.length}>
            {t('tables.paste.submit', { count: rows.length })}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={textId} className="field-label">
            {t('tables.form.rows')}
          </label>
          <textarea
            id={textId}
            data-dialog-focus
            className={inputClass('resize-y font-mono')}
            rows={10}
            value={text}
            placeholder={t('tables.form.rowsPlaceholder')}
            onChange={(event) => setText(event.target.value)}
          />
          <span className="text-xs text-ink-400">{t('tables.form.rowsHint')}</span>
          {rangesShifted(text, append ? '' : table.dice) && (
            <p role="status" className="notice text-xs">
              {t('tables.form.rowsShifted')}
            </p>
          )}
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!append}
            onChange={(event) => setAppend(!event.target.checked)}
          />
          {t('tables.paste.replace')}
        </label>
      </form>
    </FormDialog>
  );
}

function ResultList({ results }: { results: TableResult[] }) {
  const { t, locale } = useT();
  return (
    <ol className="flex flex-col gap-2">
      {results.map((result, index) => (
        <li
          key={`${result.at}-${index}`}
          className="flex gap-3 rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-sm"
        >
          <span className="w-10 shrink-0 font-semibold tabular-nums text-arcane-300">
            {result.roll}
          </span>
          <span className="min-w-0 text-ink-100 [overflow-wrap:anywhere]">
            {result.text ? parseMarkup(result.text, locale) : t('tables.noRow')}
          </span>
        </li>
      ))}
    </ol>
  );
}

function RowsEditor({
  table,
  highlight,
}: {
  table: RandomTable;
  highlight: string | null;
}) {
  const { t, locale } = useT();
  const store = useTablesStore.getState();
  const ranges = tableRanges(table);
  const coverage = diceCoverage(table);
  const last = ranges[ranges.length - 1];
  const [copied, setCopied] = useState(false);
  const [pasting, setPasting] = useState(false);
  const mismatch =
    coverage && last && (ranges[0]!.min !== coverage.min || last.max !== coverage.max);

  return (
    <Panel
      title={t('tables.rows.title', { count: table.rows.length })}
      action={
        <div className="flex flex-wrap gap-1">
          <Button size="sm" onClick={() => setPasting(true)}>
            <ClipboardPaste size={16} aria-hidden="true" /> {t('tables.rows.paste')}
          </Button>
          <Button
            size="sm"
            disabled={!table.rows.length}
            onClick={async () => setCopied(await copyText(rowsText(table)))}
          >
            {copied ? (
              <Check size={16} aria-hidden="true" />
            ) : (
              <Copy size={16} aria-hidden="true" />
            )}
            {t(copied ? 'tables.copied' : 'tables.rows.copy')}
          </Button>
        </div>
      }
    >
      <p className="text-sm text-ink-400">{t('tables.rows.help')}</p>
      {mismatch && (
        <p className="notice">
          {t('tables.rows.mismatch', {
            dice: diceLabel(tableDice(table), locale),
            min: coverage.min,
            max: coverage.max,
            from: ranges[0]!.min,
            to: last.max,
          })}
        </p>
      )}
      {table.rows.length > 0 && (
        <ol className="flex flex-col gap-2">
          {table.rows.map((row, index) => {
            const label = rangeLabel(ranges[index]!);
            return (
              <li
                key={row.id}
                data-row={row.id}
                className={`grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-2 rounded-lg border p-2 sm:grid-cols-[4rem_minmax(0,1fr)_6rem_auto] ${
                  row.id === highlight
                    ? 'border-arcane-500 bg-arcane-950'
                    : 'border-ink-700 bg-ink-900'
                }`}
              >
                <span className="pt-2 text-sm font-semibold tabular-nums text-ink-300">
                  {label}
                </span>
                <TextInput
                  aria-label={t('tables.rows.text', { range: label })}
                  value={row.text}
                  maxLength={TEXT_LIMIT}
                  onChange={(event) =>
                    store.updateRow(table.id, row.id, { text: event.target.value })
                  }
                />
                <div className="col-start-2 flex items-end gap-2 sm:contents">
                  <NumberField
                    label={t('tables.rows.weight', { range: label })}
                    hideLabel
                    value={row.weight}
                    min={WEIGHT_RANGE.min}
                    max={WEIGHT_RANGE.max}
                    phoneLabel={t('tables.rows.weightShort')}
                    className="flex-1 sm:flex-none"
                    onChange={(weight) => store.updateRow(table.id, row.id, { weight })}
                  />
                  <span className="flex gap-1">
                    <IconButton
                      label={t('tables.rows.up', { range: label })}
                      variant="ghost"
                      size="sm"
                      disabled={index === 0}
                      onClick={() => store.moveRow(table.id, row.id, -1)}
                    >
                      <ArrowUp size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton
                      label={t('tables.rows.down', { range: label })}
                      variant="ghost"
                      size="sm"
                      disabled={index === table.rows.length - 1}
                      onClick={() => store.moveRow(table.id, row.id, 1)}
                    >
                      <ArrowDown size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton
                      variant="remove"
                      label={t('tables.rows.remove', { range: label })}
                      size="sm"
                      onClick={() => store.removeRow(table.id, row.id)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </IconButton>
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div>
        <Button
          size="sm"
          onClick={() => {
            const id = store.addRow(table.id);
            if (id)
              requestAnimationFrame(() =>
                document.querySelector<HTMLElement>(`[data-row="${id}"] input`)?.focus(),
              );
          }}
        >
          <Plus size={16} aria-hidden="true" /> {t('tables.rows.add')}
        </Button>
      </div>
      {pasting && <PasteDialog table={table} onClose={() => setPasting(false)} />}
    </Panel>
  );
}

function TableView({ table }: { table: RandomTable }) {
  const { t, locale } = useT();
  const countId = useId();
  const [count, setCount] = useState<number>(1);
  const [results, setResults] = useState<TableResult[]>([]);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const store = useTablesStore.getState();
  const tables = useTablesStore((state) => state.data.tables);
  const broken = brokenReferences(table, tables);
  const name = table.name.trim() || t('tables.untitled');

  return (
    <div className="page-shell">
      <Link to="/dm/tables" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> {t('tables.back')}
      </Link>
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title [overflow-wrap:anywhere]">{name}</h1>
          <p className="page-description [overflow-wrap:anywhere]">
            {table.description ||
              t('tables.list.summary', {
                count: table.rows.length,
                dice: diceLabel(tableDice(table), locale),
              })}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Button onClick={() => setEditing(true)}>
            <Pencil size={16} aria-hidden="true" /> {t('tables.edit')}
          </Button>
          <ShareButton
            entry={{
              kind: 'table',
              data: { ...table, linked: linkedTables(table, tables) },
            }}
          />
        </div>
      </header>

      <TablesDataNotice />

      <div className="flex flex-col gap-6">
        <Panel title={t('tables.roll.title')}>
          {broken.length > 0 && (
            <p role="status" className="notice notice-warning mb-3 text-sm">
              {t('tables.roll.broken', {
                list: broken.map((reference) => `[[${reference}]]`).join(', '),
              })}
            </p>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex min-w-0 flex-col gap-1 text-sm">
              <label htmlFor={countId} className="field-label">
                {t('tables.roll.count')}
              </label>
              <Select
                id={countId}
                value={String(count)}
                onChange={(event) => setCount(Number(event.target.value))}
              >
                {ROLL_COUNTS.map((value) => (
                  <option key={value} value={String(value)}>
                    {value}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              variant="primary"
              disabled={table.rows.length === 0}
              onClick={() => {
                setResults(store.roll(table.id, count));
                setCopied(false);
              }}
            >
              <Dices size={16} aria-hidden="true" />
              {t('tables.roll.button', { dice: diceLabel(tableDice(table), locale) })}
            </Button>
            {results.length > 0 && (
              <Button
                onClick={async () =>
                  setCopied(
                    await copyText(
                      results
                        .map((result) => `${result.roll}: ${result.text}`)
                        .join('\n'),
                    ),
                  )
                }
              >
                {copied ? (
                  <Check size={16} aria-hidden="true" />
                ) : (
                  <Copy size={16} aria-hidden="true" />
                )}
                {t(copied ? 'tables.copied' : 'tables.roll.copy')}
              </Button>
            )}
          </div>
          {table.rows.length === 0 && (
            <p className="text-sm text-ink-400">{t('tables.roll.empty')}</p>
          )}
          <div role="status" aria-live="polite">
            {results.length > 0 && <ResultList results={results} />}
          </div>
          <p className="text-xs text-ink-400">{t('tables.roll.syntax')}</p>
        </Panel>

        <RowsEditor
          table={table}
          highlight={results.length === 1 ? results[0]!.rowId : null}
        />

        <Panel
          title={t('tables.history.title')}
          action={
            table.history.length > 0 ? (
              <Button
                variant="danger"
                size="sm"
                onClick={() => store.clearHistory(table.id)}
              >
                <Trash2 size={16} aria-hidden="true" /> {t('tables.history.clear')}
              </Button>
            ) : undefined
          }
        >
          {table.history.length === 0 ? (
            <p className="text-sm text-ink-400">{t('tables.history.empty')}</p>
          ) : (
            <ResultList results={table.history} />
          )}
        </Panel>
      </div>

      {editing && (
        <TableDialog
          title={t('tables.form.editTitle')}
          submitLabel={t('common.save')}
          initial={{
            name: table.name,
            dice: table.dice,
            description: table.description,
            rows: '',
          }}
          onSubmit={(settings) => {
            store.update(table.id, {
              name: settings.name,
              dice: settings.dice,
              description: settings.description,
            });
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

export function TablePage() {
  const { id = '' } = useParams();
  const { t } = useT();
  const table = useTablesStore((state) =>
    state.data.tables.find((item) => item.id === id),
  );
  const blocked = useTablesStore((state) => state.blocked);
  useSeo(
    table?.name.trim() || t('tables.title'),
    t('seo.pageDescriptions.tables'),
    false,
  );

  if (!table)
    return (
      <div className="page-shell">
        <Link to="/dm/tables" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> {t('tables.back')}
        </Link>
        <TablesDataNotice />
        <div className="empty-state">
          {t(blocked ? 'tables.unavailable' : 'tables.notFound')}
        </div>
      </div>
    );
  return <TableView table={table} />;
}
