import { useId, useState, type FormEvent } from 'react';
import { Minus, Moon, Plus, SlidersHorizontal, Sunrise } from 'lucide-react';
import { NumberField, Panel } from '@/features/character/fields';
import { getSpellSlot, setSpellSlot } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, IconButton } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { adjustedSlots } from './casting';
import type { BookContext } from './catalog';
import { SLOT_BONUS_RANGE, SPELL_LEVELS, type Spellbook } from './model';
import { useSpellbookStore } from './store';

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function SlotAdjustDialog({
  book,
  base,
  pact,
  onClose,
}: {
  book: Spellbook;
  base: number[];
  pact: BookContext['pact'];
  onClose: () => void;
}) {
  const { t } = useT();
  const formId = useId();
  const [bonus, setBonus] = useState(book.slotBonus);
  const [pactBonus, setPactBonus] = useState(book.pactBonus);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    useSpellbookStore.getState().setSlotBonus(book.id, bonus, pact ? pactBonus : 0);
    onClose();
  };

  return (
    <FormDialog
      title={t('spellbook.slots.adjustTitle')}
      onClose={onClose}
      actions={
        <>
          <Button
            onClick={() => {
              setBonus(bonus.map(() => 0));
              setPactBonus(0);
            }}
          >
            {t('spellbook.slots.reset')}
          </Button>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary">
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <p className="text-sm text-ink-300">{t('spellbook.slots.adjustHint')}</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {Array.from({ length: SPELL_LEVELS }, (_, index) => (
            <NumberField
              key={index}
              label={t('spellbook.slots.level', { level: index + 1 })}
              value={bonus[index]!}
              min={SLOT_BONUS_RANGE.min}
              max={SLOT_BONUS_RANGE.max}
              hint={t('spellbook.slots.adjustTotal', {
                base: base[index]!,
                total: Math.max(0, base[index]! + bonus[index]!),
              })}
              onChange={(value) =>
                setBonus(
                  bonus.map((item, position) => (position === index ? value : item)),
                )
              }
            />
          ))}
          {pact && (
            <NumberField
              label={t(
                pact.magic ? 'spellbook.slots.pact' : 'spellbook.slots.shortRestSlots',
                { level: pact.level },
              )}
              value={pactBonus}
              min={SLOT_BONUS_RANGE.min}
              max={SLOT_BONUS_RANGE.max}
              hint={t('spellbook.slots.adjustTotal', {
                base: pact.count,
                total: Math.max(0, pact.count + pactBonus),
              })}
              onChange={setPactBonus}
            />
          )}
        </div>
      </form>
    </FormDialog>
  );
}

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
        <Minus size={16} aria-hidden="true" />
      </IconButton>
      <span className="min-w-16 text-center tabular-nums text-ink-50">
        {t('spellbook.slots.remaining', { remaining, max })}
      </span>
      <IconButton label={recoverLabel} size="sm" disabled={used <= 0} onClick={onRecover}>
        <Plus size={16} aria-hidden="true" />
      </IconButton>
    </li>
  );
}

export function SpellSlotsPanel({
  book,
  context,
}: {
  book: Spellbook;
  context: BookContext;
}) {
  const { t } = useT();
  const store = useSpellbookStore.getState;
  const linked = useCharacterStore((state) =>
    Object.values(state.characters).find(
      (character) => character.spellbookId === book.id,
    ),
  );
  const [feedback, setFeedback] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const levels = adjustedSlots(context.slots, book.slotBonus)
    .map((max, index) => ({ level: index + 1, max, bonus: book.slotBonus[index]! }))
    .filter(({ max }) => max > 0);
  const pact = context.pact && {
    ...context.pact,
    count: Math.max(0, context.pact.count + book.pactBonus),
  };
  const hasSlots = levels.length > 0 || Boolean(pact?.count);
  const usedSlots = (level: number) =>
    linked ? getSpellSlot(linked, level).usedLongRest : book.slotsUsed[level - 1]!;
  const usedPact =
    linked && pact ? getSpellSlot(linked, pact.level).usedShortRest : book.pactUsed;
  const changeLinked = (
    level: number,
    kind: 'usedLongRest' | 'usedShortRest',
    delta: number,
    max: number,
  ) => {
    const slot = getSpellSlot(linked!, level);
    const limit = kind === 'usedLongRest' ? 'longRestMax' : 'shortRestMax';
    useCharacterStore.getState().updateCharacter(linked!.id, {
      spellSlots: setSpellSlot(linked!.spellSlots, level, {
        [limit]: Math.max(slot[limit], max),
        [kind]: Math.max(0, slot[kind] + delta),
      }),
    });
  };
  const rest = (kind: 'short' | 'long') => {
    if (!linked) {
      store().rest(book.id, kind);
      return;
    }
    useCharacterStore.getState().updateCharacter(linked.id, {
      spellSlots: linked.spellSlots.map((slot) => ({
        ...slot,
        usedShortRest: 0,
        usedLongRest: kind === 'long' ? 0 : slot.usedLongRest,
      })),
    });
  };
  const label = (text: string, bonus: number) =>
    bonus ? t('spellbook.slots.adjusted', { label: text, bonus: signed(bonus) }) : text;

  return (
    <Panel
      title={t('spellbook.slots.title')}
      action={
        <div className="flex flex-wrap justify-end gap-1">
          <Button size="sm" onClick={() => setAdjusting(true)}>
            <SlidersHorizontal size={16} aria-hidden="true" />
            {t('spellbook.slots.adjust')}
          </Button>
          {hasSlots && (
            <>
              <Button
                size="sm"
                onClick={() => {
                  rest('short');
                  setFeedback(t('spellbook.slots.shortRested'));
                }}
              >
                <Sunrise size={16} aria-hidden="true" />
                {t('spellbook.slots.shortRest')}
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  rest('long');
                  setFeedback(t('spellbook.slots.longRested'));
                }}
              >
                <Moon size={16} aria-hidden="true" />
                {t('spellbook.slots.longRest')}
              </Button>
            </>
          )}
        </div>
      }
    >
      {hasSlots ? (
        <ul className="flex flex-col gap-1">
          {levels.map(({ level, max, bonus }) => (
            <SlotRow
              key={level}
              label={label(t('spellbook.slots.level', { level }), bonus)}
              max={max}
              used={usedSlots(level)}
              spendLabel={t('spellbook.slots.spend', { level })}
              recoverLabel={t('spellbook.slots.recover', { level })}
              onSpend={() =>
                linked
                  ? changeLinked(level, 'usedLongRest', 1, max)
                  : store().spendSlot(book.id, level, max)
              }
              onRecover={() =>
                linked
                  ? changeLinked(level, 'usedLongRest', -1, max)
                  : store().recoverSlot(book.id, level)
              }
            />
          ))}
          {pact && pact.count > 0 && (
            <SlotRow
              label={label(
                t(
                  pact.magic ? 'spellbook.slots.pact' : 'spellbook.slots.shortRestSlots',
                  {
                    level: pact.level,
                  },
                ),
                book.pactBonus,
              )}
              max={pact.count}
              used={usedPact}
              spendLabel={t('spellbook.slots.spendPact', { level: pact.level })}
              recoverLabel={t('spellbook.slots.recoverPact', { level: pact.level })}
              onSpend={() =>
                linked
                  ? changeLinked(pact.level, 'usedShortRest', 1, pact.count)
                  : store().spendPact(book.id, pact.count)
              }
              onRecover={() =>
                linked
                  ? changeLinked(pact.level, 'usedShortRest', -1, pact.count)
                  : store().recoverPact(book.id)
              }
            />
          )}
        </ul>
      ) : (
        <p className="text-sm text-ink-400">{t('spellbook.slots.none')}</p>
      )}
      {linked && (
        <p className="text-xs text-ink-400">
          {t('spellbook.slots.linked', {
            name: linked.name.trim() || t('character.unnamed'),
          })}
        </p>
      )}
      {context.sharedSlots && (
        <p className="text-xs text-ink-400">{t('spellbook.slots.shared')}</p>
      )}
      <p role="status" className="empty:hidden text-xs text-ink-400">
        {feedback}
      </p>
      {adjusting && (
        <SlotAdjustDialog
          book={book}
          base={context.slots}
          pact={context.pact}
          onClose={() => setAdjusting(false)}
        />
      )}
    </Panel>
  );
}
