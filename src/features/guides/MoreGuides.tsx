import { panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { GUIDE_LIST } from './articles';

export function MoreGuides({ current }: { current: string }) {
  const { t } = useT();
  return (
    <nav aria-labelledby="more-guides" className={panelClass('p-4')}>
      <h2 id="more-guides" className="section-title text-ink-100">
        {t('guides.index.more')}
      </h2>
      <ul className="mt-3 space-y-2">
        {GUIDE_LIST.filter((guide) => guide.to !== current).map((guide) => (
          <li key={guide.to}>
            <Link to={guide.to} className="text-arcane-300 underline underline-offset-4">
              {t(`${guide.key}.title`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
