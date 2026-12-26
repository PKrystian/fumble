import { sourceAbbrev, sourceEdition, sourceRank } from '@/data/compendium/sources';
import type { ClassEntry, ClassSubclass } from '@/data/compendium/types';
import type { ContentMode } from '@/features/ui/contentModeStore';
import { subclassKey } from './compendiumSync';

export interface SubclassChoice {
  key: string;
  label: string;
  subclass: ClassSubclass;
  english: ClassSubclass;
}

interface SubclassFilter {
  mode?: ContentMode;
  selected?: ClassSubclass | undefined;
  allowed?: (subclass: ClassSubclass) => boolean;
}

export function subclassChoices(
  cls: ClassEntry | undefined,
  english: ClassEntry | undefined,
  { mode = 'all', selected, allowed = () => true }: SubclassFilter = {},
): SubclassChoice[] {
  if (!cls?.subclasses) return [];
  const edition = sourceEdition(cls.source);
  const own = (subclass: ClassSubclass) => subclass.id !== undefined;
  const fits = (subclass: ClassSubclass) =>
    own(subclass) || mode === 'all' || sourceEdition(subclass.source) === mode;
  const rank = (subclass: ClassSubclass) =>
    Number(sourceEdition(subclass.source) === edition) * 1e15 +
    sourceRank(subclass.source);
  const sameLength = english?.subclasses?.length === cls.subclasses.length;
  const byName = new Map<string, ClassSubclass>();
  cls.subclasses.forEach((subclass, index) => {
    if (subclass !== selected && !(allowed(subclass) && fits(subclass))) return;
    const name = (english?.subclasses?.[index] ?? subclass).name;
    const current = byName.get(name);
    if (
      !current ||
      subclass === selected ||
      (current !== selected && rank(subclass) > rank(current))
    )
      byName.set(name, subclass);
  });
  const englishOf = (subclass: ClassSubclass) =>
    sameLength ? english!.subclasses[cls.subclasses.indexOf(subclass)]! : subclass;
  const labelOf = (subclass: ClassSubclass) => {
    const suffix = ` (${sourceAbbrev(subclass.source)})`;
    return own(subclass) ||
      sourceEdition(subclass.source) === edition ||
      subclass.name.endsWith(suffix)
      ? subclass.name
      : subclass.name + suffix;
  };
  return [...byName.values()].map((subclass) => ({
    key: subclassKey(subclass),
    label: labelOf(subclass),
    subclass,
    english: englishOf(subclass),
  }));
}
