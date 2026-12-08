import { Dices, Zap } from 'lucide-react';
import { Button, IconButton } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { unarmedStrike, weaponAttack, type Character, type WeaponAttack } from './model';
import { RollValue } from './sections';
import { useSheetRoll } from './rolls';

interface AttackRow {
  id: string;
  name: string;
  attack: WeaponAttack;
  damageType: string;
  details: string[];
}

export function AttacksSection({ character }: { character: Character }) {
  const { t } = useT();
  const { rollCheck, rollExpression } = useSheetRoll(character, t('character.unnamed'));
  const rows: AttackRow[] = [
    ...character.inventory.flatMap((item) =>
      item.weapon && item.equipped
        ? [
            {
              id: item.id,
              name: item.name.trim() || t('character.sheet.rows.unnamed'),
              attack: weaponAttack(character, item.weapon, item.bonuses),
              damageType: item.weapon.damageType,
              details: [
                item.weapon.range,
                item.weapon.properties,
                item.weapon.mastery &&
                  t('character.sheet.attacks.mastery', { mastery: item.weapon.mastery }),
                item.weapon.proficient ? '' : t('character.sheet.attacks.notProficient'),
              ].filter(Boolean),
            },
          ]
        : [],
    ),
    {
      id: 'unarmed',
      name: t('character.sheet.attacks.unarmed'),
      attack: unarmedStrike(character),
      damageType: t('character.sheet.attacks.bludgeoning'),
      details: [],
    },
  ];

  return (
    <section className="flex flex-col gap-2" aria-labelledby="sheet-attacks-title">
      <h3 id="sheet-attacks-title" className="text-sm font-semibold text-ink-200">
        {t('character.sheet.attacks.title')}
      </h3>
      <ul className="flex flex-col gap-2">
        {rows.map(({ id, name, attack, damageType, details }) => {
          const damage = [attack.damage, damageType].filter(Boolean).join(' ');
          return (
            <li
              key={id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-ink-700 p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink-50 [overflow-wrap:anywhere]">
                  {name}
                </p>
                <p className="text-xs text-ink-400 [overflow-wrap:anywhere]">
                  {[t(`character.sheet.abilities.${attack.ability}`), ...details].join(
                    ', ',
                  )}
                </p>
              </div>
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
                <Dices size={14} aria-hidden="true" />
                {damage}
              </Button>
              <IconButton
                size="sm"
                variant="ghost"
                label={t('character.sheet.attacks.criticalFor', { name })}
                onClick={() =>
                  rollExpression(
                    attack.critical,
                    t('character.sheet.attacks.criticalFor', { name }),
                  )
                }
              >
                <Zap size={14} aria-hidden="true" />
              </IconButton>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-ink-400">{t('character.sheet.attacks.hint')}</p>
    </section>
  );
}
