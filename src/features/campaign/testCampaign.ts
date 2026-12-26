import type { CompendiumCategoryId } from '@/data/compendium/types';
import {
  FUMBLE_CAMPAIGNS,
  type FumbleCampaignId,
} from '@/features/homebrew/fumbleCampaigns';
import { blankProfile, type CampaignProfile } from './model';
import { useCampaignStore } from './store';

export const TEST_PROFILE_ID = 'test-campaign';

export function testProfile(patch: Partial<CampaignProfile> = {}): CampaignProfile {
  return { ...blankProfile('Test'), id: TEST_PROFILE_ID, updatedAt: 1, ...patch };
}

export function setExtras(
  on: boolean,
  extras: FumbleCampaignId[] | null = null,
  extraCategories: CompendiumCategoryId[] | null = null,
): void {
  useCampaignStore.setState(
    on
      ? {
          profiles: [
            testProfile({
              extras: extras ?? FUMBLE_CAMPAIGNS.map((campaign) => campaign.id),
              extraCategories,
            }),
          ],
          activeId: TEST_PROFILE_ID,
        }
      : { profiles: [], activeId: null },
  );
}
