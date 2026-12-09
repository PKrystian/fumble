import { panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { GUIDE_LIST } from './articles';

export function GuidesPage() {
  const { t } = useT();
  useSeo(t('guides.index.title'), t('guides.index.description'));
  return (
    <div className="page-shell page-shell-reading">
      <header>
        <h1 className="page-title">{t('guides.index.title')}</h1>
        <p className="page-description">{t('guides.index.intro')}</p>
      </header>
      <ul className="mt-6 grid gap-4">
        {GUIDE_LIST.map((guide) => (
          <li key={guide.to}>
            <Link
              to={guide.to}
              className={panelClass(
                'block p-4 transition-colors duration-150 hover:border-arcane-500 hover:bg-ink-800',
              )}
            >
              <h2 className="section-title text-ink-50">{t(`${guide.key}.title`)}</h2>
              <p className="mt-1 text-sm leading-6 text-ink-300">
                {t(`${guide.key}.description`)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
