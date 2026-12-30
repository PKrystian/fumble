import type { FeatEntry, ItemEntry, SpellEntry } from '@/data/compendium/types';
import type { Entry } from '@/data/compendium/entry';
import type { Locale } from '@/i18n/locales';
import { noteText } from '@/features/compendium/plainText';
import {
  ABILITY_KEYS,
  BONUS_CONDITIONS,
  BONUS_KEYS,
  CHARGE_RESETS,
  parseArmorType,
  uid,
  type Character,
  type FeatureGrants,
  type FeatureItem,
  type InventoryItem,
  type ItemBonuses,
  type ItemCharges,
  type KnownSpell,
  type WeaponStats,
} from './model';

export function spellRow(entry: SpellEntry): KnownSpell {
  return {
    id: uid(),
    name: entry.name,
    level: entry.level,
    prepared: false,
    spellId: entry.id,
    concentration: entry.concentration,
  };
}

function text(entry: ItemEntry): string {
  return JSON.stringify(entry.entries ?? []);
}

function firstNumber(value: string): number | undefined {
  const match = /(\d+(?:[.,]\d+)?)/.exec(value);
  return match ? Number(match[1]!.replace(',', '.')) : undefined;
}

function itemCharges(body: string): ItemCharges | undefined {
  const max = /(\d+) (?:charges|ładunk)/i.exec(body);
  if (!max) return undefined;
  const regain = /(?:regains|odzyskuje) \{@dice ([^}]+)\}/i.exec(body);
  return {
    max: Number(max[1]),
    used: 0,
    reset: /dawn|świcie/i.test(body) ? 'dawn' : 'none',
    ...(regain ? { regain: regain[1]!.replace(/\s+/g, '') } : {}),
  };
}

const ARMOR_BONUS =
  /\+(\d+) (?:bonus to|do) (?:\{@variantrule )?(?:Armor Class|Klas|AC\b|KP\b)/i;
const SAVE_BONUS =
  /\+(\d+) (?:bonus to|do) (?:(?!advantage|przewag)[^.])*?(?:saving throws|rzutów obronnych)/i;
const OLD_ARMOR_BONUS =
  /\+(\d+) (?:bonus to|do) (?:\{@variantrule )?(?:Armor Class|Klas)/i;
const OLD_SAVE_BONUS =
  /\+(\d+) (?:bonus to|do) [^.]*?(?:saving throws|rzutów obronnych)/i;

function itemBonuses(body: string, old: boolean): ItemBonuses | undefined {
  const bonuses: ItemBonuses = {};
  const ac = (old ? OLD_ARMOR_BONUS : ARMOR_BONUS).exec(body);
  if (ac) bonuses.ac = Number(ac[1]);
  const save = (old ? OLD_SAVE_BONUS : SAVE_BONUS).exec(body);
  if (save) bonuses.save = Number(save[1]);
  const weapon =
    /\+(\d+) (?:bonus to|do) (?:attack (?:rolls )?and damage rolls|rzutów (?:na )?ataku? i obrażeń|rzutów na atak i obrażenia)/i.exec(
      body,
    );
  if (weapon) bonuses.attack = bonuses.damage = Number(weapon[1]);
  return Object.keys(bonuses).length ? bonuses : undefined;
}

const BONUS_LIMIT = 10;

function explicitBonuses(entry: ItemEntry): ItemBonuses | undefined {
  const bonuses: ItemBonuses = {};
  for (const key of BONUS_KEYS) {
    const value = entry.bonuses?.[key];
    if (Number.isInteger(value) && value !== 0 && Math.abs(value!) <= BONUS_LIMIT)
      bonuses[key] = value!;
  }
  return Object.keys(bonuses).length ? bonuses : undefined;
}

function explicitCharges(entry: ItemEntry): ItemCharges | undefined {
  const charges = entry.charges;
  if (
    !charges ||
    !Number.isInteger(charges.max) ||
    charges.max < 1 ||
    charges.max > 100 ||
    !CHARGE_RESETS.includes(charges.reset)
  )
    return undefined;
  return {
    max: charges.max,
    used: 0,
    reset: charges.reset,
    ...(typeof charges.regain === 'string' && charges.regain
      ? { regain: charges.regain }
      : {}),
  };
}

export const ITEM_RULES = 2;
const LOST_DECIMAL_POINT = 1000;

function isPersonal(entry: ItemEntry): boolean {
  return (entry as { _homebrew?: unknown })._homebrew === true;
}

const WEIGHTLESS =
  /regardless of its contents|niezale\u017cnie od (?:jej |jego |swojej )?zawarto\u015bci/i;
const HOLDS = /holds up to|can hold|mie\u015bci/i;

type DescribedRules = Pick<
  InventoryItem,
  'bonuses' | 'charges' | 'container' | 'weightless'
>;

function describedRules(entry: ItemEntry, old = false): DescribedRules {
  const body = text(entry);
  const bonuses = itemBonuses(body, old);
  const charges = itemCharges(body);
  const weightless = WEIGHTLESS.test(body);
  return {
    ...(bonuses ? { bonuses } : {}),
    ...(charges ? { charges } : {}),
    ...(weightless || HOLDS.test(body) ? { container: true } : {}),
    ...(weightless ? { weightless } : {}),
  };
}

function entryRules(
  entry: ItemEntry,
): DescribedRules &
  Pick<
    InventoryItem,
    | 'bonusWhen'
    | 'saveAbility'
    | 'spellClasses'
    | 'abilityBonuses'
    | 'strength'
    | 'stealth'
  > {
  const described = isPersonal(entry) ? describedRules(entry) : {};
  const bonuses = explicitBonuses(entry) ?? described.bonuses;
  const charges = explicitCharges(entry) ?? described.charges;
  const container = entry.container ?? described.container;
  const weightless = entry.weightless ?? described.weightless;
  const abilityBonuses = (entry.abilityBonuses ?? []).filter(
    (bonus) =>
      ABILITY_KEYS.includes(bonus.ability) && bonus.value > 0 && bonus.value <= 30,
  );
  return {
    ...(container ? { container } : {}),
    ...(weightless ? { weightless } : {}),
    ...(charges ? { charges } : {}),
    ...(bonuses ? { bonuses } : {}),
    ...(entry.bonusWhen && BONUS_CONDITIONS.includes(entry.bonusWhen)
      ? { bonusWhen: entry.bonusWhen }
      : {}),
    ...(entry.saveAbility && ABILITY_KEYS.includes(entry.saveAbility)
      ? { saveAbility: entry.saveAbility }
      : {}),
    ...(entry.spellClasses?.length ? { spellClasses: entry.spellClasses } : {}),
    ...(abilityBonuses.length ? { abilityBonuses } : {}),
    ...(entry.strength ? { strength: entry.strength } : {}),
    ...(entry.stealth ? { stealth: true } : {}),
  };
}

const LIMITED_MARTIAL =
  /martial weapons that have the ([^-]*?) propert|bro\u0144 wojskowa o w\u0142a\u015bciwo\u015bci ([^-,]*)/i;

function limitedMartial(entry: ItemEntry, limit: string): boolean {
  const codes = [
    ...(/finesse|finezyj/i.test(limit) ? ['F'] : []),
    ...(/light|lekka/i.test(limit) ? ['L'] : []),
  ];
  return (entry.propertyRefs ?? []).some((ref) => codes.includes(ref.split('|')[0]!));
}

const NIMBLE_MARTIAL =
  /melee martial weapons without[^,]*|bro\u0144 wojskowa do walki wr\u0119cz bez[^,]*/gi;
const RANGED_MARTIAL = /ranged martial weapons?|dystansowa bro\u0144 wojskowa/gi;

function partlyMartial(entry: ItemEntry, proficiencies: string): boolean {
  if (!/martial|wojen|wojsk/i.test(entry.weaponCategory ?? '')) return false;
  const ranged = /ranged|dystans/i.test(entry.type);
  const heavy = (entry.propertyRefs ?? []).some((ref) =>
    ['H', '2H'].includes(ref.split('|')[0]!),
  );
  return (
    (ranged && proficiencies.search(RANGED_MARTIAL) >= 0) ||
    (!ranged && !heavy && proficiencies.search(NIMBLE_MARTIAL) >= 0)
  );
}

export function isProficient(entry: ItemEntry, listed: string): boolean {
  if (partlyMartial(entry, listed)) return true;
  const proficiencies = listed.replace(NIMBLE_MARTIAL, '').replace(RANGED_MARTIAL, '');
  const known = proficiencies.toLowerCase();
  const category = entry.weaponCategory ?? '';
  const limit = LIMITED_MARTIAL.exec(proficiencies);
  const martial =
    limit === null
      ? /martial|wojen|wojsk/.test(known)
      : limitedMartial(entry, limit[1] ?? limit[2]!) ||
        /martial|wojen|wojsk/.test(known.replace(limit[0].toLowerCase(), ''));
  return (
    (/martial|wojen|wojsk/i.test(category) && martial) ||
    (/simple|prost/i.test(category) && /simple|prost/.test(known)) ||
    (entry.name.trim() !== '' && known.includes(entry.name.trim().toLowerCase()))
  );
}

export function trainedItem(item: InventoryItem, proficiencies: string): InventoryItem {
  const { weapon } = item;
  if (!weapon || weapon.proficient || !weapon.category) return item;
  const entry = {
    name: item.name,
    type: weapon.ranged ? 'Ranged Weapon' : 'Melee Weapon',
    weaponCategory: weapon.category,
    propertyRefs: weapon.codes ?? [],
  } as unknown as ItemEntry;
  return isProficient(entry, proficiencies)
    ? { ...item, weapon: { ...weapon, proficient: true } }
    : item;
}

const CONSUMABLE_TYPES = new Set([
  'Potion',
  'Mikstura',
  'Scroll',
  'Zwój',
  'Ammunition',
  'Amunicja',
  'Ammunition (Firearm)',
  'Amunicja (Broń Palna)',
  'Explosive',
  'Materiał wybuchowy',
  'Food and Drink',
  'Jedzenie i napoje',
]);
const GEAR_TYPES = new Set(['Adventuring Gear', 'Ekwipunek podróżny']);
const CONSUMABLE_GEAR =
  /^(?:acid|alchemist-s-fire|antitoxin|basic-poison|holy-water|oil|rations|torch|candle)(?:-|$)/;

export function consumableEntry(entry: ItemEntry): boolean {
  return (
    CONSUMABLE_TYPES.has(entry.type) ||
    (GEAR_TYPES.has(entry.type) && CONSUMABLE_GEAR.test(entry.id))
  );
}

function weaponStats(entry: ItemEntry, proficiencies: string): WeaponStats | undefined {
  const damage = /^(\d*d\d+(?:\s*[+-]\s*\d+)?)\s*(.*)$/i.exec(
    (entry.damage ?? '').trim(),
  );
  if (!damage) return undefined;
  const category = /simple|prost/i.test(entry.weaponCategory ?? '')
    ? ('simple' as const)
    : /martial|wojen|wojsk/i.test(entry.weaponCategory ?? '')
      ? ('martial' as const)
      : undefined;
  return {
    damage: damage[1]!.replace(/\s+/g, ''),
    damageType: damage[2]!.trim(),
    ability: 'auto',
    ranged: /ranged|dystans/i.test(entry.type),
    finesse: /finesse|finezj/i.test(entry.properties ?? ''),
    proficient: isProficient(entry, proficiencies),
    range: entry.range ?? '',
    properties: entry.properties ?? '',
    mastery: entry.mastery ?? '',
    ...(entry.versatile ? { versatile: entry.versatile } : {}),
    ...(entry.propertyRefs?.length
      ? { codes: entry.propertyRefs.map((ref) => ref.split('|')[0]!) }
      : {}),
    ...(category ? { category } : {}),
  };
}

export function itemRow(
  entry: ItemEntry,
  quantity = 1,
  proficiencies = '',
): InventoryItem {
  const armorType = parseArmorType(entry.type);
  const baseAc = Number.parseInt(entry.ac, 10);
  const weight = firstNumber(entry.weight ?? '');
  const rules = entryRules(entry);
  const weapon = weaponStats(entry, proficiencies);
  const consumable = !rules.charges && consumableEntry(entry);
  return {
    id: uid(),
    name: entry.name,
    quantity,
    notes: [entry.type, entry.rarity].filter(Boolean).join(' - '),
    itemId: entry.id,
    ...(armorType || weapon || rules.bonuses || rules.abilityBonuses
      ? { equipped: true }
      : {}),
    ...(armorType ? { armorType } : {}),
    ...(Number.isFinite(baseAc) ? { baseAc } : {}),
    ...(entry.attunement ? { attunement: true } : {}),
    ...(weight ? { weight } : {}),
    ...rules,
    ...(consumable ? { consumable } : {}),
    ...(weapon ? { weapon } : {}),
    rules: ITEM_RULES,
  };
}

const REPEATABLE =
  /\brepeatable\b|this feat multiple times|\bpowtarzaln|ten atut wielokrotnie/i;

export function isRepeatable(feat: Pick<FeatEntry, 'entries'>): boolean {
  return REPEATABLE.test(JSON.stringify(feat.entries ?? []));
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function refreshedItem(
  item: InventoryItem,
  entries: readonly ItemEntry[],
  occupied = false,
): InventoryItem {
  const [entry] = entries;
  if (!entry || item.rules === ITEM_RULES || isPersonal(entry)) return item;
  const fresh = itemRow(entry, item.quantity);
  const described = entries.map((version) => describedRules(version, true));
  const next: InventoryItem = { ...item, rules: ITEM_RULES };
  if (
    fresh.weight &&
    item.weight === Math.round(fresh.weight * LOST_DECIMAL_POINT) &&
    fresh.weight < 1
  )
    next.weight = fresh.weight;
  if (item.rules !== undefined) return next;
  const known = (key: 'bonuses' | 'container' | 'weightless') =>
    item[key] === undefined || described.some((rules) => same(rules[key], item[key]));
  const set = <K extends keyof InventoryItem>(key: K, value: InventoryItem[K]) => {
    if (value === undefined) delete next[key];
    else next[key] = value;
  };
  if (known('bonuses')) set('bonuses', fresh.bonuses);
  if (known('weightless')) set('weightless', fresh.weightless);
  if (known('container') && (fresh.container || !occupied))
    set('container', fresh.container);
  const { charges } = item;
  if (!charges || described.some((rules) => rules.charges?.max === charges.max))
    set(
      'charges',
      fresh.charges && {
        ...fresh.charges,
        used: Math.min(charges?.used ?? 0, fresh.charges.max),
      },
    );
  for (const key of [
    'bonusWhen',
    'saveAbility',
    'spellClasses',
    'abilityBonuses',
    'strength',
    'stealth',
  ] as const)
    if (item[key] === undefined) set(key, fresh[key]);
  if (item.weapon && fresh.weapon) {
    const { versatile, codes, category } = fresh.weapon;
    next.weapon = {
      ...item.weapon,
      ...(versatile ? { versatile } : {}),
      ...(codes ? { codes } : {}),
      ...(category ? { category } : {}),
    };
  }
  return next;
}

export function isVariantRow(item: InventoryItem, entry: ItemEntry): boolean {
  return (
    item.baseItemId !== undefined ||
    (Boolean(item.weapon ?? item.armorType) && !entry.damage && !entry.ac)
  );
}

export function variantRow(row: InventoryItem, base: InventoryItem): InventoryItem {
  return {
    ...base,
    ...(row.bonuses ? { bonuses: row.bonuses } : {}),
    ...(row.spellClasses ? { spellClasses: row.spellClasses } : {}),
    ...(row.abilityBonuses ? { abilityBonuses: row.abilityBonuses } : {}),
    ...(row.charges ? { charges: row.charges } : {}),
    ...(row.attunement ? { attunement: true } : {}),
    id: row.id,
    name: `${row.name} (${base.name})`,
    notes: row.notes,
    itemId: row.itemId!,
    baseItemId: base.itemId!,
  };
}

export function featRow(entry: FeatEntry, source: string): FeatureItem {
  return { id: uid(), name: entry.name, source, notes: '', featId: entry.id };
}

const BOON_GRANTS: Readonly<Record<string, FeatureGrants>> = {
  'blessing-of-protection': { acBonus: 1, saveBonus: 1 },
  'blessing-of-protection-dmg': { acBonus: 1, saveBonus: 1 },
  'boon-of-speed': { speed: { bonus: 30 } },
};

export function boonRow(
  kind: 'boons' | 'charoptions',
  entry: { id: string; name: string; entries?: Entry[] },
  source: string,
  locale: Locale,
): FeatureItem {
  const grants = kind === 'boons' ? BOON_GRANTS[entry.id] : undefined;
  return {
    id: uid(),
    name: entry.name,
    source,
    notes: noteText(entry.entries ?? [], locale),
    ...(grants ? { grants } : {}),
    ...(kind === 'boons' ? { boonId: entry.id } : { optionId: entry.id }),
  };
}

export type CompendiumKind = 'spells' | 'items' | 'feats' | 'boons' | 'charoptions';

export function ownedEntry(
  character: Character,
  kind: CompendiumKind,
  id: string,
): { count: number } | null {
  if (kind === 'spells')
    return character.spells.some((s) => s.spellId === id) ? { count: 1 } : null;
  if (kind === 'feats')
    return character.features.some((f) => f.featId === id) ? { count: 1 } : null;
  if (kind === 'boons')
    return character.features.some((f) => f.boonId === id) ? { count: 1 } : null;
  if (kind === 'charoptions')
    return character.features.some((f) => f.optionId === id) ? { count: 1 } : null;
  const items = character.inventory.filter((item) => item.itemId === id);
  return items.length
    ? { count: items.reduce((sum, item) => sum + item.quantity, 0) }
    : null;
}
