import { useId, useState } from 'react';
import { Dices } from 'lucide-react';
import { Button, IconButton, Select, TextInput } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useDialogDraft } from '@/features/ui/discardGuard';
import { useT } from '@/i18n/useT';
import { parseCombatStat, statText } from './combatStats';
import { InitiativeDialog } from './InitiativeDialog';
import {
  combatantMode,
  rollInitiative,
  rollText,
  type InitiativeRoll,
} from './initiativeRoll';
import {
  INITIATIVE_BONUS_LIMIT,
  INITIATIVE_MODES,
  isInitiativeBonus,
  type Combatant,
  type InitiativeMode,
} from './model';
import { useInitiativeStore } from './store';

function RollRow({
  row,
  name,
  roll,
  blocked,
  onRoll,
}: {
  row: Combatant;
  name: string;
  roll: InitiativeRoll | undefined;
  blocked: boolean;
  onRoll: () => void;
}) {
  const { t } = useT();
  const id = useId();
  const updateCombatant = useInitiativeStore((state) => state.updateCombatant);
  const [draft, setDraft] = useState<string | null>(null);
  useDialogDraft(draft);
  const parsed = draft === null ? undefined : parseCombatStat(draft, true);
  const invalid = draft !== null && parsed !== null && !isInitiativeBonus(parsed);
  const commit = (value: string) => {
    const bonus = parseCombatStat(value, true);
    if (bonus === null || isInitiativeBonus(bonus)) {
      if (updateCombatant(row.id, { initiativeBonus: bonus })) setDraft(null);
    }
  };

  return (
    <li className={panelClass('min-w-0 space-y-2 p-3')}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="min-w-0 font-semibold text-ink-50 [overflow-wrap:anywhere]">
          {name}
        </h3>
        <span className="text-sm text-ink-300 tabular-nums">
          {t('initiative.init')} {row.initiative ?? t('initiative.unknown')}
        </span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] items-start gap-2">
        <div className="min-w-0 space-y-1">
          <TextInput
            size="sm"
            value={draft ?? statText(row.initiativeBonus ?? null)}
            placeholder="+0"
            disabled={blocked}
            aria-label={t('initiative.bonusFor', { name })}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? id + '-error' : undefined}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={(event) => commit(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commit(event.currentTarget.value);
            }}
          />
        </div>
        <Select
          size="sm"
          value={combatantMode(row)}
          disabled={blocked}
          aria-label={t('initiative.rollModeFor', { name })}
          onChange={(event) =>
            updateCombatant(row.id, {
              initiativeMode: event.target.value as InitiativeMode,
            })
          }
        >
          {INITIATIVE_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {t('initiative.modes.' + mode)}
            </option>
          ))}
        </Select>
        <IconButton
          size="sm"
          label={t('initiative.rollFor', { name })}
          disabled={blocked}
          onClick={onRoll}
        >
          <Dices size={16} aria-hidden="true" />
        </IconButton>
      </div>
      {invalid && (
        <p id={id + '-error'} className="text-sm text-red-300">
          {t('initiative.invalidBonus', { limit: INITIATIVE_BONUS_LIMIT })}
        </p>
      )}
      {roll && <p className="text-sm text-ink-200">{rollText(roll, t)}</p>}
    </li>
  );
}

export function InitiativeRollDialog({
  combatants,
  blocked,
  onClose,
}: {
  combatants: Combatant[];
  blocked: boolean;
  onClose: () => void;
}) {
  const { t } = useT();
  const [rolls, setRolls] = useState<Record<string, InitiativeRoll>>({});
  const [count, setCount] = useState<number | null>(null);
  const nameOf = (row: Combatant) => row.name.trim() || t('initiative.unnamed');
  const roll = (rows: Combatant[]) => {
    const results = Object.fromEntries(
      rows.map((row) => [
        row.id,
        rollInitiative(row.initiativeBonus ?? 0, combatantMode(row)),
      ]),
    );
    const saved = useInitiativeStore
      .getState()
      .updateCombatants(
        Object.fromEntries(
          Object.entries(results).map(([id, result]) => [
            id,
            { initiative: result.total },
          ]),
        ),
      );
    if (!saved) return;
    setRolls((current) => ({ ...current, ...results }));
    setCount(rows.length);
  };
  const rollable = combatants.filter((row) => !row.lair);
  const others = rollable.filter((row) => !row.isPlayer);
  const ordered = [...rollable].sort((a, b) => Number(a.isPlayer) - Number(b.isPlayer));

  return (
    <InitiativeDialog title={t('initiative.rollTitle')} onClose={onClose}>
      <p className="text-sm text-ink-300">{t('initiative.rollIntro')}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={blocked || others.length === 0}
          onClick={() => roll(others)}
        >
          <Dices size={16} aria-hidden="true" />
          {t('initiative.rollOthers', { count: others.length })}
        </Button>
        <Button disabled={blocked} onClick={() => roll(rollable)}>
          {t('initiative.rollEveryone', { count: rollable.length })}
        </Button>
      </div>
      <p className="sr-only" role="status" aria-atomic="true">
        {count === null ? '' : t('initiative.rolledCount', { count })}
      </p>
      {blocked && (
        <p className="notice notice-error" role="alert">
          {t('initiative.addBlocked')}
        </p>
      )}
      <ul className="space-y-2">
        {ordered.map((row) => (
          <RollRow
            key={row.id}
            row={row}
            name={nameOf(row)}
            roll={rolls[row.id]}
            blocked={blocked}
            onRoll={() => roll([row])}
          />
        ))}
      </ul>
    </InitiativeDialog>
  );
}
