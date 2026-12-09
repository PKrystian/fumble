import type { CompendiumEntryBase } from '@/data/compendium/types';
import { sourceEdition, sourceRank } from '@/data/compendium/sources';
import { HOMEBREW_SOURCE } from '@/features/homebrew/store';
import { isFumbleHomebrew } from '@/features/homebrew/fumbleHomebrew';
import { allowsEntry, type CampaignProfile } from '@/features/campaign/model';
import type { ContentMode } from '@/features/ui/contentModeStore';

export interface ContentFilter {
  mode: ContentMode;
  profile: CampaignProfile | null;
}

function alwaysShown(source: string): boolean {
  return source === HOMEBREW_SOURCE;
}

export function applyContentMode<T extends CompendiumEntryBase>(
  items: T[],
  filter: ContentMode | ContentFilter,
  fumbleVisible: boolean | ((id: string) => boolean) = false,
  keep: (id: string) => boolean = () => false,
): T[] {
  const { mode, profile } =
    typeof filter === 'string' ? { mode: filter, profile: null } : filter;
  return editionItems(items, mode, fumbleVisible).filter(
    (item) => keep(item.id) || allowsEntry(item, profile),
  );
}

function editionItems<T extends CompendiumEntryBase>(
  items: T[],
  mode: ContentMode,
  fumbleVisible: boolean | ((id: string) => boolean),
): T[] {
  const showFumble = (item: T) =>
    typeof fumbleVisible === 'function' ? fumbleVisible(item.id) : fumbleVisible;
  const visible = items.filter(
    (item) => !item.hidden && (!isFumbleHomebrew(item) || showFumble(item)),
  );
  if (mode === 'all') return visible;

  if (mode === '2024') {
    return visible.filter(
      (item) =>
        alwaysShown(item.source) ||
        isFumbleHomebrew(item) ||
        sourceEdition(item.source) === '2024',
    );
  }

  const byId = new Map(items.map((item) => [item.id, item] as const));
  const result: T[] = [];
  for (const item of visible) {
    if (
      alwaysShown(item.source) ||
      isFumbleHomebrew(item) ||
      sourceEdition(item.source) === '2014'
    ) {
      result.push(item);
      continue;
    }
    const alt = (item.otherVersions ?? [])
      .filter((version) => sourceEdition(version.source) === '2014')
      .sort((a, b) => sourceRank(b.source) - sourceRank(a.source))[0];
    if (alt) {
      const found = byId.get(alt.id);
      if (found) result.push(found);
    }
  }
  return result;
}
