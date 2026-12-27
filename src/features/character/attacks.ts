import type { useT } from '@/i18n/useT';
import {
  hasMastery,
  unarmedStrike,
  weaponAttack,
  type Character,
  type WeaponAttack,
} from './model';

export interface AttackRow {
  id: string;
  name: string;
  attack: WeaponAttack;
  damageType: string;
  details: string[];
}

export function attackRows(
  character: Character,
  t: ReturnType<typeof useT>['t'],
): AttackRow[] {
  const unarmed = unarmedStrike(character);
  const weapons = character.inventory.flatMap((item) =>
    item.weapon && item.equipped
      ? [
          {
            item,
            weapon: item.weapon,
            attack: weaponAttack(character, item.weapon, item.bonuses),
          },
        ]
      : [],
  );
  return [
    ...weapons.map(({ item, weapon, attack }) => ({
      id: item.id,
      name: item.name.trim() || t('character.sheet.rows.unnamed'),
      attack,
      damageType: weapon.damageType,
      details: [
        weapon.range.replace(/ ft\.$/, ` ${t('character.sheet.attacks.feet')}`),
        weapon.properties,
        weapon.mastery && hasMastery(character, item)
          ? t('character.sheet.attacks.mastery', { mastery: weapon.mastery })
          : '',
        weapon.proficient ? '' : t('character.sheet.attacks.notProficient'),
        ...(attack.sources ?? []),
      ].filter(Boolean),
    })),
    {
      id: 'unarmed',
      name: t('character.sheet.attacks.unarmed'),
      attack: unarmed,
      damageType: t(`character.sheet.damageTypes.${unarmed.damageType ?? 'bludgeoning'}`),
      details: [],
    },
  ];
}
