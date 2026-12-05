export const SHOPS_KEY = 'fumble-shops';
export const SHOPS_VERSION = 1;
export const SHOP_LIMIT = 50;
export const LINE_LIMIT = 200;

export const SHOP_KINDS = [
  'magic',
  'scrolls',
  'alchemist',
  'smith',
  'general',
  'tavern',
] as const;
export type ShopKind = (typeof SHOP_KINDS)[number];

export const SETTLEMENTS = ['village', 'town', 'city', 'metropolis'] as const;
export type Settlement = (typeof SETTLEMENTS)[number];

export const THEMES = [
  'none',
  'coastal',
  'mountain',
  'forest',
  'desert',
  'arctic',
  'arcane',
  'holy',
  'shady',
] as const;
export type Theme = (typeof THEMES)[number];

export const PRICE_LEVELS = ['cheap', 'fair', 'pricey'] as const;
export type PriceLevel = (typeof PRICE_LEVELS)[number];

export const PRICE_FACTOR: Record<PriceLevel, number> = {
  cheap: 0.9,
  fair: 1,
  pricey: 1.2,
};

export interface ShopSettings {
  kind: ShopKind;
  settlement: Settlement;
  level: number;
  theme: Theme;
  prices: PriceLevel;
}

export type LineKind = 'item' | 'spell' | 'service';

export interface StockLine {
  kind: LineKind;
  id: string;
  name: string;
  price: number;
  quantity: number;
  group?: string;
  rarity?: string;
  level?: number;
  school?: string;
  classes?: string[];
}

export interface TavernExtras {
  patrons: string[];
  rumors: string[];
  entertainment: string;
}

export interface Shop {
  id: string;
  name: string;
  keeper: string;
  trait: string;
  description: string;
  settings: ShopSettings;
  lines: StockLine[];
  tavern?: TavernExtras;
  createdAt: number;
}

export interface ShopsData {
  shops: Shop[];
}

export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary'] as const;
export type Rarity = (typeof RARITIES)[number];

export const RARITY_VALUE: Record<Rarity, number> = {
  Common: 100,
  Uncommon: 400,
  Rare: 4000,
  'Very Rare': 40000,
  Legendary: 200000,
};

export const SCROLL_VALUE = [30, 50, 200, 300, 2000, 3000, 20000, 25000, 30000, 100000];

export function rarityCap(settings: Pick<ShopSettings, 'settlement' | 'level'>): number {
  const byLevel =
    settings.level <= 4 ? 1 : settings.level <= 10 ? 2 : settings.level <= 16 ? 3 : 4;
  return Math.min(byLevel, SETTLEMENTS.indexOf(settings.settlement) + 1);
}

export function scrollCap(settings: Pick<ShopSettings, 'settlement' | 'level'>): number {
  const byLevel =
    settings.level <= 4 ? 2 : settings.level <= 10 ? 5 : settings.level <= 16 ? 7 : 9;
  return Math.min(byLevel, [1, 3, 6, 9][SETTLEMENTS.indexOf(settings.settlement)]!);
}

export function parsePrice(value: string): number {
  const match = /^([\d,.]+)\s*(cp|sp|ep|gp|pp)\b/i.exec(value.trim());
  if (!match) return 0;
  const amount = Number(match[1]!.replace(/,/g, ''));
  const unit = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 }[
    match[2]!.toLowerCase() as 'cp'
  ];
  return Math.round(amount * unit);
}

export function roundPrice(cp: number): number {
  if (cp >= 100000) return Math.round(cp / 10000) * 10000;
  if (cp >= 10000) return Math.round(cp / 1000) * 1000;
  if (cp >= 1000) return Math.round(cp / 100) * 100;
  if (cp >= 100) return Math.round(cp / 10) * 10;
  return Math.max(1, Math.round(cp));
}

export interface CoinLabels {
  gp: string;
  sp: string;
  cp: string;
}

export function formatPrice(cp: number, labels: CoinLabels, locale: string): string {
  const number = new Intl.NumberFormat(locale);
  const gp = Math.floor(cp / 100);
  const sp = Math.floor((cp % 100) / 10);
  const copper = cp % 10;
  const parts = [
    gp ? `${number.format(gp)} ${labels.gp}` : '',
    sp ? `${sp} ${labels.sp}` : '',
    copper ? `${copper} ${labels.cp}` : '',
  ].filter(Boolean);
  return parts.length ? parts.join(' ') : `0 ${labels.cp}`;
}

export function emptyShops(): ShopsData {
  return { shops: [] };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit = 500): value is string {
  return typeof value === 'string' && value.length <= limit;
}

function integer(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function texts(value: unknown, count: number): value is string[] {
  return (
    Array.isArray(value) && value.length <= count && value.every((item) => text(item))
  );
}

export function isShopSettings(value: unknown): value is ShopSettings {
  return (
    record(value) &&
    SHOP_KINDS.includes(value.kind as ShopKind) &&
    SETTLEMENTS.includes(value.settlement as Settlement) &&
    integer(value.level, 1, 20) &&
    THEMES.includes(value.theme as Theme) &&
    PRICE_LEVELS.includes(value.prices as PriceLevel)
  );
}

function isLine(value: unknown): value is StockLine {
  return (
    record(value) &&
    ['item', 'spell', 'service'].includes(value.kind as string) &&
    text(value.id, 200) &&
    text(value.name) &&
    integer(value.price, 0, 100000000) &&
    integer(value.quantity, 0, 999) &&
    (value.group === undefined || text(value.group, 100)) &&
    (value.rarity === undefined || text(value.rarity, 100)) &&
    (value.level === undefined || integer(value.level, 0, 9)) &&
    (value.school === undefined || text(value.school, 100)) &&
    (value.classes === undefined || texts(value.classes, 30))
  );
}

function isTavern(value: unknown): value is TavernExtras {
  return (
    record(value) &&
    texts(value.patrons, 10) &&
    texts(value.rumors, 10) &&
    text(value.entertainment)
  );
}

export function isShop(value: unknown): value is Shop {
  return (
    record(value) &&
    text(value.id, 100) &&
    text(value.name, 200) &&
    text(value.keeper, 200) &&
    text(value.trait) &&
    text(value.description, 1000) &&
    isShopSettings(value.settings) &&
    Array.isArray(value.lines) &&
    value.lines.length <= LINE_LIMIT &&
    value.lines.every(isLine) &&
    (value.tavern === undefined || isTavern(value.tavern)) &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt)
  );
}

export function isShopsData(value: unknown): value is ShopsData {
  if (!record(value) || !Array.isArray(value.shops) || value.shops.length > SHOP_LIMIT)
    return false;
  if (!value.shops.every(isShop)) return false;
  return new Set(value.shops.map((shop) => shop.id)).size === value.shops.length;
}

export function isShopsBackup(
  value: unknown,
): value is { state: ShopsData; version: number } {
  return record(value) && value.version === SHOPS_VERSION && isShopsData(value.state);
}
