import {
  Backpack,
  BookMarked,
  BookOpen,
  Castle,
  Calculator,
  CalendarClock,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  CircleAlert,
  Coins,
  Crosshair,
  HandCoins,
  Dices,
  Feather,
  Flag,
  FlaskConical,
  Grid3x3,
  Hammer,
  GraduationCap,
  HardDriveDownload,
  IdCard,
  Layers,
  LayoutDashboard,
  LibraryBig,
  ListTree,
  Map as MapIcon,
  Mic,
  MousePointerClick,
  Music,
  Package,
  PawPrint,
  RadioTower,
  Route,
  Skull,
  Store,
  SquareStack,
  ScrollText,
  Shield,
  ShieldCheck,
  Signature,
  Signpost,
  Settings,
  Table2,
  Sparkles,
  Swords,
  UserRound,
  UserRoundCheck,
  UsersRound,
  WandSparkles,
  Webhook,
  type LucideIcon,
  Star,
  HeartPulse,
  GitCompare,
  CircleUserRound,
  Scale,
  Crown,
  Compass,
  Wrench,
} from 'lucide-react';

export type NavAccent = 'arcane' | 'teal' | 'ember' | 'violet' | 'slate';

export interface NavItem {
  labelKey: string;
  descriptionKey: string;
  to: string;
  icon: LucideIcon;
  pinned?: boolean;
}

export interface NavSection {
  titleKey: string;
  accent: NavAccent;
  icon: LucideIcon;
  items: NavItem[];
}

export const navSections: NavSection[] = [
  {
    titleKey: 'nav.sectionPlayer',
    accent: 'arcane',
    icon: CircleUserRound,
    items: [
      {
        labelKey: 'nav.characterSheet',
        descriptionKey: 'home.cards.character',
        to: '/character',
        pinned: true,
        icon: ScrollText,
      },
      {
        labelKey: 'nav.premades',
        descriptionKey: 'home.cards.premades',
        to: '/premade-characters',
        pinned: true,
        icon: UserRoundCheck,
      },
      {
        labelKey: 'nav.guides',
        descriptionKey: 'home.cards.guides',
        to: '/guides',
        icon: Signpost,
      },
      {
        labelKey: 'nav.spellbooks',
        descriptionKey: 'home.cards.spellbooks',
        to: '/spellbooks',
        pinned: true,
        icon: BookOpen,
      },
      {
        labelKey: 'nav.planner',
        descriptionKey: 'home.cards.planner',
        to: '/plans',
        icon: Route,
      },
      {
        labelKey: 'nav.spellCards',
        descriptionKey: 'home.cards.spellCards',
        to: '/spell-cards',
        icon: SquareStack,
      },
      {
        labelKey: 'nav.bastions',
        descriptionKey: 'home.cards.bastions',
        to: '/bastions',
        icon: Castle,
      },
      {
        labelKey: 'nav.crafting',
        descriptionKey: 'home.cards.crafting',
        to: '/crafting',
        icon: Hammer,
      },
      {
        labelKey: 'nav.statgen',
        descriptionKey: 'home.cards.statgen',
        to: '/stat-generator',
        icon: ChartNoAxesColumnIncreasing,
      },
      {
        labelKey: 'nav.backstory',
        descriptionKey: 'home.cards.backstory',
        to: '/backstory',
        icon: Feather,
      },
      {
        labelKey: 'nav.species',
        descriptionKey: 'home.cards.species',
        to: '/compendium/species',
        icon: UserRound,
      },
      {
        labelKey: 'nav.classes',
        descriptionKey: 'home.cards.classes',
        to: '/compendium/classes',
        icon: GraduationCap,
      },
      {
        labelKey: 'nav.backgrounds',
        descriptionKey: 'home.cards.backgrounds',
        to: '/compendium/backgrounds',
        icon: Backpack,
      },
      {
        labelKey: 'nav.feats',
        descriptionKey: 'home.cards.feats',
        to: '/compendium/feats',
        icon: Sparkles,
      },
      {
        labelKey: 'nav.items',
        descriptionKey: 'home.cards.items',
        to: '/compendium/items',
        icon: Package,
      },
      {
        labelKey: 'nav.spells',
        descriptionKey: 'home.cards.spells',
        to: '/compendium/spells',
        pinned: true,
        icon: WandSparkles,
      },
      {
        labelKey: 'nav.homebrew',
        descriptionKey: 'home.cards.homebrew',
        to: '/homebrew',
        icon: FlaskConical,
      },
    ],
  },
  {
    titleKey: 'nav.sectionRules',
    accent: 'teal',
    icon: Scale,
    items: [
      {
        labelKey: 'nav.books',
        descriptionKey: 'home.cards.books',
        to: '/books',
        pinned: true,
        icon: BookMarked,
      },
      {
        labelKey: 'nav.rules',
        descriptionKey: 'home.cards.rules',
        to: '/compendium/rules',
        pinned: true,
        icon: ListTree,
      },
      {
        labelKey: 'nav.conditions',
        descriptionKey: 'home.cards.conditions',
        to: '/compendium/conditions',
        pinned: true,
        icon: CircleAlert,
      },
      {
        labelKey: 'nav.actions',
        descriptionKey: 'home.cards.actions',
        to: '/compendium/actions',
        icon: MousePointerClick,
      },
      {
        labelKey: 'nav.compare',
        descriptionKey: 'home.cards.compare',
        to: '/compare',
        icon: GitCompare,
      },
      {
        labelKey: 'nav.favorites',
        descriptionKey: 'home.cards.favorites',
        to: '/favorites',
        icon: Star,
      },
    ],
  },
  {
    titleKey: 'nav.sectionDm',
    accent: 'violet',
    icon: Crown,
    items: [
      {
        labelKey: 'nav.dmScreen',
        descriptionKey: 'home.cards.dmScreen',
        to: '/dm/screen',
        pinned: true,
        icon: LayoutDashboard,
      },
      {
        labelKey: 'nav.party',
        descriptionKey: 'home.cards.party',
        to: '/dm/party',
        icon: HeartPulse,
      },
      {
        labelKey: 'nav.bestiary',
        descriptionKey: 'home.cards.bestiary',
        to: '/compendium/bestiary',
        pinned: true,
        icon: PawPrint,
      },
      {
        labelKey: 'nav.initiative',
        descriptionKey: 'home.cards.initiative',
        to: '/dm/initiative',
        pinned: true,
        icon: Swords,
      },
      {
        labelKey: 'nav.battleMap',
        descriptionKey: 'home.cards.battleMap',
        to: '/dm/battle-map',
        icon: Grid3x3,
      },
      {
        labelKey: 'nav.encounterCr',
        descriptionKey: 'home.cards.encounter',
        to: '/dm/encounter',
        pinned: true,
        icon: Calculator,
      },
      {
        labelKey: 'nav.monsterBuilder',
        descriptionKey: 'home.cards.monsterBuilder',
        to: '/dm/monster-builder',
        icon: Skull,
      },
      {
        labelKey: 'nav.monsterCards',
        descriptionKey: 'home.cards.monsterCards',
        to: '/dm/monster-cards',
        icon: IdCard,
      },
      {
        labelKey: 'nav.lootGenerator',
        descriptionKey: 'home.cards.loot',
        to: '/dm/loot',
        icon: Coins,
      },
      {
        labelKey: 'nav.treasury',
        descriptionKey: 'home.cards.treasury',
        to: '/dm/treasury',
        icon: HandCoins,
      },
      {
        labelKey: 'nav.shops',
        descriptionKey: 'home.cards.shops',
        to: '/dm/shops',
        icon: Store,
      },
      {
        labelKey: 'nav.names',
        descriptionKey: 'home.cards.names',
        to: '/dm/names',
        icon: Signature,
      },
      {
        labelKey: 'nav.decks',
        descriptionKey: 'home.cards.decks',
        to: '/dm/decks',
        icon: Layers,
      },
      {
        labelKey: 'nav.tables',
        descriptionKey: 'home.cards.tables',
        to: '/dm/tables',
        icon: Table2,
      },
      {
        labelKey: 'nav.soundboard',
        descriptionKey: 'home.cards.soundboard',
        to: '/dm/soundboard',
        icon: Music,
      },
    ],
  },
  {
    titleKey: 'nav.sectionCampaign',
    accent: 'ember',
    icon: Compass,
    items: [
      {
        labelKey: 'nav.wiki',
        descriptionKey: 'home.cards.wiki',
        to: '/wiki',
        icon: Shield,
      },
      {
        labelKey: 'nav.sessionLog',
        descriptionKey: 'home.cards.sessionLog',
        to: '/session-log',
        pinned: true,
        icon: Mic,
      },
      {
        labelKey: 'nav.live',
        descriptionKey: 'home.cards.live',
        to: '/live',
        icon: RadioTower,
      },
      {
        labelKey: 'nav.schedule',
        descriptionKey: 'home.cards.schedule',
        to: '/schedule',
        icon: CalendarClock,
      },
      {
        labelKey: 'nav.calendar',
        descriptionKey: 'home.cards.calendar',
        to: '/calendar',
        icon: CalendarDays,
      },
      {
        labelKey: 'nav.factions',
        descriptionKey: 'home.cards.factions',
        to: '/factions',
        icon: Flag,
      },
      {
        labelKey: 'nav.npcs',
        descriptionKey: 'home.cards.npcs',
        to: '/npcs',
        icon: UsersRound,
      },
      {
        labelKey: 'nav.sessionZero',
        descriptionKey: 'home.cards.sessionZero',
        to: '/session-zero',
        icon: ShieldCheck,
      },
      {
        labelKey: 'nav.campaigns',
        descriptionKey: 'home.cards.campaigns',
        to: '/campaigns',
        pinned: true,
        icon: MapIcon,
      },
    ],
  },
  {
    titleKey: 'nav.sectionUtilities',
    accent: 'slate',
    icon: Wrench,
    items: [
      {
        labelKey: 'nav.diceRoller',
        descriptionKey: 'home.cards.dice',
        to: '/dice',
        pinned: true,
        icon: Dices,
      },
      {
        labelKey: 'nav.dpr',
        descriptionKey: 'home.cards.dpr',
        to: '/damage-calculator',
        icon: Crosshair,
      },
      {
        labelKey: 'nav.data',
        descriptionKey: 'home.cards.data',
        to: '/data',
        pinned: true,
        icon: HardDriveDownload,
      },
      {
        labelKey: 'nav.settings',
        descriptionKey: 'home.cards.settings',
        to: '/settings',
        icon: Settings,
      },
      {
        labelKey: 'nav.discord',
        descriptionKey: 'home.cards.discord',
        to: '/discord',
        icon: Webhook,
      },
    ],
  },
];

export const navAccentText: Record<NavAccent, string> = {
  arcane: 'text-arcane-300',
  teal: 'text-cyan-300',
  violet: 'text-violet-300',
  ember: 'text-ember-400',
  slate: 'text-ink-300',
};

export const compendiumNavItem: NavItem = {
  labelKey: 'nav.compendium',
  descriptionKey: 'home.cards.compendium',
  to: '/compendium',
  icon: LibraryBig,
};

export const allNavItems: NavItem[] = navSections.flatMap((section) => section.items);

export function isCurrent(item: NavItem, rest: string): boolean {
  return rest === item.to || rest.startsWith(`${item.to}/`);
}
