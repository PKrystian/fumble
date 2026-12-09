import { Navigate, createBrowserRouter } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import type { ComponentType } from 'react';
import { LocaleEntryLayout } from '@/app/layout/LocaleEntryLayout';
import { LocaleLayout } from '@/app/layout/LocaleLayout';
import { RouteErrorPage } from '@/app/RouteErrorPage';
import { RouterFallback } from '@/app/RouterFallback';
import { HomePage } from '@/features/home/HomePage';

function lazyComponent<T extends Record<string, unknown>>(
  load: () => Promise<T>,
  name: keyof T,
): () => Promise<{ Component: ComponentType }> {
  return async () => ({ Component: (await load())[name] as ComponentType });
}

const appRouteChildren: RouteObject[] = [
  { index: true, element: <HomePage /> },
  {
    path: 'site-map',
    lazy: lazyComponent(() => import('@/features/legal/SiteMapPage'), 'SiteMapPage'),
  },
  {
    path: 'changelog',
    lazy: lazyComponent(() => import('@/features/legal/ChangelogPage'), 'ChangelogPage'),
  },
  {
    path: 'character',
    lazy: lazyComponent(
      () => import('@/features/character/CharacterListPage'),
      'CharacterListPage',
    ),
  },
  {
    path: 'character/new',
    lazy: lazyComponent(() => import('@/features/creator/CreatorPage'), 'CreatorPage'),
  },
  {
    path: 'character/:id',
    lazy: lazyComponent(
      () => import('@/features/character/CharacterSheetPage'),
      'CharacterSheetPage',
    ),
  },
  {
    path: 'spellbooks',
    lazy: lazyComponent(
      () => import('@/features/spellbook/SpellbookListPage'),
      'SpellbookListPage',
    ),
  },
  {
    path: 'spellbooks/:id',
    lazy: lazyComponent(
      () => import('@/features/spellbook/SpellbookPage'),
      'SpellbookPage',
    ),
  },
  {
    path: 'plans',
    lazy: lazyComponent(
      () => import('@/features/planner/PlansListPage'),
      'PlansListPage',
    ),
  },
  {
    path: 'plans/:id',
    lazy: lazyComponent(() => import('@/features/planner/PlanPage'), 'PlanPage'),
  },
  {
    path: 'print/:category/:id',
    lazy: lazyComponent(
      () => import('@/features/print/CompendiumPrintPage'),
      'CompendiumPrintPage',
    ),
  },
  {
    path: 'print/:category/:id/:subclass',
    lazy: lazyComponent(
      () => import('@/features/print/CompendiumPrintPage'),
      'CompendiumPrintPage',
    ),
  },
  {
    path: 'spell-cards',
    lazy: lazyComponent(
      () => import('@/features/print/SpellCardsPage'),
      'SpellCardsPage',
    ),
  },
  {
    path: 'crafting',
    lazy: lazyComponent(() => import('@/features/crafting/CraftingPage'), 'CraftingPage'),
  },
  {
    path: 'bastions',
    lazy: lazyComponent(
      () => import('@/features/bastion/BastionListPage'),
      'BastionListPage',
    ),
  },
  {
    path: 'bastions/:id',
    lazy: lazyComponent(() => import('@/features/bastion/BastionPage'), 'BastionPage'),
  },
  {
    path: 'stat-generator',
    lazy: lazyComponent(() => import('@/features/statgen/StatgenPage'), 'StatgenPage'),
  },
  {
    path: 'backstory',
    lazy: lazyComponent(
      () => import('@/features/generators/BackstoryPage'),
      'BackstoryPage',
    ),
  },
  {
    path: 'compendium',
    lazy: lazyComponent(
      () => import('@/features/compendium/CompendiumPage'),
      'CompendiumPage',
    ),
  },
  {
    path: 'compendium/:category',
    lazy: lazyComponent(
      () => import('@/features/compendium/CompendiumPage'),
      'CompendiumPage',
    ),
  },
  {
    path: 'compendium/:category/:id',
    lazy: lazyComponent(
      () => import('@/features/compendium/CompendiumPage'),
      'CompendiumPage',
    ),
  },
  {
    path: 'compendium/:category/:id/:subclass',
    lazy: lazyComponent(
      () => import('@/features/compendium/CompendiumPage'),
      'CompendiumPage',
    ),
  },
  {
    path: 'homebrew',
    lazy: lazyComponent(() => import('@/features/homebrew/HomebrewPage'), 'HomebrewPage'),
  },
  {
    path: 'guides/first-character',
    lazy: lazyComponent(
      () => import('@/features/guides/FirstCharacterGuidePage'),
      'FirstCharacterGuidePage',
    ),
  },
  {
    path: 'guides',
    lazy: lazyComponent(() => import('@/features/guides/GuidesPage'), 'GuidesPage'),
  },
  {
    path: 'guides/:slug',
    lazy: lazyComponent(
      () => import('@/features/guides/GuideArticlePage'),
      'GuideArticlePage',
    ),
  },
  {
    path: 'premade-characters',
    lazy: lazyComponent(() => import('@/features/guides/PremadesPage'), 'PremadesPage'),
  },
  {
    path: 'premade-characters/:id',
    lazy: lazyComponent(() => import('@/features/guides/PremadePage'), 'PremadePage'),
  },
  {
    path: 'compare',
    lazy: lazyComponent(
      () => import('@/features/compare/CompareIndexPage'),
      'CompareIndexPage',
    ),
  },
  {
    path: 'compare/:category/:id',
    lazy: lazyComponent(() => import('@/features/compare/ComparePage'), 'ComparePage'),
  },
  {
    path: 'favorites',
    lazy: lazyComponent(
      () => import('@/features/bookmarks/FavoritesPage'),
      'FavoritesPage',
    ),
  },
  {
    path: 'settings',
    lazy: lazyComponent(() => import('@/features/settings/SettingsPage'), 'SettingsPage'),
  },
  {
    path: 'campaigns',
    lazy: lazyComponent(
      () => import('@/features/campaign/CampaignsPage'),
      'CampaignsPage',
    ),
  },
  {
    path: 'fumble-homebrew',
    lazy: lazyComponent(
      () => import('@/features/homebrew/FumbleHomebrewPage'),
      'FumbleHomebrewPage',
    ),
  },
  {
    path: 'books',
    lazy: lazyComponent(() => import('@/features/books/BooksPage'), 'BooksPage'),
  },
  {
    path: 'books/:id',
    lazy: lazyComponent(
      () => import('@/features/books/BookReaderPage'),
      'BookReaderPage',
    ),
  },
  {
    path: 'books/:id/:chapter',
    lazy: lazyComponent(
      () => import('@/features/books/BookReaderPage'),
      'BookReaderPage',
    ),
  },
  {
    path: 'dice',
    lazy: lazyComponent(() => import('@/features/dice/DiceRollerPage'), 'DiceRollerPage'),
  },
  {
    path: 'damage-calculator',
    lazy: lazyComponent(() => import('@/features/dpr/DprPage'), 'DprPage'),
  },
  {
    path: 'data',
    lazy: lazyComponent(
      () => import('@/features/data/DataManagementPage'),
      'DataManagementPage',
    ),
  },
  {
    path: 'session-log',
    lazy: lazyComponent(
      () => import('@/features/session-log/SessionLogPage'),
      'SessionLogPage',
    ),
  },
  {
    path: 'discord',
    lazy: lazyComponent(() => import('@/features/discord/DiscordPage'), 'DiscordPage'),
  },
  {
    path: 'live',
    lazy: lazyComponent(() => import('@/features/live/LivePage'), 'LivePage'),
  },
  {
    path: 'schedule',
    lazy: lazyComponent(() => import('@/features/schedule/SchedulePage'), 'SchedulePage'),
  },
  {
    path: 'calendar',
    lazy: lazyComponent(() => import('@/features/calendar/CalendarPage'), 'CalendarPage'),
  },
  {
    path: 'factions',
    lazy: lazyComponent(() => import('@/features/factions/FactionsPage'), 'FactionsPage'),
  },
  {
    path: 'npcs',
    lazy: lazyComponent(() => import('@/features/npcs/NpcsPage'), 'NpcsPage'),
  },
  {
    path: 'session-zero',
    lazy: lazyComponent(
      () => import('@/features/safety/SessionZeroPage'),
      'SessionZeroPage',
    ),
  },
  {
    path: 'share',
    lazy: lazyComponent(() => import('@/features/share/SharePage'), 'SharePage'),
  },
  {
    path: 'dm/party',
    lazy: lazyComponent(() => import('@/features/party/PartyPage'), 'PartyPage'),
  },
  {
    path: 'dm/initiative',
    lazy: lazyComponent(
      () => import('@/features/initiative/InitiativeTrackerPage'),
      'InitiativeTrackerPage',
    ),
  },
  {
    path: 'dm/initiative/players',
    lazy: lazyComponent(
      () => import('@/features/initiative/InitiativePlayerScreen'),
      'InitiativePlayerScreen',
    ),
  },
  {
    path: 'dm/battle-map',
    lazy: lazyComponent(
      () => import('@/features/battlemap/BattleMapPage'),
      'BattleMapPage',
    ),
  },
  {
    path: 'dm/battle-map/players',
    lazy: lazyComponent(
      () => import('@/features/battlemap/BattleMapPlayerScreen'),
      'BattleMapPlayerScreen',
    ),
  },
  {
    path: 'dm/loot',
    lazy: lazyComponent(
      () => import('@/features/dm/LootGeneratorPage'),
      'LootGeneratorPage',
    ),
  },
  {
    path: 'dm/names',
    lazy: lazyComponent(
      () => import('@/features/generators/NameGeneratorPage'),
      'NameGeneratorPage',
    ),
  },
  {
    path: 'dm/decks',
    lazy: lazyComponent(
      () => import('@/features/generators/DeckDrawPage'),
      'DeckDrawPage',
    ),
  },
  {
    path: 'dm/screen',
    lazy: lazyComponent(() => import('@/features/dmscreen/DmScreenPage'), 'DmScreenPage'),
  },
  {
    path: 'dm/tables',
    lazy: lazyComponent(
      () => import('@/features/tables/TablesListPage'),
      'TablesListPage',
    ),
  },
  {
    path: 'dm/tables/:id',
    lazy: lazyComponent(() => import('@/features/tables/TablePage'), 'TablePage'),
  },
  {
    path: 'dm/treasury',
    lazy: lazyComponent(() => import('@/features/treasury/TreasuryPage'), 'TreasuryPage'),
  },
  {
    path: 'dm/shops',
    lazy: lazyComponent(() => import('@/features/shops/ShopsPage'), 'ShopsPage'),
  },
  {
    path: 'dm/monster-builder',
    lazy: lazyComponent(
      () => import('@/features/monsters/MonsterBuilderPage'),
      'MonsterBuilderPage',
    ),
  },
  {
    path: 'dm/monster-cards',
    lazy: lazyComponent(
      () => import('@/features/print/MonsterCardsPage'),
      'MonsterCardsPage',
    ),
  },
  {
    path: 'dm/encounter',
    lazy: lazyComponent(
      () => import('@/features/dm/EncounterCalculatorPage'),
      'EncounterCalculatorPage',
    ),
  },
  {
    path: 'dm/soundboard',
    lazy: lazyComponent(
      () => import('@/features/soundboard/SoundboardPage'),
      'SoundboardPage',
    ),
  },
  {
    path: 'wiki',
    lazy: lazyComponent(() => import('@/features/wiki/WikiPage'), 'WikiPage'),
  },
  {
    path: 'wiki/:campaignId/map',
    lazy: lazyComponent(
      () => import('@/features/campaign-map/CampaignMapPage'),
      'CampaignMapPage',
    ),
  },
  {
    path: 'wiki/:campaignId/:slug',
    lazy: lazyComponent(() => import('@/features/wiki/WikiPage'), 'WikiPage'),
  },
  {
    path: 'wiki/:campaignId',
    lazy: lazyComponent(() => import('@/features/wiki/WikiPage'), 'WikiPage'),
  },
  {
    path: 'legal',
    lazy: lazyComponent(() => import('@/features/legal/LegalPages'), 'LegalOverviewPage'),
  },
  {
    path: 'legal/privacy',
    lazy: lazyComponent(() => import('@/features/legal/LegalPages'), 'PrivacyPage'),
  },
  {
    path: 'legal/connections',
    lazy: lazyComponent(() => import('@/features/legal/LegalPages'), 'ConnectionsPage'),
  },
  {
    path: 'legal/terms',
    lazy: lazyComponent(() => import('@/features/legal/LegalPages'), 'TermsPage'),
  },
  {
    path: 'legal/licenses',
    lazy: lazyComponent(() => import('@/features/legal/LegalPages'), 'LicensesPage'),
  },
  {
    path: 'legal/accessibility',
    lazy: lazyComponent(() => import('@/features/legal/LegalPages'), 'AccessibilityPage'),
  },
  {
    path: 'legal/contact',
    lazy: lazyComponent(() => import('@/features/legal/LegalPages'), 'ContactPage'),
  },
  {
    path: '*',
    lazy: lazyComponent(() => import('@/features/NotFoundPage'), 'NotFoundPage'),
  },
];

const guardedChildren: RouteObject[] = [
  { errorElement: <RouteErrorPage />, children: appRouteChildren },
];

export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <LocaleEntryLayout />,
      hydrateFallbackElement: <RouterFallback />,
      children: guardedChildren,
    },
    {
      path: '/pl',
      element: <LocaleLayout locale="pl" />,
      hydrateFallbackElement: <RouterFallback />,
      children: guardedChildren,
    },

    { path: '*', element: <Navigate to="/" replace /> },
  ],
  { basename: import.meta.env.BASE_URL },
);
