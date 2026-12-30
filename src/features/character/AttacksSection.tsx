import { diceText } from '@/features/dice/diceText';
import { Dices, Zap } from 'lucide-react';
import { Button, IconButton } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { attackRows } from './attacks';
import { FormActions } from './FormActions';
import { useFormActions } from './useFormActions';
import { activeForm, type Character } from './model';
import { RollValue } from './sections';
import { useSheetRoll } from './rolls';

export function AttacksSection({ character }: { character: Character }) {
  const { t, locale } = useT();
  const { rollCheck, rollExpression } = useSheetRoll(character, t('character.unnamed'));
  const rows = attackRows(character, t);
  const form = activeForm(character);
  const formActions = useFormActions(form);
  if (form && formActions.length)
    return <FormActions form={form} actions={formActions} />;

  return (
    <section className="flex flex-col gap-2" aria-labelledby="sheet-attacks-title">
      <h3 id="sheet-attacks-title" className="text-sm font-semibold text-ink-200">
        {t('character.sheet.attacks.title')}
      </h3>
      <ul className="flex flex-col gap-2">
        {rows.map(({ id, name, attack, damageType, details }) => {
          const damage = [diceText(attack.damage, locale), damageType]
            .filter(Boolean)
            .join(' ');
          return (
            <li
              key={id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-ink-700 p-3"
            >
              <div className="min-w-0 flex-[1_1_12rem]">
                <p className="font-semibold text-ink-50 [overflow-wrap:anywhere]">
                  {name}
                </p>
                <p className="text-xs text-ink-400 [overflow-wrap:anywhere]">
                  {[t(`character.sheet.abilities.${attack.ability}`), ...details].join(
                    ', ',
                  )}
                </p>
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <RollValue
                  label={t('character.sheet.attacks.attackWith', { name })}
                  bonus={attack.toHit}
                  onRoll={() =>
                    rollCheck(
                      t('character.sheet.attacks.attackWith', { name }),
                      attack.toHit,
                      { target: 'attack', ability: attack.ability },
                    )
                  }
                />
                <Button
                  size="sm"
                  aria-label={t('character.sheet.attacks.damageFor', { name, damage })}
                  onClick={() =>
                    rollExpression(
                      attack.damage,
                      t('character.sheet.attacks.damageFor', { name, damage }),
                    )
                  }
                >
                  <Dices size={16} aria-hidden="true" />
                  {damage}
                </Button>
                {(['twoHanded', 'thrown'] as const).map((kind) => {
                  const extra = kind === 'thrown' ? attack.thrown : attack.versatile;
                  if (!extra) return null;
                  const label = t(`character.sheet.attacks.${kind}For`, {
                    name,
                    damage: diceText(extra.damage, locale),
                  });
                  return (
                    <Button
                      key={kind}
                      size="sm"
                      aria-label={label}
                      onClick={() => rollExpression(extra.damage, label)}
                    >
                      <Dices size={16} aria-hidden="true" />
                      {t(`character.sheet.attacks.${kind}`, {
                        damage: diceText(extra.damage, locale),
                      })}
                    </Button>
                  );
                })}
                <IconButton
                  size="sm"
                  label={t('character.sheet.attacks.criticalFor', { name })}
                  onClick={() =>
                    rollExpression(
                      attack.critical,
                      t('character.sheet.attacks.criticalFor', { name }),
                    )
                  }
                >
                  <Zap size={16} aria-hidden="true" />
                </IconButton>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-ink-400">{t('character.sheet.attacks.hint')}</p>
    </section>
  );
}
