import { useCallback } from 'react';
import { extraIncluded, type CampaignProfile } from '@/features/campaign/model';
import { useActiveProfile } from '@/features/campaign/store';
import { fumbleHomebrewDefinitions } from './fumbleHomebrew';

const definitions = new Map(fumbleHomebrewDefinitions.map((item) => [item.id, item]));

export function isFumbleIdVisible(id: string, profile: CampaignProfile | null): boolean {
  const item = definitions.get(id);
  if (!item || item._fumble !== true) return true;
  return extraIncluded(item, profile);
}

export function useFumbleVisible(): (id: string | undefined) => boolean {
  const profile = useActiveProfile();
  return useCallback(
    (id: string | undefined) => !id || isFumbleIdVisible(id, profile),
    [profile],
  );
}
