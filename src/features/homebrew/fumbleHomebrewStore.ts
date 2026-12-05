import { useCallback } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { fumbleStorage } from '@/features/storage/safeStorage';
import type { CompendiumCategoryId } from '@/data/compendium/types';
import {
  fumbleHomebrewDefinitions,
  type FumbleCampaignId,
  type FumbleHomebrewItem,
} from './fumbleHomebrew';

export interface FumbleCompendiumFilters {
  campaigns: FumbleCampaignId[] | null;
  categories: CompendiumCategoryId[] | null;
}

interface FumbleHomebrewState {
  showInCompendium: boolean;
  compendiumCampaigns: FumbleCampaignId[] | null;
  compendiumCategories: CompendiumCategoryId[] | null;
  setShowInCompendium: (show: boolean) => void;
  setCompendiumFilters: (filters: FumbleCompendiumFilters) => void;
}

export function fumbleItemMatchesVisibility(
  item: Pick<FumbleHomebrewItem, 'campaigns' | 'category'>,
  filters: FumbleCompendiumFilters,
): boolean {
  const matchesCampaign =
    filters.campaigns === null ||
    filters.campaigns.some((campaign) => item.campaigns.includes(campaign));
  const matchesCategory =
    filters.categories === null || filters.categories.includes(item.category);
  return matchesCampaign && matchesCategory;
}

export const useFumbleHomebrewStore = create<FumbleHomebrewState>()(
  persist(
    (set) => ({
      showInCompendium: false,
      compendiumCampaigns: null,
      compendiumCategories: null,
      setShowInCompendium: (show) => set({ showInCompendium: show }),
      setCompendiumFilters: (filters) =>
        set({
          compendiumCampaigns: filters.campaigns,
          compendiumCategories: filters.categories,
        }),
    }),
    {
      name: 'fumble-homebrew-visibility',
      version: 2,
      storage: fumbleStorage,
      migrate: (persisted) => {
        const state = (persisted ?? {}) as Partial<FumbleHomebrewState>;
        return {
          ...state,
          compendiumCampaigns: state.compendiumCampaigns ?? null,
          compendiumCategories: state.compendiumCategories ?? null,
        } as FumbleHomebrewState;
      },
    },
  ),
);

const definitions = new Map(fumbleHomebrewDefinitions.map((item) => [item.id, item]));

type VisibilitySettings = Pick<
  FumbleHomebrewState,
  'showInCompendium' | 'compendiumCampaigns' | 'compendiumCategories'
>;

export function isFumbleIdVisible(id: string, settings: VisibilitySettings): boolean {
  const item = definitions.get(id);
  if (!item || item._fumble !== true || item.alwaysVisible === true) return true;
  return (
    settings.showInCompendium &&
    fumbleItemMatchesVisibility(item, {
      campaigns: settings.compendiumCampaigns,
      categories: settings.compendiumCategories,
    })
  );
}

export function useFumbleVisible(): (id: string | undefined) => boolean {
  const showInCompendium = useFumbleHomebrewStore((s) => s.showInCompendium);
  const compendiumCampaigns = useFumbleHomebrewStore((s) => s.compendiumCampaigns);
  const compendiumCategories = useFumbleHomebrewStore((s) => s.compendiumCategories);
  return useCallback(
    (id: string | undefined) =>
      !id ||
      isFumbleIdVisible(id, {
        showInCompendium,
        compendiumCampaigns,
        compendiumCategories,
      }),
    [showInCompendium, compendiumCampaigns, compendiumCategories],
  );
}
