import { Minus, Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { NumberField } from '@/features/character/fields';
import { SelectField, TextField } from '@/features/dpr/Fields';
import { Button, IconButton } from '@/features/ui/primitives';
import { inputClass, panelClass } from '@/features/ui/styles';
import { useNpcsStore } from '@/features/npcs/store';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { ClockFace } from './ClockFace';
import { campaignDate, signed } from './format';
import {
  attitude,
  CLOCK_LIMIT,
  COLORS,
  currentRank,
  DATE_LIMIT,
  ENTRY_LIMIT,
  type Faction,
  type FactionClock,
  type FactionColor,
  MEMBER_LIMIT,
  NAME_LIMIT,
  nextRank,
  RANK_LIMIT,
  relationOf,
  RELATIONS,
  type Relation,
  RENOWN_RANGE,
  SEGMENTS,
  SHORT_LIMIT,
  STANDING_RANGE,
  TEXT_LIMIT,
} from './model';
import { useFactionsStore } from './store';

const store = useFactionsStore.getState;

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
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="field-label">{label}</span>
      <textarea
        className={inputClass('resize-y')}
        rows={3}
        maxLength={TEXT_LIMIT}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function DetailsPanel({
  faction,
  focusName = false,
}: {
  faction: Faction;
  focusName?: boolean;
}) {
  const { t } = useT();
  const fields = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusName) fields.current?.querySelector('input')?.focus();
  }, [focusName]);
  const set = (patch: Partial<Faction>) =>
    store().edit(faction.id, (item) => ({ ...item, ...patch }));
  return (
    <Panel title={t('factions.details.title')}>
      <div ref={fields} className="grid gap-3 grid-cols-1 sm:grid-cols-2">
        <TextField
          label={t('factions.details.name')}
          value={faction.name}
          maxLength={NAME_LIMIT}
          onChange={(name) => set({ name })}
        />
        <SelectField
          label={t('factions.details.color')}
          value={faction.color}
          onChange={(color) => set({ color: color as FactionColor })}
        >
          {COLORS.map((color) => (
            <option key={color} value={color}>
              {t(`factions.colors.${color}`)}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('factions.details.leader')}
          value={faction.leader}
          maxLength={SHORT_LIMIT}
          onChange={(leader) => set({ leader })}
        />
        <TextField
          label={t('factions.details.base')}
          value={faction.base}
          maxLength={SHORT_LIMIT}
          onChange={(base) => set({ base })}
        />
      </div>
      <TextAreaField
        label={t('factions.details.goal')}
        value={faction.goal}
        onChange={(goal) => set({ goal })}
      />
      <TextAreaField
        label={t('factions.details.description')}
        value={faction.description}
        onChange={(description) => set({ description })}
      />
    </Panel>
  );
}

export function StandingPanel({ faction }: { faction: Faction }) {
  const { t, locale } = useT();
  const [reason, setReason] = useState('');
  const rank = currentRank(faction);
  const next = nextRank(faction);
  const label = (standing: number) =>
    t('factions.standing.value', {
      value: signed(standing),
      attitude: t(`factions.attitudes.${attitude(standing)}`),
    });

  const changeStanding = (offset: number) => {
    const standing = faction.standing + offset;
    store().edit(faction.id, (item) => ({ ...item, standing }));
    store().addLog(faction.id, {
      kind: 'standing',
      date: campaignDate(locale),
      text: [t('factions.log.standing', { value: label(standing) }), reason.trim()]
        .filter(Boolean)
        .join(': '),
    });
    setReason('');
  };
  const changeRenown = (offset: number) => {
    const renown = Math.min(RENOWN_RANGE[1], Math.max(0, faction.renown + offset));
    store().edit(faction.id, (item) => ({ ...item, renown }));
    store().addLog(faction.id, {
      kind: 'renown',
      date: campaignDate(locale),
      text: [
        t('factions.log.renown', { value: renown, change: signed(offset) }),
        reason.trim(),
      ]
        .filter(Boolean)
        .join(': '),
    });
    setReason('');
  };
  const setRanks = (ranks: Faction['ranks']) =>
    store().edit(faction.id, (item) => ({ ...item, ranks }));

  return (
    <Panel title={t('factions.standing.title')}>
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <p className="text-sm text-ink-300">{t('factions.standing.party')}</p>
          <p className="text-2xl font-bold text-ink-50" aria-live="polite">
            {label(faction.standing)}
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={faction.standing <= STANDING_RANGE[0]}
              onClick={() => changeStanding(-1)}
            >
              <Minus size={16} aria-hidden="true" /> {t('factions.standing.down')}
            </Button>
            <Button
              size="sm"
              disabled={faction.standing >= STANDING_RANGE[1]}
              onClick={() => changeStanding(1)}
            >
              <Plus size={16} aria-hidden="true" /> {t('factions.standing.up')}
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-sm text-ink-300">{t('factions.renown.title')}</p>
          <p className="text-2xl font-bold text-ink-50" aria-live="polite">
            {faction.renown}
            {rank && (
              <span className="ml-2 text-base font-semibold text-ink-200">
                {rank.name}
              </span>
            )}
          </p>
          {next && (
            <p className="text-xs text-ink-400">
              {t('factions.renown.next', { name: next.name, renown: next.renown })}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {[-1, 1, 5].map((offset) => (
              <Button
                key={offset}
                size="sm"
                disabled={
                  offset < 0 ? faction.renown <= 0 : faction.renown >= RENOWN_RANGE[1]
                }
                onClick={() => changeRenown(offset)}
              >
                {signed(offset)}
              </Button>
            ))}
          </div>
        </div>
      </div>
      <TextField
        label={t('factions.standing.reason')}
        value={reason}
        maxLength={SHORT_LIMIT}
        hint={t('factions.standing.reasonHint')}
        onChange={setReason}
      />
      <details className="text-sm">
        <summary className="cursor-pointer text-ink-200">
          {t('factions.renown.ranks', { count: faction.ranks.length })}
        </summary>
        <div className="mt-3 flex flex-col gap-2">
          {faction.ranks.map((item, index) => (
            <div
              key={item.id}
              className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-end gap-2"
            >
              <TextField
                label={t('factions.renown.rankName', { n: index + 1 })}
                value={item.name}
                maxLength={NAME_LIMIT}
                onChange={(name) =>
                  setRanks(
                    faction.ranks.map((row) =>
                      row.id === item.id ? { ...row, name } : row,
                    ),
                  )
                }
              />
              <NumberField
                label={t('factions.renown.rankRenown', { n: index + 1 })}
                value={item.renown}
                min={RENOWN_RANGE[0]}
                max={RENOWN_RANGE[1]}
                onChange={(renown) =>
                  setRanks(
                    faction.ranks.map((row) =>
                      row.id === item.id ? { ...row, renown } : row,
                    ),
                  )
                }
              />
              <IconButton
                variant="remove"
                label={t('factions.renown.removeRank', { n: index + 1 })}
                onClick={() =>
                  setRanks(faction.ranks.filter((row) => row.id !== item.id))
                }
              >
                <Trash2 size={16} aria-hidden="true" />
              </IconButton>
            </div>
          ))}
          <Button
            size="sm"
            className="self-start"
            disabled={faction.ranks.length >= RANK_LIMIT}
            onClick={() =>
              setRanks([
                ...faction.ranks,
                {
                  id: crypto.randomUUID(),
                  name: t('factions.renown.defaultRank', { n: faction.ranks.length + 1 }),
                  renown: (faction.ranks.length + 1) * 10,
                },
              ])
            }
          >
            <Plus size={16} aria-hidden="true" /> {t('factions.renown.addRank')}
          </Button>
        </div>
      </details>
    </Panel>
  );
}

export function ClocksPanel({ faction }: { faction: Faction }) {
  const { t, locale } = useT();
  const setClock = (clock: FactionClock, patch: Partial<FactionClock>) => {
    const next = { ...clock, ...patch };
    next.filled = Math.min(next.filled, next.segments);
    store().edit(faction.id, (item) => ({
      ...item,
      clocks: item.clocks.map((row) => (row.id === clock.id ? next : row)),
    }));
    if (next.filled === next.segments && clock.filled < clock.segments)
      store().addLog(faction.id, {
        kind: 'clock',
        date: campaignDate(locale),
        text: t('factions.log.clockDone', {
          name: clock.name || t('factions.clocks.untitled'),
        }),
      });
  };
  return (
    <Panel
      title={t('factions.clocks.title')}
      action={
        <Button
          size="sm"
          disabled={faction.clocks.length >= CLOCK_LIMIT}
          onClick={() =>
            store().edit(faction.id, (item) => ({
              ...item,
              clocks: [
                ...item.clocks,
                { id: crypto.randomUUID(), name: '', segments: 6, filled: 0 },
              ],
            }))
          }
        >
          <Plus size={16} aria-hidden="true" /> {t('factions.clocks.add')}
        </Button>
      }
    >
      <p className="text-sm text-ink-300">{t('factions.clocks.help')}</p>
      {faction.clocks.map((clock, index) => {
        const name = clock.name.trim() || t('factions.clocks.default', { n: index + 1 });
        return (
          <div
            key={clock.id}
            role="group"
            aria-label={name}
            className="flex flex-wrap items-end gap-3 rounded-lg border border-ink-700 p-3"
          >
            <ClockFace
              segments={clock.segments}
              filled={clock.filled}
              label={t('factions.clocks.progress', {
                name,
                filled: clock.filled,
                segments: clock.segments,
              })}
            />
            <div className="min-w-40 flex-1">
              <TextField
                label={t('factions.clocks.name')}
                value={clock.name}
                maxLength={NAME_LIMIT}
                placeholder={t('factions.clocks.default', { n: index + 1 })}
                onChange={(value) => setClock(clock, { name: value })}
              />
            </div>
            <div className="w-28">
              <SelectField
                label={t('factions.clocks.segments')}
                value={String(clock.segments)}
                onChange={(value) => setClock(clock, { segments: Number(value) })}
              >
                {SEGMENTS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="flex gap-1">
              <IconButton
                label={t('factions.clocks.down', { name })}
                disabled={clock.filled <= 0}
                onClick={() => setClock(clock, { filled: clock.filled - 1 })}
              >
                <Minus size={16} aria-hidden="true" />
              </IconButton>
              <IconButton
                label={t('factions.clocks.up', { name })}
                disabled={clock.filled >= clock.segments}
                onClick={() => setClock(clock, { filled: clock.filled + 1 })}
              >
                <Plus size={16} aria-hidden="true" />
              </IconButton>
              <IconButton
                variant="remove"
                label={t('factions.clocks.remove', { name })}
                onClick={() =>
                  store().edit(faction.id, (item) => ({
                    ...item,
                    clocks: item.clocks.filter((row) => row.id !== clock.id),
                  }))
                }
              >
                <Trash2 size={16} aria-hidden="true" />
              </IconButton>
            </div>
          </div>
        );
      })}
    </Panel>
  );
}

export function MembersPanel({ faction }: { faction: Faction }) {
  const { t } = useT();
  const setMembers = (members: Faction['members']) =>
    store().edit(faction.id, (item) => ({ ...item, members }));
  const change = (id: string, patch: Partial<Faction['members'][number]>) =>
    setMembers(
      faction.members.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  return (
    <Panel
      title={t('factions.members.title')}
      action={
        <Button
          size="sm"
          disabled={faction.members.length >= MEMBER_LIMIT}
          onClick={() =>
            setMembers([
              ...faction.members,
              { id: crypto.randomUUID(), name: '', role: '', note: '' },
            ])
          }
        >
          <Plus size={16} aria-hidden="true" /> {t('factions.members.add')}
        </Button>
      }
    >
      {faction.members.length === 0 && (
        <p className="text-sm text-ink-300">{t('factions.members.none')}</p>
      )}
      {faction.members.map((member, index) => {
        const name =
          member.name.trim() || t('factions.members.default', { n: index + 1 });
        return (
          <div
            key={member.id}
            role="group"
            aria-label={name}
            className="grid items-end gap-2 rounded-lg border border-ink-700 p-3 grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)_auto]"
          >
            <TextField
              label={t('factions.members.name')}
              value={member.name}
              maxLength={NAME_LIMIT}
              onChange={(value) => change(member.id, { name: value })}
            />
            <TextField
              label={t('factions.members.role')}
              value={member.role}
              maxLength={SHORT_LIMIT}
              onChange={(role) => change(member.id, { role })}
            />
            <TextField
              label={t('factions.members.note')}
              value={member.note}
              maxLength={ENTRY_LIMIT}
              onChange={(note) => change(member.id, { note })}
            />
            <IconButton
              variant="remove"
              label={t('factions.members.remove', { name })}
              onClick={() =>
                setMembers(faction.members.filter((row) => row.id !== member.id))
              }
            >
              <Trash2 size={16} aria-hidden="true" />
            </IconButton>
          </div>
        );
      })}
    </Panel>
  );
}

export function RelationsPanel({
  faction,
  names,
}: {
  faction: Faction;
  names: Map<string, string>;
}) {
  const { t } = useT();
  const data = useFactionsStore();
  const others = data.factions.filter((item) => item.id !== faction.id);
  return (
    <Panel title={t('factions.relations.title')}>
      {others.length === 0 ? (
        <p className="text-sm text-ink-300">{t('factions.relations.none')}</p>
      ) : (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
          {others.map((other) => (
            <SelectField
              key={other.id}
              label={names.get(other.id)!}
              value={relationOf(data, faction.id, other.id)}
              onChange={(value) =>
                store().setRelation(faction.id, other.id, value as Relation)
              }
            >
              {RELATIONS.map((value) => (
                <option key={value} value={value}>
                  {t(`factions.relationValues.${value}`)}
                </option>
              ))}
            </SelectField>
          ))}
        </div>
      )}
    </Panel>
  );
}

export function LogPanel({ faction }: { faction: Faction }) {
  const { t, locale } = useT();
  const [date, setDate] = useState(() => campaignDate(locale));
  const [text, setText] = useState('');
  return (
    <Panel title={t('factions.log.title')}>
      <form
        className="grid items-end gap-2 grid-cols-1 sm:grid-cols-[10rem_minmax(0,1fr)_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          store().addLog(faction.id, {
            kind: 'note',
            date: date.trim(),
            text: text.trim(),
          });
          setText('');
        }}
      >
        <TextField
          label={t('factions.log.date')}
          value={date}
          maxLength={DATE_LIMIT}
          onChange={setDate}
        />
        <TextField
          label={t('factions.log.entry')}
          value={text}
          maxLength={ENTRY_LIMIT}
          onChange={setText}
        />
        <Button type="submit" disabled={!text.trim()}>
          {t('factions.log.add')}
        </Button>
      </form>
      {faction.log.length === 0 ? (
        <p className="text-sm text-ink-300">{t('factions.log.none')}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {faction.log.map((entry) => (
            <li
              key={entry.id}
              className="flex items-start gap-2 rounded-lg border border-ink-700 p-3 text-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs text-ink-400">
                  {[entry.date, t(`factions.logKinds.${entry.kind}`)]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p className="whitespace-pre-wrap text-ink-100">{entry.text}</p>
              </div>
              <IconButton
                variant="remove"
                label={t('factions.log.remove')}
                size="sm"
                onClick={() => store().removeLog(faction.id, entry.id)}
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

export function FactionNpcsPanel({ faction }: { faction: Faction }) {
  const { t } = useT();
  const navigate = useNavigate();
  const npcs = useNpcsStore((state) => state.npcs);
  const members = npcs.filter((npc) => npc.factionId === faction.id);
  return (
    <Panel
      title={t('factions.npcs.title')}
      action={
        <Button
          size="sm"
          onClick={() => {
            const id = useNpcsStore.getState().add({ factionId: faction.id });
            if (id) navigate(`/npcs?npc=${id}`);
          }}
        >
          <Plus size={16} aria-hidden="true" /> {t('factions.npcs.add')}
        </Button>
      }
    >
      {members.length === 0 ? (
        <p className="text-sm text-ink-300">{t('factions.npcs.none')}</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {members.map((npc) => (
            <li key={npc.id}>
              <Link to={`/npcs?npc=${npc.id}`} className="document-link">
                {npc.name.trim() || t('npcs.unnamed')}
              </Link>
              {npc.role && <span className="ml-2 text-xs text-ink-400">{npc.role}</span>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
