import { useId, useRef, useState } from 'react';
import { Dices } from 'lucide-react';
import { Button, IconButton, Select, TextInput } from '@/features/ui/primitives';
import { inputClass } from '@/features/ui/styles';
import { NumberField } from '@/features/character/fields';
import { useT } from '@/i18n/useT';
import {
  INITIATIVE_BONUS_LIMIT,
  INITIATIVE_MODES,
  MAX_COPIES,
  USE_LIMIT,
  type InitiativeMode,
  type NewCombatant,
  type UseCounter,
} from './model';
import { parseCombatStat, statText } from './combatStats';
import {
  modeShift,
  rollInitiative,
  rollText,
  type InitiativeRoll,
} from './initiativeRoll';

const empty: NewCombatant = {
  name: '',
  initiative: null,
  ac: null,
  hpCurrent: null,
  hpMax: null,
  conditions: '',
  isPlayer: false,
};

type Stat = 'initiative' | 'hpCurrent' | 'hpMax' | 'ac';

function parseBonus(text: string) {
  const value = parseCombatStat(text, true);
  return value === undefined ||
    (value !== null && Math.abs(value) > INITIATIVE_BONUS_LIMIT)
    ? undefined
    : value;
}

function parseUses(text: string) {
  const value = parseCombatStat(text);
  return value === undefined || (value !== null && value > USE_LIMIT) ? undefined : value;
}

function counter(max: number | null, previous: UseCounter | undefined) {
  return max ? { max, used: Math.min(previous?.used ?? 0, max) } : undefined;
}

type UseField = 'legendary' | 'resistance';

interface Props {
  initial?: NewCombatant;
  mode?: 'manual' | 'edit' | 'preview';
  disabled?: boolean;
  onSubmit: (row: NewCombatant, count: number) => boolean;
  onCancel?: () => void;
}

export function CombatantForm({
  initial = empty,
  mode = 'manual',
  disabled = false,
  onSubmit,
  onCancel,
}: Props) {
  const { t } = useT();
  const lair = Boolean(initial.lair);
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initial.name);
  const [stats, setStats] = useState({
    initiative: statText(initial.initiative),
    hpCurrent: statText(initial.hpCurrent),
    hpMax: statText(initial.hpMax),
    ac: statText(initial.ac),
  });
  const [conditions, setConditions] = useState(initial.conditions);
  const [isPlayer, setIsPlayer] = useState(initial.isPlayer);
  const [attempted, setAttempted] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [rolled, setRolled] = useState<InitiativeRoll | null>(null);
  const [bonusText, setBonusText] = useState(statText(initial.initiativeBonus ?? null));
  const [rollMode, setRollMode] = useState<InitiativeMode>(
    initial.initiativeMode ?? 'normal',
  );
  const [autoScore, setAutoScore] = useState(
    mode === 'preview' && initial.initiative !== null
      ? statText(initial.initiative)
      : null,
  );
  const bonus = parseBonus(bonusText);
  const bonusInvalid = bonus === undefined;
  const [usesText, setUsesText] = useState({
    legendary: statText(initial.legendary?.max ?? null),
    resistance: statText(initial.resistance?.max ?? null),
  });
  const uses = {
    legendary: parseUses(usesText.legendary),
    resistance: parseUses(usesText.resistance),
  };
  const useFields: { key: UseField; label: string }[] = [
    { key: 'legendary', label: 'initiative.legendaryMax' },
    { key: 'resistance', label: 'initiative.resistanceMax' },
  ];

  const nameInvalid = attempted && !name.trim();
  const value = (key: Stat) => {
    const original = initial[key];
    return stats[key] === statText(original)
      ? original
      : parseCombatStat(stats[key], key === 'initiative');
  };
  const hpAboveMax = Number(value('hpMax') ?? Infinity) < Number(value('hpCurrent') ?? 0);
  const initiativeInvalid = attempted && value('initiative') === undefined;
  const fields: { key: Stat; label: string }[] = [
    { key: 'hpCurrent', label: 'initiative.currentHp' },
    { key: 'hpMax', label: 'initiative.maxHp' },
    { key: 'ac', label: 'initiative.ac' },
  ];

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setAttempted(true);
        const initiative = value('initiative');
        const hpCurrent = value('hpCurrent');
        const hpMax = value('hpMax');
        const ac = value('ac');
        if (
          !name.trim() ||
          initiative === undefined ||
          bonus === undefined ||
          hpCurrent === undefined ||
          hpMax === undefined ||
          hpAboveMax ||
          ac === undefined ||
          uses.legendary === undefined ||
          uses.resistance === undefined
        ) {
          const target = !name.trim()
            ? 'name'
            : initiative === undefined
              ? 'initiative'
              : bonus === undefined
                ? 'bonus'
                : (fields.find(
                    ({ key }) =>
                      value(key) === undefined || (key === 'hpCurrent' && hpAboveMax),
                  )?.key ?? useFields.find(({ key }) => uses[key] === undefined)?.key);
          document.getElementById(id + '-' + target)?.focus();
          return;
        }
        if (
          onSubmit(
            {
              name: name.trim(),
              initiative,
              hpCurrent,
              hpMax,
              ac,
              conditions,
              isPlayer,
              initiativeBonus: bonus,
              initiativeMode: rollMode,
              ...(mode === 'preview'
                ? {
                    saves: initial.saves,
                    conditionIds: initial.conditionIds,
                    characterId: initial.characterId,
                    monsterId: initial.monsterId,
                    size: initial.size,
                  }
                : {}),
              legendary: counter(uses.legendary, initial.legendary),
              resistance: counter(uses.resistance, initial.resistance),
            },
            quantity,
          ) &&
          mode === 'manual'
        ) {
          setName('');
          setStats({ initiative: '', hpCurrent: '', hpMax: '', ac: '' });
          setConditions('');
          setIsPlayer(false);
          setBonusText('');
          setRollMode('normal');
          setUsesText({ legendary: '', resistance: '' });
          setAttempted(false);
          setRolled(null);
          setQuantity(1);
          nameRef.current?.focus();
        }
      }}
      noValidate
    >
      <div className="min-w-0 space-y-1">
        <label htmlFor={id + '-name'} className="field-label block">
          {t('initiative.name')}
        </label>
        <TextInput
          ref={nameRef}
          id={id + '-name'}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t('initiative.namePlaceholder')}
          disabled={disabled}
          aria-required="true"
          aria-invalid={nameInvalid || undefined}
          aria-describedby={nameInvalid ? id + '-name-error' : undefined}
        />
        {nameInvalid && (
          <span id={id + '-name-error'} className="block text-sm text-red-300">
            {t('initiative.nameRequired')}
          </span>
        )}
      </div>
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        <div className="min-w-0 space-y-1">
          <label className="field-label block" htmlFor={id + '-initiative'}>
            {t('initiative.score')}
          </label>
          <div className="flex items-start gap-1">
            <TextInput
              id={id + '-initiative'}
              type="text"
              value={stats.initiative}
              onChange={(event) => {
                setStats({ ...stats, initiative: event.target.value });
                setRolled(null);
                setAutoScore(null);
              }}
              placeholder={t('initiative.unknown')}
              disabled={disabled}
              aria-invalid={initiativeInvalid || undefined}
              aria-describedby={initiativeInvalid ? id + '-initiative-error' : undefined}
            />
            <IconButton
              label={t('initiative.rollInitiative')}
              disabled={disabled}
              onClick={() => {
                if (bonus === undefined) {
                  setAttempted(true);
                  document.getElementById(id + '-bonus')?.focus();
                  return;
                }
                const roll = rollInitiative(bonus ?? 0, rollMode);
                setStats({ ...stats, initiative: String(roll.total) });
                setRolled(roll);
                setAutoScore(null);
              }}
            >
              <Dices size={16} aria-hidden="true" />
            </IconButton>
          </div>
          {initiativeInvalid && (
            <p id={id + '-initiative-error'} className="text-sm text-red-300">
              {t('initiative.invalidInitiative')}
            </p>
          )}
        </div>
        <div className="min-w-0 space-y-1">
          <label className="field-label block" htmlFor={id + '-bonus'}>
            {t('initiative.bonus')}
          </label>
          <TextInput
            id={id + '-bonus'}
            type="text"
            value={bonusText}
            onChange={(event) => setBonusText(event.target.value)}
            placeholder="+0"
            disabled={disabled}
            aria-invalid={(attempted && bonusInvalid) || undefined}
            aria-describedby={attempted && bonusInvalid ? id + '-bonus-error' : undefined}
          />
          {attempted && bonusInvalid && (
            <p id={id + '-bonus-error'} className="text-sm text-red-300">
              {t('initiative.invalidBonus', { limit: INITIATIVE_BONUS_LIMIT })}
            </p>
          )}
        </div>
        <label className="block min-w-0 space-y-1">
          <span className="field-label block">{t('initiative.rollMode')}</span>
          <Select
            value={rollMode}
            disabled={disabled}
            onChange={(event) => {
              const next = event.target.value as InitiativeMode;
              if (autoScore !== null && stats.initiative === autoScore) {
                const shifted = String(
                  Number(autoScore) - modeShift(rollMode) + modeShift(next),
                );
                setStats({ ...stats, initiative: shifted });
                setAutoScore(shifted);
              }
              setRollMode(next);
            }}
          >
            {INITIATIVE_MODES.map((item) => (
              <option key={item} value={item}>
                {t('initiative.modes.' + item)}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {(rolled !== null || autoScore !== null) && (
        <p className="text-sm text-ink-300" role="status">
          {rolled ? rollText(rolled, t) : t('initiative.fixedScore')}
        </p>
      )}
      {!lair && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {fields.map(({ key, label }) => {
            const tooHigh = key === 'hpCurrent' && hpAboveMax;
            const invalid = attempted && (value(key) === undefined || tooHigh);
            const inputId = id + '-' + key;
            return (
              <div key={key} className="min-w-0 space-y-1">
                <label className="field-label block" htmlFor={inputId}>
                  {t(label)}
                </label>
                <TextInput
                  id={inputId}
                  type="text"
                  inputMode="numeric"
                  value={stats[key]}
                  onChange={(event) => setStats({ ...stats, [key]: event.target.value })}
                  placeholder={t('initiative.unknown')}
                  disabled={disabled}
                  aria-invalid={invalid || undefined}
                  aria-describedby={invalid ? inputId + '-error' : undefined}
                />
                {invalid && (
                  <p id={inputId + '-error'} className="text-sm text-red-300">
                    {t(tooHigh ? 'initiative.hpAboveMax' : 'initiative.invalidStat')}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
      {!lair && (
        <div className="grid grid-cols-2 gap-3">
          {useFields.map(({ key, label }) => {
            const invalid = attempted && uses[key] === undefined;
            const inputId = id + '-' + key;
            return (
              <div key={key} className="min-w-0 space-y-1">
                <label className="field-label block" htmlFor={inputId}>
                  {t(label)}
                </label>
                <TextInput
                  id={inputId}
                  type="text"
                  inputMode="numeric"
                  value={usesText[key]}
                  onChange={(event) =>
                    setUsesText({ ...usesText, [key]: event.target.value })
                  }
                  placeholder={t('initiative.none')}
                  disabled={disabled}
                  aria-invalid={invalid || undefined}
                  aria-describedby={invalid ? inputId + '-error' : undefined}
                />
                {invalid && (
                  <p id={inputId + '-error'} className="text-sm text-red-300">
                    {t('initiative.invalidUses', { limit: USE_LIMIT })}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
      {!lair && (
        <label className="block space-y-1">
          <span className="field-label">{t('initiative.role')}</span>
          <Select
            value={isPlayer ? 'party' : 'dm'}
            onChange={(event) => setIsPlayer(event.target.value === 'party')}
            disabled={disabled}
          >
            <option value="dm">{t('initiative.npc')}</option>
            <option value="party">{t('initiative.pc')}</option>
          </Select>
        </label>
      )}
      {mode !== 'manual' && (
        <label className="block space-y-1">
          <span className="field-label">{t('initiative.notes')}</span>
          <textarea
            rows={3}
            value={conditions}
            onChange={(event) => setConditions(event.target.value)}
            className={inputClass('resize-y')}
            disabled={disabled}
          />
        </label>
      )}
      {mode !== 'edit' && !initial.characterId && (
        <NumberField
          label={t('initiative.quantity')}
          value={quantity}
          min={1}
          max={MAX_COPIES}
          className="max-w-32"
          onChange={setQuantity}
        />
      )}
      <div className={`flex flex-wrap gap-2 ${onCancel ? 'justify-end' : ''}`}>
        {onCancel && <Button onClick={onCancel}>{t('common.cancel')}</Button>}
        <Button type="submit" variant="primary" disabled={disabled}>
          {t(mode === 'edit' ? 'common.save' : 'initiative.add')}
        </Button>
      </div>
    </form>
  );
}
