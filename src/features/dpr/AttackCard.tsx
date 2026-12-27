import { diceText, typedDice } from '@/features/dice/diceText';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useId } from 'react';
import { NumberField } from '@/features/character/fields';
import { IconButton } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { CheckField, SelectField, TextField } from './Fields';
import { type AttackResult, formatNumber } from './math';
import {
  ATTACK_KINDS,
  type AttackDraft,
  CRIT_RANGES,
  DAMAGE_LIMIT,
  DIE_RULES,
  type DprAttack,
  NAME_LIMIT,
  parseDamage,
  RANGES,
  ROLL_MODES,
} from './model';
import { useDprStore } from './store';

export function AttackCard({
  attack,
  index,
  count,
  result,
}: {
  attack: DprAttack;
  index: number;
  count: number;
  result: AttackResult;
}) {
  const { t, locale } = useT();
  const headingId = useId();
  const label = attack.name.trim() || t('dpr.attacks.default', { n: index + 1 });
  const update = (patch: Partial<AttackDraft>) =>
    useDprStore.getState().updateAttack(attack.id, patch);
  const number = (key: 'count' | 'bonus' | 'miss' | 'dc' | 'targets', hint?: string) => (
    <NumberField
      label={t(`dpr.attacks.${key}`)}
      value={attack[key]}
      min={RANGES[key][0]}
      max={RANGES[key][1]}
      onChange={(value) => update({ [key]: value })}
      {...(hint ? { hint } : {})}
    />
  );

  return (
    <fieldset
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-ink-700 p-3"
    >
      <div className="flex items-center gap-2">
        <h3
          id={headingId}
          className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-50"
        >
          {label}
        </h3>
        <span className="text-sm tabular-nums text-ink-300">
          {t('dpr.attacks.perRound', { value: formatNumber(result.total, locale) })}
        </span>
        <IconButton
          label={t('dpr.attacks.moveUp', { name: label })}
          variant="ghost"
          size="sm"
          disabled={index === 0}
          onClick={() => useDprStore.getState().moveAttack(attack.id, -1)}
        >
          <ArrowUp size={16} aria-hidden="true" />
        </IconButton>
        <IconButton
          label={t('dpr.attacks.moveDown', { name: label })}
          variant="ghost"
          size="sm"
          disabled={index === count - 1}
          onClick={() => useDprStore.getState().moveAttack(attack.id, 1)}
        >
          <ArrowDown size={16} aria-hidden="true" />
        </IconButton>
        <IconButton
          variant="remove"
          label={t('dpr.attacks.remove', { name: label })}
          size="sm"
          onClick={() => useDprStore.getState().removeAttack(attack.id)}
        >
          <Trash2 size={16} aria-hidden="true" />
        </IconButton>
      </div>
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
        <TextField
          label={t('dpr.attacks.name')}
          value={attack.name}
          maxLength={NAME_LIMIT}
          placeholder={t('dpr.attacks.default', { n: index + 1 })}
          onChange={(name) => update({ name })}
        />
        <SelectField
          label={t('dpr.attacks.kind')}
          value={attack.kind}
          onChange={(kind) => update({ kind: kind as DprAttack['kind'] })}
        >
          {ATTACK_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`dpr.kinds.${kind}`)}
            </option>
          ))}
        </SelectField>
        {number('count')}
        {attack.kind === 'attack' && number('bonus')}
        {attack.kind === 'save' && number('dc')}
        <TextField
          label={t('dpr.attacks.damage')}
          value={diceText(attack.damage, locale)}
          maxLength={DAMAGE_LIMIT}
          mono
          error={parseDamage(attack.damage) ? null : t('dpr.attacks.damageInvalid')}
          hint={t('dpr.attacks.damageHint')}
          onChange={(damage) => update({ damage: typedDice(damage) })}
        />
        <SelectField
          label={t('dpr.attacks.rule')}
          value={attack.rule}
          onChange={(rule) => update({ rule: rule as DprAttack['rule'] })}
        >
          {DIE_RULES.map((rule) => (
            <option key={rule} value={rule}>
              {t(`dpr.rules.${rule}`)}
            </option>
          ))}
        </SelectField>
        {attack.kind === 'attack' && (
          <>
            <SelectField
              label={t('dpr.attacks.mode')}
              value={attack.mode}
              onChange={(mode) => update({ mode: mode as DprAttack['mode'] })}
            >
              {ROLL_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {t(`dpr.modes.${mode}`)}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={t('dpr.attacks.critMin')}
              value={String(attack.critMin)}
              onChange={(value) => update({ critMin: Number(value) })}
            >
              {CRIT_RANGES.map((value) => (
                <option key={value} value={value}>
                  {value === 20
                    ? t('dpr.attacks.critNatural')
                    : t('dpr.attacks.critRange', { n: value })}
                </option>
              ))}
            </SelectField>
            <TextField
              label={t('dpr.attacks.critExtra')}
              value={diceText(attack.critExtra, locale)}
              maxLength={DAMAGE_LIMIT}
              mono
              error={
                parseDamage(attack.critExtra, true)
                  ? null
                  : t('dpr.attacks.damageInvalid')
              }
              hint={t('dpr.attacks.critExtraHint')}
              onChange={(critExtra) => update({ critExtra: typedDice(critExtra) })}
            />
            {number('miss', t('dpr.attacks.missHint'))}
          </>
        )}
        {attack.kind !== 'attack' && number('targets')}
        {attack.kind === 'save' && (
          <CheckField
            label={t('dpr.attacks.half')}
            checked={attack.half}
            onChange={(half) => update({ half })}
          />
        )}
      </div>
    </fieldset>
  );
}
