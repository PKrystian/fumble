import type { ItemEntry } from '../compendium/types';

export const ITEM_ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type ItemAbility = (typeof ITEM_ABILITIES)[number];

export type ItemMechanics = Pick<
  ItemEntry,
  | 'bonuses'
  | 'bonusWhen'
  | 'saveAbility'
  | 'spellClasses'
  | 'abilityBonuses'
  | 'strength'
  | 'stealth'
  | 'versatile'
  | 'charges'
  | 'container'
  | 'weightless'
  | 'mount'
  | 'ship'
  | 'shots'
>;

const SITUATIONAL_AC = new Set([
  'Arrow-Catching Shield',
  'Banner of the Krig Rune',
  'Defender',
  'Flying Chariot',
  "Pariah's Shield",
  'Platinum Scarf',
  'Quarterstaff of the Acrobat',
  'Rod of Alertness',
  "Tasha's Creeping Keelboat",
  'Teeth of Dahlver-Nar',
  'True-Ice Shards (Dagger)',
  'War Horn of Valor',
]);

const SITUATIONAL_SAVE = new Set([
  'Deck of Wonder',
  'Ioun Stone of Vitality',
  'Leather Golem Armor',
  'Rod of Alertness',
]);

const NO_WEAPON_BONUS = new Set([
  'Banner of the Krig Rune',
  'Bloodrage Greataxe',
  'Bracers of Archery',
  'Deck of Wonder',
  "Donjon's Sundering Sphere",
  'Hammer of Runic Focus',
  'Hide of the Feral Guardian (Awakened)',
  'Hide of the Feral Guardian (Dormant)',
  'Hide of the Feral Guardian (Exalted)',
  "Niko's Mace",
  'Oil of Sharpness',
  'Shield of the Uven Rune',
  'The Infernal Machine of Lum the Mad',
]);

const CONTAINERS = new Set([
  'Barrel',
  'Documancy Satchel',
  "Holly's Handy Haversack",
  'Soul Bag',
  'Wand Sheath',
]);

const UNARMED_ITEMS =
  /^(?:\+\d )?Wraps of Unarmed|^Insignia of Claws$|^Eldritch Claw Tattoo$|^Demon Armor$/;

const FIXED_SAVE: Readonly<Record<string, number>> = {
  'Netherese Ring of Protection': 1,
};

const LASTING_ABILITY =
  /^(?:Potion|Manual|Tome|Book|Deck) of |^Hammer of Thunderbolts$|^Deck /;

const ABILITY_BY_NAME: Readonly<Record<string, ItemAbility>> = {
  Strength: 'str',
  Dexterity: 'dex',
  Constitution: 'con',
  Intelligence: 'int',
  Wisdom: 'wis',
  Charisma: 'cha',
};

type RawValue = Record<string, unknown>;

const isRecord = (value: unknown): value is RawValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function signed(value: unknown): number {
  const amount = typeof value === 'number' ? value : Number.parseInt(String(value), 10);
  return Number.isInteger(amount) ? amount : 0;
}

function plain(entries: unknown): string {
  return (JSON.stringify(entries ?? []) ?? '').replace(
    /\{@\w+ ([^}|]*)[^}]*\}/g,
    (_, shown: string) => shown,
  );
}

function rawBonuses(raw: RawValue, name: string): ItemEntry['bonuses'] {
  const bonuses: NonNullable<ItemEntry['bonuses']> = {};
  const add = (key: keyof typeof bonuses, value: unknown) => {
    const amount = signed(value);
    if (amount) bonuses[key] = amount;
  };
  if (!SITUATIONAL_AC.has(name)) add('ac', raw.bonusAc);
  if (UNARMED_ITEMS.test(name)) add('unarmed', raw.bonusWeapon);
  else if (!NO_WEAPON_BONUS.has(name)) {
    add('attack', signed(raw.bonusWeapon) + signed(raw.bonusWeaponAttack));
    add('damage', signed(raw.bonusWeapon) + signed(raw.bonusWeaponDamage));
  }
  if (!SITUATIONAL_SAVE.has(name)) add('save', FIXED_SAVE[name] ?? raw.bonusSavingThrow);
  add('check', raw.bonusAbilityCheck);
  add('proficiency', raw.bonusProficiencyBonus);
  add('spellAttack', raw.bonusSpellAttack);
  add('spellDc', raw.bonusSpellSaveDc);
  return Object.keys(bonuses).length ? bonuses : undefined;
}

function bonusCondition(text: string): ItemEntry['bonusWhen'] {
  if (
    /if you are wearing no armor and using no shield|if you do not wear armor or use a shield/i.test(
      text,
    )
  )
    return 'unarmored';
  return /bonus to AC if you aren't using a shield/i.test(text) ? 'noShield' : undefined;
}

function rawAbilities(raw: RawValue, name: string): ItemEntry['abilityBonuses'] {
  const ability = raw.ability;
  if (!isRecord(ability) || LASTING_ABILITY.test(name)) return undefined;
  const fixed = isRecord(ability.static) ? ability.static : {};
  const list = ITEM_ABILITIES.flatMap((key) => [
    ...(signed(fixed[key]) > 0
      ? [{ ability: key, value: signed(fixed[key]), set: true as const }]
      : []),
    ...(signed(ability[key]) > 0 ? [{ ability: key, value: signed(ability[key]) }] : []),
  ]);
  return list.length ? list : undefined;
}

function rawCharges(raw: RawValue, text: string): ItemEntry['charges'] {
  const max =
    typeof raw.charges === 'number'
      ? raw.charges
      : Number(/(\d+) charges/i.exec(text)?.[1] ?? 0);
  if (!Number.isInteger(max) || max < 1) return undefined;
  const recharge = String(raw.recharge ?? '');
  const reset =
    recharge === 'restLong'
      ? 'long'
      : recharge === 'restShort'
        ? 'short'
        : /^(?:dawn|dusk|midnight)$/.test(recharge) ||
            (!recharge && /\bdawn\b/i.test(text))
          ? 'dawn'
          : 'none';
  const amount =
    typeof raw.rechargeAmount === 'number'
      ? raw.rechargeAmount < max
        ? String(raw.rechargeAmount)
        : ''
      : (/\{@dice ([^}|]+)/.exec(String(raw.rechargeAmount ?? ''))?.[1] ?? '').replace(
          /\s+/g,
          '',
        );
  return { max, reset, ...(amount && reset !== 'none' ? { regain: amount } : {}) };
}

const SHIP_FIELDS = {
  ac: 'vehAc',
  hp: 'vehHp',
  threshold: 'vehDmgThresh',
  speed: 'vehSpeed',
  crew: 'crew',
  crewMax: 'crewMax',
  passengers: 'capPassenger',
  cargo: 'capCargo',
} as const satisfies Record<keyof NonNullable<ItemEntry['ship']>, string>;

function rawShip(raw: RawValue): ItemEntry['ship'] {
  if (typeof raw.vehSpeed !== 'number') return undefined;
  const values: RawValue = { ...raw, crew: raw.crew ?? raw.crewMin };
  return Object.fromEntries(
    Object.entries(SHIP_FIELDS).flatMap(([key, field]) =>
      typeof values[field] === 'number' ? [[key, values[field]]] : [],
    ),
  );
}

function rawMount(raw: RawValue): ItemEntry['mount'] {
  return typeof raw.speed === 'number' && typeof raw.carryingCapacity === 'number'
    ? { speed: raw.speed, capacity: raw.carryingCapacity }
    : undefined;
}

export function itemMechanics(raw: RawValue): ItemMechanics {
  const name = String(raw.name ?? '');
  const text = plain(raw.entries);
  const bonuses = rawBonuses(raw, name);
  const when = bonuses?.ac ? bonusCondition(text) : undefined;
  const saves = bonuses?.save
    ? /bonus to (\w+) saving throws/i.exec(text)?.[1]
    : undefined;
  const saveAbility = saves
    ? ABILITY_BY_NAME[saves[0]!.toUpperCase() + saves.slice(1).toLowerCase()]
    : undefined;
  const classes =
    bonuses?.spellAttack || bonuses?.spellDc
      ? /(?:DCs? of|for) your (\w+(?:(?:,? and |, )\w+)*) spells/i.exec(text)?.[1]
      : undefined;
  const abilityBonuses = rawAbilities(raw, name);
  const strength = signed(raw.strength);
  const mount = rawMount(raw);
  const ship = rawShip(raw);
  const charges = rawCharges(raw, text);
  const capacity = isRecord(raw.containerCapacity) ? raw.containerCapacity : undefined;
  const weightless =
    capacity?.weightless === true || /regardless of its contents/i.test(text);
  return {
    ...(bonuses ? { bonuses } : {}),
    ...(when ? { bonusWhen: when } : {}),
    ...(saveAbility ? { saveAbility } : {}),
    ...(classes
      ? { spellClasses: classes.split(/,? and |, /).map((entry) => entry.toLowerCase()) }
      : {}),
    ...(abilityBonuses ? { abilityBonuses } : {}),
    ...(strength > 0 ? { strength } : {}),
    ...(raw.stealth === true ? { stealth: true } : {}),
    ...(typeof raw.dmg2 === 'string' && raw.dmg1 && hasVersatile(raw.property)
      ? { versatile: raw.dmg2.replace(/\s+/g, '') }
      : {}),
    ...(charges ? { charges } : {}),
    ...(capacity || weightless || CONTAINERS.has(name) ? { container: true } : {}),
    ...(weightless ? { weightless: true } : {}),
    ...(mount ? { mount } : {}),
    ...(ship ? { ship } : {}),
    ...(typeof raw.reload === 'number' ? { shots: raw.reload } : {}),
  };
}

function hasVersatile(property: unknown): boolean {
  return (
    Array.isArray(property) &&
    property.some((entry) =>
      /^V(?:\||$)/.test(isRecord(entry) ? String(entry.uid ?? '') : String(entry)),
    )
  );
}
