import { useId, useState } from 'react';
import { Plus, RotateCcw, X } from 'lucide-react';
import { CONDITION_IDS } from '@/features/character/model';
import { Button, IconButton, Select, TextInput } from '@/features/ui/primitives';
import { sortedByLabel } from '@/i18n/sortedByLabel';
import { useT } from '@/i18n/useT';
import { effectText } from './effectText';
import { InitiativeDialog } from './InitiativeDialog';
import {
  EFFECT_NAME_LIMIT,
  EFFECT_ROUNDS_LIMIT,
  EFFECT_SAVE_LIMIT,
  type Combatant,
  type UseCounter,
} from './model';
import { useInitiativeStore } from './store';

interface ExtrasProps {
  row: Combatant;
  name: string;
  blocked: boolean;
}

export function ConditionControls({ row, name, blocked }: ExtrasProps) {
  const { t, locale } = useT();
  const updateCombatant = useInitiativeStore((state) => state.updateCombatant);
  const active = row.conditionIds ?? [];
  const label = (id: string) => t(`character.sheet.conditionNames.${id}`);
  return (
    <div className="min-w-0 space-y-1">
      <span className="field-label block">{t('initiative.conditions')}</span>
      <div className="flex flex-wrap items-center gap-1">
        {active.map((id) => (
          <span key={id} className="badge inline-flex items-center gap-1 pr-0.5">
            {label(id)}
            <IconButton
              size="sm"
              variant="remove"
              label={t('initiative.removeCondition', { condition: label(id), name })}
              disabled={blocked}
              onClick={() =>
                updateCombatant(row.id, {
                  conditionIds: active.filter((item) => item !== id),
                })
              }
            >
              <X size={16} aria-hidden="true" />
            </IconButton>
          </span>
        ))}
        <Select
          size="sm"
          className="sm:w-56"
          value=""
          disabled={blocked || active.length === CONDITION_IDS.length}
          aria-label={t('initiative.addConditionFor', { name })}
          onChange={(event) => {
            const id = CONDITION_IDS.find((item) => item === event.target.value);
            if (id) updateCombatant(row.id, { conditionIds: [...active, id] });
          }}
        >
          <option value="">{t('initiative.addCondition')}</option>
          {sortedByLabel(
            CONDITION_IDS.filter((id) => !active.includes(id)),
            label,
            locale,
          ).map((id) => (
            <option key={id} value={id}>
              {label(id)}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}

export function EffectControls({ row, name, blocked }: ExtrasProps) {
  const { t } = useT();
  const removeEffect = useInitiativeStore((state) => state.removeEffect);
  const [open, setOpen] = useState(false);
  const effects = row.effects ?? [];
  return (
    <div className="min-w-0 space-y-1">
      <span className="field-label block">{t('initiative.effects')}</span>
      {effects.length > 0 && (
        <ul className="space-y-1">
          {effects.map((effect) => (
            <li key={effect.id} className="flex items-start gap-1 text-sm text-ink-100">
              <span className="min-w-0 flex-1 py-1 [overflow-wrap:anywhere]">
                {effectText(effect, t)}
              </span>
              <IconButton
                size="sm"
                variant="remove"
                label={t('initiative.removeEffect', { effect: effect.name, name })}
                disabled={blocked}
                onClick={() => removeEffect(row.id, effect.id)}
              >
                <X size={16} aria-hidden="true" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <Button size="sm" disabled={blocked} onClick={() => setOpen(true)}>
        <Plus size={16} aria-hidden="true" />
        {t('initiative.addEffect')}
      </Button>
      {open && <EffectDialog row={row} name={name} onClose={() => setOpen(false)} />}
    </div>
  );
}

function EffectDialog({
  row,
  name,
  onClose,
}: {
  row: Combatant;
  name: string;
  onClose: () => void;
}) {
  const { t } = useT();
  const id = useId();
  const addEffect = useInitiativeStore((state) => state.addEffect);
  const [effect, setEffect] = useState('');
  const [rounds, setRounds] = useState('');
  const [save, setSave] = useState('');
  const [attempted, setAttempted] = useState(false);
  const count = rounds.trim() ? Number(rounds.trim()) : null;
  const roundsInvalid =
    count !== null &&
    (!/^\d+$/.test(rounds.trim()) || count < 1 || count > EFFECT_ROUNDS_LIMIT);
  const nameInvalid = !effect.trim();

  return (
    <InitiativeDialog
      title={t('initiative.addEffectFor', { name })}
      onClose={onClose}
      draft={[effect, rounds, save]}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setAttempted(true);
          if (nameInvalid || roundsInvalid) {
            document.getElementById(id + (nameInvalid ? '-name' : '-rounds'))?.focus();
            return;
          }
          if (
            addEffect(row.id, { name: effect.trim(), rounds: count, save: save.trim() })
          )
            onClose();
        }}
      >
        <div className="space-y-1">
          <label className="field-label block" htmlFor={id + '-name'}>
            {t('initiative.effectName')}
          </label>
          <TextInput
            id={id + '-name'}
            value={effect}
            maxLength={EFFECT_NAME_LIMIT}
            placeholder={t('initiative.effectNamePlaceholder')}
            aria-invalid={(attempted && nameInvalid) || undefined}
            aria-describedby={attempted && nameInvalid ? id + '-name-error' : undefined}
            onChange={(event) => setEffect(event.target.value)}
          />
          {attempted && nameInvalid && (
            <p id={id + '-name-error'} className="text-sm text-red-300">
              {t('initiative.effectNameRequired')}
            </p>
          )}
        </div>
        <div className="space-y-1">
          <label className="field-label block" htmlFor={id + '-rounds'}>
            {t('initiative.effectRounds')}
          </label>
          <TextInput
            id={id + '-rounds'}
            inputMode="numeric"
            value={rounds}
            placeholder={t('initiative.effectUntilRemoved')}
            aria-invalid={(attempted && roundsInvalid) || undefined}
            aria-describedby={
              id +
              '-rounds-hint' +
              (attempted && roundsInvalid ? ' ' + id + '-rounds-error' : '')
            }
            onChange={(event) => setRounds(event.target.value)}
          />
          <p id={id + '-rounds-hint'} className="text-xs text-ink-400">
            {t('initiative.effectRoundsHint')}
          </p>
          {attempted && roundsInvalid && (
            <p id={id + '-rounds-error'} className="text-sm text-red-300">
              {t('initiative.invalidRounds', { limit: EFFECT_ROUNDS_LIMIT })}
            </p>
          )}
        </div>
        <div className="space-y-1">
          <label className="field-label block" htmlFor={id + '-save'}>
            {t('initiative.effectSave')}
          </label>
          <TextInput
            id={id + '-save'}
            value={save}
            maxLength={EFFECT_SAVE_LIMIT}
            placeholder={t('initiative.effectSavePlaceholder')}
            onChange={(event) => setSave(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary">
            {t('initiative.addEffect')}
          </Button>
        </div>
      </form>
    </InitiativeDialog>
  );
}

export function CounterControls({ row, name, blocked }: ExtrasProps) {
  const { t } = useT();
  const updateCombatant = useInitiativeStore((state) => state.updateCombatant);
  const counters = (
    [
      ['legendary', row.legendary],
      ['resistance', row.resistance],
    ] as const
  ).filter((entry): entry is ['legendary' | 'resistance', UseCounter] =>
    Boolean(entry[1]),
  );
  if (!counters.length) return null;
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-2">
      {counters.map(([key, counter]) => (
        <div key={key} className="min-w-0 space-y-1">
          <span className="field-label block">{t('initiative.' + key)}</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink-100 tabular-nums">
              {t('initiative.usesLeft', {
                left: counter.max - counter.used,
                max: counter.max,
              })}
            </span>
            <Button
              size="sm"
              disabled={blocked || counter.used >= counter.max}
              aria-label={t('initiative.use.' + key, { name })}
              onClick={() =>
                updateCombatant(row.id, { [key]: { ...counter, used: counter.used + 1 } })
              }
            >
              {t('initiative.useOne')}
            </Button>
            <IconButton
              size="sm"
              label={t('initiative.restore.' + key, { name })}
              disabled={blocked || counter.used === 0}
              onClick={() => updateCombatant(row.id, { [key]: { ...counter, used: 0 } })}
            >
              <RotateCcw size={16} aria-hidden="true" />
            </IconButton>
          </div>
        </div>
      ))}
    </div>
  );
}
