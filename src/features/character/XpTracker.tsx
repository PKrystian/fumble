import { useState } from 'react';
import { createPortal } from 'react-dom';
import { TrendingUp } from 'lucide-react';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, TextInput } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { XP_MAX, clampXp, xpForLevel, xpProgress, type Character } from './model';

export function XpDialog({
  character,
  update,
  onClose,
}: {
  character: Character;
  update: (patch: Partial<Character>) => void;
  onClose: () => void;
}) {
  const { t, locale } = useT();
  const [amount, setAmount] = useState('');
  const progress = xpProgress(character);
  const value = Number(amount);
  const valid = amount.trim() !== '' && Number.isInteger(value) && value >= 0;
  const format = (xp: number) => xp.toLocaleString(locale);

  const apply = (next: number) => {
    update({ xp: clampXp(next) });
    setAmount('');
  };

  return (
    <FormDialog
      title={t('character.xp.title')}
      onClose={onClose}
      actions={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      <div className="space-y-4">
        <p className="text-sm text-ink-200" role="status">
          {progress.next === null
            ? t('character.xp.totalMax', { xp: format(character.xp) })
            : t('character.xp.total', {
                xp: format(character.xp),
                next: format(progress.next),
                level: character.level + 1,
              })}
        </p>
        <label className="block">
          <span className="field-label">{t('character.xp.amount')}</span>
          <TextInput
            data-dialog-focus
            type="number"
            inputMode="numeric"
            min={0}
            max={XP_MAX}
            step={1}
            className="w-full"
            value={amount}
            onChange={(event) => setAmount(event.target.value.slice(0, 9))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && valid) apply(character.xp + value);
            }}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            disabled={!valid}
            onClick={() => apply(character.xp + value)}
          >
            {t('character.xp.add')}
          </Button>
          <Button disabled={!valid} onClick={() => apply(character.xp - value)}>
            {t('character.xp.subtract')}
          </Button>
          <Button disabled={!valid} onClick={() => apply(value)}>
            {t('character.xp.set')}
          </Button>
        </div>
        <p className="text-xs text-ink-400">
          {t('character.xp.levelStart', {
            level: character.level,
            xp: format(xpForLevel(character.level)),
          })}
        </p>
      </div>
    </FormDialog>
  );
}

export function XpTracker({
  character,
  update,
}: {
  character: Character;
  update: (patch: Partial<Character>) => void;
}) {
  const { t, locale } = useT();
  const [open, setOpen] = useState(false);
  const progress = xpProgress(character);
  const format = (xp: number) => xp.toLocaleString(locale);
  const label =
    progress.next === null
      ? format(character.xp)
      : t('character.xp.short', {
          xp: format(character.xp),
          next: format(progress.next),
        });

  return (
    <div className="flex items-center gap-1.5">
      <dt className="field-label">{t('character.xp.label')}</dt>
      <dd className="flex items-center gap-2">
        <button
          type="button"
          className="rounded-md px-1 font-semibold tabular-nums text-ink-50 hover:bg-ink-800"
          aria-label={t('character.xp.edit', { value: label })}
          onClick={() => setOpen(true)}
        >
          {label}
        </button>
        {progress.next !== null && (
          <progress
            className="h-1.5 w-16 accent-arcane-500"
            value={Math.max(0, Math.min(progress.next, character.xp) - progress.floor)}
            max={progress.next - progress.floor}
            aria-label={t('character.xp.progress', { level: character.level + 1 })}
          />
        )}
        {open &&
          createPortal(
            <XpDialog
              character={character}
              update={update}
              onClose={() => setOpen(false)}
            />,
            document.body,
          )}
      </dd>
    </div>
  );
}

export function LevelUpReady({
  character,
  onLevelUp,
}: {
  character: Character;
  onLevelUp: () => void;
}) {
  const { t } = useT();
  const progress = xpProgress(character);
  if (!progress.ready) return null;
  return (
    <Button size="sm" variant="primary" onClick={onLevelUp}>
      <TrendingUp size={14} aria-hidden="true" />
      {t('character.xp.ready', { level: Math.min(20, progress.reachedLevel) })}
    </Button>
  );
}
