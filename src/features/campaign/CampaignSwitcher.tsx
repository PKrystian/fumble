import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Map as MapIcon, Settings2 } from 'lucide-react';
import { Button } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { profileName } from './labels';
import { EXAMPLE_PROFILES } from './model';
import { useActiveProfile, useCampaignStore } from './store';

export function CampaignSwitcher() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const profiles = useCampaignStore((state) => state.profiles);
  const active = useActiveProfile();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLElement | null>>([]);
  const options = [
    { id: null, name: t('campaigns.none') },
    ...[...profiles, ...EXAMPLE_PROFILES].map((profile) => ({
      id: profile.id as string | null,
      name: profileName(profile, t),
    })),
  ];
  const current = Math.max(
    0,
    options.findIndex((option) => option.id === (active?.id ?? null)),
  );
  const label = active ? profileName(active, t) : t('campaigns.none');

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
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

  useEffect(() => {
    if (open) optionRefs.current[current]?.focus();
  }, [current, open]);

  const choose = (id: string | null) => {
    setOpen(false);
    buttonRef.current?.focus();
    useCampaignStore.getState().activate(id);
  };

  const move = (event: React.KeyboardEvent, index: number) => {
    const last = options.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      optionRefs.current[(index + step + last + 1) % (last + 1)]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      optionRefs.current[event.key === 'Home' ? 0 : last]?.focus();
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <Button
        ref={buttonRef}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
          }
        }}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={t('campaigns.switcher', { name: label })}
        className="w-full justify-start"
      >
        <span className="flex min-w-0 items-center gap-2">
          <MapIcon size={16} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{label}</span>
        </span>
        <ChevronDown size={14} className="ml-auto shrink-0" aria-hidden="true" />
      </Button>
      {open && (
        <div className="absolute left-0 top-full z-20 mt-1 w-full max-w-[calc(100vw-2rem)] overflow-hidden rounded-md border border-ink-700 bg-ink-900 py-1 shadow-xl">
          <ul
            role="listbox"
            aria-label={t('campaigns.active')}
            className="max-h-72 overflow-y-auto"
          >
            {options.map((option, index) => {
              const selected = index === current;
              return (
                <li key={option.id ?? 'none'} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    tabIndex={selected ? 0 : -1}
                    ref={(element) => {
                      optionRefs.current[index] = element;
                    }}
                    onClick={() => choose(option.id)}
                    onKeyDown={(event) => move(event, index)}
                    className={[
                      'flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm',
                      selected
                        ? 'bg-arcane-700 text-white'
                        : 'text-ink-200 hover:bg-ink-800 hover:text-ink-50',
                    ].join(' ')}
                  >
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {option.name}
                    </span>
                    {selected && (
                      <Check size={14} aria-hidden="true" className="shrink-0" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <Link
            to="/campaigns"
            ref={(element: HTMLAnchorElement | null) => {
              optionRefs.current[options.length] = element;
            }}
            onClick={() => setOpen(false)}
            onKeyDown={(event) => move(event, options.length)}
            className="flex items-center gap-2 border-t border-ink-700 px-3 py-2 text-sm text-arcane-300 hover:bg-ink-800"
          >
            <Settings2 size={14} aria-hidden="true" />
            {t('campaigns.manage')}
          </Link>
        </div>
      )}
    </div>
  );
}
