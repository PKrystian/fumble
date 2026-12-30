import { sourceName } from '@/data/compendium/sources';
import { Dices, Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { MonsterEntry } from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { SelectField, TextField } from '@/features/dpr/Fields';
import { campaignDate } from '@/features/factions/format';
import { useFactionsStore } from '@/features/factions/store';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import { useLocalizedData } from '@/features/generators/useLocalizedData';
import { Button, IconButton, SearchField } from '@/features/ui/primitives';
import { inputClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import {
  ATTITUDES,
  DATE_LIMIT,
  ENTRY_LIMIT,
  LINK_LIMIT,
  NAME_LIMIT,
  type Npc,
  type NpcAttitude,
  type NpcStatus,
  rollTrait,
  SHORT_LIMIT,
  STATUSES,
  TEXT_LIMIT,
  type Trait,
} from './model';
import { loadNpcTraits, useNpcsStore } from './store';

const store = useNpcsStore.getState;
const bestiary = getCategory('bestiary')!;

function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className={panelClass('flex flex-col gap-3 p-4')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="panel-title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  action,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  action?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1 text-sm">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        {action}
      </div>
      <textarea
        id={id}
        className={inputClass('resize-y')}
        rows={2}
        maxLength={TEXT_LIMIT}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export function DetailsPanel({ npc }: { npc: Npc }) {
  const { t } = useT();
  const factions = useFactionsStore((state) => state.factions);
  const set = (patch: Partial<Npc>) => store().update(npc.id, patch);
  return (
    <Panel title={t('npcs.details.title')}>
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
        <TextField
          label={t('npcs.details.name')}
          value={npc.name}
          maxLength={NAME_LIMIT}
          onChange={(name) => set({ name })}
        />
        <TextField
          label={t('npcs.details.species')}
          value={npc.species}
          maxLength={SHORT_LIMIT}
          onChange={(species) => set({ species })}
        />
        <TextField
          label={t('npcs.details.role')}
          value={npc.role}
          maxLength={SHORT_LIMIT}
          onChange={(role) => set({ role })}
        />
        <TextField
          label={t('npcs.details.location')}
          value={npc.location}
          maxLength={SHORT_LIMIT}
          onChange={(location) => set({ location })}
        />
        <SelectField
          label={t('npcs.details.faction')}
          value={factions.some((item) => item.id === npc.factionId) ? npc.factionId : ''}
          onChange={(factionId) => set({ factionId })}
        >
          <option value="">{t('npcs.details.noFaction')}</option>
          {factions.map((faction, index) => (
            <option key={faction.id} value={faction.id}>
              {faction.name.trim() || t('factions.default', { n: index + 1 })}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('npcs.details.status')}
          value={npc.status}
          onChange={(status) => set({ status: status as NpcStatus })}
        >
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`npcs.statuses.${status}`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('npcs.details.attitude')}
          value={npc.attitude}
          onChange={(attitude) => set({ attitude: attitude as NpcAttitude })}
        >
          {ATTITUDES.map((attitude) => (
            <option key={attitude} value={attitude}>
              {t(`npcs.details.attitudes.${attitude}`)}
            </option>
          ))}
        </SelectField>
      </div>
      <TextAreaField
        label={t('npcs.details.notes')}
        value={npc.notes}
        onChange={(notes) => store().update(npc.id, { notes })}
      />
    </Panel>
  );
}

export function PortrayalPanel({ npc }: { npc: Npc }) {
  const { t } = useT();
  const traits = useLocalizedData(loadNpcTraits);
  const roll = (trait: Trait) =>
    store().update(npc.id, { [trait]: rollTrait(traits.data!, trait) });
  const field = (trait: Trait) => (
    <TextAreaField
      key={trait}
      label={t(`npcs.traits.${trait}`)}
      value={npc[trait]}
      onChange={(value) => store().update(npc.id, { [trait]: value })}
      action={
        traits.data && (
          <IconButton
            label={t('npcs.portrayal.roll', { trait: t(`npcs.traits.${trait}`) })}
            variant="ghost"
            size="sm"
            onClick={() => roll(trait)}
          >
            <Dices size={16} aria-hidden="true" />
          </IconButton>
        )
      }
    />
  );
  const empty = (['appearance', 'voice', 'personality', 'motivation'] as const).filter(
    (trait) => !npc[trait].trim(),
  );
  return (
    <>
      <Panel
        title={t('npcs.portrayal.title')}
        action={
          traits.data && (
            <Button
              size="sm"
              disabled={empty.length === 0}
              onClick={() =>
                store().update(
                  npc.id,
                  Object.fromEntries(
                    empty.map((trait) => [trait, rollTrait(traits.data!, trait)]),
                  ),
                )
              }
            >
              <Dices size={16} aria-hidden="true" /> {t('npcs.portrayal.rollEmpty')}
            </Button>
          )
        }
      >
        <DataStatusNotice status={traits.status} retry={traits.retry} />
        {field('appearance')}
        {field('voice')}
        {field('personality')}
        {field('motivation')}
      </Panel>
      <Panel title={t('npcs.secret.title')}>
        <p className="text-xs text-ink-400">{t('npcs.secret.help')}</p>
        {field('secret')}
      </Panel>
    </>
  );
}

function StatblockSearch({ npc, onDone }: { npc: Npc; onDone: () => void }) {
  const { t, locale } = useT();
  const [retry, setRetry] = useState(0);
  const { status, items } = useCategoryItems(bestiary, true, undefined, undefined, retry);
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (status === 'ready') search.current?.focus();
  }, [status]);
  const monsters = useMemo(
    () => (items as MonsterEntry[]).filter((item) => !item.hidden),
    [items],
  );
  const needle = query.trim().toLowerCase();
  const results = needle
    ? monsters
        .filter((item) => item.name.toLowerCase().includes(needle))
        .sort(
          (a, b) =>
            Number(!a.name.toLowerCase().startsWith(needle)) -
              Number(!b.name.toLowerCase().startsWith(needle)) ||
            a.name.length - b.name.length,
        )
        .slice(0, 8)
    : [];
  return (
    <div className="flex flex-col gap-2">
      <DataStatusNotice status={status} retry={() => setRetry((value) => value + 1)} />
      {status === 'ready' && (
        <>
          <SearchField
            ref={search}
            label={t('npcs.statblock.search')}
            placeholder={t('npcs.statblock.search')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onClear={() => setQuery('')}
            clearLabel={t('common.clearSearch')}
          />
          {needle && results.length === 0 && (
            <p className="text-sm text-ink-300">{t('npcs.statblock.none')}</p>
          )}
          <ul className="flex flex-col gap-1">
            {results.map((monster) => (
              <li
                key={monster.id}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span className="min-w-0 text-ink-100">
                  {monster.name}{' '}
                  <span className="text-xs text-ink-400">
                    {t('npcs.statblock.meta', {
                      cr: monster.cr,
                      source: sourceName(monster.source, locale),
                    })}
                  </span>
                </span>
                <Button
                  size="sm"
                  aria-label={t('npcs.statblock.useNamed', {
                    name: monster.name,
                    source: sourceName(monster.source, locale),
                  })}
                  onClick={() => {
                    store().update(npc.id, {
                      statblock: monster.id,
                      statblockName: monster.name,
                    });
                    onDone();
                  }}
                >
                  {t('npcs.statblock.use')}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function StatblockPanel({ npc }: { npc: Npc }) {
  const { t } = useT();
  const [searching, setSearching] = useState(false);
  return (
    <Panel
      title={t('npcs.statblock.title')}
      action={
        <Button size="sm" onClick={() => setSearching((value) => !value)}>
          {searching ? t('common.cancel') : t('npcs.statblock.choose')}
        </Button>
      }
    >
      {npc.statblock ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link to={`/compendium/bestiary/${npc.statblock}`} className="document-link">
            {npc.statblockName}
          </Link>
          <Button
            variant="danger"
            size="sm"
            onClick={() => store().update(npc.id, { statblock: '', statblockName: '' })}
          >
            <Trash2 size={16} aria-hidden="true" /> {t('npcs.statblock.clear')}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-ink-300">{t('npcs.statblock.empty')}</p>
      )}
      {searching && <StatblockSearch npc={npc} onDone={() => setSearching(false)} />}
    </Panel>
  );
}

export function LinksPanel({ npc, names }: { npc: Npc; names: Map<string, string> }) {
  const { t } = useT();
  const others = [...names].filter(([id]) => id !== npc.id);
  const setLinks = (links: Npc['links']) => store().update(npc.id, { links });
  return (
    <Panel
      title={t('npcs.links.title')}
      action={
        <Button
          size="sm"
          disabled={others.length === 0 || npc.links.length >= LINK_LIMIT}
          onClick={() =>
            setLinks([
              ...npc.links,
              { id: crypto.randomUUID(), npcId: others[0]![0], label: '' },
            ])
          }
        >
          <Plus size={16} aria-hidden="true" /> {t('npcs.links.add')}
        </Button>
      }
    >
      {npc.links.length === 0 && (
        <p className="text-sm text-ink-300">
          {others.length ? t('npcs.links.none') : t('npcs.links.alone')}
        </p>
      )}
      {npc.links.map((link, index) => (
        <div
          key={link.id}
          role="group"
          aria-label={t('npcs.links.item', { n: index + 1 })}
          className="grid items-end gap-2 grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]"
        >
          <SelectField
            label={t('npcs.links.npc')}
            value={link.npcId}
            onChange={(npcId) =>
              setLinks(
                npc.links.map((row) => (row.id === link.id ? { ...row, npcId } : row)),
              )
            }
          >
            {others.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
          <TextField
            label={t('npcs.links.label')}
            value={link.label}
            maxLength={SHORT_LIMIT}
            placeholder={t('npcs.links.placeholder')}
            onChange={(label) =>
              setLinks(
                npc.links.map((row) => (row.id === link.id ? { ...row, label } : row)),
              )
            }
          />
          <div className="flex items-center justify-between gap-2 sm:contents">
            <Link
              to={`/npcs?npc=${link.npcId}`}
              className="document-link inline-flex min-h-10 items-center text-sm"
            >
              {t('npcs.links.open')}
            </Link>
            <IconButton
              variant="remove"
              label={t('npcs.links.remove', { n: index + 1 })}
              onClick={() => setLinks(npc.links.filter((row) => row.id !== link.id))}
            >
              <Trash2 size={16} aria-hidden="true" />
            </IconButton>
          </div>
        </div>
      ))}
    </Panel>
  );
}

export function MeetingsPanel({ npc }: { npc: Npc }) {
  const { t, locale } = useT();
  const [date, setDate] = useState(() => campaignDate(locale));
  const [text, setText] = useState('');
  return (
    <Panel title={t('npcs.meetings.title')}>
      <form
        className="grid items-end gap-2 grid-cols-1 sm:grid-cols-[10rem_minmax(0,1fr)_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          store().addMeeting(npc.id, { date: date.trim(), text: text.trim() });
          setText('');
        }}
      >
        <TextField
          label={t('npcs.meetings.date')}
          value={date}
          maxLength={DATE_LIMIT}
          onChange={setDate}
        />
        <TextField
          label={t('npcs.meetings.entry')}
          value={text}
          maxLength={ENTRY_LIMIT}
          onChange={setText}
        />
        <Button type="submit" disabled={!text.trim()}>
          {t('npcs.meetings.add')}
        </Button>
      </form>
      {npc.meetings.length === 0 ? (
        <p className="text-sm text-ink-300">{t('npcs.meetings.none')}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {npc.meetings.map((meeting) => (
            <li
              key={meeting.id}
              className="flex items-start gap-2 rounded-lg border border-ink-700 p-3 text-sm"
            >
              <div className="min-w-0 flex-1">
                {meeting.date && <p className="text-xs text-ink-400">{meeting.date}</p>}
                <p className="whitespace-pre-wrap text-ink-100">{meeting.text}</p>
              </div>
              <IconButton
                variant="remove"
                label={t('npcs.meetings.remove')}
                size="sm"
                onClick={() => store().removeMeeting(npc.id, meeting.id)}
              >
                <Trash2 size={16} aria-hidden="true" />
              </IconButton>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
