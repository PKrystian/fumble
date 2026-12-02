export const SPELLBOOKS_KEY = 'fumble-spellbooks';
export const SPELLBOOKS_VERSION = 1;
export const SPELLBOOK_LIMIT = 200;
export const SPELLBOOK_SPELL_LIMIT = 600;
export const SPELLBOOK_NAME_LIMIT = 80;
export const SPELL_LEVELS = 9;
export const MODIFIER_RANGE = { min: -5, max: 10 } as const;
export const LEVEL_RANGE = { min: 1, max: 20 } as const;

export type SpellbookEdition = '2024' | '2014';

export interface SpellbookSpell {
  id: string;
  name: string;
  level: number;
  prepared: boolean;
}

export interface SpellbookSettings {
  name: string;
  edition: SpellbookEdition;
  classId: string;
  subclass: string;
  level: number;
  modifier: number;
}

export interface Spellbook extends SpellbookSettings {
  id: string;
  spells: SpellbookSpell[];
  hiddenGranted: string[];
  slotsUsed: number[];
  pactUsed: number;
  createdAt: number;
  updatedAt: number;
}

export interface SpellbookData {
  books: Spellbook[];
  activeId: string | null;
}

export function emptySpellbooks(): SpellbookData {
  return { books: [], activeId: null };
}

export function emptySlots(): number[] {
  return Array.from({ length: SPELL_LEVELS }, () => 0);
}

export function createSpellbook(
  settings: SpellbookSettings,
  spells: SpellbookSpell[] = [],
  now = Date.now(),
): Spellbook {
  return {
    ...settings,
    id: crypto.randomUUID(),
    spells,
    hiddenGranted: [],
    slotsUsed: emptySlots(),
    pactUsed: 0,
    createdAt: now,
    updatedAt: now,
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function wholeIn(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max;
}

function isSpell(value: unknown): value is SpellbookSpell {
  return (
    record(value) &&
    text(value.id, 200) &&
    value.id !== '' &&
    text(value.name, 200) &&
    wholeIn(value.level, 0, SPELL_LEVELS) &&
    typeof value.prepared === 'boolean'
  );
}

export function isSpellbook(value: unknown): value is Spellbook {
  if (!record(value)) return false;
  const spells = value.spells;
  const hidden = value.hiddenGranted;
  const slots = value.slotsUsed;
  return (
    text(value.id, 200) &&
    value.id !== '' &&
    text(value.name, SPELLBOOK_NAME_LIMIT) &&
    (value.edition === '2024' || value.edition === '2014') &&
    text(value.classId, 200) &&
    text(value.subclass, 200) &&
    wholeIn(value.level, LEVEL_RANGE.min, LEVEL_RANGE.max) &&
    wholeIn(value.modifier, MODIFIER_RANGE.min, MODIFIER_RANGE.max) &&
    Array.isArray(spells) &&
    spells.length <= SPELLBOOK_SPELL_LIMIT &&
    spells.every(isSpell) &&
    new Set(spells.map((spell) => spell.id)).size === spells.length &&
    Array.isArray(hidden) &&
    hidden.every((id) => text(id, 200)) &&
    Array.isArray(slots) &&
    slots.length === SPELL_LEVELS &&
    slots.every((used) => wholeIn(used, 0, 99)) &&
    wholeIn(value.pactUsed, 0, 99) &&
    Number.isSafeInteger(value.createdAt) &&
    Number.isSafeInteger(value.updatedAt)
  );
}

export function isSpellbookData(value: unknown): value is SpellbookData {
  if (!record(value) || !Array.isArray(value.books)) return false;
  const books = value.books;
  return (
    books.length <= SPELLBOOK_LIMIT &&
    books.every(isSpellbook) &&
    new Set(books.map((book) => book.id)).size === books.length &&
    (value.activeId === null ||
      (typeof value.activeId === 'string' &&
        books.some((book) => book.id === value.activeId)))
  );
}

export function isSpellbookBackup(
  value: unknown,
): value is { state: SpellbookData; version: number } {
  return (
    record(value) && value.version === SPELLBOOKS_VERSION && isSpellbookData(value.state)
  );
}

export function serializeSpellbooks(data: SpellbookData): string {
  return JSON.stringify({ state: data, version: SPELLBOOKS_VERSION });
}
