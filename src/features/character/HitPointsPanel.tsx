import { useId, useState } from 'react';
import {
  BedDouble,
  Calculator,
  Dices,
  Heart,
  Moon,
  Swords,
  X,
  RotateCcw,
} from 'lucide-react';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import {
  abilityScore,
  LIMITS,
  abilityModifier,
  applyDeathSave,
  concentrationDc,
  damageCharacter,
  deathSaveBonus,
  deathSaveResult,
  effectiveMaxHp,
  formatModifier,
  healCharacter,
  hitDiceRemaining,
  hitDicePools,
  hitDieSize,
  longRest,
  ownShape,
  averageHitPoints,
  longRestHitDice,
  savingThrowBonus,
  setMaxHpBonus,
  shortRest,
  spendHitDie,
  type Character,
} from './model';
import { NumberField, Panel } from './fields';
import { parseWholeNumber } from './panelFrame';
import type { SectionProps } from './sections';
import { useSheetRoll } from './rolls';

export function HitPointsMeter({ character }: { character: Character }) {
  const { t } = useT();
  const { current, temp } = character.hp;
  const max = effectiveMaxHp(character.hp);
  const bonus = max - character.hp.max;
  const percent = max > 0 ? Math.min(100, Math.round((current / max) * 100)) : 0;
  const text = bonus
    ? t('character.sheet.hp.summaryBonus', { current, max, temp, bonus })
    : t('character.sheet.hp.summary', { current, max, temp });
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-ink-200 tabular-nums">{text}</p>
      <div
        role="meter"
        aria-label={t('character.sheet.panels.hitPoints')}
        aria-valuemin={0}
        aria-valuemax={Math.max(max, 1)}
        aria-valuenow={Math.min(current, Math.max(max, 1))}
        aria-valuetext={text}
        className="hp-meter"
      >
        <span className="hp-meter-fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function DeathSaves({ character, update }: SectionProps) {
  const { t } = useT();
  const { rollCheck } = useSheetRoll(character, t('character.unnamed'));
  const [result, setResult] = useState<string | null>(null);
  const { successes, failures } = character.deathSaves;
  const state = failures >= 3 ? 'dead' : successes >= 3 ? 'stable' : ('dying' as const);

  const roll = () => {
    const outcome = rollCheck(
      t('character.sheet.deathSaves.title'),
      deathSaveBonus(character),
      { target: 'save' },
    );
    if (!outcome) return;
    const kind = deathSaveResult(outcome.groups[0]!.kept[0]!, outcome.total);
    update(applyDeathSave(character, kind));
    setResult(t(`character.sheet.deathSaves.results.${kind}`, { roll: outcome.total }));
  };

  const setCount = (key: 'successes' | 'failures', value: number) =>
    update({ deathSaves: { ...character.deathSaves, [key]: value } });

  return (
    <fieldset className="flex flex-col gap-2 rounded-lg border border-ink-700 p-3">
      <legend className="px-1 text-sm font-semibold text-ink-50">
        {t('character.sheet.deathSaves.title')}
      </legend>
      {(['successes', 'failures'] as const).map((key) => (
        <div key={key} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="w-24 text-ink-300">
            {t(`character.sheet.deathSaves.${key}`)}
          </span>
          {[1, 2, 3].map((index) => (
            <label key={index} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={character.deathSaves[key] >= index}
                onChange={(event) =>
                  setCount(key, event.target.checked ? index : index - 1)
                }
                className="accent-arcane-500"
                aria-label={t(`character.sheet.deathSaves.${key}Aria`, { count: index })}
              />
            </label>
          ))}
        </div>
      ))}
      <p className="text-sm text-ink-200">{t(`character.sheet.deathSaves.${state}`)}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={roll} disabled={state !== 'dying'}>
          <Dices size={16} aria-hidden="true" />
          {t('character.sheet.deathSaves.roll')}
        </Button>
        <Button
          size="sm"
          onClick={() => {
            update({ deathSaves: { successes: 0, failures: 0 } });
            setResult(null);
          }}
        >
          <RotateCcw size={16} aria-hidden="true" />{' '}
          {t('character.sheet.deathSaves.reset')}
        </Button>
      </div>
      <p role="status" className="text-sm text-ink-300">
        {result}
      </p>
    </fieldset>
  );
}

interface Check {
  dc: number;
  name: string;
}

function ConcentrationCheck({
  check,
  character,
  update,
  onDone,
}: SectionProps & { check: Check; onDone: (message: string) => void }) {
  const { t } = useT();
  const { rollCheck } = useSheetRoll(character, t('character.unnamed'));
  const bonus = savingThrowBonus(character, 'con');
  const { dc, name } = check;

  const roll = () => {
    const outcome = rollCheck(t('character.sheet.concentrationCheck.rollLabel'), bonus, {
      target: 'save',
      ability: 'con',
      concentration: true,
    });
    if (!outcome) return;
    const kept = outcome.total >= dc;
    if (!kept) update({ concentration: '' });
    onDone(
      t(`character.sheet.concentrationCheck.${kept ? 'kept' : 'lost'}`, {
        total: outcome.total,
        dc,
        name,
      }),
    );
  };

  return (
    <div
      role="group"
      aria-label={t('character.sheet.concentrationCheck.title')}
      className="notice notice-warning flex flex-col gap-2"
    >
      <p className="font-semibold">{t('character.sheet.concentrationCheck.title')}</p>
      <p>{t('character.sheet.concentrationCheck.prompt', { dc, name })}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={roll}>
          <Dices size={16} aria-hidden="true" />
          {t('character.sheet.concentrationCheck.roll', { bonus: formatModifier(bonus) })}
        </Button>
        <Button
          size="sm"
          onClick={() =>
            onDone(t('character.sheet.concentrationCheck.passedDone', { name }))
          }
        >
          {t('character.sheet.concentrationCheck.passed')}
        </Button>
        <Button
          size="sm"
          onClick={() => {
            update({ concentration: '' });
            onDone(t('character.sheet.concentrationCheck.ended', { name }));
          }}
        >
          {t('character.sheet.concentrationCheck.failed')}
        </Button>
      </div>
    </div>
  );
}

export function HitPointsPanel({ character, update }: SectionProps) {
  const { t } = useT();
  const amountId = useId();
  const { rollExpression } = useSheetRoll(character, t('character.unnamed'));
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const { hp } = character;
  const bonus = hp.maxBonus ?? 0;
  const maxHp = effectiveMaxHp(hp);
  const pending = check && character.concentration === check.name ? check : null;
  const value = parseWholeNumber(amount, 1, LIMITS.hp.max);
  const amountInvalid = amount.trim() !== '' && value === null;
  const die = hitDieSize(character);
  const pools = hitDicePools(character.hitDice);
  const sizes = [...new Set(pools.map((pool) => pool.size))].sort((a, b) => b - a);
  const remainingDice = hitDiceRemaining(character);
  const con = abilityModifier(abilityScore(ownShape(character), 'con'));

  const dead = character.deathSaves.failures >= 3;
  const apply = async (kind: 'heal' | 'damage' | 'temp', amountValue: number) => {
    if (
      kind === 'heal' &&
      dead &&
      !(await confirmDialog(t('character.sheet.deathSaves.reviveConfirm'), {
        confirmLabel: t('character.sheet.deathSaves.revive'),
        initialFocus: 'cancel',
      }))
    )
      return;
    setAmount('');
    setStatus(t(`character.sheet.hp.applied.${kind}`, { amount: amountValue }));
    if (kind === 'heal') update(healCharacter(character, amountValue));
    else if (kind === 'temp')
      update({ hp: { ...hp, temp: Math.max(hp.temp, amountValue) } });
    else {
      const patch = damageCharacter(character, amountValue);
      update(patch);
      if (patch.activeForm === null)
        setStatus(
          t('character.sheet.hp.applied.formBroken', {
            lost: hp.current - patch.hp!.current,
          }),
        );
      if (patch.deathSaves)
        setStatus(
          t(
            `character.sheet.hp.applied.${patch.deathSaves.failures >= 3 ? 'dead' : 'dying'}`,
            { amount: amountValue },
          ),
        );
      const name = character.concentration;
      if (!name) return;
      if (patch.concentration === '') {
        setCheck(null);
        setStatus(
          t('character.sheet.concentrationCheck.droppedToZero', {
            amount: amountValue,
            name,
          }),
        );
      } else setCheck({ dc: concentrationDc(amountValue, character.edition), name });
    }
  };

  const spendDie = (size: number) => {
    const expression = con === 0 ? `1d${size}` : `1d${size}${formatModifier(con)}`;
    const outcome = rollExpression(expression, t('character.sheet.hitDice.rollLabel'));
    if (!outcome) return;
    update(spendHitDie(character, outcome.total));
    setStatus(t('character.sheet.hitDice.spent', { amount: Math.max(0, outcome.total) }));
  };

  const average = averageHitPoints(character);

  const rest = async (kind: 'short' | 'long') => {
    const summary =
      kind === 'short'
        ? t('character.sheet.rest.shortSummary')
        : t('character.sheet.rest.longSummary', {
            max: maxHp,
            dice: longRestHitDice(character),
          });
    const unconscious = kind === 'long' && hp.current === 0 && maxHp > 0;
    const text = unconscious
      ? `${t('character.sheet.rest.longAtZero')} ${summary}`
      : summary;
    const ok = await confirmDialog(text, {
      title: t(`character.sheet.rest.${kind}Title`),
      confirmLabel: t(`character.sheet.rest.${kind}`),
    });
    if (!ok) return;
    update(kind === 'short' ? shortRest(character) : longRest(character));
    setStatus(t(`character.sheet.rest.${kind}Done`));
  };

  return (
    <Panel title={t('character.sheet.panels.hitPoints')}>
      <HitPointsMeter character={character} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <NumberField
          label={t('character.sheet.hpFields.current')}
          value={hp.current}
          min={LIMITS.hp.min}
          max={Math.max(maxHp, hp.current, 0)}
          onChange={(current) => {
            update(
              current > 0
                ? { hp: { ...hp, current }, deathSaves: { successes: 0, failures: 0 } }
                : { hp: { ...hp, current } },
            );
          }}
        />
        <NumberField
          label={t('character.sheet.hpFields.max')}
          value={hp.max}
          min={LIMITS.hp.min}
          max={LIMITS.hp.max}
          commitOnBlur
          onChange={(max) =>
            update({
              hp: {
                ...hp,
                max,
                current: Math.min(hp.current, effectiveMaxHp({ ...hp, max })),
              },
            })
          }
        />
        <NumberField
          label={t('character.sheet.hpFields.maxBonus')}
          value={bonus}
          min={LIMITS.hp.min}
          max={LIMITS.hp.max}
          commitOnBlur
          onChange={(value) => update({ hp: setMaxHpBonus(hp, value) })}
        />
        <NumberField
          label={t('character.sheet.hpFields.temp')}
          value={hp.temp}
          min={LIMITS.hp.min}
          max={LIMITS.hp.max}
          onChange={(temp) => update({ hp: { ...hp, temp } })}
        />
      </div>
      {bonus > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-ink-400">
            {t('character.sheet.hp.bonusNote', { bonus })}
          </p>
          <Button
            size="sm"
            onClick={() => {
              update({ hp: setMaxHpBonus(hp, 0) });
              setStatus(t('character.sheet.hp.bonusCleared'));
            }}
          >
            <X size={16} aria-hidden="true" />
            {t('character.sheet.hp.clearBonus')}
          </Button>
        </div>
      )}
      {hp.featureSources && (
        <p className="text-xs text-ink-400">
          {t('character.sheet.hp.featureNote', {
            bonus: maxHp - hp.max - bonus,
            sources: hp.featureSources.join(', '),
          })}
        </p>
      )}
      {average !== null && average !== hp.max && (
        <Button
          size="sm"
          className="self-start"
          onClick={() =>
            update({
              hp: {
                ...hp,
                max: average,
                current:
                  hp.current === maxHp
                    ? maxHp - hp.max + average
                    : Math.min(hp.current, maxHp - hp.max + average),
              },
            })
          }
        >
          <Calculator size={16} aria-hidden="true" />
          {t('character.sheet.hp.average', { level: character.level, value: average })}
        </Button>
      )}

      <div
        role="group"
        className="flex flex-col gap-2"
        aria-label={t('character.sheet.hp.changeLabel')}
      >
        <label htmlFor={amountId} className="field-label">
          {t('character.sheet.hpFields.amount')}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <input
            id={amountId}
            type="number"
            inputMode="numeric"
            min={1}
            max={LIMITS.hp.max}
            step={1}
            autoComplete="off"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={amountInvalid || undefined}
            aria-describedby={`${amountId}-help`}
            className="ui-field tabular-nums sm:w-28 sm:flex-none"
          />
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button
              variant="danger"
              disabled={value === null}
              onClick={() => void apply('damage', value!)}
            >
              <Swords size={16} aria-hidden="true" />
              {t('character.sheet.hpFields.damage')}
            </Button>
            <Button
              variant="success"
              disabled={value === null}
              onClick={() => void apply('heal', value!)}
            >
              <Heart size={16} aria-hidden="true" />
              {t('character.sheet.hpFields.heal')}
            </Button>
            <Button
              className="col-span-2"
              disabled={value === null}
              onClick={() => void apply('temp', value!)}
            >
              {t('character.sheet.hpFields.addTemp')}
            </Button>
          </div>
        </div>
        <p
          id={`${amountId}-help`}
          className={`text-xs ${amountInvalid ? 'text-red-300' : 'text-ink-400'}`}
        >
          {amountInvalid
            ? t('character.sheet.validation.range', { min: 1, max: LIMITS.hp.max })
            : t('character.sheet.hp.amountHelp')}
        </p>
      </div>

      {pending && (
        <ConcentrationCheck
          check={pending}
          character={character}
          update={update}
          onDone={(message) => {
            setCheck(null);
            setStatus(message);
          }}
        />
      )}

      {hp.current === 0 && maxHp > 0 && (
        <DeathSaves character={character} update={update} />
      )}

      <div className="flex flex-col gap-2 border-t border-ink-800 pt-3">
        <p className="text-sm text-ink-200">
          {!die
            ? t('character.sheet.hitDice.unknown')
            : pools.length > 1
              ? t('character.sheet.hitDice.summaryMixed', {
                  remaining: remainingDice,
                  total: character.level,
                  dice: pools
                    .map((pool) => t('character.levelUp.dice', { ...pool }))
                    .join(' + '),
                })
              : t('character.sheet.hitDice.summary', {
                  remaining: remainingDice,
                  total: character.level,
                  die,
                })}
        </p>
        <div className="flex flex-wrap gap-2">
          {(pools.length > 1 ? sizes : [die]).map((size) => (
            <Button
              key={size}
              size="sm"
              onClick={() => spendDie(size!)}
              disabled={!size || remainingDice === 0 || hp.current >= maxHp}
            >
              <Dices size={16} aria-hidden="true" />
              {pools.length > 1
                ? t('character.sheet.hitDice.spendSize', { size: size! })
                : t('character.sheet.hitDice.spend')}
            </Button>
          ))}
          <Button size="sm" onClick={() => void rest('short')}>
            <BedDouble size={16} aria-hidden="true" />
            {t('character.sheet.rest.short')}
          </Button>
          <Button size="sm" onClick={() => void rest('long')}>
            <Moon size={16} aria-hidden="true" />
            {t('character.sheet.rest.long')}
          </Button>
        </div>
      </div>

      <p role="status" className="text-sm text-ink-300">
        {status}
      </p>
    </Panel>
  );
}
