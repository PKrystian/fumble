import { useEffect } from 'react';
import { Search } from 'lucide-react';
import { useT } from '@/i18n/useT';
import { Button, IconButton } from '@/features/ui/primitives';
import { useSearchStore } from './searchStore';

interface GlobalSearchProps {
  compact?: boolean;
  placeholder?: string;
}

const preloadPalette = () => void import('./SearchPalette').catch(() => undefined);

export function GlobalSearch({ compact = false, placeholder }: GlobalSearchProps) {
  const { t } = useT();
  const setOpen = useSearchStore((s) => s.setOpen);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  if (compact) {
    return (
      <IconButton
        onClick={() => setOpen(true)}
        onPointerEnter={preloadPalette}
        onFocus={preloadPalette}
        label={t('search.title')}
        title={t('search.title')}
      >
        <Search size={16} aria-hidden="true" />
      </IconButton>
    );
  }

  return (
    <Button
      onClick={() => setOpen(true)}
      onPointerEnter={preloadPalette}
      onFocus={preloadPalette}
      aria-keyshortcuts="Control+K Meta+K"
      className="w-full justify-start text-ink-400"
    >
      <Search size={16} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate text-left">
        {placeholder ?? t('search.placeholder')}
      </span>
      <kbd
        aria-hidden="true"
        className="hidden rounded border border-ink-600 px-1.5 py-0.5 text-xs font-medium text-ink-400 md:inline"
      >
        {t('search.shortcut')}
      </kbd>
    </Button>
  );
}
