import { ArrowDown, ArrowUp, Check, Pencil, Plus, X } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { SelectField, TextField } from '@/features/dpr/Fields';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import { useLocalizedData } from '@/features/generators/useLocalizedData';
import { Button, IconButton } from '@/features/ui/primitives';
import { inputClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { loadScreenRules } from './data';
import {
  NAME_LIMIT,
  type RuleSnippet,
  type ScreenWidget,
  type Snippet,
  SNIPPET_LIMIT,
  SNIPPET_TEXT_LIMIT,
  SNIPPET_TITLE_LIMIT,
} from './model';
import { useScreenStore } from './store';

function OwnEditor({
  snippet,
  onChange,
  onDone,
}: {
  snippet: Snippet;
  onChange: (patch: Partial<Snippet>) => void;
  onDone: () => void;
}) {
  const { t } = useT();
  const id = useId();
  return (
    <div className="flex flex-col gap-3">
      <TextField
        label={t('dmScreen.rules.snippetTitle')}
        value={snippet.title ?? ''}
        maxLength={SNIPPET_TITLE_LIMIT}
        onChange={(title) => onChange({ title })}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="field-label">
          {t('dmScreen.rules.snippetText')}
        </label>
        <textarea
          id={id}
          className={inputClass('min-h-28 resize-y')}
          value={snippet.text ?? ''}
          maxLength={SNIPPET_TEXT_LIMIT}
          onChange={(event) => onChange({ text: event.target.value })}
        />
      </div>
      <Button size="sm" className="self-start" onClick={onDone}>
        <Check size={16} aria-hidden="true" /> {t('dmScreen.rules.done')}
      </Button>
    </div>
  );
}

function RuleBody({ rule }: { rule: RuleSnippet }) {
  return (
    <>
      <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1">
        {rule.rows.map(([term, text]) => (
          <div key={term} className="contents">
            <dt className="font-semibold text-ink-50">{term}</dt>
            <dd className="text-ink-200">{text}</dd>
          </div>
        ))}
      </dl>
      {rule.text?.map((line) => (
        <p key={line} className="text-ink-300">
          {line}
        </p>
      ))}
    </>
  );
}

function SnippetItem({
  snippet,
  rule,
  ready,
  first,
  last,
  editing,
  onEdit,
  onPatch,
  onMove,
  onRemove,
}: {
  snippet: Snippet;
  rule: RuleSnippet | undefined;
  ready: boolean;
  first: boolean;
  last: boolean;
  editing: boolean;
  onEdit: (editing: boolean) => void;
  onPatch: (patch: Partial<Snippet>) => void;
  onMove: (offset: number) => void;
  onRemove: () => void;
}) {
  const { t } = useT();
  const own = snippet.rule === undefined;
  const name = own
    ? snippet.title?.trim() || t('dmScreen.rules.untitled')
    : (rule?.title ?? snippet.rule!);
  const lines = (snippet.text ?? '').split('\n').filter((line) => line.trim());
  const open = snippet.open ?? false;
  return (
    <li className="relative rounded-lg border border-ink-700 bg-ink-900 px-3 py-1">
      <details
        className="min-w-0"
        open={open}
        onToggle={(event) => {
          if (event.currentTarget.open !== open)
            onPatch({ open: event.currentTarget.open });
        }}
      >
        <summary className="cursor-pointer py-1 pr-28 text-sm font-semibold text-ink-50 [overflow-wrap:anywhere]">
          {name}
        </summary>
        <div className="flex flex-col gap-2 border-t border-ink-700 py-3 text-sm [overflow-wrap:anywhere]">
          {own ? (
            editing ? (
              <OwnEditor
                snippet={snippet}
                onChange={onPatch}
                onDone={() => onEdit(false)}
              />
            ) : lines.length ? (
              lines.map((line, index) => (
                <p key={index} className="text-ink-200">
                  {line}
                </p>
              ))
            ) : (
              <p className="text-ink-400">{t('dmScreen.rules.noText')}</p>
            )
          ) : rule ? (
            <RuleBody rule={rule} />
          ) : (
            ready && <p className="text-ink-400">{t('dmScreen.rules.missing')}</p>
          )}
        </div>
      </details>
      <span className="absolute right-2 top-1 flex gap-1">
        {own && (
          <IconButton
            label={t('dmScreen.rules.editSnippet', { name })}
            variant="ghost"
            size="sm"
            aria-pressed={editing}
            onClick={() => {
              if (!editing) onPatch({ open: true });
              onEdit(!editing);
            }}
          >
            <Pencil size={16} aria-hidden="true" />
          </IconButton>
        )}
        <IconButton
          label={t('dmScreen.moveUp', { name })}
          variant="ghost"
          size="sm"
          disabled={first}
          onClick={() => onMove(-1)}
        >
          <ArrowUp size={16} aria-hidden="true" />
        </IconButton>
        <IconButton
          label={t('dmScreen.moveDown', { name })}
          variant="ghost"
          size="sm"
          disabled={last}
          onClick={() => onMove(1)}
        >
          <ArrowDown size={16} aria-hidden="true" />
        </IconButton>
        <IconButton
          label={t('dmScreen.rules.remove', { name })}
          variant="remove"
          size="sm"
          onClick={onRemove}
        >
          <X size={16} aria-hidden="true" />
        </IconButton>
      </span>
    </li>
  );
}

export function RulesWidget({ widget }: { widget: ScreenWidget }) {
  const { t } = useT();
  const { status, data, retry } = useLocalizedData(loadScreenRules);
  const [choice, setChoice] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const snippets = widget.snippets ?? [];
  const rules = useMemo(() => data?.rules ?? [], [data]);
  const byId = useMemo(() => new Map(rules.map((rule) => [rule.id, rule])), [rules]);
  const used = new Set(snippets.map((snippet) => snippet.rule));
  const available = rules.filter((rule) => !used.has(rule.id));
  const selected = available.find((rule) => rule.id === choice) ?? available[0];
  const full = snippets.length >= SNIPPET_LIMIT;
  const allOpen = snippets.every((snippet) => snippet.open);

  const save = (next: Snippet[]) =>
    useScreenStore.getState().update(widget.id, { snippets: next });
  const patch = (id: string, change: Partial<Snippet>) =>
    save(
      snippets.map((snippet) =>
        snippet.id === id ? { ...snippet, ...change } : snippet,
      ),
    );
  const move = (index: number, offset: number) => {
    const next = [...snippets];
    next.splice(index + offset, 0, ...next.splice(index, 1));
    save(next);
  };

  return (
    <div className="flex flex-col gap-3">
      <DataStatusNotice status={status} retry={retry} />
      {snippets.length > 1 && (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          onClick={() =>
            save(snippets.map((snippet) => ({ ...snippet, open: !allOpen })))
          }
        >
          {t(allOpen ? 'dmScreen.rules.collapseAll' : 'dmScreen.rules.expandAll')}
        </Button>
      )}
      {snippets.length === 0 ? (
        <p className="text-sm text-ink-400">{t('dmScreen.rules.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {snippets.map((snippet, index) => (
            <SnippetItem
              key={snippet.id}
              snippet={snippet}
              rule={snippet.rule === undefined ? undefined : byId.get(snippet.rule)}
              ready={status === 'ready'}
              first={index === 0}
              last={index === snippets.length - 1}
              editing={editing === snippet.id}
              onEdit={(value) => setEditing(value ? snippet.id : null)}
              onPatch={(change) => patch(snippet.id, change)}
              onMove={(offset) => move(index, offset)}
              onRemove={() => save(snippets.filter((item) => item.id !== snippet.id))}
            />
          ))}
        </ul>
      )}
      <details className="rounded-lg border border-ink-700 px-3 py-1 text-sm">
        <summary className="cursor-pointer py-1 font-semibold text-ink-100">
          {t('dmScreen.rules.customize')}
        </summary>
        <div className="flex flex-col gap-3 py-3">
          <TextField
            label={t('dmScreen.rules.panelTitle')}
            value={widget.title ?? ''}
            maxLength={NAME_LIMIT}
            placeholder={t('dmScreen.widgets.rules')}
            onChange={(title) => useScreenStore.getState().update(widget.id, { title })}
          />
          {data && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <SelectField
                  label={t('dmScreen.rules.choose')}
                  value={selected?.id ?? ''}
                  onChange={setChoice}
                >
                  {data.topics.map((topic) => {
                    const items = available.filter((rule) => rule.topic === topic.id);
                    return (
                      items.length > 0 && (
                        <optgroup key={topic.id} label={topic.name}>
                          {items.map((rule) => (
                            <option key={rule.id} value={rule.id}>
                              {rule.title}
                            </option>
                          ))}
                        </optgroup>
                      )
                    );
                  })}
                </SelectField>
              </div>
              <Button
                disabled={!selected || full}
                onClick={() =>
                  save([
                    ...snippets,
                    { id: crypto.randomUUID(), rule: selected!.id, open: true },
                  ])
                }
              >
                <Plus size={16} aria-hidden="true" /> {t('dmScreen.rules.add')}
              </Button>
            </div>
          )}
          <Button
            className="self-start"
            disabled={full}
            onClick={() => {
              const id = crypto.randomUUID();
              save([...snippets, { id, title: '', text: '', open: true }]);
              setEditing(id);
            }}
          >
            <Plus size={16} aria-hidden="true" /> {t('dmScreen.rules.own')}
          </Button>
        </div>
      </details>
    </div>
  );
}
