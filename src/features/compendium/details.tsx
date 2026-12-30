import { placeSpellcasting } from '@/data/compendium/spellPlaces';
import { ruleSubtitle } from './ruleSubtitle';
import { diceText, proseDice } from '@/features/dice/diceText';
import { BONUS_KEYS, formatModifier, parseArmorType } from '@/features/character/model';
import { DetailPresentation } from '@/features/ui/detailPresentationContext';
import { DetailArtwork, DetailBadges } from '@/features/ui/detailPresentation';
import { MetadataList } from '@/features/ui/MetadataList';
import { useStackedTable } from '@/features/ui/useStackedTable';
import { FitTable } from '@/features/ui/FitTable';
import { Button, SearchField, Select, ToggleChip } from '@/features/ui/primitives';
import { normalizeSearchText } from '@/data/compendium/searchText';
import { codeLabel, dataValueLabel, featCategoryLabel } from './catalogFacets';
import type {
  ActionEntry,
  BackgroundEntry,
  BoonEntry,
  CharOptionEntry,
  ClassEntry,
  ClassFeature,
  ClassSubclass,
  ClassTable,
  ConditionEntry,
  CultBoonEntry,
  DeckEntry,
  DeityEntry,
  FacilityEntry,
  FeatEntry,
  HazardEntry,
  ItemEntry,
  JsonObject,
  JsonValue,
  LanguageEntry,
  MasteryEntry,
  MonsterEntry,
  ObjectEntry,
  OptionalFeatureEntry,
  RecipeEntry,
  RuleEntry,
  SenseEntry,
  SkillEntry,
  SpeciesEntry,
  SpellEntry,
  SourceDataEntry,
  StatBlockSection,
  TableEntry,
  VehicleEntry,
  ItemVariantBaseItem,
} from '@/data/compendium/types';
import itemPropertiesData from '@/data/generated/item-properties.json';
import itemPropertyOverlay from '@/data/generated/pl/item-properties.json';
import masteriesData from '@/data/generated/masteries.json';
import masteryOverlay from '@/data/generated/pl/masteries.json';
import type { Entry, EntryNode } from '@/data/compendium/entry';
import {
  Fragment,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useId,
} from 'react';
import { useParams } from 'react-router-dom';
import { CheckSquare, RotateCcw, Shuffle, Tag } from 'lucide-react';
import { imageUrl } from '@/data/compendium/images';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import {
  interpolateVariantEntries,
  variantBaseItems,
  variantInheritedStrings,
  variantInherits,
} from '@/data/compendium/itemVariants';
import { RollableDice } from '@/features/dice/RollableDice';
import { sourceAbbrev, sourceRank } from '@/data/compendium/sources';
import { homebrewSubclassesFor, useHomebrewStore } from '@/features/homebrew/store';
import { PrivateArtwork } from '@/features/homebrew/artworkPolicy';
import { HomebrewArtwork } from '@/features/homebrew/HomebrewImage';
import { useLightbox } from '@/features/ui/lightboxStore';
import { Link } from '@/i18n/path';
import type { Locale } from '@/i18n/locales';
import { formatAttunement } from '@/data/transform/format';
import { useLocale, useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useUrlSearchState } from '@/features/ui/useUrlSearchState';
import { OriginalName } from '@/features/ui/OriginalName';
import {
  agreeRarity,
  initiativeText,
  monsterAlignment,
  monsterKind,
  sizedType,
} from './creatureMeta';
import { EntryRenderer } from './EntryRenderer';
import { linkedOptions, listedOptions } from './classOptions';
import { LinkedOptions } from './OptionRecords';
import { localizeFormula } from './formula';
import { nameEnd, parseMarkup } from './markup';
import { ReferenceLink } from './ReferenceLink';
import { findSubclassByRouteKey, subclassRouteKey } from './subclassRoute';
import { itemRarityLabel, itemTypeLabel, spellSchoolLabel } from './filterValues';
import { slugify } from '@/data/transform/util';
import {
  ClassReferenceList,
  ClassReferenceText,
  SubclassReferenceList,
} from './classReferences';

interface ItemRuleRecord {
  id: string;
  source: string;
  name: string;
  abbreviation?: string;
  entries: Entry[];
}

const itemPropertyRecords = itemPropertiesData.items as unknown as ItemRuleRecord[];
const itemPropertyTranslations = itemPropertyOverlay as unknown as Record<
  string,
  Partial<ItemRuleRecord>
>;
const masteryRecords = masteriesData.items as unknown as ItemRuleRecord[];
const masteryTranslations = masteryOverlay as unknown as Record<
  string,
  Partial<ItemRuleRecord>
>;

function ruleMap(
  records: ItemRuleRecord[],
  translations: Record<string, Partial<ItemRuleRecord>>,
  locale: string,
): Map<string, ItemRuleRecord> {
  return new Map(
    records.map((record) => [
      `${record.abbreviation ?? record.name}|${record.source}`,
      locale === 'pl' ? { ...record, ...translations[record.id] } : record,
    ]),
  );
}

function findRule(
  rules: Map<string, ItemRuleRecord>,
  reference: string,
  fallbackSource: string,
): ItemRuleRecord | undefined {
  const [name, source] = reference.split('|');
  if (!name) return undefined;
  for (const candidate of [source, fallbackSource, 'XPHB', 'PHB']) {
    if (!candidate) continue;
    const rule = rules.get(`${name}|${candidate}`);
    if (rule) return rule;
  }
  return undefined;
}

function itemRuleEntries(
  item: ItemEntry,
  locale: string,
  masteryLabel: string,
): { entries: Entry[]; masteryNames: string } {
  const properties = ruleMap(itemPropertyRecords, itemPropertyTranslations, locale);
  const masteries = ruleMap(masteryRecords, masteryTranslations, locale);
  const propertyEntries = (item.propertyRefs ?? [])
    .map((reference) => findRule(properties, reference, item.source))
    .filter((rule): rule is ItemRuleRecord => rule !== undefined)
    .flatMap((rule) => rule.entries);
  const masteryRules = (item.masteryRefs ?? [])
    .map((reference) => findRule(masteries, reference, item.source))
    .filter((rule): rule is ItemRuleRecord => rule !== undefined);
  const masteryEntries = masteryRules.map((rule) => ({
    type: 'entries',
    name: `${masteryLabel}: ${rule.name}`,
    entries: rule.entries,
  }));
  return {
    entries: [...propertyEntries, ...masteryEntries],
    masteryNames: masteryRules.map((rule) => rule.name).join(', ') || item.mastery || '',
  };
}

function RulesLink({ rule, children }: { rule: string; children: ReactNode }) {
  return (
    <Link
      to={`/compendium/rules/${rule}`}
      className="underline decoration-dotted decoration-ink-500 underline-offset-2 hover:text-arcane-300"
    >
      {children}
    </Link>
  );
}

function RollableBonuses({ text, label }: { text: string; label: string }) {
  const parts = text.split(/([+-]\d+)/g);
  return (
    <>
      {parts.map((part, index) => {
        const match = /^([+-])(\d+)$/.exec(part);
        if (!match) return <Fragment key={index}>{part}</Fragment>;
        const expr = `1d20 ${match[1] === '-' ? '-' : '+'} ${match[2]}`;
        return (
          <RollableDice
            key={index}
            variant="attack"
            expression={expr}
            display={part}
            label={label}
          />
        );
      })}
    </>
  );
}

function RollableRow({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <p className="metadata-row">
      <span className="font-semibold text-ink-50">{label}: </span>
      <RollableBonuses text={value} label={label} />
    </p>
  );
}

function LanguageLinks({ text }: { text: string }) {
  const { t, locale } = useT();
  if (!text) return null;
  const localizedText = localizeCompendiumValue(text, locale, 'languages') ?? text;
  const [langsPart, ...rest] = localizedText.split(';');
  const special = rest.join(';').trim();
  const langs = langsPart!
    .split(/,(?!\d)/)
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    <p className="metadata-row">
      <span className="font-semibold text-ink-50">
        {t('compendium.detail.languages')}:{' '}
      </span>
      {langs.map((lang, index) => (
        <Fragment key={index}>
          {index > 0 && ', '}
          {lang.includes('{@') || lang.includes('{#') ? (
            parseMarkup(lang, locale)
          ) : (
            <ReferenceLink category="languages" slug={lang.toLowerCase()} label={lang} />
          )}
        </Fragment>
      ))}
      {special && <span className="text-ink-300">; {parseMarkup(special, locale)}</span>}
    </p>
  );
}

function DetailHeader({
  title,
  original,
  subtitle,
  badge,
}: {
  title: string;
  original?: string | undefined;
  subtitle?: ReactNode;
  badge?: ReactNode;
}) {
  const presentation = useContext(DetailPresentation);
  return (
    <header>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-ink-50 detail-title">
          {title} <OriginalName name={original} className="ml-2 text-lg" />
        </h1>
        {badge ?? presentation.badge}
      </div>
      {subtitle && <p className="text-sm italic text-ink-300">{subtitle}</p>}
      <DetailArtwork />
    </header>
  );
}

function MetaRow({ label, value }: { label: string; value: ReactNode }) {
  const locale = useLocale();
  if (!value) return null;
  return (
    <p className="metadata-row">
      <span className="font-semibold text-ink-50">{label}: </span>
      {typeof value === 'string' ? parseMarkup(value, locale) : value}
    </p>
  );
}

function HabitatLinks({ habitat, locale }: { habitat: string; locale: Locale }) {
  return (
    <>
      {habitat
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((value, index) => (
          <Fragment key={`${value}-${index}`}>
            {index > 0 && ', '}
            <Link
              to={{
                pathname: '/compendium/bestiary',
                search: new URLSearchParams({ habitat: value }).toString(),
              }}
              className="underline decoration-dotted decoration-ink-500 underline-offset-2 hover:text-arcane-300"
            >
              {localizeCompendiumValue(value, locale, 'habitat') ?? value}
            </Link>
          </Fragment>
        ))}
    </>
  );
}

function MetaCell({ label, value }: { label: string; value: string }) {
  const locale = useLocale();
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-400">
        {label}
      </dt>
      <dd className="text-ink-50">{parseMarkup(value, locale)}</dd>
    </div>
  );
}

type SourceTranslator = ReturnType<typeof useT>['t'];

const SOURCE_FIELD_KEYS: Record<string, string> = {
  abbreviations: 'compendium.sourceData.fields.abbreviations',
  ac: 'compendium.sourceData.fields.ac',
  artObjects: 'compendium.sourceData.fields.artObjects',
  attackBonus: 'compendium.sourceData.fields.attackBonus',
  coins: 'compendium.sourceData.fields.coins',
  concentration: 'compendium.sourceData.fields.concentration',
  cp: 'compendium.sourceData.fields.cp',
  crMax: 'compendium.sourceData.fields.crMax',
  crMin: 'compendium.sourceData.fields.crMin',
  designers: 'compendium.sourceData.fields.designers',
  dpr: 'compendium.sourceData.fields.dpr',
  effect: 'compendium.sourceData.fields.effect',
  entries: 'compendium.sourceData.fields.entries',
  example: 'compendium.sourceData.fields.example',
  footnotes: 'compendium.sourceData.fields.footnotes',
  finishing: 'compendium.sourceData.fields.finishing',
  focus: 'compendium.sourceData.fields.focus',
  gauge: 'compendium.sourceData.fields.gauge',
  gems: 'compendium.sourceData.fields.gems',
  hasNumberParam: 'compendium.sourceData.fields.hasNumberParam',
  height: 'compendium.sourceData.fields.height',
  hooks: 'compendium.sourceData.fields.hooks',
  hp: 'compendium.sourceData.fields.hp',
  instructions: 'compendium.sourceData.fields.instructions',
  item: 'compendium.sourceData.fields.item',
  level: 'compendium.sourceData.fields.level',
  magicItems: 'compendium.sourceData.fields.magicItems',
  max: 'compendium.sourceData.fields.max',
  min: 'compendium.sourceData.fields.min',
  modes: 'compendium.sourceData.fields.modes',
  name: 'compendium.sourceData.fields.name',
  notes: 'compendium.sourceData.fields.notes',
  notions: 'compendium.sourceData.fields.notions',
  option: 'compendium.sourceData.fields.option',
  order: 'compendium.sourceData.fields.order',
  other: 'compendium.sourceData.fields.other',
  patternType: 'compendium.sourceData.fields.patternType',
  reasons: 'compendium.sourceData.fields.reasons',
  result: 'compendium.sourceData.fields.result',
  resultAttitude: 'compendium.sourceData.fields.resultAttitude',
  rollAttitude: 'compendium.sourceData.fields.rollAttitude',
  seeAlsoCreature: 'compendium.sourceData.fields.seeAlsoCreature',
  seeAlsoItem: 'compendium.sourceData.fields.seeAlsoItem',
  size: 'compendium.sourceData.fields.size',
  stitches: 'compendium.sourceData.fields.stitches',
  sizeNote: 'compendium.sourceData.fields.sizeNote',
  tables: 'compendium.sourceData.fields.tables',
  table: 'compendium.sourceData.fields.table',
  type: 'compendium.sourceData.fields.type',
  yarn: 'compendium.sourceData.fields.yarn',
  amount: 'compendium.sourceData.fields.amount',
  duration: 'compendium.sourceData.fields.duration',
  dragonMundaneItems: 'compendium.sourceData.fields.dragonMundaneItems',
  gp: 'compendium.sourceData.fields.gp',
  pp: 'compendium.sourceData.fields.pp',
  rarity: 'compendium.sourceData.fields.rarity',
  sp: 'compendium.sourceData.fields.sp',
  tier: 'compendium.sourceData.fields.tier',
  typeAltChoose: 'compendium.sourceData.fields.typeAltChoose',
  choose: 'compendium.sourceData.fields.choose',
  ep: 'compendium.sourceData.fields.ep',
  fromGeneric: 'compendium.sourceData.fields.fromGeneric',
  fromGroup: 'compendium.sourceData.fields.fromGroup',
  fromItems: 'compendium.sourceData.fields.fromItems',
  fromMatching: 'compendium.sourceData.fields.fromMatching',
  spellLevel: 'compendium.sourceData.fields.spellLevel',
  typeTable: 'compendium.sourceData.fields.typeTable',
  unit: 'compendium.sourceData.fields.unit',
  width: 'compendium.sourceData.fields.width',
};

function sourceFieldLabel(key: string, t: SourceTranslator): string {
  const translationKey = SOURCE_FIELD_KEYS[key];
  if (translationKey) return t(translationKey);
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (letter) => letter.toUpperCase());
}

function isJsonObject(value: JsonValue): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isSourceTable(value: JsonValue): value is JsonObject & { table: JsonValue[] } {
  return isJsonObject(value) && Array.isArray(value.table);
}

function isSourceTypeTable(
  value: JsonValue,
): value is JsonObject & { typeTable: JsonValue[] } {
  return isJsonObject(value) && Array.isArray(value.typeTable);
}

function sourceRange(value: JsonObject): string {
  const min = typeof value.min === 'number' ? (value.min === 0 ? 100 : value.min) : null;
  const max = typeof value.max === 'number' ? (value.max === 0 ? 100 : value.max) : null;
  if (min == null || max == null) return '';
  return min === max ? String(min) : `${min}-${max}`;
}

function sourceOptionLabel(option: string, t: SourceTranslator): string {
  const options: Record<string, string> = {
    Clan: 'compendium.sourceData.options.clan',
    Female: 'compendium.sourceData.options.female',
    Male: 'compendium.sourceData.options.male',
  };
  return options[option] ? t(options[option]) : option;
}

function sourceTableCaption(value: JsonObject, t: SourceTranslator): string | undefined {
  if (typeof value.option === 'string') return sourceOptionLabel(value.option, t);
  if (typeof value.minlvl === 'number' && typeof value.maxlvl === 'number') {
    return t('compendium.sourceData.levelRange', {
      min: value.minlvl,
      max: value.maxlvl,
    });
  }
  return undefined;
}

function formatSourceCell(value: JsonValue, key: string, t: SourceTranslator): string {
  if (typeof value === 'string')
    return key === 'amount' ? value.replaceAll('*', ' x ') : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value === null) return '-';
  if (key === 'cost' && isJsonObject(value)) {
    const min = typeof value.min === 'number' ? value.min : null;
    const max = typeof value.max === 'number' ? value.max : null;
    if (min != null && max != null) return min === max ? String(min) : `${min}-${max}`;
  }
  if (key === 'fromItems' || key === 'fromGeneric')
    return (value as string[]).map((item) => `{@item ${item}}`).join(', ');
  if (key === 'choose' && isJsonObject(value))
    return Object.entries(value)
      .map(
        ([field, child]) =>
          `${sourceFieldLabel(field, t)}: ${formatSourceCell(child, field, t)}`,
      )
      .join(', ');
  if (Array.isArray(value)) {
    return value.map((item) => formatSourceCell(item, key, t)).join(', ');
  }
  if (key === 'coins') {
    return Object.entries(value)
      .map(
        ([currency, amount]) =>
          `${formatSourceCell(amount, 'amount', t)} ${t(`treasury.short.${currency}`)}`,
      )
      .join(', ');
  }
  if (key === 'gems' || key === 'artObjects') {
    const amount = value.amount ? formatSourceCell(value.amount, 'amount', t) : '';
    const type = value.type ? formatSourceCell(value.type, 'type', t) : '';
    const unit =
      key === 'gems'
        ? t('compendium.sourceData.gemstones')
        : t('compendium.sourceData.artObjects');
    return [amount, unit, type ? `(${type} ${t('treasury.short.gp')})` : '']
      .filter(Boolean)
      .join(' ');
  }
  if (key === 'magicItems') {
    return Object.entries(value)
      .map(
        ([field, child]) =>
          `${sourceFieldLabel(field, t)}: ${formatSourceCell(child, field, t)}`,
      )
      .join(', ');
  }
  return Object.entries(value)
    .map(
      ([field, child]) =>
        `${sourceFieldLabel(field, t)}: ${formatSourceCell(child, field, t)}`,
    )
    .join(', ');
}

function sourceTableNode(
  value: JsonObject & { table: JsonValue[] },
  caption: string | undefined,
  t: SourceTranslator,
): EntryNode {
  const records = value.table.map((row, index) =>
    isJsonObject(row) ? row : { min: index + 1, max: index + 1, result: row },
  );
  const fieldNames = new Set<string>();
  for (const row of records) {
    for (const key of Object.keys(row)) {
      if (key !== 'min' && key !== 'max') fieldNames.add(key);
    }
  }
  const mergesChoice = fieldNames.has('item') && fieldNames.delete('choose');
  const cell = (row: JsonObject, field: string) =>
    field === 'item' && mergesChoice && row.item === undefined
      ? formatSourceCell(row.choose ?? null, 'choose', t)
      : formatSourceCell(row[field] ?? null, field, t);
  const fields = [...fieldNames].sort((a, b) => {
    const order = ['result', 'item', 'coins', 'gems', 'artObjects', 'magicItems'];
    return (
      (order.indexOf(a) === -1 ? order.length : order.indexOf(a)) -
      (order.indexOf(b) === -1 ? order.length : order.indexOf(b))
    );
  });
  const dice =
    typeof value.diceExpression === 'string' ? value.diceExpression : undefined;
  return {
    type: 'table',
    ...(caption ? { caption } : {}),
    colLabels: [
      dice ?? t('compendium.sourceData.range'),
      ...fields.map((field) => sourceFieldLabel(field, t)),
    ],
    rows: records.map((row) => [
      sourceRange(row),
      ...fields.map((field) => cell(row, field)),
    ]),
  };
}

function sourceTypeTableNode(
  value: JsonObject & { typeTable: JsonValue[] },
  caption: string | undefined,
  t: SourceTranslator,
): EntryNode {
  const records = value.typeTable.map((row, index) =>
    isJsonObject(row) ? row : { min: index + 1, max: index + 1, result: row },
  );
  const fieldNames = new Set<string>();
  for (const row of records) {
    for (const key of Object.keys(row)) {
      if (key !== 'min' && key !== 'max') fieldNames.add(key);
    }
  }
  const fields = [...fieldNames].sort((a, b) => {
    const order = ['type', 'typeAltChoose', 'result'];
    return (
      (order.indexOf(a) === -1 ? order.length : order.indexOf(a)) -
      (order.indexOf(b) === -1 ? order.length : order.indexOf(b))
    );
  });
  return {
    type: 'table',
    ...(caption ? { caption } : {}),
    colLabels: [
      t('compendium.sourceData.range'),
      ...fields.map((field) => sourceFieldLabel(field, t)),
    ],
    rows: records.map((row) => [
      sourceRange(row),
      ...fields.map((field) => formatSourceCell(row[field] ?? null, field, t)),
    ]),
  };
}

function SourceTables({ tables }: { tables: (JsonObject & { table: JsonValue[] })[] }) {
  const { t } = useT();
  const { params, update } = useUrlSearchState();
  const search = tables.length > 3 ? (params.get('tableSearch') ?? '') : '';
  const selectedTable = tables.length > 3 ? (params.get('table') ?? '') : '';
  const choices = tables.map((table, index) => ({
    table,
    index,
    caption:
      sourceTableCaption(table, t) ??
      t('compendium.catalog.tableNumber', { number: index + 1 }),
  }));
  const matching = choices.filter((choice) =>
    normalizeSearchText(choice.caption).includes(normalizeSearchText(search)),
  );
  const shown = matching.filter(
    (choice) => !selectedTable || String(choice.index) === selectedTable,
  );
  return (
    <div className="flex flex-col gap-4">
      {tables.length > 3 && (
        <div className="flex flex-wrap items-end gap-2">
          <SearchField
            label={t('compendium.catalog.tableSearch')}
            placeholder={t('compendium.catalog.tableSearch')}
            value={search}
            onChange={(event) =>
              update({ tableSearch: event.target.value || null, table: null }, true)
            }
            onClear={() => update({ tableSearch: null }, true)}
          />
          <label className="flex min-w-0 flex-col gap-1 text-sm text-ink-300">
            {t('compendium.catalog.chooseTable')}
            <Select
              className="max-w-full"
              value={selectedTable}
              onChange={(event) => update({ table: event.target.value || null })}
            >
              <option value="">{t('compendium.catalog.allTables')}</option>
              {choices.map((choice) => (
                <option key={choice.index} value={choice.index}>
                  {choice.caption}
                </option>
              ))}
            </Select>
          </label>
        </div>
      )}
      {shown.map((choice) => (
        <EntryRenderer
          key={choice.index}
          entries={[sourceTableNode(choice.table, choice.caption, t)]}
        />
      ))}
      {!shown.length && <p className="empty-state">{t('compendium.catalog.noTables')}</p>}
    </div>
  );
}

const REFERENCE_FIELDS: Record<string, string> = {
  seeAlsoCreature: 'creature',
  seeAlsoItem: 'item',
};

function SourceDataValue({ value, fieldKey }: { value: JsonValue; fieldKey?: string }) {
  const { locale, t } = useT();
  if (typeof value === 'string') {
    const tag = REFERENCE_FIELDS[fieldKey ?? ''];
    const label = tag
      ? `{@${tag} ${value}}`
      : ['type', 'level', 'order', 'patternType'].includes(fieldKey ?? '')
        ? dataValueLabel(value, fieldKey!, locale)
        : value.replace(/(?<=\d)\*(?=\d)/g, ' x ');
    return <p className="leading-relaxed text-ink-200">{parseMarkup(label, locale)}</p>;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return <span className="text-ink-200">{String(value)}</span>;
  }
  if (value === null) return <span className="text-ink-400">-</span>;
  if (Array.isArray(value)) {
    if (value.every((item) => isJsonObject(item) && typeof item.type === 'string')) {
      return <EntryRenderer entries={value as unknown as EntryNode[]} />;
    }
    if (value.every(isSourceTable)) {
      return <SourceTables tables={value} />;
    }
    if (value.every(isSourceTypeTable)) {
      return (
        <div className="flex flex-col gap-4">
          {value.map((table, index) => (
            <SourceDataValue
              key={index}
              value={table}
              {...(fieldKey ? { fieldKey } : {})}
            />
          ))}
        </div>
      );
    }
    return (
      <ul className="ml-5 list-disc space-y-2 text-ink-200">
        {value.map((item, index) => (
          <li key={index}>
            <SourceDataValue value={item} {...(fieldKey ? { fieldKey } : {})} />
          </li>
        ))}
      </ul>
    );
  }
  if (isSourceTable(value)) {
    const caption = sourceTableCaption(value, t);
    return <EntryRenderer entries={[sourceTableNode(value, caption, t)]} />;
  }
  if (isSourceTypeTable(value)) {
    const amount = value.amount;
    const caption = fieldKey ? sourceFieldLabel(fieldKey, t) : undefined;
    return (
      <div className="flex flex-col gap-3">
        {amount !== undefined && (
          <MetaRow
            label={t('compendium.sourceData.fields.amount')}
            value={formatSourceCell(amount, 'amount', t)}
          />
        )}
        <EntryRenderer entries={[sourceTypeTableNode(value, caption, t)]} />
      </div>
    );
  }
  if (typeof value.mm === 'number' && typeof value.entry === 'string') {
    return (
      <span className="text-ink-200">
        {value.mm} mm ({parseMarkup(value.entry, locale)})
      </span>
    );
  }
  if (
    typeof value.type === 'string' &&
    ('entries' in value || 'rows' in value || 'items' in value || 'entry' in value)
  ) {
    return <EntryRenderer entries={[value as unknown as EntryNode]} />;
  }
  if (typeof value.name === 'string' && Array.isArray(value.entries)) {
    const cost = value.cost ? formatSourceCell(value.cost, 'cost', t) : '';
    return (
      <section className="flex flex-col gap-2 rounded-lg border border-ink-800 bg-ink-950/40 p-3">
        <h2 className="font-display text-lg font-semibold text-ink-50">
          {parseMarkup(value.name, locale)}
          {cost && (
            <span className="ml-2 text-sm font-normal text-ember-400">({cost})</span>
          )}
        </h2>
        <EntryRenderer
          entries={value.entries as unknown as EntryNode[]}
          headingLevel={3}
        />
      </section>
    );
  }
  return (
    <dl className="flex flex-col gap-3">
      {Object.entries(value).map(([key, child]) => (
        <div key={key}>
          <dt className="text-xs font-semibold uppercase tracking-wide text-ink-400">
            {sourceFieldLabel(key, t)}
          </dt>
          <dd className="mt-1">
            <SourceDataValue value={child} fieldKey={key} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function referenceParts(value: string): { name: string; source?: string } {
  const [name, source] = value.split('|');
  return {
    name: name?.trim() ?? value,
    ...(source?.trim() ? { source: source.trim() } : {}),
  };
}

function newestBaseItems(items: ItemVariantBaseItem[]): ItemVariantBaseItem[] {
  const newest = new Map<string, ItemVariantBaseItem>();
  for (const item of items) {
    const key = item.name.toLowerCase();
    const known = newest.get(key);
    if (!known || sourceRank(item.source) > sourceRank(known.source))
      newest.set(key, item);
  }
  return [...newest.values()];
}

function ItemVariantData({ variant }: { variant: JsonObject }) {
  const { t } = useT();
  const baseItems = newestBaseItems(variantBaseItems(variant));
  const lootTables = variantInheritedStrings(variant, 'lootTables');
  const classFeatures = variantInheritedStrings(variant, 'classFeatures');

  return (
    <div className="flex flex-col gap-4">
      {baseItems.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-display text-lg font-semibold text-ink-50">
            {t('compendium.detail.variantBaseItems')}
          </h3>
          <p className="text-sm leading-relaxed text-ink-300">
            {t('compendium.detail.variantBaseItemsIntro')}
          </p>
          <ul className="ml-5 list-disc space-y-1 text-ink-200">
            {baseItems.map((baseItem) => (
              <li key={`${baseItem.name}|${baseItem.source}`}>
                <ReferenceLink
                  category="items"
                  slug={slugify(baseItem.name)}
                  label={baseItem.name}
                  source={baseItem.source}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
      {classFeatures.length > 0 && (
        <MetaRow
          label={t('compendium.detail.variantClassFeatures')}
          value={classFeatures.map((feature) => referenceParts(feature).name).join(', ')}
        />
      )}
      {lootTables.length > 0 && (
        <MetaRow
          label={t('compendium.detail.variantFoundOn')}
          value={
            <span className="inline-flex flex-wrap gap-x-2 gap-y-1">
              {lootTables.map((table, index) => {
                const reference = referenceParts(table);
                return (
                  <span key={`${table}-${index}`}>
                    {index > 0 && ', '}
                    <ReferenceLink
                      category="loot"
                      slug={slugify(reference.name)}
                      label={reference.name}
                      {...(reference.source ? { source: reference.source } : {})}
                    />
                  </span>
                );
              })}
            </span>
          }
        />
      )}
    </div>
  );
}

function hasItemVariantData(variant: JsonObject): boolean {
  return (
    variantBaseItems(variant).length > 0 ||
    variantInheritedStrings(variant, 'classFeatures').length > 0 ||
    variantInheritedStrings(variant, 'lootTables').length > 0
  );
}

const FEATURE_FORMULAS: Readonly<Record<string, string>> = {
  trait: 'trait',
  hp: 'ownHp',
  'trait*3': 'tripleTrait',
  'hpActual * 0.33': 'thirdHp',
  'Math.floor((expectedCr <= 10) ? hp * 0.25 : 0)': 'quarterHp',
  '((expectedCr >= 0 && expectedCr <= 4) ? 10*trait : ((expectedCr >= 5 && expectedCr <= 10) ? 20*trait : ((expectedCr >= 11) ? 30*trait : 0)))':
    'perUse',
  '((expectedCr >= 0 && expectedCr <= 4) ? 7 : ((expectedCr >= 5 && expectedCr <= 10) ? 14 : ((expectedCr >= 11 && expectedCr <= 16) ? 21 : ((expectedCr >= 17) ? 28 : 0))))':
    'byCr',
};

export function SourceDataDetail({ entry }: { entry: SourceDataEntry }) {
  const { t } = useT();
  const data = Object.fromEntries(
    Object.entries(entry.data).filter(
      ([key]) =>
        ![
          'name',
          'source',
          'page',
          'srd52',
          '_copy',
          'entries',
          'hasFluff',
          'hasFluffImages',
          'reprintedAs',
          'hasNumberParam',
        ].includes(key),
    ),
  ) as JsonObject;
  if (entry.collection === 'monsterfeatures')
    for (const field of ['hp', 'dpr']) {
      const label = FEATURE_FORMULAS[String(data[field])];
      if (label) data[field] = t(`compendium.sourceData.formulas.${label}`);
    }
  const sourceData = entry._filterData?.data as Record<string, JsonValue> | undefined;
  for (const field of ['type', 'order', 'level', 'patternType']) {
    if (sourceData?.[field] !== undefined) data[field] = sourceData[field];
  }
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={entry.name}
        original={entry.englishName}
        subtitle={t(`compendium.sourceData.collections.${entry.collection}`)}
      />
      {entry.entries.length > 0 && (
        <div className="flex flex-col gap-3">
          <EntryRenderer entries={entry.entries} />
        </div>
      )}
      <SourceDataValue value={data} />
    </article>
  );
}

export function SpellDetail({ spell }: { spell: SpellEntry }) {
  const { t } = useT();
  const locale = useLocale();
  const school = spellSchoolLabel(spell.school, locale);
  const levelLabel =
    spell.level === 0
      ? t('compendium.detail.cantrip', { school })
      : t('compendium.detail.levelSchool', { level: spell.level, school });

  return (
    <article className="flex flex-col gap-5">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-ink-50 detail-title">
            {spell.name}{' '}
            <OriginalName name={spell.englishName} className="ml-2 text-lg" />
          </h1>
          <DetailBadges />
        </div>
        <p className="text-sm italic text-ink-300">
          {levelLabel}
          {spell.ritual && t('compendium.detail.ritualSuffix')}
        </p>
      </header>
      <DetailArtwork />

      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-3 rounded-lg border border-ink-700 bg-ink-900 p-4">
        <MetaCell
          label={t('compendium.detail.castingTime')}
          value={
            localizeCompendiumValue(spell.castingTime, locale, 'castingTime') ??
            spell.castingTime
          }
        />
        <MetaCell
          label={t('compendium.detail.range')}
          value={localizeCompendiumValue(spell.range, locale, 'range') ?? spell.range}
        />
        <MetaCell label={t('compendium.detail.components')} value={spell.components} />
        <MetaCell
          label={t('compendium.detail.duration')}
          value={
            localizeCompendiumValue(spell.duration, locale, 'duration') ?? spell.duration
          }
        />
      </dl>

      <div className="flex flex-col gap-3">
        <EntryRenderer entries={spell.entries} />
        {spell.entriesHigherLevel && <EntryRenderer entries={spell.entriesHigherLevel} />}
      </div>

      {Boolean(spell.classes?.length || spell.subclasses?.length) && (
        <div className="flex flex-col gap-2 border-t border-ink-700 pt-4 text-sm">
          {spell.classes && spell.classes.length > 0 && (
            <MetaRow
              label={t('compendium.filters.labels.class')}
              value={
                <ClassReferenceList
                  values={spell.classes}
                  {...(spell._englishClasses
                    ? { referenceValues: spell._englishClasses }
                    : {})}
                />
              }
            />
          )}
          {spell.subclasses && spell.subclasses.length > 0 && (
            <MetaRow
              label={t('compendium.filters.labels.subclass')}
              value={
                <SubclassReferenceList
                  values={spell.subclasses}
                  {...(spell._englishSubclasses
                    ? { referenceValues: spell._englishSubclasses }
                    : {})}
                />
              }
            />
          )}
        </div>
      )}
    </article>
  );
}

export function SpeciesDetail({
  species,
  subtitle,
}: {
  species: SpeciesEntry;
  subtitle?: string;
}) {
  const { t, locale } = useT();
  const defaultSubtitle = species.parentRace
    ? t('compendium.detail.subraceOf', { parent: species.parentRace })
    : (localizeCompendiumValue(species.creatureType, locale, 'creatureType') ??
      species.creatureType);
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={species.name}
        original={species.englishName}
        subtitle={subtitle ?? defaultSubtitle}
      />
      <MetadataList>
        <MetaRow
          label={t('compendium.detail.size')}
          value={
            species.sizeText ||
            localizeCompendiumValue(species.size, locale, 'objectSize')
          }
        />
        <MetaRow
          label={t('compendium.detail.speed')}
          value={localizeCompendiumValue(species.speed, locale, 'speed') ?? species.speed}
        />
      </MetadataList>
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={species.entries} />
      </div>
    </article>
  );
}

export function FeatDetail({ feat, subtitle }: { feat: FeatEntry; subtitle?: string }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={feat.name}
        original={feat.englishName}
        subtitle={subtitle ?? featCategoryLabel(feat.category, t, locale)}
      />
      <MetadataList>
        {feat.prerequisite && (
          <MetaRow
            label={t('compendium.detail.prerequisite')}
            value={<ClassReferenceText text={feat.prerequisite} />}
          />
        )}
      </MetadataList>
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={feat.entries} />
      </div>
    </article>
  );
}

export function BackgroundDetail({ background }: { background: BackgroundEntry }) {
  const { t } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={background.name}
        original={background.englishName}
        subtitle={t('compendium.detail.background')}
      />
      <MetadataList>
        {background.prerequisite && (
          <MetaRow
            label={t('compendium.detail.prerequisite')}
            value={<ClassReferenceText text={background.prerequisite} />}
          />
        )}
        <MetaRow
          label={t('compendium.detail.abilityScores')}
          value={background.abilityScores}
        />
        <MetaRow
          label={t('compendium.detail.skillProficiencies')}
          value={background.skills}
        />
        <MetaRow
          label={t('compendium.detail.toolProficiencies')}
          value={background.tools}
        />
        {background.feat && (
          <MetaRow
            label={t('compendium.detail.feat')}
            value={<ClassReferenceText text={background.feat} />}
          />
        )}
      </MetadataList>
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={background.entries} />
      </div>
    </article>
  );
}

export function RuleDetail({ rule, subtitle }: { rule: RuleEntry; subtitle?: string }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={rule.name}
        original={rule.englishName}
        subtitle={subtitle ?? ruleSubtitle(rule.ruleType, t, locale)}
      />
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={rule.entries} />
      </div>
    </article>
  );
}

export function ActionDetail({ action }: { action: ActionEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={action.name}
        original={action.englishName}
        subtitle={t('compendium.detail.action')}
      />
      {action.time && (
        <MetaRow
          label={t('compendium.detail.time')}
          value={localizeCompendiumValue(action.time, locale, 'actionTime')}
        />
      )}
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={action.entries} />
      </div>
    </article>
  );
}

export function OptionalFeatureDetail({ feature }: { feature: OptionalFeatureEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={feature.name}
        original={feature.englishName}
        subtitle={codeLabel(feature.featureType, locale)}
      />
      <MetadataList>
        {feature.prerequisite && (
          <MetaRow
            label={t('compendium.detail.prerequisite')}
            value={<ClassReferenceText text={feature.prerequisite} />}
          />
        )}
      </MetadataList>
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={feature.entries} />
      </div>
    </article>
  );
}

export function DeityDetail({ deity }: { deity: DeityEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={deity.name}
        original={deity.englishName}
        subtitle={[
          deity.title,
          localizeCompendiumValue(deity.pantheon, locale, 'pantheon') ?? deity.pantheon,
        ]
          .filter(Boolean)
          .join(' - ')}
      />
      <MetadataList>
        <MetaRow
          label={t('compendium.detail.alignment')}
          value={
            localizeCompendiumValue(deity.alignment, locale, 'alignment') ??
            deity.alignment
          }
        />
        <MetaRow
          label={t('compendium.detail.domains')}
          value={
            localizeCompendiumValue(deity.domains, locale, 'domains') ?? deity.domains
          }
        />
        <MetaRow label={t('compendium.detail.province')} value={deity.province} />
        <MetaRow label={t('compendium.detail.deityGroup')} value={deity.category} />
        <MetaRow label={t('compendium.detail.plane')} value={deity.plane} />
        <MetaRow label={t('compendium.detail.worshipers')} value={deity.worshipers} />
        <MetaRow label={t('compendium.detail.altNames')} value={deity.altNames} />
        <MetaRow label={t('compendium.detail.symbol')} value={deity.symbol} />
      </MetadataList>
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={deity.entries} />
      </div>
    </article>
  );
}

export function HazardDetail({ hazard }: { hazard: HazardEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={hazard.name}
        original={hazard.englishName}
        subtitle={
          localizeCompendiumValue(hazard.hazardType, locale, 'hazardType') ??
          hazard.hazardType
        }
      />
      {hazard.rating && (
        <MetadataList>
          <MetaRow label={t('compendium.detail.threat')} value={hazard.rating} />
        </MetadataList>
      )}
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={hazard.entries} />
      </div>
    </article>
  );
}

export function BoonDetail({ boon }: { boon: BoonEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={boon.name}
        original={boon.englishName}
        subtitle={
          localizeCompendiumValue(boon.boonType, locale, 'boonType') ?? boon.boonType
        }
      />
      {boon.rarity && (
        <MetadataList>
          <MetaRow label={t('compendium.detail.rarity')} value={boon.rarity} />
        </MetadataList>
      )}
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={boon.entries} />
      </div>
    </article>
  );
}

type Translate = (key: string, vars?: Record<string, string | number>) => string;

function itemBonusText(item: ItemEntry, t: Translate): string {
  return [
    ...BONUS_KEYS.filter((key) => item.bonuses?.[key]).map((key) => {
      const value = formatModifier(item.bonuses![key]!);
      return key === 'save' && item.saveAbility
        ? t('compendium.detail.bonusValues.abilitySave', {
            value,
            ability: t(`character.sheet.abilities.${item.saveAbility}`),
          })
        : t(`compendium.detail.bonusValues.${key}`, { value });
    }),
    ...(item.abilityBonuses ?? []).map(({ ability, value, set }) =>
      t(`compendium.detail.bonusValues.${set ? 'abilitySet' : 'abilityAdd'}`, {
        value: set ? value : formatModifier(value),
        ability: t(`character.sheet.abilities.${ability}`),
      }),
    ),
  ].join(', ');
}

function itemArmorText(item: ItemEntry, t: Translate): string {
  if (!item.ac) return '';
  const type = parseArmorType(item.type);
  if (type === 'light')
    return t('compendium.detail.armorValues.light', { value: item.ac });
  if (type === 'medium')
    return t('compendium.detail.armorValues.medium', { value: item.ac });
  return item.ac;
}

function itemChargesText(item: ItemEntry, t: Translate): string {
  const charges = item.charges;
  if (!charges?.max) return '';
  if (charges.reset === 'none') return String(charges.max);
  const reset = t(`compendium.detail.chargesResets.${charges.reset}`);
  return charges.regain
    ? t('compendium.detail.chargesRegain', {
        count: charges.max,
        regain: charges.regain.includes('d')
          ? `{@dice ${charges.regain}}`
          : charges.regain,
        reset,
      })
    : t('compendium.detail.chargesReturn', { count: charges.max, reset });
}

function itemTravelRows(item: ItemEntry, t: Translate): Array<[string, string]> {
  const { mount, ship } = item;
  const rows: Array<[string, string | undefined]> = [];
  if (mount)
    rows.push(
      ['speed', t('compendium.detail.travel.feet', { value: mount.speed })],
      [
        'carryingCapacity',
        t('compendium.detail.travel.pounds', { value: mount.capacity }),
      ],
    );
  if (ship) {
    const { ac, hp, threshold, speed, crew, crewMax, passengers, cargo } = ship;
    rows.push(
      ['speed', speed == null ? '' : t('compendium.detail.travel.mph', { value: speed })],
      [
        'crew',
        crew == null
          ? ''
          : crewMax == null
            ? String(crew)
            : t('compendium.detail.travel.crewRange', { min: crew, max: crewMax }),
      ],
      ['passengers', passengers == null ? '' : String(passengers)],
      [
        'cargo',
        cargo == null ? '' : t('compendium.detail.travel.tons', { value: cargo }),
      ],
      ['armorClass', ac == null ? '' : String(ac)],
      ['hitPoints', hp == null ? '' : String(hp)],
      ['threshold', threshold == null ? '' : String(threshold)],
    );
  }
  return rows.flatMap(([key, value]) =>
    value ? [[t(`compendium.detail.travel.labels.${key}`), value]] : [],
  );
}

export function ItemDetail({
  item,
  subtitle,
}: {
  item: ItemEntry;
  subtitle?: ReactNode;
}) {
  const { t } = useT();
  const locale = useLocale();
  const typeLabel = itemTypeLabel(item.type, locale);
  const itemSubtitle = [
    typeLabel,
    agreeRarity(itemRarityLabel(item.rarity, locale), typeLabel),
  ]
    .filter(Boolean)
    .join(', ');
  const rules = itemRuleEntries(item, locale, t('compendium.detail.weaponMastery'));
  const variables = variantInherits(item.variant);
  const entries = [
    ...interpolateVariantEntries(item.entries, variables),
    ...interpolateVariantEntries(rules.entries, variables),
  ];
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={item.name}
        original={item.englishName}
        subtitle={subtitle ?? itemSubtitle}
      />
      <MetadataList>
        <MetaRow
          label={t('compendium.detail.damage')}
          value={[
            diceText(
              localizeCompendiumValue(item.damage, locale, 'damage') ?? item.damage,
              locale,
            ),
            item.versatile
              ? t('compendium.detail.twoHandedDamage', {
                  damage: diceText(item.versatile, locale),
                })
              : '',
          ]
            .filter(Boolean)
            .join(', ')}
        />
        <MetaRow
          label={t('compendium.detail.armorClass')}
          value={itemArmorText(item, t)}
        />
        <MetaRow
          label={t('compendium.detail.requiredStrength')}
          value={item.strength ? String(item.strength) : ''}
        />
        <MetaRow
          label={t('character.sheet.skillNames.stealth')}
          value={item.stealth ? t('dice.modeDisadvantage') : ''}
        />
        <MetaRow
          label={t('compendium.detail.properties')}
          value={
            localizeCompendiumValue(item.properties, locale, 'properties') ??
            item.properties
          }
        />
        <MetaRow
          label={t('compendium.detail.range')}
          value={localizeCompendiumValue(item.range, locale, 'range') ?? item.range}
        />
        <MetaRow label={t('compendium.detail.mastery')} value={rules.masteryNames} />
        {item.attunement && (
          <MetaRow
            label={t('compendium.detail.attunement')}
            value={
              <ClassReferenceText
                text={
                  item.attunement === formatAttunement(true)
                    ? formatAttunement(true, locale)
                    : item.attunement
                }
              />
            }
          />
        )}
        <MetaRow label={t('compendium.detail.weight')} value={item.weight} />
        <MetaRow label={t('compendium.detail.value')} value={item.value} />
        <MetaRow label={t('compendium.detail.bonuses')} value={itemBonusText(item, t)} />
        <MetaRow
          label={t('compendium.detail.charges')}
          value={itemChargesText(item, t)}
        />
        <MetaRow
          label={t('compendium.detail.shots')}
          value={
            item.shots ? t('compendium.detail.shotsValue', { count: item.shots }) : ''
          }
        />
        {itemTravelRows(item, t).map(([label, value]) => (
          <MetaRow key={label} label={label} value={value} />
        ))}
      </MetadataList>
      {entries.length > 0 && (
        <div className="flex flex-col gap-3">
          <EntryRenderer entries={entries} />
        </div>
      )}
      {item.variant && (
        <section className="flex flex-col gap-3 border-t border-ink-800 pt-4">
          <h2 className="text-ember-400 section-title">
            {t('compendium.detail.variantData')}
          </h2>
          {hasItemVariantData(item.variant) ? (
            <ItemVariantData variant={item.variant} />
          ) : (
            <SourceDataValue value={item.variant} />
          )}
        </section>
      )}
    </article>
  );
}

interface SubclassColumns {
  key: string;
  name: string;
  table: ClassTable;
}

const SLOT_HEADER = /^\d(?:st|nd|rd|th|\.)$/;
const FEATURE_COLUMN = 2;

function ProgressionTable({
  table,
  featuresByLevel,
  subclassColumns = [],
}: {
  table: ClassTable;
  featuresByLevel: Map<number, string[]>;
  subclassColumns?: SubclassColumns[];
}) {
  const { t, locale } = useT();
  const fit = useStackedTable();
  const rows = table.rows.map((row, rowIndex) => {
    const merged = featuresByLevel.get(rowIndex + 1)?.join(', ');
    return row.map((cell, cellIndex) =>
      cellIndex === FEATURE_COLUMN && merged ? merged : cell,
    );
  });
  const groups = [
    { key: '', name: '', headers: table.headers.slice(FEATURE_COLUMN + 1) },
    ...subclassColumns.map((sub) => ({
      key: sub.key,
      name: sub.name,
      headers: sub.table.headers,
    })),
  ];
  const valuesFor = (rowIndex: number, group: number): string[] =>
    group === 0
      ? rows[rowIndex]!.slice(FEATURE_COLUMN + 1)
      : subclassColumns[group - 1]!.table.rows[rowIndex]!;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-ember-400 section-title">
        {t('compendium.detail.progression')}
      </h2>
      <div
        ref={fit.wrapRef}
        tabIndex={fit.stacked ? undefined : 0}
        role="region"
        aria-label={t(
          fit.stacked ? 'compendium.detail.progression' : 'common.tableScroll',
        )}
        className="table-scroll"
      >
        {fit.stacked ? (
          <ol className="flex flex-col">
            {rows.map((row, rowIndex) => (
              <li
                key={rowIndex}
                className="flex flex-col gap-1 border-b border-ink-800 px-3 py-2 text-sm text-ink-200 odd:bg-ink-950 even:bg-ink-800/60"
              >
                <p className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-semibold text-ink-50">
                    {t('compendium.detail.progressionLevel', { level: row[0]! })}
                  </span>
                  <span className="text-ink-400">
                    {parseMarkup(table.headers[1]!, locale)} {row[1]}
                  </span>
                </p>
                {row[FEATURE_COLUMN] !== '-' && (
                  <p>{parseMarkup(row[FEATURE_COLUMN]!, locale)}</p>
                )}
                {groups.map((group, groupIndex) => {
                  const values = valuesFor(rowIndex, groupIndex);
                  const slots = group.headers.flatMap((header, index) =>
                    SLOT_HEADER.test(header) && values[index] !== '-'
                      ? [`${header.replace(/\.$/, '')}: ${values[index]}`]
                      : [],
                  );
                  const other = group.headers.flatMap((header, index) =>
                    SLOT_HEADER.test(header) ? [] : [{ header, value: values[index]! }],
                  );
                  if (!slots.length && !other.length) return null;
                  return (
                    <dl
                      key={group.key}
                      className="flex flex-wrap gap-x-4 gap-y-1 text-xs"
                    >
                      {group.name && (
                        <div className="w-full font-semibold text-arcane-300">
                          <dt className="sr-only">
                            {t('compendium.classDetail.subclass')}
                          </dt>
                          <dd>{group.name}</dd>
                        </div>
                      )}
                      {other.map((item) => (
                        <div key={item.header} className="flex gap-1">
                          <dt className="text-ink-400">
                            {parseMarkup(item.header, locale)}:
                          </dt>
                          <dd className="tabular-nums text-ink-100">
                            {diceText(item.value, locale)}
                          </dd>
                        </div>
                      ))}
                      {slots.length > 0 && (
                        <div className="flex gap-1">
                          <dt className="text-ink-400">
                            {t('compendium.detail.progressionSlots')}:
                          </dt>
                          <dd className="tabular-nums text-ink-100">
                            {slots.join(', ')}
                          </dd>
                        </div>
                      )}
                    </dl>
                  );
                })}
              </li>
            ))}
          </ol>
        ) : (
          <table ref={fit.tableRef} className="data-table">
            <thead>
              {subclassColumns.length > 0 && (
                <tr className="bg-ink-950/60">
                  <td
                    colSpan={table.headers.length}
                    className="border-ink-700 bg-ink-800"
                  />
                  {subclassColumns.map((sub) => (
                    <th
                      key={sub.key}
                      scope="colgroup"
                      colSpan={sub.table.headers.length}
                      className="whitespace-nowrap border-l border-ink-700 text-center text-arcane-300"
                    >
                      {sub.name}
                    </th>
                  ))}
                </tr>
              )}
              <tr className="bg-ink-950/60">
                {table.headers.map((header) => (
                  <th
                    scope="col"
                    key={header}
                    className="whitespace-nowrap font-semibold"
                  >
                    {parseMarkup(header, locale)}
                  </th>
                ))}
                {subclassColumns.flatMap((sub) =>
                  sub.table.headers.map((header, index) => (
                    <th
                      scope="col"
                      key={`${sub.key}-${header}`}
                      className={[
                        'whitespace-nowrap font-semibold',
                        index === 0 ? 'border-l border-ink-700' : '',
                      ].join(' ')}
                    >
                      {parseMarkup(header, locale)}
                    </th>
                  )),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr
                  key={rowIndex}
                  className="align-top odd:bg-ink-950 even:bg-ink-800/60"
                >
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{parseMarkup(cell, locale)}</td>
                  ))}
                  {subclassColumns.flatMap((sub) =>
                    sub.table.headers.map((header, index) => (
                      <td
                        key={`${sub.key}-${header}`}
                        className={index === 0 ? 'border-l border-ink-700' : ''}
                      >
                        {diceText(sub.table.rows[rowIndex]![index], locale)}
                      </td>
                    )),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

type MergedFeature = ClassFeature & {
  sub: string;
  subclass?: ClassSubclass;
  privateArt?: boolean;
};

type ViewMode = 'default' | 'recent' | 'all' | 'homebrew';

function subKey(sub: { name: string; source: string }): string {
  return `${'id' in sub && typeof sub.id === 'string' ? sub.id : sub.name}|${sub.source}`;
}

function pickPreferred<T extends { source: string }>(
  group: T[],
  preferredSource?: string,
): T {
  if (preferredSource) {
    const match = group.find((s) => s.source === preferredSource);
    if (match) return match;
  }
  return group.reduce((best, s) =>
    sourceRank(s.source) > sourceRank(best.source) ? s : best,
  );
}

const ARTIFICER_SUBCLASS_KEYS = [
  { names: ['Alchemist', 'Alchemik'], key: 'alchemist' },
  { names: ['Armorer', 'Zbrojmistrz'], key: 'armorer' },
  { names: ['Artillerist', 'Artylerzysta'], key: 'artillerist' },
  { names: ['Battle Smith', 'Kowal Bitewny'], key: 'battleSmith' },
  { names: ['Cartographer', 'Kartograf'], key: 'cartographer' },
  { names: ['Reanimator'], key: 'reanimator' },
] as const;

function ArtificerSubclassComparison({ cls }: { cls: ClassEntry }) {
  const { t } = useT();
  const rows = ARTIFICER_SUBCLASS_KEYS.flatMap((subclass) => {
    const match = cls.subclasses.find((entry) =>
      subclass.names.some((name) => name === entry.name),
    );
    return match ? [{ ...subclass, name: match.name }] : [];
  });
  if (rows.length === 0) return null;

  return (
    <section
      className="flex flex-col gap-3"
      aria-labelledby="artificer-subclass-comparison"
    >
      <h2 id="artificer-subclass-comparison" className="text-ember-400 section-title">
        {t('compendium.classDetail.subclassComparison')}
      </h2>
      <FitTable tabIndex={0} role="region" aria-label={t('common.tableScroll')}>
        <thead>
          <tr className="bg-ink-950/60">
            <th scope="col" className="font-semibold">
              {t('compendium.classDetail.subclass')}
            </th>
            <th scope="col" className="font-semibold">
              {t('compendium.classDetail.subclassRole')}
            </th>
            <th scope="col" className="font-semibold">
              {t('compendium.classDetail.subclassPlaystyle')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((subclass) => (
            <tr
              key={subclass.key}
              className="align-top odd:bg-ink-950 even:bg-ink-800/60"
            >
              <th scope="row" className="whitespace-nowrap font-semibold">
                {subclass.name}
              </th>
              <td className="">
                {t(`compendium.classDetail.subclasses.${subclass.key}.role`)}
              </td>
              <td className="">
                {t(`compendium.classDetail.subclasses.${subclass.key}.playstyle`)}
              </td>
            </tr>
          ))}
        </tbody>
      </FitTable>
    </section>
  );
}

function SubclassImage({ subclass }: { subclass: ClassSubclass }) {
  const openLightbox = useLightbox((state) => state.open);
  const privateArt = useContext(PrivateArtwork);
  if (!subclass.image) return null;
  const render = (url: string) => (
    <a
      href={url}
      className="artwork-trigger"
      aria-label={subclass.name}
      onClick={(event) => {
        event.preventDefault();
        openLightbox(url, subclass.name);
      }}
    >
      <img
        src={url}
        referrerPolicy={privateArt ? 'no-referrer' : undefined}
        alt={subclass.name}
        loading="lazy"

        onError={(event) => {
          event.currentTarget.style.display = 'none';
        }}
        className="h-auto max-h-80 max-w-full cursor-zoom-in rounded-lg border border-ink-700 object-contain"
      />
    </a>
  );
  return privateArt ? (
    <HomebrewArtwork src={subclass.image}>{render}</HomebrewArtwork>
  ) : (
    render(imageUrl(subclass.image))
  );
}

function ClassStart({ cls }: { cls: ClassEntry }) {
  const { t } = useT();
  const equipmentId = useId();
  const multiclassId = useId();
  return (
    <>
      {cls.startingEquipment && (
        <section className="flex flex-col gap-2" aria-labelledby={equipmentId}>
          <h2 id={equipmentId} className="text-ember-400 section-title">
            {t('compendium.classDetail.startingEquipment')}
          </h2>
          <EntryRenderer entries={cls.startingEquipment} />
        </section>
      )}
      {cls.multiclassRequirement && (
        <section className="flex flex-col gap-2" aria-labelledby={multiclassId}>
          <h2 id={multiclassId} className="text-ember-400 section-title">
            {t('compendium.classDetail.multiclassing')}
          </h2>
          <MetaRow
            label={t('compendium.classDetail.multiclassRequirement')}
            value={cls.multiclassRequirement}
          />
          <MetaRow
            label={t('compendium.classDetail.multiclassProficiencies')}
            value={
              cls.multiclassProficiencies ??
              t('compendium.classDetail.multiclassNoProficiencies')
            }
          />
        </section>
      )}
    </>
  );
}

export function ClassDetail({
  cls,
  badge,
  subtitle,
  selectedSubclassId,
}: {
  cls: ClassEntry;
  badge?: ReactNode;
  subtitle?: string;
  selectedSubclassId?: string;
}) {
  const { t } = useT();
  const privateArt = useContext(PrivateArtwork);
  const { params, update } = useUrlSearchState();
  const locale = useLocale();
  const navigate = useNavigate();
  const { id: routeClassId, subclass: routeSubclassId } = useParams<{
    id?: string;
    subclass?: string;
  }>();
  const [selected, setSelected] = useState<string[]>([]);
  const requestedMode = params.get('subclassMode');
  const viewMode: ViewMode =
    requestedMode === 'all' || requestedMode === 'recent' || requestedMode === 'homebrew'
      ? requestedMode
      : 'default';
  const subclassSearch = params.get('subclassSearch') ?? '';
  const [showSourceLabels, setShowSourceLabels] = useState(true);

  const homebrewEntries = useHomebrewStore((s) => s.entries);
  const homebrewSubclasses = useMemo(
    () => homebrewSubclassesFor(homebrewEntries, cls),
    [homebrewEntries, cls],
  );

  const allSubclasses = useMemo(
    () => [...cls.subclasses, ...homebrewSubclasses],
    [cls.subclasses, homebrewSubclasses],
  );
  const searchSignature = params.toString();
  const querySubclassKeys = useMemo(
    () => new URLSearchParams(searchSignature).getAll('subclass'),
    [searchSignature],
  );
  const requestedRouteKeys = useMemo(
    () =>
      selectedSubclassId
        ? [selectedSubclassId]
        : routeSubclassId
          ? [routeSubclassId]
          : querySubclassKeys,
    [querySubclassKeys, routeSubclassId, selectedSubclassId],
  );
  const requestedSubclasses = useMemo(
    () =>
      requestedRouteKeys
        .map(
          (key) =>
            allSubclasses.find((subclass) => subKey(subclass) === key) ??
            findSubclassByRouteKey(allSubclasses, key),
        )
        .filter((subclass): subclass is ClassSubclass => subclass !== undefined),
    [allSubclasses, requestedRouteKeys],
  );
  const isClassRoute = routeClassId === cls.id;

  useEffect(() => {
    if (requestedSubclasses.length > 0) {
      setSelected(requestedSubclasses.map(subKey));
    } else if (isClassRoute) {
      setSelected([]);
    }
  }, [isClassRoute, requestedSubclasses]);

  const syncSelection = (next: string[]) => {
    setSelected(next);
    const nextSubclasses = next
      .map(
        (key) =>
          allSubclasses.find((subclass) => subKey(subclass) === key) ??
          findSubclassByRouteKey(allSubclasses, key),
      )
      .filter((subclass): subclass is ClassSubclass => subclass !== undefined);
    const search = new URLSearchParams(params);
    search.delete('subclass');
    if (nextSubclasses.length === 1) {
      navigate({
        pathname: `/compendium/classes/${cls.id}/${subclassRouteKey(nextSubclasses[0]!)}`,
        search: search.toString(),
      });
      return;
    }
    for (const subclass of nextSubclasses)
      search.append('subclass', subclassRouteKey(subclass));
    navigate({
      pathname: `/compendium/classes/${cls.id}`,
      search: search.toString(),
    });
  };

  const toggle = (key: string) => {
    syncSelection(
      selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key],
    );
  };

  const groups = useMemo(() => {
    const m = new Map<string, ClassSubclass[]>();
    for (const s of cls.subclasses) {
      const list = m.get(s.name) ?? [];
      list.push(s);
      m.set(s.name, list);
    }
    return m;
  }, [cls.subclasses]);

  const visibleSubclasses = useMemo(() => {
    if (viewMode === 'all') {
      return [...cls.subclasses, ...homebrewSubclasses].sort(
        (a, b) =>
          a.name.localeCompare(b.name, locale) ||
          sourceRank(a.source) - sourceRank(b.source),
      );
    }
    const base = [...groups.values()].map((group) =>
      viewMode === 'recent' ? pickPreferred(group) : pickPreferred(group, cls.source),
    );
    const list = viewMode === 'homebrew' ? [...base, ...homebrewSubclasses] : base;
    for (const subclass of requestedSubclasses) {
      if (!list.some((entry) => subKey(entry) === subKey(subclass))) list.push(subclass);
    }
    return list.sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [
    viewMode,
    groups,
    cls.subclasses,
    cls.source,
    homebrewSubclasses,
    requestedSubclasses,
    locale,
  ]);

  const searchedSubclasses = visibleSubclasses.filter((sub) =>
    normalizeSearchText(
      `${sub.name} ${sub.englishName ?? ''} ${sourceAbbrev(sub.source)}`,
    ).includes(normalizeSearchText(subclassSearch)),
  );

  const allSelected =
    searchedSubclasses.length > 0 &&
    searchedSubclasses.every((s) => selected.includes(subKey(s)));
  const toggleSelectAll = () =>
    syncSelection(
      allSelected
        ? selected.filter((key) => !searchedSubclasses.some((sub) => subKey(sub) === key))
        : [...new Set([...selected, ...searchedSubclasses.map(subKey)])],
    );
  const pickRandom = () => {
    const subclass =
      searchedSubclasses[Math.floor(Math.random() * searchedSubclasses.length)];
    if (subclass) syncSelection([subKey(subclass)]);
  };

  const selectedSubs = allSubclasses
    .filter((s) => selected.includes(subKey(s)))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, locale) ||
        sourceRank(a.source) - sourceRank(b.source),
    );

  const featuresByLevel = new Map<number, string[]>();
  const addLevel = (level: number, name: string) => {
    const list = featuresByLevel.get(level) ?? [];
    list.push(name);
    featuresByLevel.set(level, list);
  };
  for (const f of cls.features) addLevel(f.level, f.name);
  for (const sub of selectedSubs) for (const f of sub.features) addLevel(f.level, f.name);

  const merged: MergedFeature[] = [
    ...cls.features.map((f) => ({ ...f, sub: '' })),
    ...selectedSubs.flatMap((sub) => {
      const privateArt = homebrewSubclasses.includes(sub);
      const context =
        sub.image || sub.lore?.length
          ? [
              {
                level: sub.features[0]?.level ?? 3,
                name: sub.name,
                entries: [],
                sub: sub.name,
                subclass: sub,
                privateArt,
              },
            ]
          : [];
      return [
        ...context,
        ...sub.features.map((f) => ({ ...f, sub: sub.name, privateArt })),
      ];
    }),
  ].sort((a, b) => {
    const level = a.level - b.level;
    if (level !== 0) return level;
    const rank = (feature: MergedFeature) => (feature.subclass ? 1 : feature.sub ? 2 : 0);
    return rank(a) - rank(b);
  });
  const linked = linkedOptions(merged);
  const listed = listedOptions(merged);

  return (
    <article className="flex flex-col gap-6">
      <DetailHeader
        title={cls.name}
        original={cls.englishName}
        subtitle={subtitle ?? t('compendium.classDetail.subtitle')}
        badge={badge}
      />
      {cls.intro && cls.intro.length > 0 && (
        <div className="flex flex-col gap-3">
          <EntryRenderer entries={cls.intro} />
        </div>
      )}
      {cls.id === 'artificer' && (
        <section className="flex flex-col gap-2" aria-labelledby="class-overview">
          <h2 id="class-overview" className="text-ember-400 section-title">
            {t('compendium.classDetail.overview')}
          </h2>
          <p className="leading-relaxed text-ink-200">
            {t('compendium.classDetail.artificerOverview')}
          </p>
        </section>
      )}
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-3 rounded-lg border border-ink-700 bg-ink-900 p-4">
        <MetaCell
          label={t('compendium.classDetail.hitDie')}
          value={diceText(cls.hitDie, locale)}
        />
        <MetaCell
          label={t('compendium.classDetail.primaryAbility')}
          value={cls.primaryAbility}
        />
        <MetaCell
          label={t('compendium.classDetail.savingThrows')}
          value={cls.savingThrows || '-'}
        />
      </dl>
      {cls.proficiencies && (
        <MetaRow
          label={t('compendium.classDetail.proficiencies')}
          value={cls.proficiencies}
        />
      )}
      <ClassStart cls={cls} />

      <ProgressionTable
        table={cls.table}
        featuresByLevel={featuresByLevel}
        subclassColumns={selectedSubs.flatMap((sub) =>
          sub.table
            ? [
                {
                  key: subKey(sub),
                  name: selectedSubs.some(
                    (other) => other !== sub && other.name === sub.name,
                  )
                    ? `${sub.name} (${sub.source})`
                    : sub.name,
                  table: sub.table,
                },
              ]
            : [],
        )}
      />

      {cls.id === 'artificer' && <ArtificerSubclassComparison cls={cls} />}

      {allSubclasses.length > 0 && (
        <div data-print-hide className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink-300">
              {t('compendium.classDetail.subclassPrompt', { title: cls.subclassTitle })}
            </p>
            <div className="flex flex-wrap items-center gap-1">
              <Select
                value={viewMode}
                onChange={(e) =>
                  update(
                    {
                      subclassMode: e.target.value === 'default' ? null : e.target.value,
                    },
                    true,
                  )
                }
                aria-label={t('compendium.classDetail.viewLabel')}
                className="max-w-full"
              >
                <option value="default">{t('compendium.classDetail.viewDefault')}</option>
                <option value="recent">{t('compendium.classDetail.viewRecent')}</option>
                <option value="all">{t('compendium.classDetail.viewAll')}</option>
                {homebrewSubclasses.length > 0 && (
                  <option value="homebrew">
                    {t('compendium.classDetail.viewHomebrew')}
                  </option>
                )}
              </Select>
              <Button
                type="button"
                onClick={toggleSelectAll}
                aria-label={t('compendium.classDetail.selectAllLabel')}
                aria-pressed={allSelected}
                size="sm"
                iconOnly
                variant={allSelected ? 'primary' : 'secondary'}
              >
                <CheckSquare size={16} />
              </Button>
              <Button
                type="button"
                onClick={pickRandom}
                disabled={searchedSubclasses.length === 0}
                aria-label={t('compendium.classDetail.pickRandomLabel')}
                size="sm"
                iconOnly
              >
                <Shuffle size={16} />
              </Button>
              <Button
                type="button"
                onClick={() => syncSelection([])}
                aria-label={t('compendium.classDetail.resetSelectionLabel')}
                size="sm"
                iconOnly
              >
                <RotateCcw size={16} />
              </Button>
              <Button
                type="button"
                onClick={() => setShowSourceLabels((v) => !v)}
                aria-label={t('compendium.classDetail.toggleSourceLabelsLabel')}
                aria-pressed={showSourceLabels}
                size="sm"
                iconOnly
                variant={showSourceLabels ? 'primary' : 'secondary'}
              >
                <Tag size={16} />
              </Button>
            </div>
          </div>
          <SearchField
            label={t('compendium.catalog.subclassSearch')}
            placeholder={t('compendium.catalog.subclassSearch')}
            value={subclassSearch}
            onChange={(event) =>
              update({ subclassSearch: event.target.value || null }, true)
            }
            onClear={() => update({ subclassSearch: null }, true)}
          />
          <p role="status" className="text-sm text-ink-400">
            {t('compendium.catalog.subclassCount', {
              count: selected.length,
              total: searchedSubclasses.length,
            })}
          </p>
          <div className="flex flex-wrap gap-2">
            {searchedSubclasses.map((sub) => {
              const key = subKey(sub);
              const active = selected.includes(key);
              return (
                <ToggleChip
                  key={key}
                  type="button"
                  onClick={() => toggle(key)}
                  active={active}
                >
                  {showSourceLabels
                    ? sub.name.endsWith(`(${sourceAbbrev(sub.source)})`)
                      ? sub.name
                      : `${sub.name} (${sourceAbbrev(sub.source)})`
                    : sub.name}
                </ToggleChip>
              );
            })}
          </div>
        </div>
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-ember-400 section-title">
          {t('compendium.classDetail.features')}
        </h2>
        {merged.map((feature, index) => (
          <div
            key={`${feature.sub}-${feature.name}-${feature.level}-${index}`}
            className="flex flex-col gap-2"
          >
            <h3 className="font-display text-lg font-semibold text-ink-50">
              <span className="mr-2 rounded bg-ink-800 px-1.5 py-0.5 text-xs text-ink-300">
                {t('compendium.classDetail.level', { level: feature.level })}
              </span>
              {feature.sub && feature.sub !== feature.name && (
                <span className="mr-2 rounded bg-arcane-700/50 px-1.5 py-0.5 text-xs text-arcane-200">
                  {feature.sub}
                </span>
              )}
              {proseDice(feature.name, locale)}
            </h3>
            <PrivateArtwork.Provider value={privateArt || Boolean(feature.privateArt)}>
              {feature.subclass && (
                <>
                  <SubclassImage subclass={feature.subclass} />
                  {feature.subclass.lore && (
                    <EntryRenderer entries={feature.subclass.lore} headingLevel={4} />
                  )}
                </>
              )}
              {feature.entries.length > 0 && (
                <EntryRenderer entries={feature.entries} headingLevel={4} />
              )}
              {linked[index] && (
                <LinkedOptions
                  query={linked[index]}
                  classSource={cls.source}
                  listed={listed}
                />
              )}
            </PrivateArtwork.Provider>
          </div>
        ))}
      </section>
    </article>
  );
}

function abilityMod(score: number): string {
  const mod = Math.floor((score - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

const ABILITY_LABELS = [
  ['str', 'compendium.detail.abbrStr'],
  ['dex', 'compendium.detail.abbrDex'],
  ['con', 'compendium.detail.abbrCon'],
  ['int', 'compendium.detail.abbrInt'],
  ['wis', 'compendium.detail.abbrWis'],
  ['cha', 'compendium.detail.abbrCha'],
] as const;

function AbilityGrid({
  scores,
}: {
  scores: Partial<Record<(typeof ABILITY_LABELS)[number][0], number>>;
}) {
  const { t } = useT();
  const abilities = ABILITY_LABELS.flatMap(([key, label]) => {
    const score = scores[key];
    return score == null ? [] : [{ key, label: t(label), score }];
  });
  if (!abilities.length) return null;
  return (
    <dl className="grid grid-cols-6 gap-2 border-y border-ink-700 py-3 text-center">
      {abilities.map(({ key, label, score }) => (
        <div key={key}>
          <dt className="text-xs font-semibold text-ink-400">{label}</dt>
          <dd className="text-ink-50">
            {score} <span className="text-ink-300">({abilityMod(score)})</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function SectionGroup({
  title,
  intro,
  sections,
}: {
  title?: string;
  intro?: string | undefined;
  sections: StatBlockSection[];
}) {
  const { locale } = useT();
  if (sections.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      {title && (
        <h2 className="border-b border-ember-500/40 pb-1 text-ember-400 section-title">
          {title}
        </h2>
      )}
      {intro && (
        <p className="text-sm italic text-ink-300">{parseMarkup(intro, locale)}</p>
      )}
      {sections.map((section, index) => (
        <div key={`${section.name}-${index}`} className="text-ink-200">
          {section.name && (
            <span className="font-semibold text-ink-50">
              {parseMarkup(section.name, locale)}
              {nameEnd(section.name)}{' '}
            </span>
          )}
          <EntryRenderer entries={section.entries} />
        </div>
      ))}
    </section>
  );
}

export function MonsterDetail({ monster: source }: { monster: MonsterEntry }) {
  const monster = placeSpellcasting(source);
  const { t, locale } = useT();
  const kind = monsterKind(monster, locale);
  const abilities = [
    [t('compendium.detail.abbrStr'), monster.str],
    [t('compendium.detail.abbrDex'), monster.dex],
    [t('compendium.detail.abbrCon'), monster.con],
    [t('compendium.detail.abbrInt'), monster.int],
    [t('compendium.detail.abbrWis'), monster.wis],
    [t('compendium.detail.abbrCha'), monster.cha],
  ] as const;

  const crText =
    localizeCompendiumValue(monster.crDisplay || monster.cr, locale, 'crDisplay') ??
    (monster.crDisplay || monster.cr);
  const crMatch = crText.match(/^([^ (]+)(.*)$/);
  const habitat = monster._englishHabitat ?? monster.habitat;

  return (
    <article className="flex flex-col gap-4">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-ink-50 detail-title">
            {monster.name}{' '}
            <OriginalName name={monster.englishName} className="ml-2 text-lg" />
          </h1>
          <DetailBadges />
        </div>
        <p className="text-sm italic text-ink-300">
          {kind.size && <RulesLink rule="size">{kind.size}</RulesLink>}
          {kind.size && kind.type && ' '}
          {kind.type && <RulesLink rule="creature-type">{kind.type}</RulesLink>}
          {monster.alignment && (
            <>
              ,{' '}
              <RulesLink rule="alignment">
                {monsterAlignment(monster, t, locale)}
              </RulesLink>
            </>
          )}
        </p>
      </header>
      <DetailArtwork />

      <div className="statblock flex flex-col gap-3 rounded-lg border border-ink-700 bg-ink-900 p-4">
        <MetadataList>
          <MetaRow label={t('compendium.detail.ac')} value={monster.ac} />
          <RollableRow
            label={t('compendium.detail.initiative')}
            value={initiativeText(monster.initiative, locale)}
          />
          <MetaRow
            label={t('compendium.detail.hp')}
            value={localizeFormula(monster.hp, locale)}
          />
          <MetaRow
            label={t('compendium.detail.speed')}
            value={
              localizeCompendiumValue(monster.speed, locale, 'speed') ?? monster.speed
            }
          />
        </MetadataList>

        <dl className="grid grid-cols-6 gap-2 border-y border-ink-700 py-3 text-center">
          {abilities.map(([label, score]) => {
            const mod = Math.floor((score - 10) / 2);
            const expr = `1d20 ${mod < 0 ? '-' : '+'} ${Math.abs(mod)}`;
            return (
              <div key={label}>
                <dt className="text-xs font-semibold text-ink-400">{label}</dt>
                <dd className="text-ink-50">
                  {score}{' '}
                  <RollableDice
                    variant="attack"
                    expression={expr}
                    display={`(${mod >= 0 ? `+${mod}` : mod})`}
                    label={t('compendium.detail.abilityCheck', { ability: label })}
                  />
                </dd>
              </div>
            );
          })}
        </dl>

        <MetadataList>
          <RollableRow
            label={t('compendium.detail.savingThrows')}
            value={
              localizeCompendiumValue(monster.saves, locale, 'saves') ?? monster.saves
            }
          />
          <RollableRow
            label={t('compendium.detail.skills')}
            value={
              localizeCompendiumValue(monster.skills, locale, 'skills') ?? monster.skills
            }
          />
          <MetaRow
            label={t('compendium.detail.vulnerabilities')}
            value={
              localizeCompendiumValue(
                monster.vulnerabilities,
                locale,
                'vulnerabilities',
              ) ?? monster.vulnerabilities
            }
          />
          <MetaRow
            label={t('compendium.detail.resistances')}
            value={
              localizeCompendiumValue(monster.resistances, locale, 'resistances') ??
              monster.resistances
            }
          />
          <MetaRow
            label={t('compendium.detail.immunities')}
            value={
              localizeCompendiumValue(monster.immunities, locale, 'immunities') ??
              monster.immunities
            }
          />
          <MetaRow
            label={t('compendium.detail.conditionImmunities')}
            value={
              localizeCompendiumValue(
                monster.conditionImmunities,
                locale,
                'conditionImmunities',
              ) ?? monster.conditionImmunities
            }
          />
          <MetaRow
            label={t('compendium.detail.senses')}
            value={
              localizeCompendiumValue(monster.senses, locale, 'senses') ?? monster.senses
            }
          />
          <LanguageLinks text={monster.languages} />
          {crText && (
            <p className="text-sm text-ink-200">
              <span className="font-semibold text-ink-50">
                {t('compendium.detail.cr')}:{' '}
              </span>
              <Link
                to="/dm/encounter"
                className="underline decoration-dotted decoration-ink-500 underline-offset-2 hover:text-arcane-300"
              >
                {crMatch![1]}
              </Link>
              {crMatch?.[2]}
            </p>
          )}
          <MetaRow
            label={t('compendium.detail.habitat')}
            value={
              habitat ? <HabitatLinks habitat={habitat} locale={locale} /> : undefined
            }
          />
          {monster.treasure && (
            <p className="text-sm text-ink-200">
              <span className="font-semibold text-ink-50">
                {t('compendium.detail.treasure')}:{' '}
              </span>
              <Link
                to="/dm/loot"
                className="underline decoration-dotted decoration-ink-500 underline-offset-2 hover:text-arcane-300"
              >
                {localizeCompendiumValue(monster.treasure, locale, 'treasure') ??
                  monster.treasure}
              </Link>
            </p>
          )}
          <MetaRow label={t('compendium.detail.gear')} value={monster.gear} />
        </MetadataList>
      </div>

      <SectionGroup sections={monster.traits} />
      <SectionGroup sections={monster.spellcasting} />
      <SectionGroup
        title={t('compendium.detail.actions')}
        intro={monster.actionIntro}
        sections={monster.actions}
      />
      <SectionGroup
        title={t('compendium.detail.bonusActions')}
        sections={monster.bonusActions}
      />
      <SectionGroup
        title={t('compendium.detail.reactions')}
        intro={monster.reactionIntro}
        sections={monster.reactions}
      />
      <SectionGroup
        title={t('compendium.detail.legendaryActions')}
        intro={monster.legendaryIntro}
        sections={monster.legendaryActions}
      />
      <SectionGroup
        title={t('compendium.detail.mythicActions')}
        intro={monster.mythicIntro}
        sections={monster.mythicActions ?? []}
      />
      {monster.lairActions.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="border-b border-ember-500/40 pb-1 text-ember-400 section-title">
            {t('compendium.detail.lairActions')}
          </h2>
          <EntryRenderer entries={monster.lairActions} />
        </section>
      )}
      {monster.regionalEffects.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="border-b border-ember-500/40 pb-1 text-ember-400 section-title">
            {t('compendium.detail.regionalEffects')}
          </h2>
          <EntryRenderer entries={monster.regionalEffects} />
        </section>
      )}
      <SectionGroup
        title={t('compendium.detail.variants')}
        sections={monster.variants ?? []}
      />
    </article>
  );
}

export function ConditionDetail({ condition }: { condition: ConditionEntry }) {
  const { locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-ink-50 detail-title">
            {condition.name}{' '}
            <OriginalName name={condition.englishName} className="ml-2 text-lg" />
          </h1>
          <DetailBadges />
        </div>
        <span className="badge ">
          {localizeCompendiumValue(condition.kind, locale, 'conditionKind')}
        </span>
      </header>
      <DetailArtwork />
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={condition.entries} />
      </div>
    </article>
  );
}

export function SkillDetail({ skill }: { skill: SkillEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={skill.name}
        original={skill.englishName}
        subtitle={
          skill.ability
            ? t('compendium.detail.abilitySkill', {
                ability:
                  localizeCompendiumValue(skill.ability, locale, 'ability') ??
                  skill.ability,
              })
            : t('compendium.detail.skill')
        }
      />
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={skill.entries} />
      </div>
    </article>
  );
}

export function SenseDetail({ sense }: { sense: SenseEntry }) {
  const { t } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={sense.name}
        original={sense.englishName}
        subtitle={t('compendium.detail.sense')}
      />
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={sense.entries} />
      </div>
    </article>
  );
}

export function LanguageDetail({ language }: { language: LanguageEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={language.name}
        original={language.englishName}
        subtitle={t('compendium.detail.languageTypeLanguage', {
          type:
            localizeCompendiumValue(language.languageType, locale, 'languageType') ??
            language.languageType,
        })}
      />
      <MetadataList>
        <MetaRow
          label={t('compendium.detail.script')}
          value={
            localizeCompendiumValue(language.script, locale, 'languageScript') ??
            language.script
          }
        />
        <MetaRow
          label={t('compendium.detail.typicalSpeakers')}
          value={
            localizeCompendiumValue(
              language.typicalSpeakers,
              locale,
              'typicalSpeakers',
            ) ?? language.typicalSpeakers
          }
        />
        <MetaRow label={t('compendium.detail.origin')} value={language.origin} />
        <MetaRow label={t('compendium.detail.dialects')} value={language.dialects} />
      </MetadataList>
      {language.entries.length === 0 && !language.origin && (
        <p className="text-sm text-ink-400">{t('compendium.catalog.noDescription')}</p>
      )}
      {language.entries.length > 0 && (
        <div className="flex flex-col gap-3">
          <EntryRenderer entries={language.entries} />
        </div>
      )}
    </article>
  );
}

export function CultBoonDetail({ cultBoon }: { cultBoon: CultBoonEntry }) {
  const { locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={cultBoon.name}
        original={cultBoon.englishName}
        subtitle={[
          localizeCompendiumValue(cultBoon.category, locale, 'cultBoonCategory'),
          localizeCompendiumValue(cultBoon.kind, locale, 'cultBoonKind'),
        ]
          .filter(Boolean)
          .join(' ')}
      />
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={cultBoon.entries} />
      </div>
    </article>
  );
}

export function FacilityDetail({ facility }: { facility: FacilityEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={facility.name}
        original={facility.englishName}
        subtitle={t('compendium.detail.bastionFacility', {
          type:
            localizeCompendiumValue(facility.facilityType, locale, 'facilityType') ??
            facility.facilityType,
        })}
      />
      <MetadataList>
        <MetaRow label={t('compendium.detail.level')} value={facility.level} />
        <MetaRow
          label={t('compendium.detail.prerequisite')}
          value={facility.prerequisite}
        />
        <MetaRow
          label={t('compendium.detail.space')}
          value={
            localizeCompendiumValue(facility.space, locale, 'space') ?? facility.space
          }
        />
        <MetaRow
          label={t('compendium.detail.orders')}
          value={
            localizeCompendiumValue(facility.orders, locale, 'orders') ?? facility.orders
          }
        />
      </MetadataList>
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={facility.entries} />
      </div>
    </article>
  );
}

export function RecipeDetail({ recipe }: { recipe: RecipeEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={recipe.name}
        original={recipe.englishName}
        subtitle={
          localizeCompendiumValue(recipe.recipeType, locale, 'recipeType') ??
          recipe.recipeType
        }
      />
      <MetadataList>
        <MetaRow
          label={t('compendium.detail.serves')}
          value={
            localizeCompendiumValue(recipe.serves, locale, 'serves') ?? recipe.serves
          }
        />
        <MetaRow label={t('compendium.detail.makes')} value={recipe.makes} />
        <MetaRow
          label={t('compendium.detail.diet')}
          value={localizeCompendiumValue(recipe.diet, locale, 'diet') ?? recipe.diet}
        />
        <MetaRow label={t('compendium.detail.dishTypes')} value={recipe.dishTypes} />
        <MetaRow label={t('compendium.detail.allergens')} value={recipe.allergens} />
      </MetadataList>
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={recipe.entries} />
      </div>
    </article>
  );
}

export function ObjectDetail({ object }: { object: ObjectEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-4">
      <DetailHeader
        title={object.name}
        original={object.englishName}
        subtitle={sizedType(
          localizeCompendiumValue(object.size, locale, 'objectSize'),
          localizeCompendiumValue(object.objectType, locale, 'objectType'),
        )}
      />
      <div className="statblock flex flex-col gap-3 rounded-lg border border-ink-700 bg-ink-900 p-4">
        <MetadataList>
          <MetaRow label={t('compendium.detail.ac')} value={object.ac} />
          <MetaRow label={t('compendium.detail.hp')} value={object.hp} />
          <MetaRow
            label={t('compendium.detail.speed')}
            value={localizeCompendiumValue(object.speed, locale, 'speed') ?? object.speed}
          />
        </MetadataList>
        <AbilityGrid scores={object} />
        <MetadataList>
          <MetaRow
            label={t('compendium.detail.vulnerabilities')}
            value={
              localizeCompendiumValue(
                object.vulnerabilities,
                locale,
                'vulnerabilities',
              ) ?? object.vulnerabilities
            }
          />
          <MetaRow
            label={t('compendium.detail.resistances')}
            value={
              localizeCompendiumValue(object.resistances, locale, 'resistances') ??
              object.resistances
            }
          />
          <MetaRow
            label={t('compendium.detail.immunities')}
            value={
              localizeCompendiumValue(object.immune, locale, 'immune') ?? object.immune
            }
          />
          <MetaRow
            label={t('compendium.detail.conditionImmunities')}
            value={
              localizeCompendiumValue(
                object.conditionImmunities,
                locale,
                'conditionImmunities',
              ) ?? object.conditionImmunities
            }
          />
          <MetaRow label={t('compendium.detail.senses')} value={object.senses} />
        </MetadataList>
      </div>
      {object.entries && (
        <div className="flex flex-col gap-3">
          <EntryRenderer entries={object.entries} />
        </div>
      )}
      <SectionGroup title={t('compendium.detail.actions')} sections={object.actions} />
    </article>
  );
}

export function VehicleDetail({ vehicle }: { vehicle: VehicleEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-4">
      <DetailHeader
        title={vehicle.name}
        original={vehicle.englishName}
        subtitle={sizedType(
          localizeCompendiumValue(vehicle.size, locale, 'objectSize'),
          localizeCompendiumValue(vehicle.vehicleType, locale, 'vehicleType'),
        )}
      />
      <div className="flex flex-col gap-1 rounded-lg border border-ink-700 bg-ink-900 p-4">
        <MetaRow label={t('compendium.detail.dimensions')} value={vehicle.dimensions} />
        <MetaRow
          label={t('compendium.detail.terrain')}
          value={
            localizeCompendiumValue(vehicle.terrain, locale, 'terrain') ?? vehicle.terrain
          }
        />
        <MetaRow label={t('compendium.detail.capacity')} value={vehicle.capacity} />
        <MetaRow label={t('compendium.detail.travelPace')} value={vehicle.pace} />
        <MetaRow label={t('compendium.detail.speed')} value={vehicle.speed} />
        <MetaRow label={t('compendium.detail.armorClass')} value={vehicle.ac} />
        <MetaRow label={t('compendium.detail.hitPoints')} value={vehicle.hp} />
        <MetaRow
          label={t('compendium.detail.immunities')}
          value={
            localizeCompendiumValue(vehicle.immune, locale, 'immune') ?? vehicle.immune
          }
        />
        <MetaRow
          label={t('compendium.detail.conditionImmunities')}
          value={
            localizeCompendiumValue(
              vehicle.conditionImmunities,
              locale,
              'conditionImmunities',
            ) ?? vehicle.conditionImmunities
          }
        />
        <MetaRow label={t('compendium.detail.weight')} value={vehicle.weight} />
        <MetaRow label={t('compendium.detail.cost')} value={vehicle.cost} />
        <AbilityGrid scores={vehicle} />
      </div>
      {vehicle.entries.length > 0 && (
        <div className="flex flex-col gap-3">
          <EntryRenderer entries={vehicle.entries} />
        </div>
      )}
      {(vehicle.groups ?? []).map(({ kind, sections }) => (
        <SectionGroup
          key={kind}
          title={t(`compendium.detail.vehicleGroups.${kind}`)}
          sections={sections}
        />
      ))}
      <SectionGroup title={t('compendium.detail.weapons')} sections={vehicle.weapons} />
    </article>
  );
}

export function MasteryDetail({ mastery }: { mastery: MasteryEntry }) {
  const { t } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={mastery.name}
        original={mastery.englishName}
        subtitle={t('compendium.detail.weaponMastery')}
      />
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={mastery.entries} />
      </div>
    </article>
  );
}

export function CharOptionDetail({ option }: { option: CharOptionEntry }) {
  const { t, locale } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={option.name}
        original={option.englishName}
        subtitle={
          localizeCompendiumValue(option.optionType, locale, 'optionType') ??
          option.optionType
        }
      />
      <MetadataList>
        {option.prerequisite && (
          <MetaRow
            label={t('compendium.detail.prerequisite')}
            value={<ClassReferenceText text={option.prerequisite} />}
          />
        )}
      </MetadataList>
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={option.entries} />
      </div>
    </article>
  );
}

export function TableDetail({ table }: { table: TableEntry }) {
  const { t } = useT();
  return (
    <article className="flex flex-col gap-4">
      <DetailHeader
        title={table.name}
        original={table.englishName}
        subtitle={t('compendium.detail.table')}
      />
      <EntryRenderer
        entries={[
          {
            type: 'table',
            caption: table.caption,
            colLabels: table.colLabels,
            rows: table.rows,
          },
        ]}
      />
    </article>
  );
}

export function DeckDetail({ deck }: { deck: DeckEntry }) {
  const { t } = useT();
  return (
    <article className="flex flex-col gap-5">
      <DetailHeader
        title={deck.name}
        original={deck.englishName}
        subtitle={t('compendium.detail.deckCards', { count: deck.cardCount })}
      />
      <div className="flex flex-col gap-3">
        <EntryRenderer entries={deck.entries} />
      </div>
      {deck.cards?.length ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-ember-400 section-title">
              {t('compendium.detail.deckCardList')}
            </h2>
            <Link to={`/dm/decks?deck=${deck.id}`} className="document-link">
              {t('compendium.detail.drawCards')}
            </Link>
          </div>
          <ul className="flex flex-col gap-4">
            {deck.cards.map((card, index) => (
              <li key={`${card.name}-${index}`} className="flex flex-col gap-2">
                <h3 className="font-display text-lg font-semibold text-ink-50">
                  {card.name}
                </h3>
                {card.entries.length > 0 && (
                  <EntryRenderer entries={card.entries} headingLevel={4} />
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
