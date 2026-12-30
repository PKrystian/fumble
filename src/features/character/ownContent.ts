import {
  HOMEBREW_SOURCE,
  homebrewEntryName,
  type HomebrewEntry,
} from '@/features/homebrew/store';
import { subclassKey } from './compendiumSync';
import type { Character } from './model';

const OWN_ID = /^hb-/;
const OWN_SUBCLASS = `|${HOMEBREW_SOURCE}`;

type Chosen = Pick<
  Character,
  'className' | 'subclass' | 'multiclass' | 'species' | 'background'
>;

const chosenValues = ({
  className,
  subclass,
  multiclass,
  species,
  background,
}: Chosen): string[] =>
  [
    className,
    subclass,
    ...multiclass.flatMap((entry) => [entry.className, entry.subclass]),
    species,
    background,
  ]
    .map((value) => value.trim())
    .filter(Boolean);

const entryValues = (entry: HomebrewEntry): string[] =>
  entry.kind === 'subclass'
    ? [subclassKey(entry.subclass), `${entry.subclass.name}|${entry.subclass.source}`]
    : [entry.id];

export function ownNames(
  character: Character,
  entries: readonly HomebrewEntry[],
): Record<string, string> | undefined {
  const values = new Set(chosenValues(character));
  const names = {
    ...Object.fromEntries(
      Object.entries(character.ownNames ?? {}).filter(([value]) => values.has(value)),
    ),
    ...Object.fromEntries(
      entries
        .flatMap((entry) =>
          entryValues(entry).map((value) => [value, homebrewEntryName(entry)] as const),
        )
        .filter(([value]) => values.has(value)),
    ),
  };
  return Object.keys(names).length ? names : undefined;
}

export function ownNamesPatch(
  character: Character,
  entries: readonly HomebrewEntry[],
): Partial<Character> | null {
  const names = ownNames(character, entries);
  return JSON.stringify(names) === JSON.stringify(character.ownNames)
    ? null
    : { ownNames: names };
}

export function isOwnValue(
  value: string,
  names: Readonly<Record<string, string>> | undefined,
): boolean {
  return (
    OWN_ID.test(value) ||
    value.endsWith(OWN_SUBCLASS) ||
    (names !== undefined && Object.hasOwn(names, value))
  );
}

export function ownValues(character: Character): string[] {
  return chosenValues(character).filter((value) => isOwnValue(value, character.ownNames));
}

export function charactersUsing(
  characters: readonly Character[],
  entry: HomebrewEntry,
): Character[] {
  const own = entryValues(entry);
  return characters.filter((character) =>
    chosenValues(character).some((value) => own.includes(value)),
  );
}

export function ownNameFor(
  value: string,
  names: Readonly<Record<string, string>> | undefined,
): string | undefined {
  const known = names?.[value];
  if (known) return known;
  if (!OWN_ID.test(value)) return undefined;
  const words = value.replace(OWN_ID, '').replace(/-[0-9a-f]{8}(-[0-9a-f]+)*$/, '');
  return (words.charAt(0).toUpperCase() + words.slice(1)).replaceAll('-', ' ');
}
