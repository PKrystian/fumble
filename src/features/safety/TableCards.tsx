import { FastForward, Pause, Rewind, X } from 'lucide-react';
import { useId, useState } from 'react';
import { useDialogFocus } from '@/features/ui/useDialogFocus';
import { Button, IconButton } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';

const CARDS = [
  { id: 'x', icon: X, className: 'border-rose-400 text-rose-200' },
  { id: 'rewind', icon: Rewind, className: 'border-amber-400 text-amber-200' },
  { id: 'pause', icon: Pause, className: 'border-arcane-400 text-arcane-200' },
  { id: 'forward', icon: FastForward, className: 'border-emerald-400 text-emerald-200' },
] as const;

type CardId = (typeof CARDS)[number]['id'];

export function TableCards({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const titleId = useId();
  const ref = useDialogFocus(true, onClose);
  const [shown, setShown] = useState<CardId | null>(null);
  const card = CARDS.find((item) => item.id === shown);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-ink-950 p-4 sm:p-8"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={titleId} className="text-xl font-semibold text-ink-50">
          {t('sessionZero.cards.title')}
        </h2>
        <IconButton label={t('common.close')} variant="ghost" onClick={onClose}>
          <X size={20} aria-hidden="true" />
        </IconButton>
      </div>
      {card ? (
        <div
          role="status"
          className={`m-auto flex w-full max-w-3xl flex-col items-center gap-4 rounded-2xl border-4 p-6 text-center sm:gap-6 sm:p-8 ${card.className}`}
        >
          <card.icon aria-hidden="true" className="h-16 w-16 sm:h-24 sm:w-24" />
          <p className="text-3xl font-bold sm:text-6xl">
            {t(`sessionZero.cards.${card.id}.name`)}
          </p>
          <p className="text-lg text-ink-100 sm:text-2xl">
            {t(`sessionZero.cards.${card.id}.message`)}
          </p>
          <Button size="lg" onClick={() => setShown(null)}>
            {t('sessionZero.cards.back')}
          </Button>
        </div>
      ) : (
        <div className="mx-auto mt-4 grid w-full max-w-4xl flex-1 grid-cols-2 grid-rows-2 gap-3 sm:my-auto sm:flex-none sm:gap-4">
          {CARDS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setShown(item.id)}
              className={`flex min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border-4 bg-ink-900 p-3 text-center hover:bg-ink-800 sm:min-h-40 sm:gap-3 sm:p-6 ${item.className}`}
            >
              <item.icon aria-hidden="true" className="h-10 w-10 sm:h-14 sm:w-14" />
              <span className="text-xl font-bold sm:text-2xl">
                {t(`sessionZero.cards.${item.id}.name`)}
              </span>
              <span className="text-xs text-ink-200 sm:text-sm">
                {t(`sessionZero.cards.${item.id}.hint`)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
