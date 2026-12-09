export interface GuideArticle {
  sections: readonly string[];
  links: Readonly<Record<string, string>>;
  actions: ReadonlyArray<{ key: string; to: string }>;
}

export const GUIDE_ARTICLES = {
  'first-session-dm': {
    sections: ['prepare', 'sessionZero', 'rolls', 'combat', 'improvise', 'ending'],
    links: {
      prepare: '/books',
      sessionZero: '/session-zero',
      rolls: '/compendium/rules/difficulty-class',
      combat: '/dm/initiative',
      improvise: '/dm/names',
      ending: '/session-log',
    },
    actions: [
      { key: 'screen', to: '/dm/screen' },
      { key: 'encounter', to: '/dm/encounter' },
    ],
  },
  'choosing-a-class': {
    sections: ['role', 'simple', 'martial', 'skills', 'support', 'casters', 'party'],
    links: {
      simple: '/compendium/classes',
      party: '/premade-characters',
    },
    actions: [
      { key: 'premades', to: '/premade-characters' },
      { key: 'creator', to: '/character/new' },
    ],
  },
  'ability-checks-and-saving-throws': {
    sections: [
      'd20',
      'checks',
      'dc',
      'advantage',
      'saves',
      'attacks',
      'passive',
      'inspiration',
    ],
    links: {
      d20: '/compendium/rules/d20-test',
      checks: '/compendium/rules/ability-check',
      dc: '/compendium/rules/difficulty-class',
      advantage: '/compendium/rules/advantage',
      saves: '/compendium/rules/saving-throw',
      attacks: '/compendium/rules/critical-hit',
      passive: '/compendium/rules/passive-perception',
      inspiration: '/compendium/rules/heroic-inspiration',
    },
    actions: [
      { key: 'dice', to: '/dice' },
      { key: 'rules', to: '/compendium/rules' },
    ],
  },
} as const satisfies Record<string, GuideArticle>;

export type GuideSlug = keyof typeof GUIDE_ARTICLES;

export const GUIDE_SLUGS = Object.keys(GUIDE_ARTICLES) as GuideSlug[];

export function isGuideSlug(value: string | undefined): value is GuideSlug {
  return value !== undefined && Object.hasOwn(GUIDE_ARTICLES, value);
}

export const GUIDE_LIST = [
  { to: '/guides/first-character', key: 'guides.first' },
  ...GUIDE_SLUGS.map((slug) => ({
    to: `/guides/${slug}`,
    key: `guides.articles.${slug}`,
  })),
  { to: '/premade-characters', key: 'guides.premades' },
] as const;
