import { Ban, CircleCheck } from 'lucide-react';
import type { CompendiumCategoryId, CompendiumEntryBase } from '@/data/compendium/types';
import { isFumbleHomebrew } from '@/features/homebrew/fumbleIndex';
import { isHomebrew } from '@/features/homebrew/store';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { profileName } from './labels';
import { canBlock, useActiveProfile, useCampaignStore } from './store';

export function CampaignBlockButton({
  entry,
  category,
}: {
  entry: CompendiumEntryBase;
  category: CompendiumCategoryId;
}) {
  const { t } = useT();
  const profile = useActiveProfile();
  const toggle = useCampaignStore((state) => state.toggleBlocked);
  if (!canBlock(profile) || isHomebrew(entry) || isFumbleHomebrew(entry)) return null;
  const blocked = profile.blocked.some((item) => item.id === entry.id);
  const label = t(blocked ? 'campaigns.unblock' : 'campaigns.block', {
    name: profileName(profile, t),
  });
  return (
    <Button
      size="sm"
      aria-label={label}
      title={label}
      aria-pressed={blocked}
      onClick={() => toggle({ id: entry.id, name: entry.name, category })}
    >
      {blocked ? (
        <CircleCheck size={16} aria-hidden="true" />
      ) : (
        <Ban size={16} aria-hidden="true" />
      )}
      <span className="hidden sm:inline">
        {t(blocked ? 'campaigns.unblockShort' : 'campaigns.blockShort')}
      </span>
    </Button>
  );
}
