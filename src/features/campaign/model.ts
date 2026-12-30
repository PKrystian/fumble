import type { CompendiumCategoryId, CompendiumEntryBase } from '@/data/compendium/types';
import {
  isAdventureSource,
  isUaSource,
  sourceEdition,
  sourceName,
} from '@/data/compendium/sources';
import sourceNames from '@/data/generated/sources.json';
import {
  FUMBLE_CAMPAIGNS,
  type FumbleCampaignId,
} from '@/features/homebrew/fumbleCampaigns';
import { fumbleExtras } from '@/features/homebrew/fumbleExtras';
import { HOMEBREW_SOURCE, isHomebrew } from '@/features/homebrew/store';
import type { ContentMode } from '@/features/ui/contentModeStore';
import type { Locale } from '@/i18n/locales';

export const CAMPAIGNS_KEY = 'fumble-campaign-profiles';
export const CAMPAIGNS_VERSION = 1;
export const LEGACY_VISIBILITY_KEY = 'fumble-homebrew-visibility';
export const PROFILE_LIMIT = 50;
export const BLOCKED_LIMIT = 500;
export const NAME_LIMIT = 80;
export const NOTES_LIMIT = 2000;
export const EXAMPLE_PREFIX = 'example-';

export interface BlockedEntry {
  id: string;
  name: string;
  category: CompendiumCategoryId;
}

export interface CampaignProfile {
  id: string;
  name: string;
  notes: string;
  edition: ContentMode;
  sources: string[] | null;
  extras: FumbleCampaignId[];
  extraCategories: CompendiumCategoryId[] | null;
  blocked: BlockedEntry[];
  multiclass: boolean;
  updatedAt: number;
}

export interface CampaignsData {
  profiles: CampaignProfile[];
  activeId: string | null;
  priorMode?: ContentMode | undefined;
}

export type ProfileFields = Omit<CampaignProfile, 'id' | 'updatedAt'>;

export type SourceGroup = '2024' | '2014' | 'adventures' | 'ua';

export const SOURCE_GROUPS: SourceGroup[] = ['2024', '2014', 'adventures', 'ua'];

export const ALL_SOURCES = Object.keys(sourceNames).filter(
  (code) => code !== HOMEBREW_SOURCE,
);

const EXTRA_CATEGORY_IDS = new Set(fumbleExtras.map((item) => item.category));
const CAMPAIGN_IDS = new Set<string>(FUMBLE_CAMPAIGNS.map((campaign) => campaign.id));

export function sourceGroup(code: string): SourceGroup {
  if (isUaSource(code)) return 'ua';
  if (isAdventureSource(code)) return 'adventures';
  return sourceEdition(code);
}

export function groupedSources(locale: Locale): Record<SourceGroup, string[]> {
  const groups: Record<SourceGroup, string[]> = {
    '2024': [],
    '2014': [],
    adventures: [],
    ua: [],
  };
  for (const code of ALL_SOURCES) groups[sourceGroup(code)].push(code);
  for (const group of SOURCE_GROUPS)
    groups[group].sort((a, b) =>
      sourceName(a, locale).localeCompare(sourceName(b, locale), locale),
    );
  return groups;
}

export function exampleId(campaign: FumbleCampaignId): string {
  return `${EXAMPLE_PREFIX}${campaign}`;
}

export function isExample(id: string): boolean {
  return id.startsWith(EXAMPLE_PREFIX);
}

export function exampleLabelKey(id: string): string | null {
  const campaign = FUMBLE_CAMPAIGNS.find((entry) => exampleId(entry.id) === id);
  return campaign?.labelKey ?? null;
}

export const EXAMPLE_PROFILES: CampaignProfile[] = FUMBLE_CAMPAIGNS.map((campaign) => ({
  id: exampleId(campaign.id),
  name: '',
  notes: '',
  edition: 'all',
  sources: null,
  extras: [campaign.id],
  extraCategories: null,
  blocked: [],
  multiclass: true,
  updatedAt: 0,
}));

export function blankProfile(name = ''): ProfileFields {
  return {
    name,
    notes: '',
    edition: 'all',
    sources: null,
    extras: [],
    extraCategories: null,
    blocked: [],
    multiclass: true,
  };
}

export function findProfile(
  profiles: CampaignProfile[],
  id: string | null,
): CampaignProfile | null {
  if (!id) return null;
  return (
    profiles.find((profile) => profile.id === id) ??
    EXAMPLE_PROFILES.find((profile) => profile.id === id) ??
    null
  );
}

export function extraCount(
  profile: Pick<CampaignProfile, 'extras' | 'extraCategories'>,
): number {
  return fumbleExtras.filter(
    (item) => item.alwaysVisible !== true && extraIncluded(item, profile),
  ).length;
}

export function extraIncluded(
  item: { campaigns: string[]; category: CompendiumCategoryId; alwaysVisible?: boolean },
  profile: Pick<CampaignProfile, 'extras' | 'extraCategories'> | null,
): boolean {
  if (item.alwaysVisible === true) return true;
  if (!profile) return false;
  return (
    profile.extras.some((campaign) => item.campaigns.includes(campaign)) &&
    (profile.extraCategories === null || profile.extraCategories.includes(item.category))
  );
}

export function allowsEntry(
  item: Pick<CompendiumEntryBase, 'id' | 'source'>,
  profile: Pick<CampaignProfile, 'sources' | 'blocked'> | null,
): boolean {
  if (!profile) return true;
  if (profile.blocked.some((entry) => entry.id === item.id)) return false;
  if (profile.sources === null) return true;
  if (item.source === HOMEBREW_SOURCE || isHomebrew(item as CompendiumEntryBase))
    return true;
  if (!(item.source in sourceNames)) return true;
  return profile.sources.includes(item.source);
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown, limit: number): string {
  return typeof value === 'string' ? value.slice(0, limit) : '';
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

export function readProfile(value: unknown, id?: string): CampaignProfile | null {
  if (!record(value)) return null;
  const profileId = id ?? (typeof value.id === 'string' ? value.id : '');
  if (!profileId || isExample(profileId)) return null;
  const edition =
    value.edition === '2024' || value.edition === '2014' ? value.edition : 'all';
  const sources = Array.isArray(value.sources)
    ? unique(
        value.sources.filter(
          (code): code is string => typeof code === 'string' && code in sourceNames,
        ),
      )
    : null;
  const extras = Array.isArray(value.extras)
    ? unique(
        value.extras.filter(
          (campaign): campaign is FumbleCampaignId =>
            typeof campaign === 'string' && CAMPAIGN_IDS.has(campaign),
        ),
      )
    : [];
  const extraCategories = Array.isArray(value.extraCategories)
    ? unique(
        value.extraCategories.filter(
          (category): category is CompendiumCategoryId =>
            typeof category === 'string' &&
            EXTRA_CATEGORY_IDS.has(category as CompendiumCategoryId),
        ),
      )
    : null;
  const blocked = Array.isArray(value.blocked)
    ? value.blocked
        .filter(
          (entry): entry is BlockedEntry =>
            record(entry) &&
            typeof entry.id === 'string' &&
            entry.id.length > 0 &&
            typeof entry.name === 'string' &&
            typeof entry.category === 'string',
        )
        .filter(
          (entry, index, list) =>
            list.findIndex((item) => item.id === entry.id) === index,
        )
        .slice(0, BLOCKED_LIMIT)
        .map((entry) => ({
          id: entry.id.slice(0, 200),
          name: entry.name.slice(0, 200),
          category: entry.category,
        }))
    : [];
  return {
    id: profileId,
    name: text(value.name, NAME_LIMIT),
    notes: text(value.notes, NOTES_LIMIT),
    edition,
    sources,
    extras,
    extraCategories,
    blocked,
    multiclass: value.multiclass !== false,
    updatedAt:
      typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt)
        ? value.updatedAt
        : 0,
  };
}

export function readSentProfile(value: unknown): CampaignProfile | null {
  if (record(value) && typeof value.id === 'string' && isExample(value.id))
    return EXAMPLE_PROFILES.find((profile) => profile.id === value.id) ?? null;
  return readProfile(value);
}

const CONTENT_MODES: readonly ContentMode[] = ['2024', '2014', 'all'];

export function readCampaigns(value: unknown): CampaignsData | null {
  if (!record(value) || !Array.isArray(value.profiles)) return null;
  const profiles = value.profiles
    .map((profile) => readProfile(profile))
    .filter((profile): profile is CampaignProfile => profile !== null)
    .filter(
      (profile, index, list) =>
        list.findIndex((item) => item.id === profile.id) === index,
    )
    .slice(0, PROFILE_LIMIT);
  const activeId =
    typeof value.activeId === 'string' && findProfile(profiles, value.activeId)
      ? value.activeId
      : null;
  const priorMode = CONTENT_MODES.find((mode) => mode === value.priorMode);
  return { profiles, activeId, ...(activeId && priorMode ? { priorMode } : {}) };
}

export function isCampaignsBackup(value: unknown): boolean {
  return (
    record(value) &&
    value.version === CAMPAIGNS_VERSION &&
    record(value.state) &&
    Array.isArray(value.state.profiles) &&
    readCampaigns(value.state) !== null
  );
}

export function emptyCampaigns(): CampaignsData {
  return { profiles: [], activeId: null };
}

export function legacyProfile(value: unknown): {
  profile: ProfileFields | null;
  activeId: string | null;
} {
  const state = record(value) && record(value.state) ? value.state : null;
  if (!state || state.showInCompendium !== true) return { profile: null, activeId: null };
  const campaigns = Array.isArray(state.compendiumCampaigns)
    ? state.compendiumCampaigns.filter(
        (campaign): campaign is FumbleCampaignId =>
          typeof campaign === 'string' && CAMPAIGN_IDS.has(campaign),
      )
    : FUMBLE_CAMPAIGNS.map((campaign) => campaign.id);
  const categories = Array.isArray(state.compendiumCategories)
    ? state.compendiumCategories.filter(
        (category): category is CompendiumCategoryId =>
          typeof category === 'string' &&
          EXTRA_CATEGORY_IDS.has(category as CompendiumCategoryId),
      )
    : null;
  if (campaigns.length === 1 && categories === null)
    return { profile: null, activeId: exampleId(campaigns[0]!) };
  return {
    profile: {
      ...blankProfile('Fumble'),
      extras: campaigns,
      extraCategories: categories,
    },
    activeId: null,
  };
}
