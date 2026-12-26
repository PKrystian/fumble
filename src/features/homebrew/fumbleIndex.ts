import type { Entry } from '@/data/compendium/entry';
import type {
  ClassFeature,
  ClassSubclass,
  CompendiumCategoryId,
  CompendiumEntryBase,
} from '@/data/compendium/types';
import type { FumbleCampaignId } from './fumbleCampaigns';

export type FumbleHomebrewItem = CompendiumEntryBase & {
  _fumble?: true;
  category: CompendiumCategoryId;
  subtitle: string;
  campaigns: FumbleCampaignId[];
  alwaysVisible?: boolean;
  spellList?: string[];
  intro?: Entry[];
  isSubclass?: boolean;
  parentClassId?: string;
  subclassName?: string;
  classes?: string[];
  subclasses?: unknown;
  _englishClasses?: string[];
  _englishSubclasses?: string[];
  entries?: Entry[];
} & Record<string, unknown>;

export function fumbleParentClassId(item: FumbleHomebrewItem): string | undefined {
  if (!item.isSubclass) return undefined;
  if (item.parentClassId) return item.parentClassId;
  const classIds: Record<string, string> = {
    Apothecary: 'apothecary',
    Monk: 'monk',
    Paladin: 'paladin',
    Sorcerer: 'sorcerer',
    Talent: 'talent',
    Warlock: 'warlock',
  };
  return typeof item.className === 'string' ? classIds[item.className] : undefined;
}

export function fumbleSubclass(item: FumbleHomebrewItem): ClassSubclass | undefined {
  const parentClassId = fumbleParentClassId(item);
  if (!parentClassId || !Array.isArray(item.features)) return undefined;
  return {
    id: item.id,
    name:
      item.subclassName ??
      (typeof item.name === 'string' ? item.name.replace(/^[^:]+:\s*/, '') : item.id),
    ...(item.englishName ? { englishName: item.englishName } : {}),
    source: item.source,
    ...(item.image ? { image: item.image } : {}),
    ...(item.gallery ? { gallery: item.gallery } : {}),
    features: item.features as ClassFeature[],
    ...(Array.isArray(item.lore) ? { lore: item.lore } : {}),
  };
}

export function isFumbleAlwaysVisible(item: FumbleHomebrewItem): boolean {
  return item.alwaysVisible === true;
}

export function isFumbleHomebrew(item: CompendiumEntryBase): item is FumbleHomebrewItem {
  return (item as Partial<FumbleHomebrewItem>)._fumble === true;
}
