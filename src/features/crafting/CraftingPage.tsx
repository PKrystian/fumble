import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import type { ItemEntry } from '@/data/compendium/types';
import { CompendiumSelectField } from '@/features/character/CompendiumPicker';
import { uid } from '@/features/character/model';
import { useCharacterList, useCharacterStore } from '@/features/character/store';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { Button, Select, TextInput } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { formatPrice } from '@/features/shops/model';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import {
  CRAFT_KINDS,
  HEALING_POTION_PLAN,
  MAGIC_CATEGORIES,
  MAGIC_ITEM_PLANS,
  MAX_CRAFTERS,
  MAX_PRICE,
  RARITIES,
  SPELL_LEVELS,
  SPELL_SCROLL_PLANS,
  categoryOf,
  crafterDays,
  isConsumable,
  magicItemPlan,
  nonmagicalPlan,
  priceInGp,
  rarityOf,
  spellScrollPlan,
  type CraftKind,
  type CraftPlan,
  type MagicCategory,
  type Rarity,
} from './model';
import { FitTable } from '@/features/ui/FitTable';

function parsePrice(text: string): number | null {
  const value = text.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const price = Number(value);
  return price <= MAX_PRICE ? price : null;
}

export function CraftingPage() {
  const { t, locale } = useT();
  useSeo(t('seo.pageTitles.crafting'), t('seo.pageDescriptions.crafting'));
  const id = useId();
  const items = useCategoryItems(getCategory('items')).items as ItemEntry[];
  const characters = useCharacterList();
  const [kind, setKind] = useState<CraftKind>('item');
  const [itemId, setItemId] = useState('');
  const [priceText, setPriceText] = useState('');
  const [rarity, setRarity] = useState<Rarity>('uncommon');
  const [category, setCategory] = useState<MagicCategory>('wondrous');
  const [consumable, setConsumable] = useState(false);
  const [level, setLevel] = useState(1);
  const [crafters, setCrafters] = useState(1);
  const [characterId, setCharacterId] = useState('');
  const [nameText, setNameText] = useState<string | null>(null);
  const [added, setAdded] = useState<{ id: string; name: string } | null>(null);
  const item = itemId ? items.find((entry) => entry.id === itemId) : undefined;
  const price = parsePrice(priceText);
  const coinLabels = {
    gp: t('crafting.coins.gp'),
    sp: t('crafting.coins.sp'),
    cp: t('crafting.coins.cp'),
  };
  const fmt = (value: number) => value.toLocaleString(locale);

  const plan: CraftPlan | null =
    kind === 'item'
      ? price === null
        ? null
        : nonmagicalPlan(price)
      : kind === 'magic'
        ? magicItemPlan(rarity, consumable)
        : kind === 'scroll'
          ? spellScrollPlan(level)
          : HEALING_POTION_PLAN;
  const days = plan ? crafterDays(plan.days, crafters) : null;
  const defaultName =
    item?.name ??
    (kind === 'scroll'
      ? t('crafting.scrollName', { level: t('crafting.levels.' + level) })
      : kind === 'potion'
        ? t('crafting.potionName')
        : '');
  const name = nameText ?? defaultName;
  const selectedCharacter = characters.find((character) => character.id === characterId);

  const pickItem = (value: string) => {
    setItemId(value);
    setNameText(null);
    setAdded(null);
    const entry = items.find((candidate) => candidate.id === value);
    if (!entry) return;
    const gp = priceInGp(entry._englishValue ?? entry.value);
    if (gp !== null) setPriceText(String(gp));
    const itemRarity = rarityOf(entry.rarity);
    if (itemRarity) {
      setKind('magic');
      setRarity(itemRarity);
      setCategory(categoryOf(entry.type, entry.variant));
      setConsumable(isConsumable(entry.type, entry.variant));
    } else setKind('item');
  };

  const requirements =
    kind === 'item'
      ? ['tools', 'assist']
      : kind === 'magic'
        ? [
            'arcana',
            'magicTool',
            ...(category === 'armor' || category === 'weapon' ? ['baseItem'] : []),
            'spells',
            'materials',
          ]
        : kind === 'scroll'
          ? ['scribe', 'prepared', 'components']
          : ['herbalism'];

  return (
    <div className="page-shell space-y-6">
      <header>
        <h1 className="page-title">{t('crafting.title')}</h1>
        <p className="page-description">{t('crafting.description')}</p>
      </header>

      <div className="grid items-start gap-4 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <section className={panelClass('space-y-4 p-4')} aria-labelledby={id + '-plan'}>
          <h2 id={id + '-plan'} className="panel-title">
            {t('crafting.planTitle')}
          </h2>
          <div className="block space-y-1">
            <label className="field-label block" htmlFor={id + '-kind'}>
              {t('crafting.kind')}
            </label>
            <Select
              id={id + '-kind'}
              value={kind}
              onChange={(event) => {
                setKind(CRAFT_KINDS.find((value) => value === event.target.value)!);
                setNameText(null);
                setAdded(null);
              }}
            >
              {CRAFT_KINDS.map((value) => (
                <option key={value} value={value}>
                  {t('crafting.kinds.' + value)}
                </option>
              ))}
            </Select>
          </div>
          {(kind === 'item' || kind === 'magic') && (
            <CompendiumSelectField
              label={t('crafting.item')}
              categoryId="items"
              value={itemId}
              onChange={pickItem}
              placeholder={t('crafting.itemSearch')}
            />
          )}
          {kind === 'item' && (
            <div className="space-y-1">
              <label className="field-label block" htmlFor={id + '-price'}>
                {t('crafting.price')}
              </label>
              <TextInput
                id={id + '-price'}
                inputMode="decimal"
                value={priceText}
                placeholder="50"
                aria-invalid={(priceText.trim() !== '' && price === null) || undefined}
                aria-describedby={id + '-price-hint'}
                onChange={(event) => setPriceText(event.target.value)}
              />
              <p id={id + '-price-hint'} className="text-xs text-ink-400">
                {priceText.trim() !== '' && price === null
                  ? t('crafting.invalidPrice')
                  : t('crafting.priceHint')}
              </p>
            </div>
          )}
          {kind === 'magic' && (
            <>
              <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
                <div className="block min-w-0 space-y-1">
                  <label className="field-label block" htmlFor={id + '-rarity'}>
                    {t('crafting.rarity')}
                  </label>
                  <Select
                    id={id + '-rarity'}
                    value={rarity}
                    onChange={(event) =>
                      setRarity(RARITIES.find((value) => value === event.target.value)!)
                    }
                  >
                    {RARITIES.map((value) => (
                      <option key={value} value={value}>
                        {t('crafting.rarities.' + value)}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="block min-w-0 space-y-1">
                  <label className="field-label block" htmlFor={id + '-category'}>
                    {t('crafting.category')}
                  </label>
                  <Select
                    id={id + '-category'}
                    value={category}
                    onChange={(event) =>
                      setCategory(
                        MAGIC_CATEGORIES.find((value) => value === event.target.value)!,
                      )
                    }
                  >
                    {MAGIC_CATEGORIES.map((value) => (
                      <option key={value} value={value}>
                        {t('crafting.categories.' + value)}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <label className="flex min-h-10 items-center gap-2 text-sm text-ink-100">
                <input
                  type="checkbox"
                  className="accent-arcane-500"
                  checked={consumable}
                  onChange={(event) => setConsumable(event.target.checked)}
                />
                {t('crafting.consumable')}
              </label>
            </>
          )}
          {kind === 'scroll' && (
            <div className="block space-y-1">
              <label className="field-label block" htmlFor={id + '-spellLevel'}>
                {t('crafting.spellLevel')}
              </label>
              <Select
                id={id + '-spellLevel'}
                value={String(level)}
                onChange={(event) => setLevel(Number(event.target.value))}
              >
                {SPELL_LEVELS.map((value) => (
                  <option key={value} value={value}>
                    {t('crafting.levels.' + value)}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div className="block space-y-1">
            <label className="field-label block" htmlFor={id + '-crafters'}>
              {t('crafting.crafters')}
            </label>
            <Select
              id={id + '-crafters'}
              value={String(crafters)}
              aria-describedby={id + '-crafters-hint'}
              onChange={(event) => setCrafters(Number(event.target.value))}
            >
              {Array.from({ length: MAX_CRAFTERS }, (_, index) => index + 1).map(
                (count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ),
              )}
            </Select>
            <span id={id + '-crafters-hint'} className="block text-xs text-ink-400">
              {t('crafting.craftersHint')}
            </span>
          </div>
        </section>

        <section className={panelClass('space-y-4 p-4')} aria-labelledby={id + '-result'}>
          <h2 id={id + '-result'} className="panel-title">
            {t('crafting.resultTitle')}
          </h2>
          {plan && days !== null ? (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              <dt className="text-ink-300">{t('crafting.time')}</dt>
              <dd className="font-semibold text-ink-50 tabular-nums">
                {t('crafting.days', { count: fmt(days) })}
                {crafters > 1 && (
                  <span className="block text-xs font-normal text-ink-400">
                    {t('crafting.soloDays', { count: fmt(plan.days) })}
                  </span>
                )}
              </dd>
              <dt className="text-ink-300">{t('crafting.cost')}</dt>
              <dd className="font-semibold text-ink-50 tabular-nums">
                {formatPrice(Math.round(plan.cost * 100), coinLabels, locale)}
              </dd>
            </dl>
          ) : (
            <p className="text-sm text-ink-300">{t('crafting.needPrice')}</p>
          )}
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-ink-100">
              {t('crafting.requirements')}
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink-200">
              {requirements.map((key) => (
                <li key={key}>
                  {t('crafting.require.' + key, {
                    tool: t('crafting.tools.' + category),
                  })}
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3 border-t border-ink-800 pt-3">
            <h3 className="text-sm font-semibold text-ink-100">
              {t('crafting.projectTitle')}
            </h3>
            {characters.length === 0 ? (
              <p className="text-sm text-ink-300">
                {t('crafting.noCharacters')}{' '}
                <Link to="/character" className="underline">
                  {t('character.list.title')}
                </Link>
              </p>
            ) : (
              <>
                <div className="block space-y-1">
                  <label className="field-label block" htmlFor={id + '-character'}>
                    {t('crafting.character')}
                  </label>
                  <Select
                    id={id + '-character'}
                    value={characterId}
                    onChange={(event) => {
                      setCharacterId(event.target.value);
                      setAdded(null);
                    }}
                  >
                    <option value="">{t('crafting.chooseCharacter')}</option>
                    {characters.map((character) => (
                      <option key={character.id} value={character.id}>
                        {character.name.trim() || t('character.unnamed')}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="field-label block" htmlFor={id + '-name'}>
                    {t('crafting.projectName')}
                  </label>
                  <TextInput
                    id={id + '-name'}
                    value={name}
                    maxLength={200}
                    onChange={(event) => setNameText(event.target.value)}
                  />
                </div>
                <Button
                  variant="primary"
                  disabled={!selectedCharacter || !plan || !name.trim()}
                  onClick={() => {
                    useCharacterStore.getState().updateCharacter(selectedCharacter!.id, {
                      downtime: [
                        ...selectedCharacter!.downtime,
                        {
                          id: uid(),
                          name: name.trim(),
                          notes: '',
                          kind,
                          days: days!,
                          done: 0,
                          cost: plan!.cost,
                          ...(item ? { itemId: item.id } : {}),
                        },
                      ],
                    });
                    setAdded({
                      id: selectedCharacter!.id,
                      name: selectedCharacter!.name.trim() || t('character.unnamed'),
                    });
                  }}
                >
                  <Plus size={16} aria-hidden="true" /> {t('crafting.addProject')}
                </Button>
              </>
            )}
            <p role="status" className="text-sm text-ink-200 empty:hidden">
              {added && (
                <>
                  {t('crafting.added', { name: added.name })}{' '}
                  <Link to={`/character/${added.id}?tab=downtime`} className="underline">
                    {t('crafting.openSheet')}
                  </Link>
                </>
              )}
            </p>
          </div>
        </section>
      </div>

      <section className="space-y-3" aria-labelledby={id + '-tables'}>
        <h2 id={id + '-tables'} className="panel-title">
          {t('crafting.tablesTitle')}
        </h2>
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
          <div className="min-w-0 space-y-2">
            <h3 className="text-sm font-semibold text-ink-100">
              {t('crafting.magicTable')}
            </h3>
            <FitTable
              tabIndex={0}
              aria-label={t('crafting.magicTable')}
              tableClassName="w-full"
            >
              <thead>
                <tr>
                  <th scope="col">{t('crafting.rarity')}</th>
                  <th scope="col">{t('crafting.time')}</th>
                  <th scope="col">{t('crafting.cost')}</th>
                </tr>
              </thead>
              <tbody>
                {RARITIES.map((value) => (
                  <tr key={value}>
                    <th scope="row">{t('crafting.rarities.' + value)}</th>
                    <td className="tabular-nums whitespace-nowrap">
                      {t('crafting.daysShort', {
                        count: fmt(MAGIC_ITEM_PLANS[value].days),
                      })}
                    </td>
                    <td className="tabular-nums whitespace-nowrap">
                      {t('crafting.gp', { value: fmt(MAGIC_ITEM_PLANS[value].cost) })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </FitTable>
            <p className="text-xs text-ink-400">{t('crafting.consumableNote')}</p>
          </div>
          <div className="min-w-0 space-y-2">
            <h3 className="text-sm font-semibold text-ink-100">
              {t('crafting.scrollTable')}
            </h3>
            <FitTable
              tabIndex={0}
              aria-label={t('crafting.scrollTable')}
              tableClassName="w-full"
            >
              <thead>
                <tr>
                  <th scope="col">{t('crafting.spellLevel')}</th>
                  <th scope="col">{t('crafting.time')}</th>
                  <th scope="col">{t('crafting.cost')}</th>
                </tr>
              </thead>
              <tbody>
                {SPELL_SCROLL_PLANS.map((value, index) => (
                  <tr key={index}>
                    <th scope="row">{t('crafting.levels.' + index)}</th>
                    <td className="tabular-nums whitespace-nowrap">
                      {t('crafting.daysShort', { count: fmt(value.days) })}
                    </td>
                    <td className="tabular-nums whitespace-nowrap">
                      {t('crafting.gp', { value: fmt(value.cost) })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </FitTable>
          </div>
        </div>
        <p className="text-sm text-ink-300">{t('crafting.nonmagicalRule')}</p>
      </section>
    </div>
  );
}
