import { useId, useState } from 'react';
import { Layers, RotateCcw } from 'lucide-react';
import { imageUrl } from '@/data/compendium/images';
import { sourceAbbrev, sourceName } from '@/data/compendium/sources';
import { applyContentMode } from '@/features/compendium/contentFilter';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { Panel } from '@/features/character/fields';
import { useContentFilter } from '@/features/campaign/store';
import { useLightbox } from '@/features/ui/lightboxStore';
import { Button, Select } from '@/features/ui/primitives';
import { useUrlSearchState } from '@/features/ui/useUrlSearchState';
import { Link } from '@/i18n/path';
import type { Locale } from '@/i18n/locales';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { DataStatusNotice } from './DataStatus';
import { deckState, useDeckStore } from './deckStore';
import {
  availableCards,
  DEFAULT_DECK,
  loadPlayableDecks,
  type PlayableDeck,
} from './decks';
import { useLocalizedData } from './useLocalizedData';

function CardImage({ path, name }: { path: string; name: string }) {
  const openLightbox = useLightbox((state) => state.open);
  const url = imageUrl(path);
  return (
    <a
      href={url}
      className="artwork-trigger shrink-0 self-center sm:self-start"
      aria-label={name}
      onClick={(event) => {
        event.preventDefault();
        openLightbox(url, name);
      }}
    >
      <img
        src={url}
        alt={name}
        loading="lazy"
        onError={(event) => {
          event.currentTarget.style.display = 'none';
        }}
        className="h-auto max-h-80 w-48 max-w-full cursor-zoom-in rounded-lg border border-ink-700 object-contain"
      />
    </a>
  );
}

function DrawnCard({ deck, index }: { deck: PlayableDeck; index: number }) {
  const { t } = useT();
  const card = deck.cards[index]!;
  return (
    <article className="flex flex-col gap-4 sm:flex-row sm:items-start">
      {card.image && <CardImage path={card.image} name={card.name} />}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-semibold text-ink-50 [overflow-wrap:anywhere]">
            {card.name}
          </h3>
          {card.replacement && <span className="badge">{t('decks.replacement')}</span>}
        </div>
        {card.entries.length > 0 && (
          <div className="reading-content flex flex-col gap-3">
            <EntryRenderer entries={card.entries} headingLevel={4} />
          </div>
        )}
      </div>
    </article>
  );
}

function DeckTool({
  deck,
  decks,
  onChoose,
}: {
  deck: PlayableDeck;
  decks: PlayableDeck[];
  onChoose: (id: string) => void;
}) {
  const { t, locale } = useT();
  const selectId = useId();
  const state = useDeckStore((store) => deckState(store, deck.id));
  const draw = useDeckStore((store) => store.draw);
  const shuffle = useDeckStore((store) => store.shuffle);
  const [position, setPosition] = useState(0);
  const left = availableCards(deck, state).length;
  const total = deck.cards.reduce((sum, card) => sum + (card.count ?? 1), 0);
  const history = state.history.filter((index) => index < deck.cards.length);
  const shown = history[position];

  return (
    <div className="flex flex-col gap-6">
      <Panel title={t('decks.deck')}>
        <div className="flex min-w-0 flex-col gap-1 text-sm sm:max-w-md">
          <label htmlFor={selectId} className="field-label">
            {t('decks.choose')}
          </label>
          <Select
            id={selectId}
            value={deck.id}
            onChange={(event) => onChoose(event.target.value)}
          >
            {decks.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({deckSource(item.source, locale)})
              </option>
            ))}
          </Select>
        </div>
        <p className="text-sm text-ink-300" role="status">
          {t('decks.left', { left, total })}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            disabled={left === 0}
            onClick={() => {
              draw(deck);
              setPosition(0);
            }}
          >
            <Layers size={16} aria-hidden="true" />
            {t('decks.draw')}
          </Button>
          <Button
            disabled={history.length === 0 && state.removed.length === 0}
            onClick={() => {
              shuffle(deck.id);
              setPosition(0);
            }}
          >
            <RotateCcw size={16} aria-hidden="true" />
            {t('decks.shuffle')}
          </Button>
          <Link to={`/compendium/decks/${deck.id}`} className="document-link">
            {t('decks.details')}
          </Link>
        </div>
        {left === 0 && <p className="notice">{t('decks.empty')}</p>}
      </Panel>

      <Panel title={t('decks.drawn')}>
        {shown === undefined ? (
          <p className="text-sm text-ink-400">{t('decks.nothing')}</p>
        ) : (
          <DrawnCard deck={deck} index={shown} />
        )}
      </Panel>

      {history.length > 0 && (
        <Panel title={t('decks.history')}>
          <ol className="flex flex-col gap-1">
            {history.map((index, item) => (
              <li key={`${item}-${index}`}>
                <button
                  type="button"
                  className="selection-row"
                  aria-pressed={item === position}
                  onClick={() => setPosition(item)}
                >
                  {deck.cards[index]!.name}
                </button>
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </div>
  );
}

function deckSource(source: string, locale: Locale): string {
  const short = sourceAbbrev(source);
  return short.length > 8 ? sourceName(source, locale) : short;
}

export function DeckDrawPage() {
  const { t, locale } = useT();
  useSeo(t('seo.pageTitles.decks'), t('seo.pageDescriptions.decks'));
  const { status, data, retry } = useLocalizedData(loadPlayableDecks);
  const mode = useContentFilter();
  const storedId = useDeckStore((state) => state.deckId);
  const select = useDeckStore((state) => state.select);
  const { params, update } = useUrlSearchState();
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const decks = applyContentMode(data ?? [], mode).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  const requested = params.get('deck');
  const deck =
    decks.find((item) => item.id === requested) ??
    decks.find((item) => item.id === storedId) ??
    decks.find(
      (item) =>
        item.id === DEFAULT_DECK ||
        item.otherVersions?.some((version) => version.id === DEFAULT_DECK),
    ) ??
    decks[0];

  const choose = (id: string) => {
    select(id);
    update({ deck: id }, true);
  };

  return (
    <div className="page-shell">
      <header className="mb-6">
        <h1 className="page-title">{t('decks.title')}</h1>
        <p className="page-description">{t('decks.description')}</p>
      </header>
      <DataStatusNotice status={status} retry={retry} />
      {status === 'ready' && !deck && <p className="notice">{t('decks.none')}</p>}
      {deck && <DeckTool key={deck.id} deck={deck} decks={decks} onChoose={choose} />}
    </div>
  );
}
