import { agreeRarity } from '@/features/compendium/creatureMeta';
import { useState } from 'react';
import { ExternalLink, Sunrise } from 'lucide-react';
import { rollExpression } from '@/features/dice/engine';
import { Button } from '@/features/ui/primitives';
import type { ItemEntry } from '@/data/compendium/types';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import {
  CURRENCY_KEYS,
  LIMITS,
  MAX_ATTUNED,
  applyItemPatch,
  attunedCount,
  carriedWeight,
  carryingCapacity,
  coinWeight,
  parentContainer,
  rechargeItems,
  uid,
  type InventoryItem,
  type ItemPatch,
} from './model';
import { ItemDetails } from './ItemDetails';
import { UsesTracker } from './UsesTracker';
import { itemRow } from './compendiumRows';
import { addedItem, wearItem } from './situations';
import { NumberField, TextField } from './fields';
import { CompendiumPicker } from './CompendiumPicker';
import type { SectionProps } from './sections';
import { AddButton, RemoveButton, RemovedNotice } from './rows';
import { focusNewRow, useRowRemoval } from './rowRemoval';

function formatWeight(value: number, locale: string) {
  return value.toLocaleString(locale, { maximumFractionDigits: 2 });
}

function ItemRow({
  item,
  depth,
  containers,
  onPatch,
  onRemove,
}: {
  item: InventoryItem;
  depth: number;
  containers: InventoryItem[];
  onPatch: (change: ItemPatch) => void;
  onRemove: () => void;
}) {
  const { t, locale } = useT();
  const [open, setOpen] = useState(false);
  const [fresh] = useState(!item.name.trim());
  const compact = !open && !fresh;
  const phoneHidden = compact ? 'max-sm:hidden' : '';
  const name = item.name.trim() || t('character.sheet.rows.unnamed');
  const equippable = Boolean(
    item.armorType ||
    item.weapon ||
    item.abilityBonuses?.length ||
    Object.keys(item.bonuses ?? {}).length,
  );
  return (
    <div
      data-row={item.id}
      style={{ marginLeft: `${Math.min(depth, 3) * 1.5}rem` }}
      className="flex flex-wrap items-start gap-2 rounded-lg border border-ink-700 p-3"
    >
      <NumberField
        label={t('character.sheet.inventoryTab.quantityOf', { name })}
        hideLabel
        value={item.quantity}
        min={LIMITS.quantity.min}
        max={LIMITS.quantity.max}
        className="w-16 shrink-0"
        inputClassName="text-center"
        onChange={(quantity) => onPatch({ quantity })}
      />
      <div
        className={`flex min-w-0 flex-[1_1_11rem] flex-col gap-2 ${
          compact
            ? 'max-sm:basis-0 max-sm:flex-row max-sm:flex-wrap max-sm:items-center'
            : ''
        }`}
      >
        {compact && (
          <p className="w-full font-semibold text-ink-50 [overflow-wrap:anywhere] sm:hidden">
            {name}
            {item.attuned && (
              <span className="ml-2 text-xs font-normal text-arcane-300">
                {t('character.sheet.inventoryTab.attuned')}
              </span>
            )}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className={`min-w-0 flex-[1_1_12rem] ${phoneHidden}`}>
            <TextField
              label={t('character.sheet.inventoryTab.nameLabel')}
              hideLabel
              value={item.name}
              onChange={(value) => onPatch({ name: value })}
              placeholder={t('character.sheet.inventoryTab.namePlaceholder')}
            />
          </div>
          {item.consumable && (
            <Button
              size="sm"
              aria-label={t('character.sheet.inventoryTab.useOne', { name })}
              disabled={item.quantity < 1}
              onClick={() => onPatch({ quantity: item.quantity - 1 })}
            >
              {t('character.sheet.inventoryTab.use')}
            </Button>
          )}
          {equippable && (
            <label className="flex items-center gap-2 text-sm text-ink-300">
              <input
                type="checkbox"
                checked={item.equipped ?? false}
                onChange={(e) => onPatch({ equipped: e.target.checked })}
                className="accent-arcane-500"
              />
              {t('character.sheet.fields.equipped')}
            </label>
          )}
          {(item.attunement || item.attuned || !item.itemId) && (
            <label
              className={`flex items-center gap-2 text-sm text-ink-300 ${phoneHidden}`}
            >
              <input
                type="checkbox"
                checked={item.attuned ?? false}
                onChange={(e) => onPatch({ attuned: e.target.checked })}
                className="accent-arcane-500"
                aria-label={t('character.sheet.inventoryTab.attunedTo', { name })}
              />
              {t('character.sheet.inventoryTab.attuned')}
            </label>
          )}
          {item.weight !== undefined && (
            <span className={`text-xs tabular-nums text-ink-400 ${phoneHidden}`}>
              {t('character.sheet.inventoryTab.itemWeight', {
                weight: formatWeight(item.weight, locale),
                count: item.weight,
              })}
            </span>
          )}
          {item.itemId && (
            <Link
              to={`/compendium/items/${item.itemId}`}
              className={`back-link mb-0 ${phoneHidden}`}
              aria-label={t('character.sheet.inventoryTab.openItem', { name })}
              title={t('character.sheet.inventoryTab.openItem', { name })}
            >
              <ExternalLink size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
        {item.charges && (
          <div className="w-full">
            <UsesTracker
              name={name}
              max={item.charges.max}
              used={item.charges.used}
              caption={t(`character.sheet.itemDetails.resets.${item.charges.reset}`)}
              onUsed={(used) => onPatch({ charges: { ...item.charges!, used } })}
            />
          </div>
        )}
        {!open && item.notes.trim() && (
          <p className={`w-full truncate text-xs text-ink-400 ${phoneHidden}`}>
            {item.notes}
          </p>
        )}
        <details
          className="text-sm"
          open={open}
          onToggle={(event) => setOpen(event.currentTarget.open)}
        >
          <summary className="w-fit cursor-pointer text-arcane-300">
            {t('character.sheet.inventoryTab.details')}
            <span className="sr-only">: {name}</span>
          </summary>
          <div className="mt-2">
            <TextField
              label={t('character.sheet.inventoryTab.descLabel')}
              value={item.notes}
              onChange={(notes) => onPatch({ notes })}
              placeholder={t('character.sheet.inventoryTab.descPlaceholder')}
            />
          </div>
          <ItemDetails item={item} containers={containers} onPatch={onPatch} />
        </details>
      </div>
      <div className={phoneHidden}>
        <RemoveButton onClick={onRemove} name={item.name} />
      </div>
    </div>
  );
}

export function InventoryTab({ character, update }: SectionProps) {
  const { t, locale } = useT();
  const [dawnStatus, setDawnStatus] = useState<string | null>(null);
  const removal = useRowRemoval(character, 'inventory', update);
  const add = () => {
    const id = uid();
    update({
      inventory: [...character.inventory, { id, name: '', quantity: 1, notes: '' }],
    });
    focusNewRow(id);
  };
  const patch = (id: string, change: ItemPatch) => {
    const inventory = character.inventory.map((item) =>
      item.id === id ? applyItemPatch(item, change) : item,
    );
    update({ inventory: change.equipped ? wearItem(inventory, id) : inventory });
  };
  const addFromCompendium = (entry: ItemEntry) =>
    update({
      inventory: [
        ...character.inventory,
        addedItem(character, itemRow(entry, 1, character.weaponProficiencies)),
      ],
    });

  const attuned = attunedCount(character);
  const weight = carriedWeight(character);
  const capacity = carryingCapacity(character);
  const coins = coinWeight(character);
  const containers = character.inventory.filter((item) => item.container);
  const hasDawn = character.inventory.some((item) => item.charges?.reset === 'dawn');
  const descendants = (root: InventoryItem) => {
    const found = new Set<string>();
    const visit = (id: string) => {
      for (const item of character.inventory)
        if (parentContainer(character, item)?.id === id && !found.has(item.id)) {
          found.add(item.id);
          visit(item.id);
        }
    };
    visit(root.id);
    return found;
  };
  const tree: { item: InventoryItem; depth: number }[] = [];
  const walk = (parent: InventoryItem | undefined, depth: number) => {
    for (const item of character.inventory)
      if (parentContainer(character, item) === parent) {
        tree.push({ item, depth });
        if (item.container) walk(item, depth + 1);
      }
  };
  walk(undefined, 0);
  const dawn = () => {
    const { inventory, recharged } = rechargeItems(
      character.inventory,
      ['dawn'],
      (expression) => rollExpression(expression)?.total ?? null,
    );
    update({ inventory });
    setDawnStatus(
      recharged.length
        ? t('character.sheet.inventoryTab.dawnDone', {
            list: recharged
              .map(({ name, regained }) =>
                t('character.sheet.inventoryTab.regained', { name, count: regained }),
              )
              .join(', '),
          })
        : t('character.sheet.inventoryTab.dawnNothing'),
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold text-ink-200">
          {t('character.sheet.inventoryTab.currency')}
        </legend>
        <div className="grid grid-cols-2 gap-2 xs:grid-cols-3 sm:grid-cols-5">
          {CURRENCY_KEYS.map((key) => (
            <NumberField
              key={key}
              label={t(`character.sheet.inventoryTab.coins.${key}`)}
              value={character.currency[key]}
              min={LIMITS.currency.min}
              max={LIMITS.currency.max}
              onChange={(value) =>
                update({ currency: { ...character.currency, [key]: value } })
              }
            />
          ))}
        </div>
      </fieldset>

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-ink-200">
          {t('character.sheet.inventoryTab.items', { count: character.inventory.length })}
        </h3>
        <CompendiumPicker
          categoryId="items"
          label={t('character.sheet.inventoryTab.addFromCompendium')}
          placeholder={t('character.sheet.inventoryTab.addFromCompendium')}
          describe={(item) => {
            const entry = item as ItemEntry;
            return [entry.type, agreeRarity(entry.rarity, entry.type)]
              .filter(Boolean)
              .join(', ');
          }}
          onPick={(item) => addFromCompendium(item as ItemEntry)}
        />
        <RemovedNotice name={removal.removed?.name ?? null} onUndo={removal.undo} />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="tabular-nums text-ink-300">
            {t('character.sheet.inventoryTab.carrying', {
              weight: formatWeight(weight, locale),
              capacity: formatWeight(capacity, locale),
            })}{' '}
            {coins > 0 &&
              t('character.sheet.inventoryTab.coinWeight', {
                weight: formatWeight(coins, locale),
                count: coins,
              })}
          </p>
          {hasDawn && (
            <Button size="sm" onClick={dawn}>
              <Sunrise size={16} aria-hidden="true" />
              {t('character.sheet.inventoryTab.dawn')}
            </Button>
          )}
        </div>
        {weight > capacity && (
          <p className="notice notice-warning">
            {t('character.sheet.inventoryTab.overCapacity', {
              drag: formatWeight(capacity * 2, locale),
            })}
          </p>
        )}
        <p role="status" className="text-sm text-ink-300 empty:hidden">
          {dawnStatus}
        </p>
        {attuned > 0 && (
          <p
            className={
              attuned > MAX_ATTUNED ? 'notice notice-warning' : 'text-sm text-ink-300'
            }
          >
            {t(
              attuned > MAX_ATTUNED
                ? 'character.sheet.inventoryTab.attunementOver'
                : 'character.sheet.inventoryTab.attunement',
              { count: attuned, max: MAX_ATTUNED },
            )}
          </p>
        )}
        {character.inventory.length === 0 && (
          <p className="empty-state">{t('character.sheet.inventoryTab.empty')}</p>
        )}
        {tree.map(({ item, depth }) => (
          <ItemRow
            key={item.id}
            item={item}
            depth={depth}
            containers={containers.filter(
              (container) => container !== item && !descendants(item).has(container.id),
            )}
            onPatch={(change) => patch(item.id, change)}
            onRemove={() => removal.remove(item)}
          />
        ))}
        <AddButton label={t('character.sheet.inventoryTab.add')} onClick={add} />
      </section>
    </div>
  );
}
