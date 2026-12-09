import { CheckCircle2, MonitorDown } from 'lucide-react';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { installApp, useInstallMode } from './installStore';

function IosSteps() {
  const { t } = useT();
  return (
    <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-ink-200">
      <li>{t('install.ios.share')}</li>
      <li>{t('install.ios.add')}</li>
      <li>{t('install.ios.confirm')}</li>
    </ol>
  );
}

export function InstallPanel() {
  const { t } = useT();
  const mode = useInstallMode();
  return (
    <section className={panelClass('space-y-3 p-5')} aria-labelledby="install-title">
      <h2 id="install-title" className="section-title">
        {t('install.title')}
      </h2>
      <p className="text-sm text-ink-300">{t('install.description')}</p>
      {mode === 'installed' && (
        <p className="flex items-center gap-2 text-sm text-ink-100">
          <CheckCircle2 size={16} className="text-arcane-300" aria-hidden="true" />
          {t('install.installed')}
        </p>
      )}
      {mode === 'prompt' && (
        <Button variant="primary" onClick={() => void installApp()}>
          <MonitorDown size={16} aria-hidden="true" />
          {t('install.button')}
        </Button>
      )}
      {mode === 'ios' && (
        <>
          <p className="text-sm text-ink-300">{t('install.ios.intro')}</p>
          <IosSteps />
        </>
      )}
      {mode === 'none' && <p className="text-sm text-ink-300">{t('install.manual')}</p>}
    </section>
  );
}
