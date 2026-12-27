import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Monitor, Moon, Sun } from 'lucide-react';
import { useT } from '@/i18n/useT';
import { THEMES, useThemeStore, type Theme } from './themeStore';
import { Button } from './primitives';
import { useSidePopover } from './sidePopover';

const ICONS = { system: Monitor, dark: Moon, light: Sun };

interface ThemeSwitcherProps {
  compact?: boolean;
}

export function ThemeSwitcher({ compact = false }: ThemeSwitcherProps) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const theme = useThemeStore((state) => state.theme);
  const containerRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const sideStyle = useSidePopover(compact && open, buttonRef);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    window.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const currentIndex = THEMES.indexOf(theme);
  const Icon = ICONS[theme];

  useEffect(() => {
    if (open) optionRefs.current[currentIndex]?.focus();
  }, [currentIndex, open]);

  const switchTo = (value: Theme) => {
    setOpen(false);
    buttonRef.current?.focus();
    useThemeStore.getState().setTheme(value);
  };

  const handleOptionKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      switchTo(THEMES[index]!);
      return;
    }
    if (
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowUp' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    )
      return;
    event.preventDefault();
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? THEMES.length - 1
          : (index + (event.key === 'ArrowDown' ? 1 : -1) + THEMES.length) %
            THEMES.length;
    optionRefs.current[next]?.focus();
  };

  return (
    <div ref={containerRef} className="relative">
      <Button
        ref={buttonRef}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setOpen(true);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t('theme.change')}: ${t(`theme.${theme}`)}`}
        iconOnly={compact}
        className={compact ? '' : 'w-full justify-start'}
      >
        <span className="flex items-center gap-2">
          <Icon size={16} aria-hidden="true" />
          {!compact && <span>{t(`theme.${theme}`)}</span>}
        </span>
        {!compact && <ChevronDown size={16} className="ml-auto" aria-hidden="true" />}
      </Button>
      {open && (
        <ul
          role="listbox"
          aria-label={t('theme.label')}
          style={sideStyle}
          className={[
            compact ? 'fixed z-50' : 'absolute left-0 top-full z-20 mt-1',
            'w-40 overflow-hidden rounded-md border border-ink-700 bg-ink-900 py-1 shadow-xl',
          ].join(' ')}
        >
          {THEMES.map((item, i) => (
            <li key={item} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={item === theme}
                tabIndex={item === theme ? 0 : -1}
                ref={(element) => {
                  optionRefs.current[i] = element;
                }}
                onClick={() => switchTo(item)}
                onKeyDown={(event) => handleOptionKeyDown(event, i)}
                className={[
                  'flex w-full items-center justify-between px-3 py-1.5 text-left text-sm',
                  item === theme
                    ? 'bg-arcane-700 text-white'
                    : 'text-ink-200 hover:bg-ink-800 hover:text-ink-50',
                ].join(' ')}
              >
                {t(`theme.${item}`)}
                {item === theme && (
                  <Check size={14} className="text-white" aria-hidden="true" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
