import { Home, type LucideIcon } from 'lucide-react';
import { compendiumNavItem, isCurrent, navSections } from '@/app/navigation';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';

interface TouchRailProps {
  rest: string;
  compendiumActive: boolean;
  onOpen: () => void;
}

const ROW = 'mb-1 w-full px-1 text-center text-xs font-medium';

function RailLabel({
  icon: Icon,
  label,
  active,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
}) {
  return (
    <span
      className={[
        'flex min-h-11 flex-col items-center justify-center gap-1 rounded-md py-1.5 [overflow-wrap:anywhere]',
        active ? 'bg-arcane-700 font-semibold text-white' : 'text-ink-200',
      ].join(' ')}
    >
      <Icon size={20} aria-hidden="true" className="shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function TouchRail({ rest, compendiumActive, onOpen }: TouchRailProps) {
  const { t } = useT();
  const home = rest === '';
  return (
    <>
      <Link to="/" aria-current={home ? 'page' : undefined} className={ROW}>
        <RailLabel icon={Home} label={t('nav.home')} active={home} />
      </Link>
      <Link
        to={compendiumNavItem.to}
        aria-current={compendiumActive ? 'page' : undefined}
        className={ROW}
      >
        <RailLabel
          icon={compendiumNavItem.icon}
          label={t(compendiumNavItem.labelKey)}
          active={compendiumActive}
        />
      </Link>
      {navSections.map((section) => (
        <button
          key={section.titleKey}
          type="button"
          onClick={onOpen}
          className={`${ROW} cursor-pointer`}
        >
          <RailLabel
            icon={section.icon}
            label={t(section.titleKey)}
            active={section.items.some((item) => isCurrent(item, rest))}
          />
        </button>
      ))}
    </>
  );
}
