import { Minus, Plus } from 'lucide-react';
import { IconButton } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';

const MAX_PIPS = 10;

export function UsesTracker({
  name,
  max,
  used,
  caption,
  onUsed,
}: {
  name: string;
  max: number;
  used: number;
  caption?: string;
  onUsed: (used: number) => void;
}) {
  const { t } = useT();
  const spent = Math.min(used, max);
  const remaining = max - spent;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {max <= MAX_PIPS ? (
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: max }, (_, index) => (
            <input
              key={index}
              type="checkbox"
              className="size-5 accent-arcane-500"
              checked={spent > index}
              onChange={(event) => onUsed(event.target.checked ? index + 1 : index)}
              aria-label={t('character.sheet.resources.pip', {
                name,
                index: index + 1,
                max,
              })}
            />
          ))}
        </div>
      ) : (
        <>
          <IconButton
            size="sm"
            label={t('character.sheet.resources.spend', { name })}
            disabled={remaining === 0}
            onClick={() => onUsed(spent + 1)}
          >
            <Minus size={14} aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            label={t('character.sheet.resources.regain', { name })}
            disabled={spent === 0}
            onClick={() => onUsed(spent - 1)}
          >
            <Plus size={14} aria-hidden="true" />
          </IconButton>
        </>
      )}
      <span className="text-sm tabular-nums text-ink-300">
        {t('character.sheet.resources.remaining', { remaining, max })}
      </span>
      {caption && <span className="text-xs text-ink-400">{caption}</span>}
    </div>
  );
}
