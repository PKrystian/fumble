import { Button } from '@/features/ui/primitives';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Home } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import {
  allNavItems,
  compendiumNavItem,
  isCurrent,
  navAccentText,
  navSections,
} from '@/app/navigation';
import { stripLocale } from '@/i18n/pathUtils';
import { Link, NavLink } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { LanguageSwitcher } from '@/features/ui/LanguageSwitcher';
import { ThemeSwitcher } from '@/features/ui/ThemeSwitcher';
import { Logo } from '@/features/ui/Logo';
import { GlobalSearch } from '@/features/search/GlobalSearch';
import { useSidebarStore } from '@/features/ui/sidebarStore';
import { useCoarsePointer } from '@/features/ui/viewport';
import { TouchRail } from './TouchRail';

interface SidebarProps {
  onNavigate?: () => void;

  collapsible?: boolean;

  onExpand?: () => void;
}

function currentPath(pathname: string): string {
  return stripLocale(pathname).rest.replace(/\/+$/, '');
}

function isCompendiumHub(pathname: string): boolean {
  const rest = currentPath(pathname);
  if (rest === compendiumNavItem.to) return true;
  return (
    rest.startsWith(`${compendiumNavItem.to}/`) &&
    !allNavItems.some((item) => isCurrent(item, rest))
  );
}

export function Sidebar({ onNavigate, collapsible = true, onExpand }: SidebarProps) {
  const collapsed = useSidebarStore((s) => s.collapsed) || Boolean(onExpand);
  const toggle = useSidebarStore((s) => s.toggle);
  const { t } = useT();
  const showLabels = !collapsed || !collapsible;
  const { pathname } = useLocation();
  const compendiumActive = isCompendiumHub(pathname);
  const rest = currentPath(pathname);
  const openSections = useSidebarStore((s) => s.openSections);
  const toggleSection = useSidebarStore((s) => s.toggleSection);
  const touchRail = useCoarsePointer() && !showLabels;

  return (
    <nav
      aria-label={t('common.primaryNav')}
      onScroll={(event) => {
        if (event.currentTarget.scrollLeft) event.currentTarget.scrollLeft = 0;
      }}
      className={[
        'flex h-full flex-col gap-1 overflow-y-auto overflow-x-hidden py-4',
        showLabels ? '' : 'items-center',
      ].join(' ')}
    >
      <div
        className={[
          'mb-3 flex items-center gap-2 pt-1',
          showLabels ? 'justify-between px-4' : 'justify-center px-2',
        ].join(' ')}
      >
        {showLabels && (
          <Link
            to="/"
            onClick={onNavigate}
            aria-label={`Fumble, ${t('common.returnHome')}`}
            className="flex items-center gap-2 rounded-md font-display text-2xl font-black tracking-tight text-ink-50 transition-colors hover:text-arcane-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-arcane-400"
          >
            <Logo className="h-8 w-8 text-ink-50" />
            Fumble
          </Link>
        )}
        {collapsible && (
          <Button
            type="button"
            onClick={onExpand ?? toggle}
            aria-label={
              collapsed ? t('common.expandSidebar') : t('common.collapseSidebar')
            }
            variant="ghost"
            size="sm"
            iconOnly
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </Button>
        )}
      </div>

      <div className={showLabels ? 'mb-2 px-4' : 'mb-2 px-2'}>
        <GlobalSearch compact={!showLabels} />
      </div>

      <div className={showLabels ? 'mb-2 px-4' : 'mb-2 px-2'}>
        <LanguageSwitcher compact={!showLabels} />
      </div>

      <div className={showLabels ? 'mb-4 px-4' : 'mb-4 px-2'}>
        <ThemeSwitcher compact={!showLabels} />
      </div>

      {touchRail ? (
        <TouchRail
          rest={rest}
          compendiumActive={compendiumActive}
          onOpen={onExpand ?? toggle}
        />
      ) : (
        <>
          <NavLink
            to="/"
            end
            onClick={onNavigate}
            title={showLabels ? undefined : t('nav.home')}
            className="group relative mb-1 flex w-full items-center text-sm"
          >
            {({ isActive }) => (
              <>
                <span
                  className={[
                    'flex flex-1 items-center gap-3 rounded-md py-2 pointer-coarse:min-h-11',
                    showLabels ? 'mx-2 px-3' : 'mx-1 justify-center px-2',
                    isActive
                      ? 'bg-arcane-700 font-semibold text-white'
                      : 'font-medium text-ink-200 group-hover:bg-ink-800/60 group-hover:text-ink-50',
                  ].join(' ')}
                >
                  <Home size={18} aria-hidden="true" className="shrink-0" />
                  {showLabels && <span>{t('nav.home')}</span>}
                </span>
              </>
            )}
          </NavLink>

          <Link
            to={compendiumNavItem.to}
            onClick={onNavigate}
            aria-current={compendiumActive ? 'page' : undefined}
            title={showLabels ? undefined : t(compendiumNavItem.labelKey)}
            className="group relative mb-1 flex w-full items-center text-sm"
          >
            <span
              className={[
                'flex flex-1 items-center gap-3 rounded-md py-2 pointer-coarse:min-h-11',
                showLabels ? 'mx-2 px-3' : 'mx-1 justify-center px-2',
                compendiumActive
                  ? 'bg-arcane-700 font-semibold text-white'
                  : 'font-medium text-ink-200 group-hover:bg-ink-800/60 group-hover:text-ink-50',
              ].join(' ')}
            >
              <compendiumNavItem.icon size={18} aria-hidden="true" className="shrink-0" />
              {showLabels && <span>{t(compendiumNavItem.labelKey)}</span>}
            </span>
          </Link>

          {navSections.map((section, index) => {
            const open = openSections.includes(section.titleKey);
            const hidden = section.items.filter((item) => !item.pinned);
            const shown = open
              ? section.items
              : section.items.filter((item) => item.pinned || isCurrent(item, rest));
            const more = section.items.length - shown.length;
            const sectionName = t(section.titleKey);
            return (
              <div key={section.titleKey} className="flex w-full flex-col gap-0.5">
                <div
                  className={[
                    'border-t border-ink-800',
                    index > 0 ? 'mb-2 mt-3' : 'mb-2 mt-2',
                    showLabels ? 'mx-4' : 'mx-2',
                  ].join(' ')}
                />
                {showLabels && (
                  <p
                    className={`mb-1 px-4 text-xs font-bold uppercase tracking-[0.14em] ${navAccentText[section.accent]}`}
                  >
                    {t(section.titleKey)}
                  </p>
                )}
                {shown.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onNavigate}
                    title={showLabels ? undefined : t(item.labelKey)}
                    className="group relative flex w-full items-center text-sm"
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={[
                            'flex flex-1 items-center gap-3 rounded-md py-1.5 pointer-coarse:min-h-11 transition-colors',
                            showLabels ? 'mx-2 px-3' : 'mx-1 justify-center px-2',
                            isActive
                              ? 'bg-arcane-700 font-semibold text-white'
                              : 'font-medium text-ink-200 group-hover:bg-ink-800/60 group-hover:text-ink-50',
                          ].join(' ')}
                        >
                          <item.icon
                            size={18}
                            aria-hidden="true"
                            className={[
                              'shrink-0',
                              isActive
                                ? 'text-white'
                                : 'text-ink-400 transition-colors group-hover:text-ink-200',
                            ].join(' ')}
                          />
                          {showLabels && <span>{t(item.labelKey)}</span>}
                        </span>
                      </>
                    )}
                  </NavLink>
                ))}
                {hidden.length > 0 && (
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-label={
                      open
                        ? t('nav.lessIn', { section: sectionName })
                        : t('nav.moreIn', { section: sectionName, count: more })
                    }
                    title={
                      showLabels
                        ? undefined
                        : open
                          ? t('nav.lessIn', { section: sectionName })
                          : t('nav.moreIn', { section: sectionName, count: more })
                    }
                    onClick={() => toggleSection(section.titleKey)}
                    className="group relative flex w-full cursor-pointer items-center text-sm focus-visible:outline-none"
                  >
                    <span
                      className={[
                        'flex flex-1 items-center gap-3 rounded-md py-1.5 pointer-coarse:min-h-11 font-medium text-ink-300 transition-colors group-hover:bg-ink-800/60 group-hover:text-ink-50 group-focus-visible:outline-2 group-focus-visible:outline-arcane-400',
                        showLabels ? 'mx-2 px-3' : 'mx-1 justify-center px-2',
                      ].join(' ')}
                    >
                      {open ? (
                        <ChevronUp
                          size={18}
                          aria-hidden="true"
                          className="shrink-0 text-ink-400 transition-colors group-hover:text-ink-200"
                        />
                      ) : (
                        <ChevronDown
                          size={18}
                          aria-hidden="true"
                          className="shrink-0 text-ink-400 transition-colors group-hover:text-ink-200"
                        />
                      )}
                      {showLabels && (
                        <span>
                          {open ? t('nav.less') : t('nav.more', { count: more })}
                        </span>
                      )}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </>
      )}
    </nav>
  );
}
