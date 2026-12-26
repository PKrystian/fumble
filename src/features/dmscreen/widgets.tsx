import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Dices,
  Pin as PinIcon,
  Sunrise,
  X,
} from 'lucide-react';
import { getCategory } from '@/features/compendium/categories';
import {
  armorClass,
  effectiveMaxHp,
  isDmCharacter,
  passiveScore,
  rechargeItems,
  spellDcText,
} from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { useLiveCharacters } from '@/features/live/hostStore';
import { conditionSummary } from '@/features/character/conditionSummary';
import { applyContentMode } from '@/features/compendium/contentFilter';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { parseMarkup } from '@/features/compendium/markup';
import { rollExpression } from '@/features/dice/engine';
import { useRollStore } from '@/features/dice/rollStore';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import { useLocalizedData } from '@/features/generators/useLocalizedData';
import { isDefeated, sortCombatants } from '@/features/initiative/model';
import { useInitiativeStore } from '@/features/initiative/store';
import { tableDice, diceLabel } from '@/features/tables/model';
import { useTablesStore } from '@/features/tables/store';
import { useContentFilter } from '@/features/campaign/store';
import {
  Button,
  IconButton,
  SearchField,
  Select,
  TextInput,
  ToggleChip,
} from '@/features/ui/primitives';
import { inputClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import {
  categoryLoader,
  loadConditions,
  loadReferenceIndex,
  referenceResults,
} from './data';
import { NOTES_LIMIT, PIN_LIMIT, type Pin, type ScreenWidget } from './model';
import { useScreenStore } from './store';

const DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'] as const;

export function InitiativeWidget() {
  const { t } = useT();
  const combatants = useInitiativeStore((state) => state.combatants);
  const round = useInitiativeStore((state) => state.round);
  const turnId = useInitiativeStore((state) => state.turnId);
  const status = useInitiativeStore((state) => state.status);
  const next = useInitiativeStore((state) => state.next);
  const previous = useInitiativeStore((state) => state.previous);
  const sorted = useMemo(() => sortCombatants(combatants), [combatants]);
  const blocked = status === 'unreadable' || status === 'conflict';

  if (!sorted.length || blocked)
    return (
      <p className="text-sm text-ink-400">
        {t(blocked ? 'dmScreen.initiative.blocked' : 'dmScreen.initiative.empty')}{' '}
        <Link to="/dm/initiative" className="document-link">
          {t('dmScreen.initiative.open')}
        </Link>
      </p>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-ink-300">
          {round > 0
            ? t('dmScreen.initiative.round', { round })
            : t('initiative.notStarted')}
        </span>
        <span className="flex flex-wrap gap-1">
          <Button size="sm" onClick={previous} disabled={round === 0}>
            <ChevronLeft size={16} aria-hidden="true" />{' '}
            {t('dmScreen.initiative.previous')}
          </Button>
          <Button size="sm" variant="primary" onClick={next}>
            {t(round > 0 ? 'dmScreen.initiative.next' : 'initiative.start')}{' '}
            <ChevronRight size={16} aria-hidden="true" />
          </Button>
        </span>
      </div>
      <ol className="flex flex-col gap-1">
        {sorted.map((combatant) => (
          <li
            key={combatant.id}
            aria-current={combatant.id === turnId ? 'true' : undefined}
            className={`grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-2 py-1 text-sm ${
              combatant.id === turnId ? 'bg-arcane-950 text-ink-50' : 'text-ink-200'
            }`}
          >
            <span className="font-semibold tabular-nums">
              {combatant.initiative ?? '-'}
            </span>
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span
                className={`font-semibold ${isDefeated(combatant) ? 'text-ink-400 line-through' : 'text-ink-50'}`}
              >
                {combatant.name}
              </span>
              {(isDefeated(combatant) || combatant.hidden) && (
                <span className="block text-xs text-ink-400">
                  {[
                    isDefeated(combatant) && t('initiative.defeated'),
                    combatant.hidden && t('initiative.hiddenBadge'),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              )}
              {combatant.conditions && (
                <span className="block text-xs text-ember-400">
                  {combatant.conditions}
                </span>
              )}
            </span>
            <span className="text-xs tabular-nums text-ink-300">
              {t('dmScreen.initiative.stats', {
                ac: combatant.ac ?? '-',
                hp:
                  combatant.hpCurrent === null
                    ? '-'
                    : `${combatant.hpCurrent}${combatant.hpMax === null ? '' : `/${combatant.hpMax}`}`,
              })}
            </span>
          </li>
        ))}
      </ol>
      <Link to="/dm/initiative" className="document-link text-sm">
        {t('dmScreen.initiative.open')}
      </Link>
    </div>
  );
}

function Stats({
  items,
  strong = false,
}: {
  items: Array<[string, string | number]>;
  strong?: boolean;
}) {
  return (
    <dl
      className={`flex flex-wrap gap-x-3 gap-y-0.5 ${strong ? 'text-ink-50' : 'text-xs text-ink-300'}`}
    >
      {items.map(([label, value]) => (
        <div key={label} className="flex gap-1">
          <dt className="text-ink-400">{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PartyWidget() {
  const { t } = useT();
  const [dawnStatus, setDawnStatus] = useState<string | null>(null);
  const characters = useCharacterStore((state) => state.characters);
  const order = useCharacterStore((state) => state.order);
  const party = order.flatMap((id) => {
    const character = characters[id];
    return character && !isDmCharacter(character) ? [character] : [];
  });
  const live = useLiveCharacters().filter((character) => !characters[character.id]);

  if (!party.length && !live.length)
    return (
      <p className="text-sm text-ink-400">
        {t('dmScreen.party.empty')}{' '}
        <Link to="/character" className="document-link">
          {t('dmScreen.party.open')}
        </Link>
      </p>
    );

  const dawn = () => {
    const names: string[] = [];
    for (const character of party) {
      const { inventory, recharged } = rechargeItems(
        character.inventory,
        ['dawn'],
        (expression) => rollExpression(expression)?.total ?? null,
      );
      if (!recharged.length) continue;
      useCharacterStore.getState().updateCharacter(character.id, { inventory });
      names.push(character.name.trim() || t('character.unnamed'));
    }
    setDawnStatus(
      names.length
        ? t('dmScreen.party.dawnDone', { list: names.join(', ') })
        : t('dmScreen.party.dawnNothing'),
    );
  };

  return (
    <div className="flex flex-col gap-2">
      {party.some((character) =>
        character.inventory.some((item) => item.charges?.reset === 'dawn'),
      ) && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={dawn}>
            <Sunrise size={16} aria-hidden="true" />
            {t('dmScreen.party.dawn')}
          </Button>
          <p role="status" className="text-sm text-ink-300">
            {dawnStatus}
          </p>
        </div>
      )}
      <ul className="divide-y divide-ink-700">
        {[...party, ...live].map((character) => (
          <li key={character.id} className="py-2 text-sm first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                {live.includes(character) ? (
                  <>
                    {character.name.trim() || t('character.unnamed')}
                    <span className="ml-2 text-xs font-normal text-arcane-300">
                      {t('live.badge')}
                    </span>
                  </>
                ) : (
                  <Link
                    to={`/character/${character.id}`}
                    className="text-arcane-300 underline underline-offset-4 hover:text-ink-50"
                  >
                    {character.name.trim() || t('character.unnamed')}
                  </Link>
                )}
              </h3>
              <Stats
                items={[
                  [t('dmScreen.party.ac'), armorClass(character)],
                  [
                    t('dmScreen.party.hp'),
                    `${character.hp.current}/${effectiveMaxHp(character.hp)}${
                      character.hp.temp > 0 ? ` +${character.hp.temp}` : ''
                    }`,
                  ],
                  [t('dmScreen.party.dc'), spellDcText(character) ?? '-'],
                ]}
                strong
              />
            </div>
            <Stats
              items={[
                [t('dmScreen.party.perception'), passiveScore(character, 'perception')],
                [t('dmScreen.party.insight'), passiveScore(character, 'insight')],
                [
                  t('dmScreen.party.investigation'),
                  passiveScore(character, 'investigation'),
                ],
              ]}
            />
            {conditionSummary(character, t) && (
              <p className="text-xs text-ember-400">{conditionSummary(character, t)}</p>
            )}
            {character.concentration && (
              <p className="text-xs text-arcane-300">
                {t('character.sheet.effects.concentrating', {
                  name: character.concentration,
                })}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DiceWidget() {
  const { t, locale } = useT();
  const inputId = useId();
  const roll = useRollStore((state) => state.roll);
  const last = useRollStore((state) => state.log[0]);
  const error = useRollStore((state) => state.error);
  const [expression, setExpression] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (expression.trim()) roll(expression.trim(), 'normal', t('dmScreen.dice.label'));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1">
        {DICE.map((die) => (
          <Button
            key={die}
            size="sm"
            onClick={() => roll(`1${die}`, 'normal', t('dmScreen.dice.label'))}
          >
            {diceLabel(die, locale)}
          </Button>
        ))}
      </div>
      <form onSubmit={submit} className="flex gap-2" noValidate>
        <label htmlFor={inputId} className="sr-only">
          {t('dmScreen.dice.expression')}
        </label>
        <TextInput
          id={inputId}
          value={expression}
          placeholder={t('dmScreen.dice.placeholder')}
          aria-invalid={error ? true : undefined}
          onChange={(event) => setExpression(event.target.value)}
        />
        <Button type="submit" variant="primary">
          <Dices size={16} aria-hidden="true" /> {t('dmScreen.dice.roll')}
        </Button>
      </form>
      <p role="status" className="text-sm text-ink-200">
        {error
          ? t('dmScreen.dice.error')
          : last
            ? t('dmScreen.dice.result', {
                expression: diceLabel(last.outcome.expression, locale),
                total: last.outcome.total,
              })
            : ''}
      </p>
    </div>
  );
}

export function ConditionsWidget() {
  const { t, locale } = useT();
  const { status, data, retry } = useLocalizedData(loadConditions);
  const mode = useContentFilter();
  const [selected, setSelected] = useState('');
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const conditions = applyContentMode(data ?? [], mode).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  const current = conditions.find((item) => item.id === selected);

  return (
    <div className="flex flex-col gap-3">
      <DataStatusNotice status={status} retry={retry} />
      <ul className="flex flex-wrap gap-1">
        {conditions.map((condition) => (
          <li key={condition.id}>
            <ToggleChip
              active={condition.id === selected}
              onClick={() => setSelected(condition.id === selected ? '' : condition.id)}
            >
              {condition.name}
            </ToggleChip>
          </li>
        ))}
      </ul>
      {current && (
        <div className="reading-content flex flex-col gap-2 text-sm">
          <EntryRenderer entries={current.entries} headingLevel={4} />
          <Link to={`/compendium/conditions/${current.id}`} className="document-link">
            {t('dmScreen.openInCompendium')}
          </Link>
        </div>
      )}
    </div>
  );
}

function PinnedEntry({ widget, pin }: { widget: ScreenWidget; pin: Pin }) {
  const { t } = useT();
  const { status, data, retry } = useLocalizedData(categoryLoader(pin.category));
  const entry = data?.find((item) => item.id === pin.id);
  const category = getCategory(pin.category);
  const name = entry?.name ?? pin.id;

  return (
    <li className="rounded-lg border border-ink-700 bg-ink-900">
      <div className="flex items-center justify-between gap-2 px-3 py-1">
        <details className="min-w-0 flex-1">
          <summary className="cursor-pointer py-1 text-sm font-semibold text-ink-50 [overflow-wrap:anywhere]">
            {name}
          </summary>
          <div className="flex flex-col gap-3 border-t border-ink-700 py-3 text-sm">
            <DataStatusNotice status={status} retry={retry} />
            {status === 'ready' &&
              (entry && category ? (
                category.renderDetail(entry)
              ) : (
                <p className="text-ink-400">{t('dmScreen.reference.missing')}</p>
              ))}
            <Link to={`/compendium/${pin.category}/${pin.id}`} className="document-link">
              {t('dmScreen.openInCompendium')}
            </Link>
          </div>
        </details>
        <IconButton
          label={t('dmScreen.reference.unpin', { name })}
          variant="remove"
          size="sm"
          className="self-start"
          onClick={() =>
            useScreenStore.getState().update(widget.id, {
              pins: widget.pins!.filter(
                (item) => !(item.category === pin.category && item.id === pin.id),
              ),
            })
          }
        >
          <X size={16} aria-hidden="true" />
        </IconButton>
      </div>
    </li>
  );
}

export function ReferenceWidget({ widget }: { widget: ScreenWidget }) {
  const { t, locale } = useT();
  const mode = useContentFilter();
  const [query, setQuery] = useState('');
  const index = useLocalizedData(loadReferenceIndex);
  const pins = widget.pins ?? [];
  const results = index.data ? referenceResults(index.data, mode, locale, query) : [];

  const pin = (category: string, id: string) =>
    useScreenStore.getState().update(widget.id, {
      pins: [...pins, { category, id }].slice(0, PIN_LIMIT),
    });

  return (
    <div className="flex flex-col gap-3">
      <SearchField
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onClear={() => setQuery('')}
        label={t('dmScreen.reference.search')}
        clearLabel={t('common.clearSearch')}
        placeholder={t('dmScreen.reference.placeholder')}
      />
      <DataStatusNotice status={index.status} retry={index.retry} />
      {query.trim() && index.data && (
        <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
          {results.length === 0 && (
            <li className="text-sm text-ink-400">{t('dmScreen.reference.noMatches')}</li>
          )}
          {results.map((result) => {
            const taken = pins.some(
              (item) => item.category === result.category && item.id === result.id,
            );
            return (
              <li key={`${result.category}/${result.id}`}>
                <button
                  type="button"
                  className="selection-row disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={taken || pins.length >= PIN_LIMIT}
                  onClick={() => {
                    pin(result.category, result.id);
                    setQuery('');
                  }}
                >
                  <span className="flex items-center gap-2">
                    <PinIcon size={14} aria-hidden="true" />
                    <span className="font-semibold text-ink-50">{result.name}</span>
                    <span className="text-xs font-normal text-ink-400">
                      {result.categoryLabel}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {pins.length === 0 ? (
        <p className="text-sm text-ink-400">{t('dmScreen.reference.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {pins.map((item) => (
            <PinnedEntry key={`${item.category}/${item.id}`} widget={widget} pin={item} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function TableWidget({ widget }: { widget: ScreenWidget }) {
  const { t, locale } = useT();
  const selectId = useId();
  const tables = useTablesStore((state) => state.data.tables);
  const table = tables.find((item) => item.id === widget.tableId) ?? tables[0];
  const last = table?.history[0];

  if (!table)
    return (
      <p className="text-sm text-ink-400">
        {t('dmScreen.table.empty')}{' '}
        <Link to="/dm/tables" className="document-link">
          {t('dmScreen.table.open')}
        </Link>
      </p>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          <label htmlFor={selectId} className="field-label">
            {t('dmScreen.table.choose')}
          </label>
          <Select
            id={selectId}
            value={table.id}
            onChange={(event) =>
              useScreenStore.getState().update(widget.id, { tableId: event.target.value })
            }
          >
            {tables.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name.trim() || t('tables.untitled')}
              </option>
            ))}
          </Select>
        </div>
        <Button
          variant="primary"
          disabled={!table.rows.length}
          onClick={() => useTablesStore.getState().roll(table.id, 1)}
        >
          <Dices size={16} aria-hidden="true" />
          {t('tables.roll.button', { dice: diceLabel(tableDice(table), locale) })}
        </Button>
      </div>
      <p role="status" className="text-sm text-ink-100 [overflow-wrap:anywhere]">
        {last && (
          <>
            <span className="font-semibold text-arcane-300">{last.roll}:</span>{' '}
            {last.text ? parseMarkup(last.text, locale) : t('tables.noRow')}
          </>
        )}
      </p>
      <Link to={`/dm/tables/${table.id}`} className="document-link text-sm">
        {t('dmScreen.table.open')}
      </Link>
    </div>
  );
}

export function NotesWidget({ widget }: { widget: ScreenWidget }) {
  const { t } = useT();
  const id = useId();
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="sr-only">
        {t('dmScreen.notes.label')}
      </label>
      <textarea
        id={id}
        className={inputClass('min-h-40 resize-y')}
        value={widget.notes ?? ''}
        maxLength={NOTES_LIMIT}
        placeholder={t('dmScreen.notes.placeholder')}
        onChange={(event) =>
          useScreenStore.getState().update(widget.id, { notes: event.target.value })
        }
      />
    </div>
  );
}
