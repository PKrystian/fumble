import { useId, useState } from 'react';
import { Dices } from 'lucide-react';
import { ABILITY_KEYS, type AbilityKey } from '@/features/character/model';
import { useRollStore } from '@/features/dice/rollStore';
import { Button, IconButton, Select, TextInput } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { diceText } from '@/features/dice/diceText';
import { useT } from '@/i18n/useT';
import {
  DAMAGE_SCALES,
  parseDc,
  parseFixedDamage,
  parseSaveBonus,
  targetDamage,
  type DamageScale,
} from './areaEffect';
import { signed } from './initiativeRoll';
import { InitiativeDialog } from './InitiativeDialog';
import type { Combatant } from './model';
import { useInitiativeStore } from './store';

interface TargetState {
  selected: boolean;
  bonus: string | null;
  saved: boolean;
  scale: DamageScale;
  rolled?: number;
}

const fresh: TargetState = {
  selected: false,
  bonus: null,
  saved: false,
  scale: 'normal',
};

export function AreaEffectDialog({
  combatants,
  blocked,
  onClose,
  onApplied,
}: {
  combatants: Combatant[];
  blocked: boolean;
  onClose: () => void;
  onApplied: (count: number) => void;
}) {
  const { t, locale } = useT();
  const id = useId();
  const roll = useRollStore((state) => state.roll);
  const updateCombatants = useInitiativeStore((state) => state.updateCombatants);
  const [effect, setEffect] = useState('');
  const [damageText, setDamageText] = useState('');
  const [rolledDamage, setRolledDamage] = useState<number | null>(null);
  const [ability, setAbility] = useState<AbilityKey | ''>('dex');
  const [dcText, setDcText] = useState('');
  const [half, setHalf] = useState(true);
  const [targets, setTargets] = useState<Record<string, TargetState>>({});
  const [attempted, setAttempted] = useState(false);
  const rows = combatants.filter((row) => !row.lair);
  const nameOf = (row: Combatant) => row.name.trim() || t('initiative.unnamed');
  const label = effect.trim() || t('initiative.area.unnamedEffect');
  const total = rolledDamage ?? parseFixedDamage(damageText);
  const dc = parseDc(dcText);
  const state = (row: Combatant) => targets[row.id] ?? fresh;
  const patch = (row: Combatant, change: Partial<TargetState>) =>
    setTargets((current) => ({
      ...current,
      [row.id]: { ...(current[row.id] ?? fresh), ...change },
    }));
  const bonusText = (row: Combatant) => {
    const own = state(row).bonus;
    if (own !== null) return own;
    const value = ability ? row.saves?.[ability] : undefined;
    return value === undefined ? '' : signed(value);
  };
  const chosen = rows.filter((row) => state(row).selected);
  const damageFor = (row: Combatant) =>
    total === null
      ? null
      : targetDamage(total, Boolean(ability) && state(row).saved, half, state(row).scale);
  const dcInvalid = Boolean(ability) && dc === null;

  const rollSaves = () => {
    setAttempted(true);
    if (!ability || dc === null) {
      document.getElementById(id + '-dc')?.focus();
      return;
    }
    const abilityName = t(`character.sheet.abilities.${ability}`);
    const next = { ...targets };
    for (const row of chosen) {
      const bonus = parseSaveBonus(bonusText(row));
      if (bonus === null) continue;
      const outcome = roll(
        `1d20${bonus ? signed(bonus) : ''}`,
        'normal',
        t('initiative.area.saveLabel', { name: nameOf(row), ability: abilityName }),
      );
      if (outcome)
        next[row.id] = {
          ...state(row),
          saved: outcome.total >= dc,
          rolled: outcome.total,
        };
    }
    setTargets(next);
  };

  return (
    <InitiativeDialog
      title={t('initiative.area.title')}
      onClose={onClose}
      draft={[effect, damageText, rolledDamage, ability, dcText, half, targets]}
    >
      <p className="text-sm text-ink-300">{t('initiative.area.intro')}</p>
      <div className="space-y-1">
        <label className="field-label block" htmlFor={id + '-effect'}>
          {t('initiative.area.effect')}
        </label>
        <TextInput
          id={id + '-effect'}
          value={effect}
          maxLength={120}
          placeholder={t('initiative.area.effectPlaceholder')}
          onChange={(event) => setEffect(event.target.value)}
        />
      </div>
      <div className="space-y-1">
        <label className="field-label block" htmlFor={id + '-damage'}>
          {t('initiative.area.damage')}
        </label>
        <div className="flex items-start gap-1">
          <TextInput
            id={id + '-damage'}
            value={damageText}
            maxLength={100}
            placeholder={diceText('8d6', locale)}
            aria-describedby={id + '-damage-hint'}
            aria-invalid={(attempted && total === null) || undefined}
            onChange={(event) => {
              setDamageText(event.target.value);
              setRolledDamage(null);
            }}
          />
          <IconButton
            label={t('initiative.area.rollDamage')}
            disabled={!damageText.trim()}
            onClick={() => {
              const outcome = roll(
                damageText,
                'normal',
                t('initiative.area.damageLabel', { effect: label }),
              );
              setRolledDamage(outcome ? Math.max(0, outcome.total) : null);
            }}
          >
            <Dices size={16} aria-hidden="true" />
          </IconButton>
        </div>
        <p id={id + '-damage-hint'} className="text-xs text-ink-400">
          {total === null
            ? t('initiative.area.damageHint')
            : t('initiative.area.damageTotal', { total })}
        </p>
      </div>
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
        <label className="block min-w-0 space-y-1">
          <span className="field-label">{t('initiative.area.save')}</span>
          <Select
            value={ability}
            onChange={(event) => {
              setAbility(ABILITY_KEYS.find((key) => key === event.target.value) ?? '');
              setTargets((current) =>
                Object.fromEntries(
                  Object.entries(current).map(([key, value]) => [
                    key,
                    { ...fresh, selected: value.selected, scale: value.scale },
                  ]),
                ),
              );
            }}
          >
            <option value="">{t('initiative.area.noSave')}</option>
            {ABILITY_KEYS.map((key) => (
              <option key={key} value={key}>
                {t(`character.sheet.abilities.${key}`)}
              </option>
            ))}
          </Select>
        </label>
        {ability && (
          <div className="min-w-0 space-y-1">
            <label className="field-label block" htmlFor={id + '-dc'}>
              {t('initiative.area.dc')}
            </label>
            <TextInput
              id={id + '-dc'}
              inputMode="numeric"
              value={dcText}
              placeholder="15"
              aria-invalid={(attempted && dcInvalid) || undefined}
              aria-describedby={attempted && dcInvalid ? id + '-dc-error' : undefined}
              onChange={(event) => setDcText(event.target.value)}
            />
            {attempted && dcInvalid && (
              <p id={id + '-dc-error'} className="text-sm text-red-300">
                {t('initiative.area.invalidDc')}
              </p>
            )}
          </div>
        )}
      </div>
      {ability && (
        <label className="flex min-h-10 items-center gap-2 text-sm text-ink-100">
          <input
            type="checkbox"
            className="accent-arcane-500"
            checked={half}
            onChange={(event) => setHalf(event.target.checked)}
          />
          {t('initiative.area.half')}
        </label>
      )}
      <fieldset className="space-y-2">
        <legend className="field-label mb-1">{t('initiative.area.targets')}</legend>
        {rows.map((row) => {
          const own = state(row);
          const name = nameOf(row);
          const damage = damageFor(row);
          const bonusInvalid = parseSaveBonus(bonusText(row)) === null;
          return (
            <div key={row.id} className={panelClass('space-y-2 p-3')}>
              <label className="flex min-h-10 items-center gap-2 text-sm font-semibold text-ink-50">
                <input
                  type="checkbox"
                  className="accent-arcane-500"
                  checked={own.selected}
                  onChange={(event) => patch(row, { selected: event.target.checked })}
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
              </label>
              {own.selected && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {ability && (
                    <>
                      <label className="block min-w-0 space-y-1">
                        <span className="field-label">{t('initiative.area.bonus')}</span>
                        <TextInput
                          size="sm"
                          value={bonusText(row)}
                          placeholder="+0"
                          aria-label={t('initiative.area.bonusFor', { name })}
                          aria-invalid={bonusInvalid || undefined}
                          onChange={(event) => patch(row, { bonus: event.target.value })}
                        />
                      </label>
                      <label className="block min-w-0 space-y-1">
                        <span className="field-label">{t('initiative.area.result')}</span>
                        <Select
                          size="sm"
                          value={own.saved ? 'success' : 'failure'}
                          aria-label={t('initiative.area.resultFor', { name })}
                          onChange={(event) =>
                            patch(row, { saved: event.target.value === 'success' })
                          }
                        >
                          <option value="failure">{t('initiative.area.failure')}</option>
                          <option value="success">{t('initiative.area.success')}</option>
                        </Select>
                      </label>
                    </>
                  )}
                  <label className="block min-w-0 space-y-1">
                    <span className="field-label">{t('initiative.area.scale')}</span>
                    <Select
                      size="sm"
                      value={own.scale}
                      aria-label={t('initiative.area.scaleFor', { name })}
                      onChange={(event) =>
                        patch(row, {
                          scale:
                            DAMAGE_SCALES.find((item) => item === event.target.value) ??
                            'normal',
                        })
                      }
                    >
                      {DAMAGE_SCALES.map((scale) => (
                        <option key={scale} value={scale}>
                          {t('initiative.area.scales.' + scale)}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <p className="col-span-full text-sm text-ink-200">
                    {own.rolled !== undefined && (
                      <span className="mr-2 font-semibold tabular-nums">
                        {t('initiative.area.rolled', { total: own.rolled })}
                      </span>
                    )}
                    {damage === null
                      ? t('initiative.area.noDamage')
                      : row.hpCurrent === null
                        ? t('initiative.area.damageNoHp', { damage })
                        : t('initiative.area.damageHp', {
                            damage,
                            hp: Math.max(0, row.hpCurrent - damage),
                          })}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </fieldset>
      <p className="text-sm text-ink-300" role="status">
        {t('initiative.area.selected', { count: chosen.length })}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        {ability && (
          <Button disabled={!chosen.length} onClick={rollSaves}>
            <Dices size={16} aria-hidden="true" />
            {t('initiative.area.rollSaves')}
          </Button>
        )}
        <Button
          variant="primary"
          disabled={blocked || !chosen.length}
          onClick={() => {
            setAttempted(true);
            if (total === null) {
              document.getElementById(id + '-damage')?.focus();
              return;
            }
            const patches = Object.fromEntries(
              chosen
                .filter((row) => row.hpCurrent !== null)
                .map((row) => [
                  row.id,
                  { hpCurrent: Math.max(0, row.hpCurrent! - damageFor(row)!) },
                ]),
            );
            if (!Object.keys(patches).length || updateCombatants(patches))
              onApplied(Object.keys(patches).length);
          }}
        >
          {t('initiative.area.apply')}
        </Button>
      </div>
    </InitiativeDialog>
  );
}
