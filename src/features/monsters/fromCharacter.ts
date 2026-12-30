import {
  grantedResistances,
  abilityScore,
  ABILITY_KEYS,
  DAMAGE_TYPES,
  effectiveMaxHp,
  SKILLS,
  armorClass,
  formatModifier,
  initiativeBonus,
  passiveScore,
  proficiencyBonus,
  skillBonus,
  spellAttackBonus,
  spellSaveDc,
  unarmedStrike,
  weaponAttack,
  type Character,
  type DamageType,
  type WeaponStats,
} from '@/features/character/model';
import { calculateCr } from './cr';
import {
  SECTION_LIMIT,
  SHORT_LIMIT,
  TEXT_LIMIT,
  defaultDraft,
  hitPoints,
  sizeOf,
  type MonsterDraft,
  type SectionDraft,
} from './model';

type Translate = (key: string, values?: Record<string, string | number>) => string;

const short = (value: string) => value.trim().slice(0, SHORT_LIMIT);

export function averageDamage(expression: string): number {
  let total = 0;
  for (const match of expression
    .replace(/\s+/g, '')
    .matchAll(/([+-]?)(\d*)d(\d+)|([+-]?\d+)/gi)) {
    if (match[3]) {
      const sign = match[1] === '-' ? -1 : 1;
      total += (sign * ((Number(match[2]) || 1) * (Number(match[3]) + 1))) / 2;
    } else total += Number(match[4]);
  }
  return Math.max(1, Math.floor(total));
}

function spacedDice(expression: string) {
  return expression
    .replace(/([+-])/g, ' $1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function attackCount(character: Character): number {
  const names = character.features.map((feature) => feature.name.toLowerCase());
  const has = (pattern: RegExp) => names.some((name) => pattern.test(name));
  if (has(/three extra attacks|trzy dodatkowe ataki/)) return 4;
  if (has(/two extra attacks|dwa dodatkowe ataki/)) return 3;
  if (has(/extra attack|dodatkowy atak/)) return 2;
  return 1;
}

function section(name: string, text: string): SectionDraft {
  return {
    id: crypto.randomUUID(),
    name: short(name),
    text: text.trim().slice(0, TEXT_LIMIT),
  };
}

const BUILD_CHOICE =
  /^(?:ability score improvement|zwi\u0119kszenie warto\u015bci cech|epic boon|epicki dar)$/i;
const NOTE_LIMIT = 400;

function briefNote(notes: string): string {
  const text = notes.trim();
  if (text.length <= NOTE_LIMIT) return text;
  const head = text.slice(0, NOTE_LIMIT);
  const end = Math.max(
    ...['. ', '.\n', '! ', '? '].map((mark) => head.lastIndexOf(mark)),
  );
  return end > 0 ? head.slice(0, end + 1) : `${head.slice(0, head.lastIndexOf(' '))}...`;
}

const SPELL_DAMAGE = [0, 11, 16, 27, 33, 44, 55, 60, 66, 82];
const FIGHT_ROUNDS = 3;

export function spellDamage(character: Character): number {
  const known = character.spells.some((spell) => spell.level > 0);
  if (!known || !character.spellcastingAbility) return 0;
  const slots = character.spellSlots
    .flatMap(({ level, longRestMax, shortRestMax }) =>
      Array.from({ length: longRestMax + shortRestMax }, () => level),
    )
    .sort((a, b) => b - a)
    .slice(0, FIGHT_ROUNDS);
  const total = slots.reduce((sum, level) => sum + (SPELL_DAMAGE[level] ?? 0), 0);
  return Math.floor(total / FIGHT_ROUNDS);
}

export interface StatblockLabels {
  species: string;
  size?: string;
}

const DAMAGE_WORDS: Readonly<Record<DamageType, RegExp>> = {
  acid: /acid|kwas/i,
  bludgeoning: /bludg|obuch/i,
  cold: /cold|zimn/i,
  fire: /fire|ogi|ogni/i,
  force: /force|moc/i,
  lightning: /lightn|pioru/i,
  necrotic: /necro|nekro/i,
  piercing: /pierc|k\u0142ut/i,
  poison: /poison|truc/i,
  psychic: /psych/i,
  radiant: /radian|promien/i,
  slashing: /slash|siecz/i,
  thunder: /thunder|grom/i,
};

function damageText(text: string, t: Translate): string {
  const type = DAMAGE_TYPES.find((entry) => DAMAGE_WORDS[entry].test(text));
  return type ? t(`monsterBuilder.damageTypes.${type}`) : text.trim();
}

function weaponDistance(weapon: WeaponStats, reach: number, t: Translate): string {
  const range = /\d+(?:\s*\/\s*\d+)?/.exec(weapon.range)?.[0];
  if (weapon.ranged) return range ?? '30';
  return range ? t('npcStatblock.thrown', { reach, range }) : String(reach);
}

export function characterStatblock(
  character: Character,
  labels: StatblockLabels,
  t: Translate,
): MonsterDraft {
  const base = defaultDraft();
  const name = character.name.trim() || t('character.unnamed');
  const abilities = Object.fromEntries(
    ABILITY_KEYS.map((key) => [
      key,
      Math.min(30, Math.max(1, abilityScore(character, key))),
    ]),
  ) as MonsterDraft['abilities'];
  const level = Math.min(100, Math.max(1, character.level));
  const size = /medium|\u015bredni/i.test(labels.size ?? '')
    ? 'Medium'
    : sizeOf(labels.size);
  const maxHp = effectiveMaxHp(character.hp);
  const plain = hitPoints({ ...base, size, hitDice: level, abilities }).average;
  const ac = Math.min(40, Math.max(0, armorClass(character)));
  const weapons = character.inventory.filter((item) => item.weapon);
  const attacks = weapons.map((item) => {
    const weapon = item.weapon!;
    const numbers = weaponAttack(character, weapon, item.bonuses);
    const reach = /reach|zasięg/i.test(weapon.properties) ? 10 : 5;
    return {
      toHit: numbers.toHit,
      average: averageDamage(numbers.damage),
      section: section(
        item.name || t('monsterBuilder.attack.defaultName'),
        t(
          weapon.ranged
            ? 'monsterBuilder.attack.rangedText'
            : 'monsterBuilder.attack.meleeText',
          {
            bonus: numbers.toHit,
            distance: weaponDistance(weapon, reach, t),
            average: averageDamage(numbers.damage),
            dice: spacedDice(numbers.damage),
            type: damageText(weapon.damageType, t),
          },
        ),
      ),
    };
  });
  if (!attacks.length) {
    const unarmed = unarmedStrike(character);
    attacks.push({
      toHit: unarmed.toHit,
      average: averageDamage(unarmed.damage),
      section: section(
        t('npcStatblock.unarmed'),
        t('npcStatblock.unarmedText', {
          bonus: unarmed.toHit,
          average: averageDamage(unarmed.damage),
        }),
      ),
    });
  }
  const count = attackCount(character);
  const best = attacks.reduce((top, attack) =>
    attack.average > top.average ? attack : top,
  );
  const actions: SectionDraft[] = [
    ...(count > 1
      ? [
          section(
            t('npcStatblock.multiattack'),
            t('npcStatblock.multiattackText', { name, count }),
          ),
        ]
      : []),
    ...attacks.map((attack) => attack.section),
  ];

  const dc = spellSaveDc(character);
  const spellAttack = spellAttackBonus(character);
  const spells = character.spells.filter((spell) => spell.name.trim());
  const traits: SectionDraft[] = [];
  if (character.spellcastingAbility && spells.length) {
    const levels = [...new Set(spells.map((spell) => spell.level))].sort((a, b) => a - b);
    const lines = levels.map((spellLevel) => {
      const list = spells
        .filter((spell) => spell.level === spellLevel)
        .map((spell) => spell.name.trim())
        .join(', ');
      const slot = character.spellSlots.find((item) => item.level === spellLevel);
      const slots = (slot?.longRestMax ?? 0) + (slot?.shortRestMax ?? 0);
      return spellLevel === 0
        ? t('npcStatblock.cantrips', { list })
        : t(slots ? 'npcStatblock.spellLevelSlots' : 'npcStatblock.spellLevel', {
            level: spellLevel,
            slots,
            list,
          });
    });
    traits.push(
      section(
        t('npcStatblock.spellcasting'),
        [
          t('npcStatblock.spellcastingText', {
            name,
            ability: t(`character.sheet.abilities.${character.spellcastingAbility}`),
            dc: dc!,
            bonus: spellAttack!,
          }),
          ...lines,
        ].join('\n\n'),
      ),
    );
  }
  for (const feature of character.features)
    if (feature.name.trim() && feature.notes.trim() && !BUILD_CHOICE.test(feature.name))
      traits.push(section(feature.name, briefNote(feature.notes)));

  const passive = passiveScore(character, 'perception');
  const skills = SKILLS.filter(
    (skill) =>
      character.skillProficiencies.includes(skill.id) ||
      character.skillExpertise.includes(skill.id),
  )
    .map(
      (skill) =>
        `${t(`character.sheet.skillNames.${skill.id}`)} ${formatModifier(skillBonus(character, skill))}`,
    )
    .join(', ');
  const speed = [
    t('npcStatblock.speed.walk', { value: character.speed.walk }),
    ...(['swim', 'climb', 'fly'] as const)
      .filter((kind) => character.speed[kind] > 0)
      .map((kind) => t(`npcStatblock.speed.${kind}`, { value: character.speed[kind] })),
  ].join(', ');
  const armor = character.inventory
    .filter((item) => item.armorType && item.equipped)
    .map((item) => item.name.trim())
    .filter(Boolean)
    .join(', ');
  const saves = character.savingThrowProficiencies.filter((key) =>
    ABILITY_KEYS.includes(key),
  );
  const weaponDpr = best.average * count;
  const spellDpr = dc ? spellDamage(character) : 0;
  const bySpells = spellDpr > weaponDpr;
  const dpr = Math.min(1000, Math.max(weaponDpr, spellDpr));
  const estimate = (expected: string) =>
    calculateCr({
      expected,
      hp: maxHp,
      ac,
      dpr,
      attack: best.toHit,
      saveDc: dc ?? base.calc.saveDc,
      useSave: bySpells,
      defense: 'none',
      flying: character.speed.fly > 0,
      saves: saves.length,
      magicResistance: false,
      legendaryResistance: 0,
    }).final.cr;
  const cr = estimate(estimate('1'));

  return {
    ...base,
    name: short(name),
    size,
    creatureType: short(
      labels.species
        ? t('npcStatblock.humanoidOf', { species: labels.species })
        : t('npcStatblock.humanoid'),
    ),
    acNote: short(armor),
    speed: short(speed),
    skills: short(skills),
    resistances: short(
      [
        ...grantedResistances(character).map(({ type }) =>
          t(`character.sheet.damageTypes.${type}`),
        ),
        character.defenses.trim(),
      ]
        .filter(Boolean)
        .join(', '),
    ),
    senses: short(t('npcStatblock.passive', { value: passive })),
    languages: short(character.languages),
    ac,
    hitDice: level,
    hpExtra: Math.min(1000, Math.max(-1000, maxHp - plain)),
    abilities,
    saves: [...new Set(saves)],
    cr,
    initiative: Math.min(60, Math.max(-20, initiativeBonus(character))),
    proficiency: Math.min(20, Math.max(0, proficiencyBonus(character))),
    sections: {
      ...base.sections,
      traits: traits.slice(0, SECTION_LIMIT),
      actions: actions.slice(0, SECTION_LIMIT),
    },
    calc: {
      ...base.calc,
      dpr,
      useSave: bySpells,
      attack: Math.min(30, Math.max(-5, best.toHit)),
      saveDc: Math.min(40, dc ?? base.calc.saveDc),
      flying: character.speed.fly > 0,
    },
  };
}
