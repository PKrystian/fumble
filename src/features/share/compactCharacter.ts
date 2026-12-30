import { createCharacter, uid, type Character } from '@/features/character/model';
import { ownNamesPatch, ownValues } from '@/features/character/ownContent';
import { useHomebrewStore } from '@/features/homebrew/store';
import {
  contentLocale,
  linkContainers,
  loadShareCatalog,
  packKeys,
  packRow,
  position,
  REFERENCES,
  restoreContainers,
  same,
  type Row,
  type ShareCatalog,
  unpackKeys,
  unpackRow,
  without,
} from './packing';

const LISTS = [
  'multiclass',
  'actions',
  'inventory',
  'features',
  'spells',
  'resources',
  'companions',
  'effects',
  'downtime',
] as const satisfies readonly (keyof Character)[];

const LOCAL_FIELDS = new Set(['id', 'createdAt', 'updatedAt', 'spellbookId']);
const LOCAL_ROW_FIELDS = new Set(['id', 'bookSpell']);

const REFERENCED = Object.entries(REFERENCES);

export function compactCharacter(
  character: Character,
  catalog: ShareCatalog | null = null,
): unknown {
  const kept =
    character.autoSyncFeatures && !ownValues(character).length
      ? {
          features: character.features.filter((feature) => !feature.auto),
          spells: character.spells.filter((spell) => !spell.auto),
        }
      : {};
  const full: Row = {
    ...character,
    ...kept,
    inventory: linkContainers(character.inventory as unknown as Row[]),
    activeForm: position(character.companions, character.activeForm),
  };
  for (const key of LISTS)
    full[key] = (full[key] as object[]).map((row) => without(row, LOCAL_ROW_FIELDS));
  if (catalog)
    for (const [key, reference] of REFERENCED)
      full[key] = (full[key] as Row[]).map((row) => {
        const id = reference.id(row);
        const base = id && reference.base(catalog, id, character.weaponProficiencies);
        return base ? packRow(row, id, without(base, LOCAL_ROW_FIELDS)) : row;
      });
  const defaults = createCharacter('') as unknown as Row;
  return packKeys(
    Object.fromEntries(
      Object.entries(without(full, LOCAL_FIELDS)).filter(
        ([key, value]) => !same(value, defaults[key]),
      ),
    ),
  );
}

const unpackedFields = (value: unknown): Row => ({
  ...createCharacter(''),
  ...unpackKeys(value),
});

const hasReferences = (character: Row) =>
  REFERENCED.some(([key]) =>
    (character[key] as Row[]).some((row) => row.ref !== undefined),
  );

function expandRows(character: Row, catalog: ShareCatalog | null): Row {
  const proficiencies = character.weaponProficiencies as string;
  for (const [key, reference] of REFERENCED)
    character[key] = (character[key] as Row[]).map((row) => {
      if (row.ref === undefined) return row;
      const id = row.ref as string;
      const base = catalog && reference.base(catalog, id, proficiencies);
      return unpackRow(row, base ?? reference.unknown(id));
    });
  for (const key of LISTS)
    character[key] = (character[key] as object[]).map((row) => ({ ...row, id: uid() }));
  character.inventory = restoreContainers(character.inventory as Row[]);
  character.activeForm =
    (character.companions as Row[])[character.activeForm as number]?.id ?? null;
  return character;
}

export function expandCharacter(
  value: unknown,
  catalog: ShareCatalog | null = null,
): unknown {
  return expandRows(unpackedFields(value), catalog);
}

export async function packCharacter(source: Character): Promise<unknown> {
  const character = {
    ...source,
    ...ownNamesPatch(source, useHomebrewStore.getState().entries),
  };
  const linked = REFERENCED.some(([key, { id }]) =>
    (character[key as 'features'] as unknown as Row[]).some(id),
  );
  const catalog = linked
    ? await loadShareCatalog(contentLocale(character.contentLocale)).catch(() => null)
    : null;
  return compactCharacter(character, catalog);
}

export async function unpackCharacter(value: unknown): Promise<unknown> {
  let character: Row;
  try {
    character = unpackedFields(value);
    if (!hasReferences(character)) return expandRows(character, null);
  } catch {
    return null;
  }
  const catalog = await loadShareCatalog(contentLocale(character.contentLocale));
  try {
    return expandRows(character, catalog);
  } catch {
    return null;
  }
}
