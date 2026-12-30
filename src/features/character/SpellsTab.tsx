import { useId, useState } from 'react';
import { ChevronDown, Minus, Pencil, Plus } from 'lucide-react';
import type { SpellEntry } from '@/data/compendium/types';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, IconButton, Select, ToggleChip } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import {
  ABILITY_KEYS,
  LIMITS,
  MAX_SPELL_LEVEL,
  classLevel,
  formatModifier,
  getSpellSlot,
  setSpellSlot,
  slotPools,
  castingSources,
  spellStats,
  type CastingStats,
  uid,
  type AbilityKey,
  type KnownSpell,
  type SlotPool,
} from './model';
import { NumberField, TextField } from './fields';
import { CompendiumPicker } from './CompendiumPicker';
import { spellRow } from './compendiumRows';
import {
  findSubclassPair,
  resolvePair,
  spellLands,
  useClassLists,
  useSpellIndex,
} from './compendiumSync';
import type { SectionProps } from './sections';
import { AddButton, RemoveButton, RemovedNotice } from './rows';
import { focusNewRow, useRowRemoval } from './rowRemoval';
import { CastButton, SpellDescription } from './SpellCast';
import { SpellbookLinkPanel } from './SpellbookLinkPanel';
import { useLinkedBook } from './spellbookLink';
import { useSpellbookStore } from '@/features/spellbook/store';
import type { SpellbookSpell } from '@/features/spellbook/model';

function SpellSlotsDialog({
  character,
  update,
  onClose,
}: SectionProps & { onClose: () => void }) {
  const { t } = useT();
  const levels = Array.from({ length: MAX_SPELL_LEVEL }, (_, i) => i + 1);
  return (
    <FormDialog
      title={t('character.sheet.spellsTab.editSlots')}
      onClose={onClose}
      actions={
        <Button variant="primary" onClick={onClose} data-dialog-focus>
          {t('character.sheet.done')}
        </Button>
      }
    >
      <p className="mb-3 text-sm text-ink-300">
        {t('character.sheet.spellsTab.slotsHelp')}
      </p>
      <div className="flex flex-col gap-2">
        {levels.map((level) => {
          const slot = getSpellSlot(character, level);
          return (
            <fieldset
              key={level}
              className="grid grid-cols-[minmax(0,1fr)_6rem_6rem] items-end gap-2"
            >
              <legend className="sr-only">
                {t('character.sheet.spellsTab.level', { level })}
              </legend>
              <span className="pb-2 text-sm text-ink-300" aria-hidden="true">
                {t('character.sheet.spellsTab.level', { level })}
              </span>
              <NumberField
                label={t('character.sheet.spellsTab.longRestSlots', { level })}
                hideLabel={level > 1}
                value={slot.longRestMax}
                min={LIMITS.slots.min}
                max={LIMITS.slots.max}
                inputClassName="text-center"
                onChange={(longRestMax) =>
                  update({
                    spellSlots: setSpellSlot(character.spellSlots, level, {
                      longRestMax,
                      usedLongRest: Math.min(slot.usedLongRest, longRestMax),
                    }),
                  })
                }
              />
              <NumberField
                label={t('character.sheet.spellsTab.shortRestSlots', { level })}
                hideLabel={level > 1}
                value={slot.shortRestMax}
                min={LIMITS.slots.min}
                max={LIMITS.slots.max}
                inputClassName="text-center"
                onChange={(shortRestMax) =>
                  update({
                    spellSlots: setSpellSlot(character.spellSlots, level, {
                      shortRestMax,
                      usedShortRest: Math.min(slot.usedShortRest, shortRestMax),
                    }),
                  })
                }
              />
            </fieldset>
          );
        })}
      </div>
    </FormDialog>
  );
}

function SpellSlots({ character, update }: SectionProps) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const pools = slotPools(character);
  const setUsed = (pool: SlotPool, used: number) =>
    update({
      spellSlots: setSpellSlot(
        character.spellSlots,
        pool.level,
        pool.kind === 'long' ? { usedLongRest: used } : { usedShortRest: used },
      ),
    });

  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink-200">
          {t('character.sheet.spellsTab.slots')}
        </h3>
        <Button size="sm" onClick={() => setEditing(true)}>
          <Pencil size={16} aria-hidden="true" />
          {t('character.sheet.spellsTab.editSlots')}
        </Button>
      </div>
      {pools.length === 0 ? (
        <p className="text-sm text-ink-400">
          {t('character.sheet.spellsTab.noSlotsHint')}
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {pools.map((pool) => {
            const { level, max, used, pact } = pool;
            const remaining = Math.max(0, max - used);
            return (
              <li
                key={`${pool.kind}-${level}`}
                className="flex flex-wrap items-center gap-2 text-sm"
              >
                <span
                  className={pact ? 'w-full text-ink-300 sm:w-40' : 'w-20 text-ink-300'}
                >
                  {t(
                    pact
                      ? 'character.sheet.spellsTab.pactLevel'
                      : 'character.sheet.spellsTab.level',
                    { level },
                  )}
                </span>
                <IconButton
                  label={t(
                    pact
                      ? 'character.sheet.spellsTab.spendPactSlot'
                      : 'character.sheet.spellsTab.spendSlot',
                    { level },
                  )}
                  onClick={() => setUsed(pool, used + 1)}
                  disabled={remaining <= 0}
                  size="sm"
                >
                  <Minus size={16} aria-hidden="true" />
                </IconButton>
                <span className="min-w-20 text-center tabular-nums text-ink-50">
                  {t('character.sheet.spellcasting.remaining', { remaining, max })}
                </span>
                <IconButton
                  label={t(
                    pact
                      ? 'character.sheet.spellsTab.recoverPactSlot'
                      : 'character.sheet.spellsTab.recoverSlot',
                    { level },
                  )}
                  onClick={() => setUsed(pool, used - 1)}
                  disabled={used <= 0}
                  size="sm"
                >
                  <Plus size={16} aria-hidden="true" />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-ink-400">{t('character.sheet.spellsTab.restHint')}</p>
      {editing && (
        <SpellSlotsDialog
          character={character}
          update={update}
          onClose={() => setEditing(false)}
        />
      )}
    </section>
  );
}

function ConcentrationChip({
  spell,
  character,
  update,
}: SectionProps & { spell: KnownSpell }) {
  const { t } = useT();
  if (!spell.concentration) return null;
  const active = character.concentration === spell.name;
  return (
    <ToggleChip
      active={active}
      onClick={() => update({ concentration: active ? '' : spell.name })}
      aria-label={t('character.sheet.spellsTab.concentrateOn', { name: spell.name })}
    >
      {t('character.sheet.spellsTab.concentrating')}
    </ToggleChip>
  );
}

function CastingValues({
  sources,
  value,
}: {
  sources: CastingStats[];
  value: (source: CastingStats) => string;
}) {
  if (sources.length < 2)
    return (
      <span className="stat-tile-value">{sources[0] ? value(sources[0]) : '-'}</span>
    );
  return (
    <ul className="flex flex-wrap justify-center gap-x-3">
      {sources.map((source) => (
        <li key={source.name} className="text-sm text-ink-300">
          {source.name} <span className="stat-tile-value">{value(source)}</span>
        </li>
      ))}
    </ul>
  );
}

export function SpellsTab({ character, update }: SectionProps) {
  const { t } = useT();
  const abilityId = useId();
  const [preparedOnly, setPreparedOnly] = useState(false);
  const removal = useRowRemoval(character, 'spells', update);
  const book = useLinkedBook(character);
  const [removedBookSpell, setRemovedBookSpell] = useState<SpellbookSpell | null>(null);
  const sources = castingSources(character);
  const { index } = useSpellIndex();

  const patchSpell = (id: string, patch: Partial<KnownSpell>) =>
    update({
      spells: character.spells.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  const addSpell = () => {
    const id = uid();
    update({
      spells: [...character.spells, { id, name: '', level: 0, prepared: false }],
    });
    focusNewRow(id);
  };
  const addFromCompendium = (entry: SpellEntry) => {
    if (book)
      useSpellbookStore.getState().addSpell(book.id, {
        id: entry.id,
        name: entry.name,
        level: entry.level,
        prepared: false,
        classId: book.classId,
      });
    else update({ spells: [...character.spells, spellRow(entry)] });
  };
  const removeBookSpell = (spellId: string) => {
    const spell = book!.spells.find((item) => item.id === spellId)!;
    useSpellbookStore.getState().removeSpell(book!.id, spellId);
    setRemovedBookSpell(spell);
  };
  const undoBookRemoval = () => {
    useSpellbookStore.getState().addSpell(character.spellbookId!, removedBookSpell!);
    setRemovedBookSpell(null);
  };

  const rowActions = (spell: KnownSpell) => {
    if (spell.auto) return {};
    if (spell.bookSpell && book)
      return {
        onPrepared: (prepared: boolean) =>
          useSpellbookStore.getState().setPrepared(book.id, spell.spellId!, prepared),
        onRemove: () => removeBookSpell(spell.spellId!),
      };
    return {
      onPrepared: (prepared: boolean) => patchSpell(spell.id, { prepared }),
      onPatch: (patch: Partial<KnownSpell>) => patchSpell(spell.id, patch),
      onRemove: () => removal.remove(spell),
    };
  };

  const shown = character.spells.filter((spell) => !preparedOnly || spell.prepared);
  const levels = [...new Set(shown.map((spell) => spell.level))].sort((a, b) => a - b);
  const preparedCount = character.spells.filter((spell) => spell.prepared).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={abilityId} className="field-label">
            {t('character.sheet.spellsTab.spellcastingAbility')}
          </label>
          <Select
            id={abilityId}
            value={character.spellcastingAbility ?? ''}
            onChange={(event) =>
              update({
                spellcastingAbility: (event.target.value || null) as AbilityKey | null,
              })
            }
          >
            <option value="">{t('character.sheet.spellsTab.none')}</option>
            {ABILITY_KEYS.map((key) => (
              <option key={key} value={key}>
                {t(`character.sheet.abilities.${key}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-label">{t('character.sheet.spellsTab.saveDc')}</span>
          <CastingValues sources={sources} value={({ dc }) => `${dc}`} />
        </div>
        <div className="stat-tile">
          <span className="stat-tile-label">{t('character.sheet.spellsTab.attack')}</span>
          <CastingValues
            sources={sources}
            value={({ attack }) => formatModifier(attack)}
          />
        </div>
      </div>

      <SpellbookLinkPanel character={character} update={update} />

      <LandPicker character={character} update={update} />

      <SpellSlots character={character} update={update} />

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink-200">
            {t('character.sheet.spellsTab.spells')}
          </h3>
          <div
            role="group"
            aria-label={t('character.sheet.spellsTab.filterLabel')}
            className="flex flex-wrap gap-1"
          >
            <ToggleChip active={!preparedOnly} onClick={() => setPreparedOnly(false)}>
              {t('character.sheet.spellsTab.all', { count: character.spells.length })}
            </ToggleChip>
            <ToggleChip active={preparedOnly} onClick={() => setPreparedOnly(true)}>
              {t('character.sheet.spellsTab.preparedOnly', { count: preparedCount })}
            </ToggleChip>
          </div>
        </div>
        <CompendiumPicker
          categoryId="spells"
          label={t('character.sheet.spellsTab.addFromCompendium')}
          placeholder={t('character.sheet.spellsTab.addFromCompendium')}
          describe={(item) => {
            const level = (item as SpellEntry).level;
            return level === 0
              ? t('character.sheet.spellsTab.cantrips')
              : t('character.sheet.spellsTab.level', { level });
          }}
          onPick={(item) => addFromCompendium(item as SpellEntry)}
        />
        <RemovedNotice name={removal.removed?.name ?? null} onUndo={removal.undo} />
        <RemovedNotice name={removedBookSpell?.name ?? null} onUndo={undoBookRemoval} />
        {shown.length === 0 && (
          <p className="empty-state">
            {t(
              preparedOnly
                ? 'character.sheet.spellsTab.noPrepared'
                : 'character.sheet.spellsTab.empty',
            )}
          </p>
        )}
        {levels.map((level) => (
          <section key={level} className="flex flex-col gap-2">
            <h4 className="field-label uppercase tracking-wide">
              {level === 0
                ? t('character.sheet.spellsTab.cantrips')
                : t('character.sheet.spellsTab.level', { level })}
            </h4>
            <ul className="flex flex-col gap-2">
              {shown
                .filter((spell) => spell.level === level)
                .map((spell) => (
                  <SpellRow
                    key={spell.id}
                    spell={spell}
                    ritual={index.get(spell.spellId ?? '')?.ritual}
                    character={character}
                    update={update}
                    {...rowActions(spell)}
                  />
                ))}
            </ul>
          </section>
        ))}
        <AddButton label={t('character.sheet.spellsTab.add')} onClick={addSpell} />
      </section>
    </div>
  );
}

const LAND_KEYS = {
  'Arid Land': 'arid',
  'Polar Land': 'polar',
  'Temperate Land': 'temperate',
  'Tropical Land': 'tropical',
  Arctic: 'arctic',
  Coast: 'coast',
  Desert: 'desert',
  Forest: 'forest',
  Grassland: 'grassland',
  Mountain: 'mountain',
  Swamp: 'swamp',
  Underdark: 'underdark',
} as const;

function LandPicker({ character, update }: SectionProps) {
  const { t } = useT();
  const id = useId();
  const classLists = useClassLists();
  const lands = [
    ...new Set(
      [{ ...character, level: classLevel(character) }, ...character.multiclass].flatMap(
        (entry) => {
          const { english } = findSubclassPair(
            resolvePair(classLists, entry.className),
            entry.subclass,
          );
          return spellLands(english?.features, entry.level);
        },
      ),
    ),
  ];
  if (!lands.length) return null;
  return (
    <div className="flex min-w-0 flex-col gap-1 text-sm">
      <label htmlFor={id} className="field-label">
        {t('character.sheet.spellsTab.land')}
      </label>
      <Select
        id={id}
        className="sm:max-w-xs"
        value={lands.includes(character.circleLand ?? '') ? character.circleLand : ''}
        onChange={(event) => update({ circleLand: event.target.value })}
      >
        <option value="">{t('character.sheet.spellsTab.landNone')}</option>
        {lands.map((land) => (
          <option key={land} value={land}>
            {Object.hasOwn(LAND_KEYS, land)
              ? t(
                  `character.sheet.spellsTab.lands.${LAND_KEYS[land as keyof typeof LAND_KEYS]}`,
                )
              : land}
          </option>
        ))}
      </Select>
      <p className="text-xs text-ink-400">{t('character.sheet.spellsTab.landHint')}</p>
    </div>
  );
}

function SpellRow({
  spell,
  ritual,
  character,
  update,
  onPrepared,
  onPatch,
  onRemove,
}: SectionProps & {
  spell: KnownSpell;
  ritual: boolean | undefined;
  onPrepared?: (prepared: boolean) => void;
  onPatch?: (patch: Partial<KnownSpell>) => void;
  onRemove?: () => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(Boolean(onPatch) && !spell.name.trim());
  const name = spell.name.trim() || t('character.sheet.rows.unnamed');
  const concentrating = character.concentration === spell.name;
  const always = Boolean(spell.auto || spell.extra);
  const facts = [
    ...(spell.source && always
      ? [t('character.sheet.spellsTab.grantedBy', { source: spell.source })]
      : []),
    ...(spell.auto || (always && spell.level > 0)
      ? [t('character.sheet.spellsTab.alwaysPrepared')]
      : []),
    ...(spell.ability
      ? [
          t('character.sheet.spellsTab.castsWith', {
            ability: t(`character.sheet.abilities.${spell.ability}`),
            dc: spellStats(character, spell.ability).dc,
            attack: formatModifier(spellStats(character, spell.ability).attack),
          }),
        ]
      : []),
  ];
  return (
    <li
      data-row={spell.id}
      className="flex flex-col gap-2 rounded-lg border border-ink-700 px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {onPrepared && !always && (
          <label
            className="flex min-h-8 items-center"
            title={t('character.sheet.spellsTab.prep')}
          >
            <input
              type="checkbox"
              checked={spell.prepared}
              onChange={(event) => onPrepared(event.target.checked)}
              className="accent-arcane-500"
            />
            <span className="sr-only">
              {t('character.sheet.spellsTab.preparedNamed', { name })}
            </span>
          </label>
        )}
        <div className="min-w-0 flex-[1_1_9rem] [overflow-wrap:anywhere]">
          <span className="font-semibold text-ink-50">{name}</span>
          {concentrating && (
            <span className="badge ml-2">
              {t('character.sheet.spellsTab.concentrating')}
            </span>
          )}
          {ritual && <span className="badge ml-2">{t('spellbook.spells.ritual')}</span>}
          {facts.length > 0 && (
            <span className="block text-xs text-ink-400">{facts.join(', ')}</span>
          )}
        </div>
        <CastButton spell={spell} ritual={ritual} character={character} update={update} />
        <IconButton
          size="sm"
          variant="ghost"
          aria-expanded={open}
          label={t('character.sheet.spellsTab.details', { name })}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={open ? '' : '-rotate-90'}
          />
        </IconButton>
      </div>
      {open && (
        <div className="flex flex-col gap-3 border-t border-ink-700 pt-3">
          {onPatch && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <TextField
                  label={t('character.sheet.spellsTab.nameLabel')}
                  value={spell.name}
                  onChange={(value) => onPatch({ name: value })}
                  placeholder={t('character.sheet.spellsTab.namePlaceholder')}
                />
              </div>
              <NumberField
                label={t('character.sheet.spellsTab.spellLevelLabel', { name })}
                hideLabel
                value={spell.level}
                min={LIMITS.spellLevel.min}
                max={LIMITS.spellLevel.max}
                className="w-16"
                inputClassName="text-center"
                onChange={(level) => onPatch({ level })}
              />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <ConcentrationChip spell={spell} character={character} update={update} />
            {spell.spellId && (
              <Link
                to={`/compendium/spells/${spell.spellId}`}
                className="document-link text-sm"
              >
                {t('character.sheet.spellsTab.openSpell', { name })}
              </Link>
            )}
            {onRemove && <RemoveButton onClick={onRemove} name={spell.name} />}
          </div>
          {spell.spellId && <SpellDescription spellId={spell.spellId} />}
        </div>
      )}
    </li>
  );
}
