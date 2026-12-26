import { useHomebrewStore } from './store';
import { useCallback } from 'react';
import { extraIncluded, type CampaignProfile } from '@/features/campaign/model';
import { useActiveProfile } from '@/features/campaign/store';
import { fumbleExtras } from './fumbleExtras';

const definitions = new Map(fumbleExtras.map((item) => [item.id, item]));

export function isFumbleIdVisible(id: string, profile: CampaignProfile | null): boolean {
  const item = definitions.get(id);
  return !item || extraIncluded(item, profile);
}

export function useFirearmsVisible(): boolean {
  const profile = useActiveProfile();
  const own = useHomebrewStore((state) =>
    state.entries.some((entry) => 'category' in entry && entry.category === 'firearms'),
  );
  return (
    own ||
    fumbleExtras.some(
      (item) => item.category === 'firearms' && extraIncluded(item, profile),
    )
  );
}

export function useFumbleVisible(): (id: string | undefined) => boolean {
  const profile = useActiveProfile();
  return useCallback(
    (id: string | undefined) => !id || isFumbleIdVisible(id, profile),
    [profile],
  );
}
