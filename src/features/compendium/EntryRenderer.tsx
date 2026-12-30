import { diceText } from '@/features/dice/diceText';
import { Fragment, type ReactNode, useContext, useId, useState } from 'react';
import type { Entry, EntryNode, TableCell } from '@/data/compendium/entry';
import { imageUrl } from '@/data/compendium/images';
import { stripMarkup } from '@/data/transform/util';
import { useRollStore } from '@/features/dice/rollStore';
import { rowsFromRanges } from '@/features/tables/model';
import { useTablesStore } from '@/features/tables/store';
import { Link } from '@/i18n/path';
import { useLightbox } from '@/features/ui/lightboxStore';
import { StaticReading } from '@/features/ui/staticReading';
import type { Locale } from '@/i18n/locales';
import { translate } from '@/i18n/useT';
import {
  abilityGenitive,
  localizePlainText,
  markupLabel,
  nameEnd,
  parseMarkup,
} from './markup';
import { ReferenceLink } from './ReferenceLink';
import { OptionRecords } from './OptionRecords';
import type { OptionReference } from './referenceHint';
import { headerRows, quoteSource, tableCellRoll as cellRollText } from './tableText';
import { type RawSpellcasting, spellcastingEntries } from '@/data/transform/spellcasting';
import { bookAnchorName, bookEntryReference } from '@/features/books/readerAnchor';
import { useEntryLocale } from './entryLanguage';
import { PrivateArtwork } from '@/features/homebrew/artworkPolicy';
import { HomebrewArtwork } from '@/features/homebrew/HomebrewImage';
import { FitTable } from '@/features/ui/FitTable';

const STATBLOCK_CATEGORY: Record<string, string> = {
  creature: 'bestiary',
  item: 'items',
  spell: 'spells',
  object: 'objects',
  vehicle: 'vehicles',
  deity: 'deities',
  race: 'species',
  trap: 'hazards',
  hazard: 'hazards',
  variantrule: 'rules',
  condition: 'conditions',
  status: 'conditions',
  disease: 'conditions',
  sense: 'senses',
  skill: 'skills',
  action: 'actions',
  optfeature: 'optionalfeatures',
  feat: 'feats',
  background: 'backgrounds',
  class: 'classes',
  language: 'languages',
  reward: 'boons',
};

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function BookImage({ src, title }: { src: string; title?: string }) {
  const open = useLightbox((s) => s.open);
  const locale = useEntryLocale();
  const plainTitle = title ? localizePlainText(stripMarkup(title), locale) : '';
  const privateArt = useContext(PrivateArtwork);
  const render = (url: string) => (
    <figure className="my-2 flex flex-col items-center gap-1">
      <a
        href={url}
        className="artwork-trigger"
        aria-label={plainTitle || translate(locale, 'common.imageViewer')}
        onClick={(event) => {
          event.preventDefault();
          open(url, plainTitle);
        }}
      >
        <img
          src={url}
          referrerPolicy={privateArt ? 'no-referrer' : undefined}
          alt={plainTitle}
          loading="lazy"

          onError={(e) => {
            e.currentTarget.closest('figure')!.style.display = 'none';
          }}
          className="h-auto max-h-[32rem] cursor-zoom-in rounded-lg border border-ink-700 object-contain"
        />
      </a>
      {title && (
        <figcaption className="text-xs text-ink-400">
          {parseMarkup(title, locale)}
        </figcaption>
      )}
    </figure>
  );
  return privateArt ? (
    <HomebrewArtwork src={src}>{render}</HomebrewArtwork>
  ) : (
    render(imageUrl(src))
  );
}

interface EntryRendererProps {
  entries: Entry[];
  headingLevel?: number;
}

export function EntryRenderer({ entries, headingLevel = 2 }: EntryRendererProps) {
  const locale = useEntryLocale();
  return (
    <>{entries.map((entry, index) => renderEntry(entry, index, locale, headingLevel))}</>
  );
}

function renderEntry(
  entry: Entry,
  key: number,
  locale: Locale,
  headingLevel = 2,
): ReactNode {
  if (typeof entry === 'string') {
    return (
      <p key={key} className="leading-7 text-ink-200">
        {parseMarkup(entry, locale)}
      </p>
    );
  }
  return renderNode(entry, key, locale, headingLevel);
}

function renderNode(
  node: EntryNode,
  key: number,
  locale: Locale,
  headingLevel = 2,
): ReactNode {
  switch (node.type) {
    case 'spellcasting':
      return renderNode(
        {
          type: 'entries',
          ...(node.name ? { name: node.name } : {}),
          entries: spellcastingEntries(node as RawSpellcasting, locale),
        },
        key,
        locale,
        headingLevel,
      );

    case 'special':
      return typeof node.condition === 'string'
        ? renderEntry(node.condition, key, locale)
        : null;

    case 'inline':
      return (
        <p key={key} className="leading-7 text-ink-200">
          {(node.entries ?? []).map((entry, index) => (
            <Fragment key={index}>{renderListItem(entry, locale)}</Fragment>
          ))}
        </p>
      );

    case 'link':
      return <EntryLink key={key} node={node} />;

    case 'tableGroup':
      return renderNode(
        {
          ...node,
          type: 'section',
          entries: Array.isArray(node.tables) ? (node.tables as Entry[]) : [],
        },
        key,
        locale,
        headingLevel,
      );

    case 'flowchart':
      return renderNode(
        {
          ...node,
          type: 'section',
          entries: Array.isArray(node.blocks) ? (node.blocks as Entry[]) : [],
        },
        key,
        locale,
        headingLevel,
      );

    case 'hr':
      return <hr key={key} />;

    case 'abilityGeneric':
      return typeof node.text === 'string' ? renderEntry(node.text, key, locale) : null;

    case 'cell':
      return renderListItem(node.entry ?? cellRollText(node), locale);

    case undefined:
    case 'entries':
    case 'section':
    case 'flowBlock':
    case 'variantInner':
    case 'variantSub':
      return (
        <EntrySection key={key} node={node} headingLevel={headingLevel} locale={locale} />
      );

    case 'list':
      return <EntryList key={key} node={node} locale={locale} />;

    case 'options':
      return (
        <OptionList key={key} entries={node.entries ?? []} headingLevel={headingLevel} />
      );

    case 'refOptionalfeature':
    case 'refFeat':
      return (
        <OptionRecords
          key={key}
          references={[optionReference(node)]}
          headingLevel={headingLevel}
        />
      );

    case 'refSubclassFeature':
      return (
        <span key={key} className="font-semibold text-ink-50">
          {subclassFeatureName(node, locale)}
        </span>
      );

    case 'abilityDc':
    case 'abilityAttackMod':
      return (
        <p key={key} className="leading-7 text-ink-200">
          {abilityFormula(node, locale)}
        </p>
      );

    case 'item':
    case 'itemSub':
    case 'itemSpell':
      return (
        <li key={key} {...bookEntryAttributes(node)}>
          {node.name && (
            <span className="font-semibold text-ink-50">
              {parseMarkup(node.name, locale)}
              {nameEnd(node.name)}{' '}
            </span>
          )}
          {renderListItem(node.entry ?? '', locale)}
          {node.entries && <EntryRenderer entries={node.entries} />}
        </li>
      );

    case 'attack': {
      const attackEntries = (node.attackEntries as Entry[] | undefined) ?? [];
      const hitEntries = (node.hitEntries as Entry[] | undefined) ?? [];
      return (
        <p key={key} className="leading-relaxed text-ink-200">
          {attackEntries.map((e, index) => (
            <Fragment key={`a${index}`}>
              {index > 0 ? ' ' : ''}
              {renderListItem(e, locale)}
            </Fragment>
          ))}
          {hitEntries.length > 0 && (
            <>
              {' '}
              <em className="text-ink-300">{markupLabel(locale, 'hit')}</em>{' '}
            </>
          )}
          {hitEntries.map((e, index) => (
            <Fragment key={`h${index}`}>
              {index > 0 ? ' ' : ''}
              {renderListItem(e, locale)}
            </Fragment>
          ))}
        </p>
      );
    }

    case 'image': {
      const href = node.href as
        { type?: string; path?: string; url?: string } | undefined;
      const src = href?.path ?? href?.url;
      if (!src) return null;
      const title = typeof node.title === 'string' ? node.title : undefined;
      return <BookImage key={key} src={src} {...(title ? { title } : {})} />;
    }

    case 'gallery': {
      const images = (node.images as EntryNode[] | undefined) ?? [];
      return (
        <div key={key} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {images.map((img, index) => renderNode(img, index, locale))}
        </div>
      );
    }

    case 'statblock': {
      const tag = typeof node.tag === 'string' ? node.tag : '';
      const rawName = typeof node.name === 'string' ? node.name : '';
      if (!rawName) return null;
      const name = localizePlainText(rawName, locale);
      const category = STATBLOCK_CATEGORY[tag];
      return (
        <p
          key={key}
          className="my-1"
          data-entry-name={slug(rawName)}
          {...bookEntryAttributes(node)}
        >
          {category ? (
            <ReferenceLink
              category={category}
              slug={slug(rawName)}
              label={name}
              {...(typeof node.source === 'string' ? { source: node.source } : {})}
            />
          ) : (
            <span className="font-semibold text-ink-50">{name}</span>
          )}{' '}
          <span className="text-xs text-ink-400">{markupLabel(locale, 'statBlock')}</span>
        </p>
      );
    }

    case 'table':
      return <RollableTable key={key} node={node} />;

    case 'inset':
    case 'insetReadaloud':
      return (
        <aside
          key={key}
          {...bookEntryAttributes(node)}
          data-entry-type={node.type}
          className="rounded-lg border border-ink-700 bg-ink-800/60 p-4 text-ink-200"
        >
          {node.name && (
            <p data-inset-title className="mb-2 font-display font-semibold text-ink-50">
              {parseMarkup(node.name, locale)}
            </p>
          )}
          {node.entries && <EntryRenderer entries={node.entries} />}
        </aside>
      );

    case 'quote':
      return (
        <blockquote key={key} className="quote-block">
          {node.entries && <EntryRenderer entries={node.entries} />}
          {quoteSource(node) && (
            <footer className="mt-2 text-right text-sm not-italic text-ink-400">
              - {parseMarkup(quoteSource(node), locale)}
            </footer>
          )}
        </blockquote>
      );

    default:
      if (node.entries) return <EntryRenderer key={key} entries={node.entries} />;
      if (node.entry != null) return renderEntry(node.entry, key, locale);
      return null;
  }
}

function EntryLink({ node }: { node: EntryNode }) {
  const locale = useEntryLocale();
  const href = node.href as { path?: string; url?: string } | undefined;
  const text = parseMarkup(typeof node.text === 'string' ? node.text : '', locale);
  if (href?.path === 'statgen.html')
    return (
      <Link to="/stat-generator" className="document-link">
        {text}
      </Link>
    );
  return href?.url && /^https?:/i.test(href.url) ? (
    <a href={href.url} target="_blank" rel="noreferrer" className="document-link">
      {text}
    </a>
  ) : (
    text
  );
}

const REFERENCE_FIELDS = {
  refOptionalfeature: ['optionalfeature', 'optionalfeatures'],
  refFeat: ['feat', 'feats'],
} as const;

const isReference = (entry: Entry): entry is EntryNode =>
  typeof entry !== 'string' && Object.hasOwn(REFERENCE_FIELDS, entry.type ?? '');

function optionReference(node: EntryNode): OptionReference {
  const [field, category] = REFERENCE_FIELDS[node.type as keyof typeof REFERENCE_FIELDS];
  const [name = '', source] = String(node[field] ?? '').split('|');
  return { category, name, source: source || 'PHB' };
}

function subclassFeatureName(node: EntryNode, locale: Locale): string {
  const parts = String(node.subclassFeature ?? '').split('|');
  return localizePlainText(parts[6] || parts[0]!, locale);
}

function OptionList({
  entries,
  headingLevel,
}: {
  entries: Entry[];
  headingLevel: number;
}) {
  return entries.length > 0 && entries.every(isReference) ? (
    <OptionRecords
      references={entries.map(optionReference)}
      headingLevel={headingLevel}
    />
  ) : (
    <EntryRenderer entries={entries} headingLevel={headingLevel} />
  );
}

const TRANSLATED_ATTRIBUTES: Readonly<Record<string, string>> = {
  wew: 'int',
  ul: 'str',
  indeks: 'dex',
};

function abilityFormula(node: EntryNode, locale: Locale): string {
  const attributes = Array.isArray(node.attributes) ? (node.attributes as string[]) : [];
  const abilities = attributes.map(
    (value) =>
      abilityGenitive(locale, TRANSLATED_ATTRIBUTES[value] ?? value) ??
      translate(locale, 'compendium.detail.spellcastingAbility'),
  );
  return translate(
    locale,
    node.type === 'abilityDc'
      ? 'compendium.detail.saveDcFormula'
      : 'compendium.detail.attackFormula',
    {
      name: node.name ?? '',
      ability: abilities.join(translate(locale, 'compendium.detail.abilityOr')),
    },
  );
}

const LIST_ITEMS = new Set(['item', 'itemSub', 'itemSpell']);

function EntryList({ node, locale }: { node: EntryNode; locale: Locale }) {
  const ordered = node.style === 'list-decimal';
  const List = ordered ? 'ol' : 'ul';
  const list = (
    <List
      className={`ml-5 space-y-1 text-ink-200 ${ordered ? 'list-decimal' : 'list-disc'}`}
    >
      {(node.items ?? []).map((item, index) =>
        typeof item !== 'string' && LIST_ITEMS.has(item.type) ? (
          renderNode(item, index, locale)
        ) : (
          <ListEntry key={index} item={item} locale={locale} />
        ),
      )}
    </List>
  );
  if (!node.name) return list;
  return (
    <div className="flex flex-col gap-1">
      <p className="font-semibold text-ink-50">{parseMarkup(node.name, locale)}</p>
      {list}
    </div>
  );
}

function ListEntry({ item, locale }: { item: Entry; locale: Locale }) {
  const reference = bookEntryReference(item);
  return (
    <li data-entry-reference={reference ? bookAnchorName(reference) : undefined}>
      {renderListItem(item, locale)}
    </li>
  );
}

function bookEntryAttributes(node: EntryNode) {
  return {
    'data-entry-id': typeof node.id === 'string' ? node.id : undefined,
    'data-page': typeof node.page === 'number' ? node.page : undefined,
  };
}

function renderListItem(item: Entry, locale: Locale): ReactNode {
  if (typeof item === 'string') return parseMarkup(item, locale);
  return renderNode(item, 0, locale);
}

function EntrySection({
  node,
  headingLevel,
  locale,
}: {
  node: EntryNode;
  headingLevel: number;
  locale: Locale;
}) {
  const id = useId();
  const Heading = `h${Math.min(6, headingLevel)}` as 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  return (
    <div
      className="flex flex-col gap-2"
      {...bookEntryAttributes(node)}
      {...(typeof node.page === 'number' ? { id: `page-${node.page}-${id}` } : {})}
      {...(typeof node.name === 'string' ? { 'data-entry-name': slug(node.name) } : {})}
    >
      {node.name && (
        <Heading className="entry-heading font-display font-bold text-ink-50">
          {parseMarkup(node.name, locale)}
        </Heading>
      )}
      {node.entries && (
        <EntryRenderer
          entries={node.entries}
          headingLevel={node.name ? headingLevel + 1 : headingLevel}
        />
      )}
    </div>
  );
}

function diceHeader(label: string | undefined): string | null {
  if (typeof label !== 'string') return null;
  const cleaned = label
    .replace(/\{[@#](?:itemEntry|item|[^\s}]+)\s*([^|}]*)[^}]*\}/g, '$1')
    .trim()
    .replace(/(\d*)[kK](?=\d)/g, '$1d');
  return /^\d*d\d+$/i.test(cleaned) ? cleaned.replace(/^d/, '1d') : null;
}

function firstCellText(cell: TableCell): string {
  return (
    typeof cell === 'number'
      ? String(cell)
      : typeof cell === 'string'
        ? cell
        : typeof cell.entry === 'string'
          ? cell.entry
          : cellRollText(cell)
  )
    .replace(/\{[@#](?:itemEntry|item|[^\s}]+)\s*([^|}]*)[^}]*\}/g, '$1')
    .trim();
}

function rowMatches(cell: TableCell, value: number, percentile: boolean): boolean {
  const text = firstCellText(cell);
  const range = text.match(/^(\d+)\s*[-\u2013]\s*(\d+)$/);
  const number = (text: string) =>
    percentile && Number(text) === 0 ? 100 : Number(text);
  if (range) return value >= number(range[1]!) && value <= number(range[2]!);
  return /^\d+$/.test(text) && number(text) === value;
}

function cellText(cell: TableCell): string {
  if (typeof cell === 'number') return String(cell);
  if (typeof cell === 'string') return cell;
  if (typeof cell.entry === 'string') return cell.entry;
  return Array.isArray(cell.entries)
    ? cell.entries.filter((item): item is string => typeof item === 'string').join(' ')
    : '';
}

function SaveTable({ node, dice }: { node: EntryNode; dice: string }) {
  const locale = useEntryLocale();
  const blocked = useTablesStore((state) => state.blocked);
  const [saved, setSaved] = useState<string | null>(null);
  const save = () => {
    const rows = (node.rows ?? []).map((raw) => {
      const { cells } = rowCells(raw);
      const [first = '', ...rest] = cells;
      return {
        range: firstCellText(first),
        text: rest.map(cellText).filter(Boolean).join(' - '),
      };
    });
    const id = useTablesStore
      .getState()
      .create(
        stripMarkup(node.caption ?? '') || translate(locale, 'tables.untitled'),
        rowsFromRanges(rows, /d100$/i.test(dice)),
        /^1?d100$/i.test(dice) ? '' : dice,
      );
    setSaved(id);
  };
  if (saved)
    return (
      <Link to={`/dm/tables/${saved}`} className="document-link text-sm">
        {translate(locale, 'tables.saved')}
      </Link>
    );
  return (
    <button
      type="button"
      disabled={blocked}
      onClick={save}
      className="text-sm text-arcane-300 underline decoration-dotted underline-offset-2 hover:text-arcane-200 disabled:opacity-50"
    >
      {translate(locale, 'tables.save')}
    </button>
  );
}

function rowCells(row: TableCell[] | EntryNode): {
  cells: TableCell[];
  indentFirst: boolean;
} {
  if (Array.isArray(row)) return { cells: row, indentFirst: false };
  return {
    cells: Array.isArray(row.row) ? (row.row as TableCell[]) : [],
    indentFirst: row.style === 'row-indent-first',
  };
}

function tableRegionLabel(node: EntryNode, locale: Locale): string {
  const about = node.caption
    ? [node.caption]
    : (headerRows(node).at(-1) ?? []).map(({ text }) => text);
  const text = about
    .map((label) =>
      diceText(localizePlainText(stripMarkup(label), locale), locale).trim(),
    )
    .filter(Boolean)
    .join(', ');
  const base = translate(locale, 'common.tableScroll');
  return text ? `${text}. ${base}` : base;
}

function RollableTable({ node }: { node: EntryNode }) {
  const locale = useEntryLocale();
  const footnotes = Array.isArray(node.footnotes) ? (node.footnotes as Entry[]) : [];
  const table = <RollableRows node={node} />;
  if (!footnotes.length) return table;
  return (
    <div>
      {table}
      <div data-table-footnotes className="mt-1 flex flex-col gap-1 text-sm text-ink-400">
        {footnotes.map((note, index) => (
          <div key={index}>{renderListItem(note, locale)}</div>
        ))}
      </div>
    </div>
  );
}

function RollableRows({ node }: { node: EntryNode }) {
  const roll = useRollStore((s) => s.roll);
  const locale = useEntryLocale();
  const [rolled, setRolled] = useState<number | null>(null);
  const rows = node.rows ?? [];
  const headers = headerRows(node);
  const dice = diceHeader(headers.at(-1)?.[0]?.text);
  const staticReading = useContext(StaticReading);
  const captionId = useId();

  const doRoll = () => {
    const outcome = roll(
      dice!,
      'normal',
      node.caption || translate(locale, 'compendium.detail.tableRoll'),
    );
    setRolled(outcome ? outcome.total : null);
  };

  return (
    <FitTable
      tabIndex={0}
      role="region"
      aria-label={tableRegionLabel(node, locale)}
      labelledBy={node.caption ? captionId : undefined}
      before={
        <>
          {node.caption && (
            <p
              id={captionId}
              data-table-caption
              className="mb-1 font-semibold text-ink-50"
            >
              {parseMarkup(node.caption, locale)}
            </p>
          )}
          {!staticReading && dice && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p role="status" aria-atomic="true" className="text-sm text-arcane-300">
                {rolled !== null &&
                  translate(locale, 'compendium.catalog.tableResult', { result: rolled })}
              </p>
              <SaveTable node={node} dice={dice} />
            </div>
          )}
        </>
      }
    >
      {headers.length > 0 && (
        <thead>
          {headers.map((labels, line) => (
            <tr key={line} className="bg-ink-950/60">
              {labels.map(({ text, width }, index) => (
                <th
                  scope={width ? 'colgroup' : 'col'}
                  colSpan={width}
                  key={index}
                  className={`font-semibold ${width ? 'text-center' : ''}`.trim()}
                >
                  {!staticReading &&
                  index === 0 &&
                  dice &&
                  line === headers.length - 1 ? (
                    <button
                      type="button"
                      onClick={doRoll}
                      title={translate(locale, 'compendium.detail.rollOnTable', {
                        dice: diceText(dice, locale),
                      })}
                      className="cursor-pointer text-arcane-300 underline decoration-dotted underline-offset-2 hover:text-arcane-500"
                    >
                      {diceText(dice, locale).replace(/^1(?=[dk])/i, '')}
                    </button>
                  ) : (
                    parseMarkup(text, locale)
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
      )}
      <tbody>
        {rows.map((rawRow, rowIndex) => {
          const { cells, indentFirst } = rowCells(rawRow);
          const hit =
            dice &&
            rolled != null &&
            rowMatches(cells[0] ?? '', rolled, /d100$/i.test(dice));
          const zebra = rowIndex % 2 === 1 ? 'bg-ink-800/60' : 'bg-ink-950';
          return (
            <tr key={rowIndex} className={hit ? 'bg-arcane-700/30' : zebra}>
              {cells.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className={['', cellIndex === 0 && indentFirst ? 'pl-6' : ''].join(' ')}
                >
                  {typeof cell === 'number' ? cell : renderListItem(cell, locale)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </FitTable>
  );
}
