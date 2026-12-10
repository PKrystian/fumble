import type { FeatEntry, ItemEntry, SpellEntry } from '@/data/compendium/types';
import {
  BONUS_KEYS,
  CHARGE_RESETS,
  parseArmorType,
  uid,
  type Character,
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

function itemBonuses(body: string): ItemBonuses | undefined {
  const bonuses: ItemBonuses = {};
  const ac = /\+(\d+) (?:bonus to|do) (?:\{@variantrule )?(?:Armor Class|Klas)/i.exec(
    body,
  );
  if (ac) bonuses.ac = Number(ac[1]);
  const save = /\+(\d+) (?:bonus to|do) [^.]*?(?:saving throws|rzutów obronnych)/i.exec(
    body,
  );
  if (save) bonuses.save = Number(save[1]);
  const weapon =
    /\+(\d+) (?:bonus to|do) (?:attack (?:rolls )?and damage rolls|rzutów (?:na )?ataku? i obrażeń|rzutów na atak i obrażenia)/i.exec(
      body,
    );
  if (weapon) bonuses.attack = bonuses.damage = Number(weapon[1]);
  return Object.keys(bonuses).length ? bonuses : undefined;
}

function explicitBonuses(entry: ItemEntry): ItemBonuses | undefined {
  const bonuses: ItemBonuses = {};
  for (const key of BONUS_KEYS) {
    const value = entry.bonuses?.[key];
    if (Number.isInteger(value) && value! > 0 && value! <= 10) bonuses[key] = value!;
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

export function isProficient(entry: ItemEntry, proficiencies: string): boolean {
  const known = proficiencies.toLowerCase();
  const category = entry.weaponCategory ?? '';
  return (
    (/martial|wojen|wojsk/i.test(category) && /martial|wojen|wojsk/.test(known)) ||
    (/simple|prost/i.test(category) && /simple|prost/.test(known)) ||
    (entry.name.trim() !== '' && known.includes(entry.name.trim().toLowerCase()))
  );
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
  };
}

export function itemRow(
  entry: ItemEntry,
  quantity = 1,
  proficiencies = '',
): InventoryItem {
  const armorType = parseArmorType(entry.type);
  const baseAc = Number.parseInt(entry.ac, 10);
  const body = text(entry);
  const weight = firstNumber(entry.weight ?? '');
  const charges = explicitCharges(entry) ?? itemCharges(body);
  const bonuses = explicitBonuses(entry) ?? itemBonuses(body);
  const weapon = weaponStats(entry, proficiencies);
  const weightless =
    /regardless of its contents|niezależnie od (?:jej |jego |swojej )?zawartości/i.test(
      body,
    );
  const container = weightless || /holds up to|can hold|mieści/i.test(body);
  const consumable = !charges && consumableEntry(entry);
  return {
    id: uid(),
    name: entry.name,
    quantity,
    notes: [entry.type, entry.rarity].filter(Boolean).join(' - '),
    itemId: entry.id,
    ...(armorType || weapon || bonuses ? { equipped: true } : {}),
    ...(armorType ? { armorType } : {}),
    ...(Number.isFinite(baseAc) ? { baseAc } : {}),
    ...(entry.attunement ? { attunement: true } : {}),
    ...(weight ? { weight } : {}),
    ...(container ? { container } : {}),
    ...(weightless ? { weightless } : {}),
    ...(consumable ? { consumable } : {}),
    ...(charges ? { charges } : {}),
    ...(bonuses ? { bonuses } : {}),
    ...(weapon ? { weapon } : {}),
  };
}

export function featRow(entry: FeatEntry, source: string): FeatureItem {
  return { id: uid(), name: entry.name, source, notes: '', featId: entry.id };
}

export function boonRow(
  kind: 'boons' | 'charoptions',
  entry: { id: string; name: string },
  source: string,
): FeatureItem {
  return {
    id: uid(),
    name: entry.name,
    source,
    notes: '',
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
