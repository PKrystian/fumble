export const SPELLBOOKS_KEY = 'fumble-spellbooks';
export const SPELLBOOKS_VERSION = 2;
export const SPELLBOOK_LIMIT = 200;
export const SPELLBOOK_SPELL_LIMIT = 600;
export const SPELLBOOK_NAME_LIMIT = 80;
export const SPELL_LEVELS = 9;
export const MODIFIER_RANGE = { min: -5, max: 10 } as const;
export const LEVEL_RANGE = { min: 1, max: 20 } as const;
export const SLOT_BONUS_RANGE = { min: -9, max: 9 } as const;
export const MULTICLASS_LIMIT = LEVEL_RANGE.max - 1;
export const BONUS_CANTRIPS_MAX = 5;
export const SPELL_SOURCE_LIMIT = 200;

export type SpellbookEdition = '2024' | '2014';

export interface SpellbookSpell {
  id: string;
  name: string;
  level: number;
  prepared: boolean;
  classId: string;
  source?: string;
}

export interface SpellbookClass {
  classId: string;
  subclass: string;
  level: number;
  modifier: number;
  bonusCantrips?: number;
}

export interface SpellbookSettings extends SpellbookClass {
  name: string;
  edition: SpellbookEdition;
  multiclass: SpellbookClass[];
}

export interface Spellbook extends SpellbookSettings {
  id: string;
  spells: SpellbookSpell[];
  hiddenGranted: string[];
  slotsUsed: number[];
  pactUsed: number;
  slotBonus: number[];
  pactBonus: number;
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

export function bookClasses(book: SpellbookSettings): SpellbookClass[] {
  return [
    {
      classId: book.classId,
      subclass: book.subclass,
      level: book.level,
      modifier: book.modifier,
      ...(book.bonusCantrips ? { bonusCantrips: book.bonusCantrips } : {}),
    },
    ...book.multiclass,
  ];
}

export function characterLevel(book: SpellbookSettings): number {
  return bookClasses(book).reduce((total, entry) => total + entry.level, 0);
}

export function reassignSpells(book: Spellbook): Spellbook {
  const ids = new Set(bookClasses(book).map((entry) => entry.classId));
  const orphaned = book.spells.some(
    (spell) => spell.classId !== '' && !ids.has(spell.classId),
  );
  return orphaned
    ? {
        ...book,
        spells: book.spells.map((spell) =>
          spell.classId !== '' && !ids.has(spell.classId)
            ? { ...spell, classId: book.classId }
            : spell,
        ),
      }
    : book;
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
    slotBonus: emptySlots(),
    pactBonus: 0,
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

function isSpell(value: unknown, version: number): value is SpellbookSpell {
  return (
    record(value) &&
    text(value.id, 200) &&
    value.id !== '' &&
    text(value.name, 200) &&
    wholeIn(value.level, 0, SPELL_LEVELS) &&
    typeof value.prepared === 'boolean' &&
    (version < 2 || text(value.classId, 200)) &&
    (value.source === undefined || text(value.source, SPELL_SOURCE_LIMIT))
  );
}

function isClassEntry(value: unknown): value is SpellbookClass {
  return (
    record(value) &&
    text(value.classId, 200) &&
    value.classId !== '' &&
    text(value.subclass, 200) &&
    wholeIn(value.level, LEVEL_RANGE.min, LEVEL_RANGE.max) &&
    wholeIn(value.modifier, MODIFIER_RANGE.min, MODIFIER_RANGE.max) &&
    validBonus(value.bonusCantrips)
  );
}

function validBonus(value: unknown): boolean {
  return value === undefined || wholeIn(value, 0, BONUS_CANTRIPS_MAX);
}

function slotList(value: unknown, min: number, max: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === SPELL_LEVELS &&
    value.every((item) => wholeIn(item, min, max))
  );
}

function validBook(value: unknown, version: number): value is Spellbook {
  if (!record(value)) return false;
  const spells = value.spells;
  const hidden = value.hiddenGranted;
  if (!(
    text(value.id, 200) &&
    value.id !== '' &&
    text(value.name, SPELLBOOK_NAME_LIMIT) &&
    (value.edition === '2024' || value.edition === '2014') &&
    text(value.classId, 200) &&
    text(value.subclass, 200) &&
    wholeIn(value.level, LEVEL_RANGE.min, LEVEL_RANGE.max) &&
    wholeIn(value.modifier, MODIFIER_RANGE.min, MODIFIER_RANGE.max) &&
    validBonus(value.bonusCantrips) &&
    Array.isArray(spells) &&
    spells.length <= SPELLBOOK_SPELL_LIMIT &&
    spells.every((spell) => isSpell(spell, version)) &&
    new Set(spells.map((spell) => spell.id)).size === spells.length &&
    Array.isArray(hidden) &&
    hidden.every((id) => text(id, 200)) &&
    slotList(value.slotsUsed, 0, 99) &&
    wholeIn(value.pactUsed, 0, 99) &&
    Number.isSafeInteger(value.createdAt) &&
    Number.isSafeInteger(value.updatedAt)
  ))
    return false;
  if (version < 2) return true;
  const multiclass = value.multiclass;
  if (
    !Array.isArray(multiclass) ||
    multiclass.length > MULTICLASS_LIMIT ||
    !multiclass.every(isClassEntry) ||
    !slotList(value.slotBonus, SLOT_BONUS_RANGE.min, SLOT_BONUS_RANGE.max) ||
    !wholeIn(value.pactBonus, SLOT_BONUS_RANGE.min, SLOT_BONUS_RANGE.max)
  )
    return false;
  const ids = [value.classId, ...multiclass.map((entry) => entry.classId)];
  return (
    new Set(ids).size === ids.length &&
    characterLevel(value as unknown as SpellbookSettings) <= LEVEL_RANGE.max
  );
}

export function isSpellbook(value: unknown): value is Spellbook {
  return validBook(value, SPELLBOOKS_VERSION);
}

function validData(value: unknown, version: number): value is SpellbookData {
  if (!record(value) || !Array.isArray(value.books)) return false;
  const books = value.books;
  return (
    books.length <= SPELLBOOK_LIMIT &&
    books.every((book) => validBook(book, version)) &&
    new Set(books.map((book) => book.id)).size === books.length &&
    (value.activeId === null ||
      (typeof value.activeId === 'string' &&
        books.some((book) => book.id === value.activeId)))
  );
}

export function isSpellbookData(value: unknown): value is SpellbookData {
  return validData(value, SPELLBOOKS_VERSION);
}

function migrateBook(book: Spellbook): Spellbook {
  return {
    ...book,
    multiclass: [],
    slotBonus: emptySlots(),
    pactBonus: 0,
    spells: book.spells.map((spell) => ({ ...spell, classId: book.classId })),
  };
}

export function readSpellbookBackup(value: unknown): SpellbookData | null {
  if (!record(value)) return null;
  if (value.version === SPELLBOOKS_VERSION)
    return validData(value.state, SPELLBOOKS_VERSION) ? value.state : null;
  if (value.version === 1 && validData(value.state, 1))
    return { ...value.state, books: value.state.books.map(migrateBook) };
  return null;
}

export function isSpellbookBackup(
  value: unknown,
): value is { state: SpellbookData; version: number } {
  return readSpellbookBackup(value) !== null;
}

export function serializeSpellbooks(data: SpellbookData): string {
  return JSON.stringify({ state: data, version: SPELLBOOKS_VERSION });
}
