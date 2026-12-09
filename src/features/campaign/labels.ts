import { exampleLabelKey, extraCount, type CampaignProfile } from './model';

type Translate = (key: string, values?: Record<string, string | number>) => string;

export function profileName(profile: CampaignProfile, t: Translate): string {
  const key = exampleLabelKey(profile.id);
  if (key) return t(key);
  return profile.name.trim() || t('campaigns.untitled');
}

export function profileSummary(profile: CampaignProfile, t: Translate): string[] {
  const extras = extraCount(profile);
  return [
    profile.edition === 'all' ? '' : t(`campaigns.summary.edition${profile.edition}`),
    profile.sources === null
      ? t('campaigns.summary.allSources')
      : t('campaigns.summary.sources', { count: profile.sources.length }),
    extras > 0 ? t('campaigns.summary.extras', { count: extras }) : '',
    profile.blocked.length > 0
      ? t('campaigns.summary.blocked', { count: profile.blocked.length })
      : '',
    profile.multiclass ? '' : t('campaigns.summary.noMulticlass'),
  ].filter(Boolean);
}
