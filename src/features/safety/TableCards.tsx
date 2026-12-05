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
      className="fixed inset-0 z-50 flex flex-col bg-ink-950 p-4 sm:p-8"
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
          className={`m-auto flex w-full max-w-3xl flex-col items-center gap-6 rounded-2xl border-4 p-8 text-center ${card.className}`}
        >
          <card.icon size={96} aria-hidden="true" />
          <p className="text-4xl font-bold sm:text-6xl">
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
        <div className="m-auto grid w-full max-w-4xl gap-4 sm:grid-cols-2">
          {CARDS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setShown(item.id)}
              className={`flex min-h-40 flex-col items-center justify-center gap-3 rounded-2xl border-4 bg-ink-900 p-6 text-center hover:bg-ink-800 ${item.className}`}
            >
              <item.icon size={56} aria-hidden="true" />
              <span className="text-2xl font-bold">
                {t(`sessionZero.cards.${item.id}.name`)}
              </span>
              <span className="text-sm text-ink-200">
                {t(`sessionZero.cards.${item.id}.hint`)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
