import { swarmType } from '@/features/compendium/creatureMeta';
import { useEffect, useId, useState } from 'react';
import { Swords, Undo2, Wand2 } from 'lucide-react';
import type { CompendiumEntryBase, MonsterEntry } from '@/data/compendium/types';
import { companionFromMonster } from './companions';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { getCategory } from '@/features/compendium/categories';
import { useInitiativeStore } from '@/features/initiative/store';
import { Button, Select } from '@/features/ui/primitives';
import { classes } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useLocale } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { CompendiumPicker } from './CompendiumPicker';
import { NumberField, TextArea, TextField } from './fields';
import {
  COMPANION_KINDS,
  LIMITS,
  takeForm,
  wildShapeUses,
  uid,
  type Character,
  type Companion,
  type CompanionKind,
} from './model';
import { AddButton, RemoveButton, RemovedNotice } from './rows';
import { focusNewRow } from './rowRemoval';
import type { SectionProps } from './sections';

function Statblock({ id }: { id: string }) {
  const { t } = useT();
  const locale = useLocale();
  const [entry, setEntry] = useState<CompendiumEntryBase | null | undefined>(undefined);
  useEffect(() => {
    const category = getCategory('bestiary')!;
    let active = true;
    void loadLocalizedItems('bestiary', category.load, locale).then((items) => {
      if (active) setEntry(items.find((item) => item.id === id) ?? null);
    });
    return () => {
      active = false;
    };
  }, [id, locale]);
  if (entry === undefined)
    return (
      <p className="text-sm text-ink-300" role="status">
        {t('character.companions.loading')}
      </p>
    );
  if (entry === null)
    return <p className="text-sm text-ink-300">{t('character.companions.missing')}</p>;
  return <div className="text-sm">{getCategory('bestiary')!.renderDetail(entry)}</div>;
}

function CompanionCard({
  companion,
  character,
  update,
  onRemove,
}: {
  companion: Companion;
  character: Character;
  update: SectionProps['update'];
  onRemove: () => void;
}) {
  const { t } = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const name = companion.name.trim() || t('character.unnamed');
  const active = character.activeForm === companion.id && companion.kind === 'form';
  const wild = wildShapeUses(character);
  const wildLeft = wild ? Math.max(0, wild.max - wild.used) : 0;
  const patch = (changes: Partial<Companion>) =>
    update({
      companions: character.companions.map((item) =>
        item.id === companion.id ? { ...item, ...changes } : item,
      ),
      ...(changes.kind && changes.kind !== 'form' && active ? { activeForm: null } : {}),
    });
  const addToInitiative = () => {
    const owner = character.name.trim() || t('character.unnamed');
    setAdded(
      useInitiativeStore.getState().addCombatant({
        name: t('character.companions.combatantName', { name, owner }),
        initiative: null,
        initiativeBonus: companion.initiativeBonus,
        ac: companion.ac,
        hpCurrent: companion.hpCurrent,
        hpMax: companion.hpMax,
        conditions: '',
        isPlayer: true,
      }),
    );
  };

  return (
    <li
      data-row={companion.id}
      className={classes(
        'flex flex-col gap-3 rounded-lg border p-3',
        active ? 'border-arcane-400 bg-arcane-950' : 'border-ink-700',
      )}
    >
      <div className="flex gap-2">
        <div className="grid min-w-0 flex-1 gap-2 grid-cols-1 sm:grid-cols-2">
          <TextField
            label={t('character.companions.name')}
            value={companion.name}
            onChange={(value) => patch({ name: value })}
          />
          <label className="flex min-w-0 flex-col gap-1 text-sm">
            <span className="field-label">{t('character.companions.kind')}</span>
            <Select
              value={companion.kind}
              onChange={(event) => patch({ kind: event.target.value as CompanionKind })}
            >
              {COMPANION_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`character.companions.kinds.${kind}`)}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <RemoveButton onClick={onRemove} name={name} />
      </div>
      {active && (
        <p className="text-sm font-semibold text-arcane-200">
          {t(
            character.edition === '2014'
              ? 'character.companions.activeForm2014'
              : 'character.companions.activeForm',
          )}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <NumberField
          label={t('character.companions.ac')}
          value={companion.ac ?? Number.NaN}
          min={0}
          max={LIMITS.ac.max}
          onChange={(ac) => patch({ ac })}
        />
        <NumberField
          label={t('character.companions.hpCurrent')}
          value={companion.hpCurrent}
          min={0}
          max={LIMITS.hp.max}
          onChange={(hpCurrent) => patch({ hpCurrent })}
        />
        <NumberField
          label={t('character.companions.hpMax')}
          value={companion.hpMax}
          min={0}
          max={LIMITS.hp.max}
          onChange={(hpMax) => patch({ hpMax })}
        />
        <TextField
          label={t('character.companions.speed')}
          value={companion.speed}
          onChange={(speed) => patch({ speed })}
        />
      </div>
      <TextArea
        label={t('character.companions.notes')}
        value={companion.notes}
        onChange={(notes) => patch({ notes })}
        rows={2}
      />
      <div className="flex flex-wrap items-center gap-2">
        {companion.kind === 'form' && (
          <Button
            size="sm"
            variant={active ? 'secondary' : 'primary'}
            disabled={!active && Boolean(wild) && wildLeft === 0}
            onClick={() =>
              update(active ? { activeForm: null } : takeForm(character, companion))
            }
          >
            {active ? (
              <Undo2 size={16} aria-hidden="true" />
            ) : (
              <Wand2 size={16} aria-hidden="true" />
            )}
            {t(active ? 'character.companions.revert' : 'character.companions.transform')}
          </Button>
        )}
        {companion.kind === 'form' && wild && !active && (
          <Button
            size="sm"
            onClick={() => update(takeForm(character, companion, 'other'))}
          >
            <Wand2 size={16} aria-hidden="true" />
            {t('character.companions.transformFree')}
          </Button>
        )}
        <Button size="sm" onClick={addToInitiative}>
          <Swords size={16} aria-hidden="true" />
          {t('character.companions.addToInitiative')}
        </Button>
        {companion.monsterId && (
          <>
            <Button
              size="sm"
              aria-expanded={open}
              aria-controls={id + '-statblock'}
              onClick={() => setOpen(!open)}
            >
              {t(
                open
                  ? 'character.companions.hideStatblock'
                  : 'character.companions.showStatblock',
              )}
            </Button>
            <Link
              to={`/compendium/bestiary/${companion.monsterId}`}
              className="back-link text-sm"
            >
              {t('character.companions.openBestiary')}
            </Link>
          </>
        )}
      </div>
      {companion.kind === 'form' && wild && (
        <p className="text-xs text-ink-400">
          {t('character.companions.wildShapeLeft', { left: wildLeft, max: wild.max })}
        </p>
      )}
      {added && (
        <p className="text-sm text-ink-200" role="status">
          {t('character.companions.added')}{' '}
          <Link to="/dm/initiative" className="back-link">
            {t('character.companions.openInitiative')}
          </Link>
        </p>
      )}
      {open && (
        <div id={id + '-statblock'} className="rounded-lg border border-ink-700 p-3">
          <Statblock id={companion.monsterId} />
        </div>
      )}
    </li>
  );
}

export function CompanionsTab({ character, update }: SectionProps) {
  const { t, locale } = useT();
  const [kind, setKind] = useState<CompanionKind>('companion');
  const [removed, setRemoved] = useState<{ companion: Companion; index: number } | null>(
    null,
  );
  const add = (companion: Companion) => {
    update({ companions: [...character.companions, companion] });
    focusNewRow(companion.id);
  };
  const remove = (companion: Companion) => {
    const index = character.companions.findIndex((item) => item.id === companion.id);
    update({
      companions: character.companions.filter((item) => item.id !== companion.id),
      ...(character.activeForm === companion.id ? { activeForm: null } : {}),
    });
    setRemoved({ companion, index });
  };
  const undo = () => {
    const next = [...character.companions];
    next.splice(Math.min(removed!.index, next.length), 0, removed!.companion);
    update({ companions: next });
    setRemoved(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-300">{t('character.companions.intro')}</p>
      <div className="flex flex-col gap-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm sm:max-w-xs">
          <span className="field-label">{t('character.companions.newKind')}</span>
          <Select
            value={kind}
            onChange={(event) => setKind(event.target.value as CompanionKind)}
          >
            {COMPANION_KINDS.map((item) => (
              <option key={item} value={item}>
                {t(`character.companions.kinds.${item}`)}
              </option>
            ))}
          </Select>
        </label>
        <CompendiumPicker
          categoryId="bestiary"
          label={t('character.companions.fromBestiary')}
          placeholder={t('character.companions.search')}
          onPick={(entry) => add(companionFromMonster(entry, kind))}
          describe={(entry) => {
            const monster = entry as Partial<MonsterEntry>;
            return [
              swarmType(monster.creatureType ?? '', monster.swarmSize, locale),
              monster.cr && t('character.companions.challenge', { cr: monster.cr }),
            ]
              .filter(Boolean)
              .join(', ');
          }}
        />
      </div>
      <RemovedNotice name={removed?.companion.name ?? null} onUndo={undo} />
      {character.companions.length === 0 ? (
        <p className="empty-state">{t('character.companions.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {character.companions.map((companion) => (
            <CompanionCard
              key={companion.id}
              companion={companion}
              character={character}
              update={update}
              onRemove={() => remove(companion)}
            />
          ))}
        </ul>
      )}
      <AddButton
        label={t('character.companions.addCustom')}
        onClick={() =>
          add({
            id: uid(),
            name: '',
            kind,
            monsterId: '',
            ac: null,
            hpCurrent: 0,
            hpMax: 0,
            speed: '',
            initiativeBonus: null,
            notes: '',
          })
        }
      />
    </div>
  );
}
