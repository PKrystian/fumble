export const PREMADE_CLASSES = [
  'barbarian',
  'bard',
  'cleric',
  'druid',
  'fighter',
  'monk',
  'paladin',
  'ranger',
  'rogue',
  'sorcerer',
  'warlock',
  'wizard',
] as const;

export type PremadeId = (typeof PREMADE_CLASSES)[number];

export const PREMADE_NAMES: Readonly<Record<PremadeId, string>> = {
  barbarian: 'Brakka',
  bard: 'Melis',
  cleric: 'Thora',
  druid: 'Faelar',
  fighter: 'Ruk',
  monk: 'Sena',
  paladin: 'Kava',
  ranger: 'Lirael',
  rogue: 'Pip',
  sorcerer: 'Vyrex',
  warlock: 'Nyx',
  wizard: 'Elara',
};
