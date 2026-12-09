import { Settings2 } from 'lucide-react';
import { CampaignSwitcher } from '@/features/campaign/CampaignSwitcher';
import { DiceSettings } from '@/features/dice/DiceSettings';
import { InstallPanel } from '@/features/install/InstallPanel';
import { Choice } from '@/features/ui/Choice';
import {
  contentModeLabel,
  useContentModeStore,
  type ContentMode,
} from '@/features/ui/contentModeStore';
import { ReadingSettings } from '@/features/ui/ReadingSettings';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';

const MODES: ContentMode[] = ['all', '2024', '2014'];

export function SettingsPage() {
  const { t } = useT();
  useSeo(t('settings.title'), t('settings.description'));
  const mode = useContentModeStore((state) => state.mode);
  return (
    <div className="page-shell page-shell-reading space-y-6">
      <header>
        <h1 className="page-title">{t('settings.title')}</h1>
        <p className="page-description">{t('settings.description')}</p>
      </header>

      <section className={panelClass('space-y-3 p-5')} aria-labelledby="settings-content">
        <h2 id="settings-content" className="section-title">
          {t('settings.content.title')}
        </h2>
        <p className="text-sm text-ink-300">{t('settings.content.description')}</p>
        <Choice
          legend={t('content.aria')}
          values={MODES}
          value={mode}
          label={(item) => t(contentModeLabel(item))}
          onChange={(item) => useContentModeStore.getState().setMode(item)}
        />
      </section>

      <section
        className={panelClass('space-y-3 p-5')}
        aria-labelledby="settings-campaign"
      >
        <h2 id="settings-campaign" className="section-title">
          {t('settings.campaign.title')}
        </h2>
        <p className="text-sm text-ink-300">{t('settings.campaign.description')}</p>
        <div className="max-w-sm">
          <CampaignSwitcher />
        </div>
        <Link to="/campaigns" className={buttonClass({ size: 'sm' })}>
          <Settings2 size={16} aria-hidden="true" />
          {t('campaigns.manage')}
        </Link>
      </section>

      <section className={panelClass('space-y-3 p-5')} aria-labelledby="settings-reading">
        <h2 id="settings-reading" className="section-title">
          {t('reading.title')}
        </h2>
        <ReadingSettings />
      </section>

      <DiceSettings />

      <InstallPanel />
    </div>
  );
}
