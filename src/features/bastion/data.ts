import type { Entry } from '@/data/compendium/entry';
import type {
  FacilityEntry,
  FacilityOrder,
  FacilitySpace,
} from '@/data/compendium/types';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { sourceAbbrev } from '@/data/compendium/sources';
import { getCategory } from '@/features/compendium/categories';
import { cachedLoader } from '@/features/generators/useLocalizedData';
import type { Bastion, BastionOrder } from './model';

export interface RuleSection {
  id: string;
  name: string;
  entries: Entry[];
}

export interface BastionRuleEvent extends RuleSection {
  key: string;
  min: number;
  max: number;
}

export interface BastionRules {
  events: BastionRuleEvent[];
  orders: Record<string, RuleSection>;
}

interface RulesOverlay {
  events?: Record<string, Partial<RuleSection>>;
  orders?: Record<string, Partial<RuleSection>>;
}

export type CatalogFacility = FacilityEntry & {
  bastion: NonNullable<FacilityEntry['bastion']>;
};

export interface OrderOption {
  order: FacilityOrder;
  option?: number;
  label: string;
}

export interface BastionCatalog {
  facilities: CatalogFacility[];
  byId: Map<string, CatalogFacility>;
  english: Map<string, CatalogFacility>;
  rules: BastionRules;
}

function section<T extends RuleSection>(base: T, local?: Partial<RuleSection>): T {
  return {
    ...base,
    name: local?.name ?? base.name,
    entries:
      local?.entries?.length === base.entries.length ? local.entries : base.entries,
  };
}

export function mergeRules(
  rules: BastionRules,
  overlay: RulesOverlay | null,
): BastionRules {
  if (!overlay) return rules;
  return {
    events: rules.events.map((event) => section(event, overlay.events?.[event.key])),
    orders: Object.fromEntries(
      Object.entries(rules.orders).map(([key, value]) => [
        key,
        section(value, overlay.orders?.[key]),
      ]),
    ),
  };
}

function hasBastion(entry: FacilityEntry): entry is CatalogFacility {
  return Boolean(entry.bastion);
}

export const loadBastionCatalog = cachedLoader(
  async (locale): Promise<BastionCatalog> => {
    const load = getCategory('facilities')!.load as () => Promise<FacilityEntry[]>;
    const [english, localized, base, overlay] = await Promise.all([
      load(),
      loadLocalizedItems('facilities', load, locale),
      import('@/data/generated/bastion.json').then(
        (module) => module.default as unknown as BastionRules,
      ),
      locale === 'pl'
        ? import('@/data/generated/pl/bastion.json').then(
            (module) => module.default as RulesOverlay,
          )
        : Promise.resolve(null),
    ]);
    const facilities = localized.filter(hasBastion);
    return {
      facilities,
      byId: new Map(facilities.map((facility) => [facility.id, facility])),
      english: new Map(
        english.filter(hasBastion).map((facility) => [facility.id, facility]),
      ),
      rules: mergeRules(base, overlay),
    };
  },
);

function entryName(entry: Entry | undefined): string | null {
  return entry &&
    typeof entry === 'object' &&
    'name' in entry &&
    typeof entry.name === 'string'
    ? entry.name
    : null;
}

export function orderOptions(
  facility: CatalogFacility,
  english: CatalogFacility,
  orderLabel: (order: FacilityOrder) => string,
): OrderOption[] {
  return facility.bastion.orders.flatMap((order) => {
    const options = english.entries.flatMap((entry, index) =>
      entryName(entry)?.toLowerCase().startsWith(`${order}:`) ? [index] : [],
    );
    if (!options.length) return [{ order, label: orderLabel(order) }];
    return options.map((option) => ({
      order,
      option,
      label: entryName(facility.entries[option]) ?? entryName(english.entries[option])!,
    }));
  });
}

export function hirelingCount(
  facility: CatalogFacility,
  space: FacilitySpace,
): { count: number; min: boolean } | null {
  const rows = facility.bastion.hirelings;
  const row =
    rows.find((item) => item.space === space) ?? rows.find((item) => !item.space);
  return row ? { count: row.count, min: Boolean(row.min) } : null;
}

export function tableRow(entries: Entry[], value: number): string | null {
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || entry.type !== 'table') continue;
    const rows = (entry as { rows?: unknown[][] }).rows ?? [];
    for (const row of rows) {
      const [range, text] = row as [string, string];
      const [min = '0', max = min] = range.split(/[-\u2013]/);
      const number = (item: string) => (item === '00' ? 100 : Number(item));
      if (value >= number(min) && value <= number(max)) return text;
    }
  }
  return null;
}

export function orderLabel(
  catalog: BastionCatalog,
  bastion: Bastion,
  order: BastionOrder,
  t: (key: string) => string,
): string {
  const facility = bastion.facilities.find((item) => item.id === order.facility);
  const entry = facility && catalog.byId.get(facility.facilityId);
  const english = facility && catalog.english.get(facility.facilityId);
  const name = entry?.name ?? t('bastion.facility.removed');
  const option =
    entry && english
      ? orderOptions(entry, english, (value) => t(`bastion.orders.${value}`)).find(
          (item) => item.order === order.order && item.option === order.option,
        )
      : undefined;
  return `${name}: ${option?.label ?? t(`bastion.orders.${order.order}`)}`;
}

export function facilityFacts(
  facility: CatalogFacility,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  return [
    t('bastion.facility.levelValue', { level: facility.bastion.level }),
    facility.bastion.spaces.map((space) => t(`bastion.spaces.${space}`)).join(', '),
    facility.bastion.orders.map((order) => t(`bastion.orders.${order}`)).join(', '),
    sourceAbbrev(facility.source),
  ]
    .filter(Boolean)
    .join(' - ');
}
