import type { Character } from './model';

export const FOLDER_MAX = 40;
export const TAG_MAX = 24;
export const TAG_LIMIT = 12;

function clean(value: string, max: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

export function cleanFolder(value: string): string {
  return clean(value, FOLDER_MAX);
}

export function cleanTag(value: string): string {
  return clean(value.replace(/,/g, ' '), TAG_MAX);
}

export function hasTag(tags: readonly string[], value: string): boolean {
  const key = value.toLocaleLowerCase();
  return tags.some((tag) => tag.toLocaleLowerCase() === key);
}

export function addTags(tags: readonly string[], input: string): string[] {
  const next = [...tags];
  for (const part of input.split(',')) {
    const tag = cleanTag(part);
    if (tag && !hasTag(next, tag) && next.length < TAG_LIMIT) next.push(tag);
  }
  return next;
}

export function isFolder(value: unknown): boolean {
  return typeof value === 'string' && value === cleanFolder(value);
}

export function isTagList(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length <= TAG_LIMIT &&
    value.every(
      (tag) => typeof tag === 'string' && tag !== '' && tag === cleanTag(tag),
    ) &&
    new Set(value.map((tag: string) => tag.toLocaleLowerCase())).size === value.length
  );
}

function sorted(values: Iterable<string>, locale: string): string[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
  return [...values].sort(collator.compare);
}

export function folderNames(characters: readonly Character[], locale: string): string[] {
  return sorted(
    new Set(characters.map((character) => character.folder).filter(Boolean)),
    locale,
  );
}

export function tagNames(characters: readonly Character[], locale: string): string[] {
  const seen = new Map<string, string>();
  for (const tag of characters.flatMap((character) => character.tags)) {
    const key = tag.toLocaleLowerCase();
    if (!seen.has(key)) seen.set(key, tag);
  }
  return sorted(seen.values(), locale);
}
