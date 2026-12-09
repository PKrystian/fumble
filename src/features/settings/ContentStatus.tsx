import { profileName } from '@/features/campaign/labels';
import { useActiveProfile } from '@/features/campaign/store';
import { contentModeLabel, useContentModeStore } from '@/features/ui/contentModeStore';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';

export function ContentStatus() {
  const { t } = useT();
  const mode = useContentModeStore((state) => state.mode);
  const profile = useActiveProfile();
  return (
    <p className="mt-1 text-xs text-ink-400">
      {t('settings.status', {
        edition: t(contentModeLabel(mode)),
        campaign: profile ? profileName(profile, t) : t('campaigns.none'),
      })}{' '}
      <Link to="/settings" className="text-arcane-300 underline underline-offset-4">
        {t('settings.change')}
      </Link>
    </p>
  );
}
