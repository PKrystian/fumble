import { isInventoryItem } from '@/features/character/characterData';
import {
  CURRENCY_KEYS,
  LIMITS,
  uid,
  type Character,
  type Currency,
  type InventoryItem,
} from '@/features/character/model';

export const TREASURY_KEY = 'fumble-treasury';
export const TREASURY_VERSION = 1;
export const TREASURY_ITEM_LIMIT = 500;
export const PACKAGE_LIMIT = 50;

export interface TreasuryItem {
  id: string;
  item: InventoryItem;
  assignee: string | null;
}

export interface LootBundle {
  name: string;
  coins: Currency;
  items: InventoryItem[];
}

export interface LootPackage extends LootBundle {
  id: string;
  characterId: string;
  createdAt: number;
}

export interface TreasuryData {
  coins: Currency;
  items: TreasuryItem[];
  packages: LootPackage[];
}

export function noCoins(): Currency {
  return { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
}

export function emptyTreasury(): TreasuryData {
  return { coins: noCoins(), items: [], packages: [] };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isCoins(value: unknown): value is Currency {
  return (
    record(value) &&
    CURRENCY_KEYS.every(
      (key) =>
        typeof value[key] === 'number' &&
        Number.isSafeInteger(value[key]) &&
        (value[key] as number) >= 0,
    )
  );
}

export function isLootBundle(value: unknown): value is LootBundle {
  return (
    record(value) &&
    typeof value.name === 'string' &&
    isCoins(value.coins) &&
    Array.isArray(value.items) &&
    value.items.length <= TREASURY_ITEM_LIMIT &&
    value.items.every(isInventoryItem)
  );
}

function isTreasuryItem(value: unknown): value is TreasuryItem {
  return (
    record(value) &&
    typeof value.id === 'string' &&
    isInventoryItem(value.item) &&
    (value.assignee === null || typeof value.assignee === 'string')
  );
}

function isPackage(value: unknown): value is LootPackage {
  return (
    record(value) &&
    isLootBundle(value) &&
    typeof value.id === 'string' &&
    typeof value.characterId === 'string' &&
    typeof value.createdAt === 'number'
  );
}

export function isTreasuryData(value: unknown): value is TreasuryData {
  return (
    record(value) &&
    isCoins(value.coins) &&
    Array.isArray(value.items) &&
    value.items.length <= TREASURY_ITEM_LIMIT &&
    value.items.every(isTreasuryItem) &&
    Array.isArray(value.packages) &&
    value.packages.length <= PACKAGE_LIMIT &&
    value.packages.every(isPackage)
  );
}

export function isTreasuryBackup(
  value: unknown,
): value is { state: TreasuryData; version: number } {
  return (
    record(value) && value.version === TREASURY_VERSION && isTreasuryData(value.state)
  );
}

export function addCoins(a: Currency, b: Currency): Currency {
  return Object.fromEntries(
    CURRENCY_KEYS.map((key) => [key, Math.min(LIMITS.currency.max, a[key] + b[key])]),
  ) as unknown as Currency;
}

export function hasCoins(coins: Currency): boolean {
  return CURRENCY_KEYS.some((key) => coins[key] > 0);
}

export function splitCoins(
  coins: Currency,
  recipients: string[],
  remainderTo: string | null,
): { shares: Record<string, Currency>; remaining: Currency } {
  const shares: Record<string, Currency> = Object.fromEntries(
    recipients.map((id) => [id, noCoins()]),
  );
  const remaining = noCoins();
  for (const key of CURRENCY_KEYS) {
    const total = coins[key];
    const share = recipients.length ? Math.floor(total / recipients.length) : 0;
    const rest = total - share * recipients.length;
    for (const id of recipients) shares[id]![key] = share;
    if (remainderTo && shares[remainderTo]) shares[remainderTo]![key] += rest;
    else remaining[key] = rest;
  }
  return { shares, remaining };
}

export function giveItems(
  inventory: InventoryItem[],
  items: InventoryItem[],
): InventoryItem[] {
  const next = [...inventory];
  for (const item of items) {
    const index = item.itemId
      ? next.findIndex((entry) => entry.itemId === item.itemId && !entry.containerId)
      : -1;
    if (index >= 0) {
      const existing = next[index]!;
      next[index] = {
        ...existing,
        quantity: Math.min(LIMITS.quantity.max, existing.quantity + item.quantity),
      };
    } else {
      const copy: InventoryItem = { ...item, id: uid() };
      delete copy.containerId;
      next.push(copy);
    }
  }
  return next;
}

export function receiveBundle(
  character: Character,
  bundle: LootBundle,
): Partial<Character> {
  return {
    currency: addCoins(character.currency, bundle.coins),
    inventory: giveItems(character.inventory, bundle.items),
  };
}

export interface Distribution {
  treasury: TreasuryData;
  updates: { id: string; patch: Partial<Character> }[];
  packages: LootPackage[];
}

export function distribute(
  data: TreasuryData,
  characters: Character[],
  recipients: string[],
  remainderTo: string | null,
  name: (character: Character) => string,
  now = Date.now(),
): Distribution {
  const { shares, remaining } = splitCoins(data.coins, recipients, remainderTo);
  const known = new Map(characters.map((character) => [character.id, character]));
  const updates: Distribution['updates'] = [];
  const packages: LootPackage[] = [];
  const kept: TreasuryItem[] = [];
  const given = new Map<string, InventoryItem[]>();
  for (const entry of data.items) {
    if (entry.assignee && known.has(entry.assignee))
      given.set(entry.assignee, [...(given.get(entry.assignee) ?? []), entry.item]);
    else kept.push({ ...entry, assignee: null });
  }
  for (const character of characters) {
    const coins = shares[character.id] ?? noCoins();
    const items = given.get(character.id) ?? [];
    if (!hasCoins(coins) && items.length === 0) continue;
    const bundle = { name: name(character), coins, items };
    updates.push({ id: character.id, patch: receiveBundle(character, bundle) });
    packages.push({ ...bundle, id: uid(), characterId: character.id, createdAt: now });
  }
  return {
    treasury: {
      coins: remaining,
      items: kept,
      packages: [...packages, ...data.packages].slice(0, PACKAGE_LIMIT),
    },
    updates,
    packages,
  };
}
