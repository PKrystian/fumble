import { useState } from 'react';
import { Check, ListPlus, Pencil } from 'lucide-react';
import { Button, Select } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { LIMITS, RESOURCE_RESETS, uid, type Resource, type ResourceReset } from './model';
import { mergeResources, resourcesOutdated, type ClassResource } from './classResources';
import { NumberField, Panel, TextField } from './fields';
import type { SectionProps } from './sections';
import { AddButton, RemoveButton, RemovedNotice } from './rows';
import { focusNewRow, useRowRemoval } from './rowRemoval';
import { UsesTracker } from './UsesTracker';

function ResourceTracker({
  resource,
  onUsed,
}: {
  resource: Resource;
  onUsed: (used: number) => void;
}) {
  const { t } = useT();
  const name = resource.name.trim() || t('character.sheet.rows.unnamed');
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-ink-700 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="min-w-0 font-semibold text-ink-50 [overflow-wrap:anywhere]">
          {name}
        </span>
        <span className="text-xs text-ink-400">
          {t(`character.sheet.resources.resetsShort.${resource.reset}`)}
        </span>
      </div>
      <UsesTracker name={name} max={resource.max} used={resource.used} onUsed={onUsed} />
    </div>
  );
}

export function ResourcesPanel({
  character,
  update,
  computed = [],
}: SectionProps & { computed?: readonly ClassResource[] }) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const removal = useRowRemoval(character, 'resources', update);
  const { resources } = character;

  const patch = (id: string, change: Partial<Resource>) =>
    update({
      resources: resources.map((resource) =>
        resource.id === id ? { ...resource, ...change } : resource,
      ),
    });
  const add = () => {
    const id = uid();
    update({
      resources: [...resources, { id, name: '', max: 1, used: 0, reset: 'long' }],
    });
    setEditing(true);
    focusNewRow(id);
  };

  return (
    <Panel
      title={t('character.sheet.panels.resources')}
      action={
        resources.length > 0 && (
          <Button size="sm" onClick={() => setEditing(!editing)}>
            {editing ? (
              <Check size={16} aria-hidden="true" />
            ) : (
              <Pencil size={16} aria-hidden="true" />
            )}
            {t(
              editing
                ? 'character.sheet.resources.done'
                : 'character.sheet.resources.edit',
            )}
          </Button>
        )
      }
    >
      <RemovedNotice name={removal.removed?.name ?? null} onUndo={removal.undo} />
      {resources.length === 0 && (
        <p className="text-sm text-ink-400">{t('character.sheet.resources.empty')}</p>
      )}
      {editing
        ? resources.map((resource) => (
            <div
              key={resource.id}
              data-row={resource.id}
              className="flex flex-col gap-2 rounded-lg border border-ink-700 p-3"
            >
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <TextField
                    label={t('character.sheet.resources.nameLabel')}
                    value={resource.name}
                    onChange={(name) => patch(resource.id, { name })}
                    placeholder={t('character.sheet.resources.namePlaceholder')}
                  />
                </div>
                <RemoveButton
                  onClick={() => removal.remove(resource)}
                  name={resource.name}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label={t('character.sheet.resources.max')}
                  value={resource.max}
                  min={LIMITS.resource.min}
                  max={LIMITS.resource.max}
                  onChange={(max) =>
                    patch(resource.id, { max, used: Math.min(resource.used, max) })
                  }
                />
                <div className="flex min-w-0 flex-col gap-1 text-sm">
                  <label htmlFor={`${resource.id}-reset`} className="field-label">
                    {t('character.sheet.resources.reset')}
                  </label>
                  <Select
                    id={`${resource.id}-reset`}
                    value={resource.reset}
                    onChange={(event) =>
                      patch(resource.id, { reset: event.target.value as ResourceReset })
                    }
                  >
                    {RESOURCE_RESETS.map((reset) => (
                      <option key={reset} value={reset}>
                        {t(`character.sheet.resources.resets.${reset}`)}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>
          ))
        : resources.map((resource) => (
            <ResourceTracker
              key={resource.id}
              resource={resource}
              onUsed={(used) => patch(resource.id, { used })}
            />
          ))}
      <AddButton label={t('character.sheet.resources.add')} onClick={add} />
      {resourcesOutdated(resources, computed) && (
        <Button
          size="sm"
          className="self-start"
          onClick={() => update({ resources: mergeResources(resources, computed) })}
        >
          <ListPlus size={16} aria-hidden="true" />
          {t('character.sheet.resources.fromClass')}
        </Button>
      )}
    </Panel>
  );
}
