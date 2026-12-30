import { useT } from '@/i18n/useT';
import { profileName } from './labels';
import { useActiveProfile } from './store';

export function useMulticlassNote(): string | null {
  const { t } = useT();
  const profile = useActiveProfile();
  return profile?.multiclass === false
    ? t('campaigns.noMulticlass', { name: profileName(profile, t) })
    : null;
}
