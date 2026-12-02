import { useState } from 'react';
import { Minus, Moon, Plus, Sunrise } from 'lucide-react';
import { Panel } from '@/features/character/fields';
import { Button, IconButton } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import type { CastingProfile } from './casting';
import type { Spellbook } from './model';
import { useSpellbookStore } from './store';

function SlotRow({
  label,
  max,
  used,
  spendLabel,
  recoverLabel,
  onSpend,
  onRecover,
}: {
  label: string;
  max: number;
  used: number;
  spendLabel: string;
  recoverLabel: string;
  onSpend: () => void;
  onRecover: () => void;
}) {
  const { t } = useT();
  const remaining = Math.max(0, max - used);
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      <span className="min-w-28 flex-1 text-ink-300">{label}</span>
      <IconButton
        label={spendLabel}
        size="sm"
        disabled={remaining <= 0}
        onClick={onSpend}
      >
        <Minus size={14} aria-hidden="true" />
      </IconButton>
      <span className="min-w-16 text-center tabular-nums text-ink-50">
        {t('spellbook.slots.remaining', { remaining, max })}
      </span>
      <IconButton label={recoverLabel} size="sm" disabled={used <= 0} onClick={onRecover}>
        <Plus size={14} aria-hidden="true" />
      </IconButton>
    </li>
  );
}

export function SpellSlotsPanel({
  book,
  profile,
}: {
  book: Spellbook;
  profile: CastingProfile;
}) {
  const { t } = useT();
  const store = useSpellbookStore.getState;
  const [feedback, setFeedback] = useState('');
  const levels = profile.slots
    .map((max, index) => ({ level: index + 1, max }))
    .filter(({ max }) => max > 0);
  const hasSlots = levels.length > 0 || profile.pact !== null;

  return (
    <Panel
      title={t('spellbook.slots.title')}
      action={
        hasSlots ? (
          <div className="flex flex-wrap justify-end gap-1">
            <Button
              size="sm"
              onClick={() => {
                store().rest(book.id, 'short');
                setFeedback(t('spellbook.slots.shortRested'));
              }}
            >
              <Sunrise size={14} aria-hidden="true" />
              {t('spellbook.slots.shortRest')}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                store().rest(book.id, 'long');
                setFeedback(t('spellbook.slots.longRested'));
              }}
            >
              <Moon size={14} aria-hidden="true" />
              {t('spellbook.slots.longRest')}
            </Button>
          </div>
        ) : undefined
      }
    >
      {hasSlots ? (
        <ul className="flex flex-col gap-1">
          {levels.map(({ level, max }) => (
            <SlotRow
              key={level}
              label={t('spellbook.slots.level', { level })}
              max={max}
              used={book.slotsUsed[level - 1]!}
              spendLabel={t('spellbook.slots.spend', { level })}
              recoverLabel={t('spellbook.slots.recover', { level })}
              onSpend={() => store().spendSlot(book.id, level, max)}
              onRecover={() => store().recoverSlot(book.id, level)}
            />
          ))}
          {profile.pact && (
            <SlotRow
              label={t(
                profile.pact.magic
                  ? 'spellbook.slots.pact'
                  : 'spellbook.slots.shortRestSlots',
                { level: profile.pact.level },
              )}
              max={profile.pact.count}
              used={book.pactUsed}
              spendLabel={t('spellbook.slots.spendPact', { level: profile.pact.level })}
              recoverLabel={t('spellbook.slots.recoverPact', {
                level: profile.pact.level,
              })}
              onSpend={() => store().spendPact(book.id, profile.pact!.count)}
              onRecover={() => store().recoverPact(book.id)}
            />
          )}
        </ul>
      ) : (
        <p className="text-sm text-ink-400">{t('spellbook.slots.none')}</p>
      )}
      <p role="status" className="min-h-5 text-xs text-ink-400">
        {feedback}
      </p>
    </Panel>
  );
}
