const LABELS: Record<string, string> = {
  'fumble-campaign-profiles': 'nav.campaigns',
  'fumble-decks': 'nav.decks',
  'fumble-backstory': 'nav.backstory',
  'fumble-monster-builder': 'nav.monsterBuilder',
  'fumble-dpr': 'nav.dpr',
  'fumble-statgen': 'nav.statgen',
  'fumble-dm-screen': 'nav.dmScreen',
  'fumble-battle-map': 'nav.battleMap',
  'fumble-bookmarks': 'nav.favorites',
  'fumble-session-zero': 'nav.sessionZero',
  'fumble-shops': 'nav.shops',
  'fumble-schedule': 'nav.schedule',
  'fumble-creator': 'creator.title',
  'fumble-npcs': 'nav.npcs',
  'fumble-treasury': 'nav.treasury',
  'fumble-factions': 'nav.factions',
  'fumble-calendar': 'nav.calendar',
  'fumble-custom-rolls': 'nav.diceRoller',
};

export function keptLabelKey(key: string): string | undefined {
  return LABELS[key];
}
