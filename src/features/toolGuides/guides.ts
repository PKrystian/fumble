export const TOOL_GUIDE_PATHS = {
  '/character': 'characters',
  '/character/new': 'creator',
  '/spellbooks': 'spellbooks',
  '/plans': 'planner',
  '/spell-cards': 'spellCards',
  '/crafting': 'crafting',
  '/bastions': 'bastions',
  '/stat-generator': 'statgen',
  '/backstory': 'backstory',
  '/campaigns': 'campaigns',
  '/dice': 'dice',
  '/damage-calculator': 'dpr',
  '/discord': 'discord',
  '/live': 'live',
  '/schedule': 'schedule',
  '/session-log': 'sessionLog',
  '/homebrew': 'homebrew',
  '/data': 'data',
  '/npcs': 'npcs',
  '/session-zero': 'sessionZero',
  '/factions': 'factions',
  '/calendar': 'calendar',
  '/dm/battle-map': 'battleMap',
  '/dm/initiative': 'initiative',
  '/dm/party': 'party',
  '/dm/soundboard': 'soundboard',
  '/dm/loot': 'loot',
  '/dm/treasury': 'treasury',
  '/dm/shops': 'shops',
  '/dm/names': 'names',
  '/dm/decks': 'decks',
  '/dm/screen': 'dmScreen',
  '/dm/tables': 'tables',
  '/dm/encounter': 'encounter',
  '/dm/monster-builder': 'monsterBuilder',
  '/dm/monster-cards': 'monsterCards',
} as const;

export type ToolGuideId = (typeof TOOL_GUIDE_PATHS)[keyof typeof TOOL_GUIDE_PATHS];

export const TOOL_GUIDE_STEPS = [1, 2, 3, 4] as const;
export const TOOL_GUIDE_QUESTIONS = [1, 2, 3] as const;

export function toolGuideFor(path: string): ToolGuideId | undefined {
  const normalized = path.replace(/\/+$/, '') || '/';
  return TOOL_GUIDE_PATHS[normalized as keyof typeof TOOL_GUIDE_PATHS];
}

export function toolGuideKeys(id: ToolGuideId): string[] {
  const base = `toolGuides.items.${id}`;
  return [
    `${base}.name`,
    `${base}.intro`,
    ...TOOL_GUIDE_STEPS.map((step) => `${base}.step${step}`),
    ...TOOL_GUIDE_QUESTIONS.flatMap((question) => [
      `${base}.q${question}`,
      `${base}.a${question}`,
    ]),
  ];
}
