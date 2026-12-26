import { useState } from 'react';
import { Hammer, Plus } from 'lucide-react';
import type { ItemEntry } from '@/data/compendium/types';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { DAY_MINUTES, TITLE_LIMIT } from '@/features/calendar/model';
import { useCalendarStore } from '@/features/calendar/store';
import { getCategory } from '@/features/compendium/categories';
import { Button, Select } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useLocale } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { itemRow } from './compendiumRows';
import { addedItem } from './situations';
import { NumberField, TextArea, TextField } from './fields';
import {
  DOWNTIME_KINDS,
  MAX_DOWNTIME_COST,
  MAX_DOWNTIME_DAYS,
  uid,
  type DowntimeProject,
  type InventoryItem,
} from './model';
import { AddButton, RemoveButton, RemovedNotice } from './rows';
import { focusNewRow, useRowRemoval } from './rowRemoval';
import type { SectionProps } from './sections';

function ProjectCard({
  project,
  advanceCalendar,
  onPatch,
  onSpend,
  onDeliver,
  onRemove,
}: {
  project: DowntimeProject;
  advanceCalendar: boolean;
  onPatch: (patch: Partial<DowntimeProject>) => void;
  onSpend: (days: number) => void;
  onDeliver: () => void;
  onRemove: () => void;
}) {
  const { t } = useT();
  const [spend, setSpend] = useState(1);
  const finished = project.done >= project.days;
  const name = project.name.trim() || t('character.sheet.rows.unnamed');
  return (
    <div
      data-row={project.id}
      className="flex gap-2 rounded-lg border border-ink-700 p-3"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <TextField
            label={t('character.downtime.name')}
            value={project.name}
            onChange={(value) => onPatch({ name: value })}
            placeholder={t('character.downtime.namePlaceholder')}
          />
          <label className="flex min-w-0 flex-col gap-1 text-sm">
            <span className="field-label">{t('character.downtime.kind')}</span>
            <Select
              value={project.kind}
              onChange={(event) =>
                onPatch({
                  kind:
                    DOWNTIME_KINDS.find((kind) => kind === event.target.value) ?? 'other',
                })
              }
            >
              {DOWNTIME_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {t('character.downtime.kinds.' + kind)}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NumberField
            label={t('character.downtime.days')}
            value={project.days}
            min={1}
            max={MAX_DOWNTIME_DAYS}
            onChange={(days) => onPatch({ days })}
          />
          <NumberField
            label={t('character.downtime.cost')}
            value={project.cost}
            min={0}
            max={MAX_DOWNTIME_COST}
            decimal
            onChange={(cost) => onPatch({ cost })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-sm text-ink-100 tabular-nums">
            {t(finished ? 'character.downtime.finished' : 'character.downtime.progress', {
              done: Math.min(project.done, project.days),
              days: project.days,
            })}
          </p>
          <progress
            className="progress-bar"
            value={Math.min(project.done, project.days)}
            max={project.days}
            aria-label={t('character.downtime.progressLabel', { name })}
          />
        </div>
        {finished ? (
          !project.added && (
            <Button size="sm" className="self-start" onClick={onDeliver}>
              <Plus size={16} aria-hidden="true" />{' '}
              {t('character.downtime.addToInventory')}
            </Button>
          )
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            <NumberField
              label={t('character.downtime.spendDays')}
              value={spend}
              min={1}
              max={project.days - project.done}
              className="w-32"
              onChange={setSpend}
            />
            <Button
              size="sm"
              onClick={() => onSpend(Math.min(spend, project.days - project.done))}
            >
              {t(
                advanceCalendar
                  ? 'character.downtime.spendWithCalendar'
                  : 'character.downtime.spend',
              )}
            </Button>
          </div>
        )}
        <TextArea
          label={t('character.downtime.notes')}
          value={project.notes}
          onChange={(value) => onPatch({ notes: value })}
          rows={2}
        />
      </div>
      <RemoveButton onClick={onRemove} name={project.name} />
    </div>
  );
}

export function DowntimeTab({ character, update }: SectionProps) {
  const { t } = useT();
  const locale = useLocale();
  const [advanceCalendar, setAdvanceCalendar] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const removal = useRowRemoval(character, 'downtime', update);
  const patch = (id: string, change: Partial<DowntimeProject>) =>
    update({
      downtime: character.downtime.map((project) =>
        project.id === id ? { ...project, ...change } : project,
      ),
    });
  const add = () => {
    const id = uid();
    update({
      downtime: [
        ...character.downtime,
        { id, name: '', notes: '', kind: 'other', days: 1, done: 0, cost: 0 },
      ],
    });
    focusNewRow(id);
  };
  const spend = (project: DowntimeProject, days: number) => {
    const done = project.done + days;
    const name = project.name.trim() || t('character.sheet.rows.unnamed');
    patch(project.id, { done });
    if (advanceCalendar) {
      const calendar = useCalendarStore.getState();
      calendar.advance(days * DAY_MINUTES);
      if (done >= project.days)
        calendar.addEvent({
          day: useCalendarStore.getState().day,
          title: t('character.downtime.calendarEvent', { name }).slice(0, TITLE_LIMIT),
          note: '',
          kind: 'event',
        });
    }
    setStatus(
      t(
        done >= project.days
          ? 'character.downtime.doneStatus'
          : 'character.downtime.spent',
        {
          name,
          days,
        },
      ),
    );
  };
  const deliver = async (project: DowntimeProject) => {
    let item: InventoryItem = {
      id: uid(),
      name: project.name.trim() || t('character.sheet.rows.unnamed'),
      quantity: 1,
      notes: '',
    };
    if (project.itemId) {
      const category = getCategory('items')!;
      const items = await loadLocalizedItems<ItemEntry>(
        'items',
        category.load as () => Promise<ItemEntry[]>,
        locale,
      ).catch(() => []);
      const entry = items.find((entry) => entry.id === project.itemId);
      if (entry)
        item = addedItem(character, itemRow(entry, 1, character.weaponProficiencies));
    }
    update({
      inventory: [...character.inventory, item],
      downtime: character.downtime.map((entry) =>
        entry.id === project.id ? { ...entry, added: true } : entry,
      ),
    });
    setStatus(t('character.downtime.added', { name: item.name }));
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-300">{t('character.downtime.intro')}</p>
      <Link
        to="/crafting"
        className="back-link inline-flex items-center gap-1 self-start"
      >
        <Hammer size={14} aria-hidden="true" />
        {t('character.downtime.calculator')}
      </Link>
      <label className="flex min-h-10 items-center gap-2 text-sm text-ink-100">
        <input
          type="checkbox"
          className="accent-arcane-500"
          checked={advanceCalendar}
          onChange={(event) => setAdvanceCalendar(event.target.checked)}
        />
        {t('character.downtime.advanceCalendar')}
      </label>
      <p role="status" className="text-sm text-ink-200 empty:hidden">
        {status}
      </p>
      <RemovedNotice name={removal.removed?.name ?? null} onUndo={removal.undo} />
      {character.downtime.length === 0 && (
        <p className="empty-state">{t('character.downtime.empty')}</p>
      )}
      {character.downtime.map((project) => (
        <ProjectCard
          key={project.id}
          project={project}
          advanceCalendar={advanceCalendar}
          onPatch={(change) => patch(project.id, change)}
          onSpend={(days) => spend(project, days)}
          onDeliver={() => void deliver(project)}
          onRemove={() => removal.remove(project)}
        />
      ))}
      <AddButton label={t('character.downtime.add')} onClick={add} />
    </div>
  );
}
