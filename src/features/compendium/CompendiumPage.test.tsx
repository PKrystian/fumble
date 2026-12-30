import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setExtras } from '@/features/campaign/testCampaign';
import {
  createSpellbook,
  serializeSpellbooks,
  SPELLBOOKS_KEY,
} from '@/features/spellbook/model';
import { useSpellbookStore } from '@/features/spellbook/store';
import { useSidebarStore } from '@/features/ui/sidebarStore';
import { useBookmarkStore } from '@/features/bookmarks/store';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { CompendiumPage } from './CompendiumPage';

const mocks = vi.hoisted(() => ({
  loadCategory: vi.fn(),
  loadMode: vi.fn(),
  result: { status: 'ready', items: [] } as {
    status: 'loading' | 'ready' | 'error';
    items: Array<Record<string, unknown>>;
    detailStatus?: 'loading' | 'ready' | 'error';
  },
  openLightbox: vi.fn(),
  category: {
    id: 'species',
    label: 'Species',
    load: vi.fn(),
    subtitle: (item: { size?: string }) => item.size ?? '',
    renderDetail: (item: { name: string }): ReactNode => `Detail ${item.name}`,
    filters: [
      {
        id: 'size',
        label: 'Size',
        valuesFor: (item: { size?: string }) => (item.size ? [item.size] : []),
      },
      {
        id: 'source',
        label: 'Source',
        valuesFor: (item: { source?: string }) => (item.source ? [item.source] : []),
      },
    ],
  },
  classCategory: {
    id: 'classes',
    label: 'Classes',
    load: vi.fn(),
    subtitle: (item: { size?: string }) => item.size ?? '',
    renderDetail: (item: { name: string }): ReactNode => `Detail ${item.name}`,
    filters: [],
  },
  itemsCategory: {
    id: 'items',
    label: 'Items',
    load: vi.fn(),
    subtitle: (item: { size?: string }) => item.size ?? '',
    renderDetail: (item: { name: string }): ReactNode => `Detail ${item.name}`,
    filters: [],
  },
  firearmsCategory: {
    id: 'firearms',
    label: 'Firearms',
    load: vi.fn(),
    subtitle: () => 'Firearm',
    renderDetail: (item: { name: string }): ReactNode => `Detail ${item.name}`,
    filters: [],
  },
  spellsCategory: {
    id: 'spells',
    label: 'Spells',
    load: vi.fn(),
    subtitle: () => 'Level 3',
    renderDetail: (item: { name: string }): ReactNode => `Detail ${item.name}`,
    filters: [],
  },
  bestiaryCategory: {
    id: 'bestiary',
    label: 'Bestiary',
    load: vi.fn(),
    subtitle: (item: { size?: string }) => item.size ?? '',
    renderDetail: (item: { name: string }): ReactNode => `Detail ${item.name}`,
    filters: [],
  },
}));

vi.mock('./categories', async () => {
  const presentation = await import('@/features/ui/detailPresentation');
  for (const category of [
    mocks.category,
    mocks.classCategory,
    mocks.itemsCategory,
    mocks.bestiaryCategory,
    mocks.spellsCategory,
  ]) {
    category.renderDetail = (item) => (
      <>
        <presentation.DetailBadges />
        <presentation.DetailArtwork />
        Detail {item.name}
      </>
    );
  }
  return {
    categories: [mocks.category, mocks.classCategory, mocks.itemsCategory],
    getCategory: (id: string) =>
      id === 'species'
        ? mocks.category
        : id === 'classes'
          ? mocks.classCategory
          : id === 'items'
            ? mocks.itemsCategory
            : id === 'bestiary'
              ? mocks.bestiaryCategory
              : id === 'spells'
                ? mocks.spellsCategory
                : id === 'firearms'
                  ? mocks.firearmsCategory
                  : undefined,
  };
});

vi.mock('./useCategoryItems', () => ({
  useCategoryItems: (category: unknown, ...args: unknown[]) => {
    mocks.loadCategory(category);
    mocks.loadMode(args[4]);
    return mocks.result;
  },
}));

vi.mock('./FilterBar', () => ({
  FilterBar: ({
    onToggle,
    onClear,
    onRandom,
    onSortField,
    onToggleSortDir,
  }: {
    onToggle: (id: string, value: string) => void;
    onClear: () => void;
    onRandom: () => void;
    onSortField: (value: string) => void;
    onToggleSortDir: () => void;
  }) => (
    <div>
      <button type="button" onClick={() => onToggle('size', 'Large')}>
        Toggle Large
      </button>
      <button type="button" onClick={() => onToggle('missing', 'Value')}>
        Toggle missing
      </button>
      <button type="button" onClick={onClear}>
        Clear filters
      </button>
      <button type="button" onClick={onRandom}>
        Random
      </button>
      <button type="button" onClick={() => onSortField('source')}>
        Sort source
      </button>
      <button type="button" onClick={() => onSortField('name')}>
        Sort name
      </button>
      <button type="button" onClick={onToggleSortDir}>
        Sort direction
      </button>
    </div>
  ),
}));

vi.mock('@/features/ui/lightboxStore', () => ({
  useLightbox: (selector: (state: { open: typeof mocks.openLightbox }) => unknown) =>
    selector({ open: mocks.openLightbox }),
}));

vi.mock('./EntryRenderer', () => ({
  EntryRenderer: ({ entries }: { entries: string[] }) => <p>{entries.join(',')}</p>,
}));

function renderPage(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/compendium" element={<CompendiumPage />} />
        <Route path="/compendium/:category" element={<CompendiumPage />} />
        <Route path="/compendium/:category/:id" element={<CompendiumPage />} />
        <Route path="/compendium/:category/:id/:subclass" element={<CompendiumPage />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.search}
    </output>
  );
}

const official = {
  id: 'dragon',
  name: 'Dragon',
  englishName: 'Dragon',
  source: 'XPHB',
  page: 12,
  size: 'Large',
  image: 'dragon.webp',
  token: 'dragon-token.webp',
  ua: true,
  lore: ['Lore text'],
  gallery: [
    { path: 'dragon.webp' },
    { path: 'other.webp', title: 'Other', credit: 'Artist' },
    { path: 'plain.webp' },
  ],
  otherVersions: [{ id: 'dragon-old', source: 'PHB' }],
};

const fumble = {
  id: 'fumble-rule',
  name: 'Fumble Rule',
  source: 'Fumble',
  srd: false,
  _fumble: true,
  category: 'species',
  subtitle: 'Fumble rule',
  entries: ['Fumble body'],
};

describe('CompendiumPage', () => {
  beforeEach(() => {
    mocks.result = { status: 'ready', items: [official] };
    setExtras(false);
    mocks.openLightbox.mockReset();
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });

  it('points to campaigns when no firearms are shown', () => {
    mocks.result = {
      status: 'ready',
      items: [
        {
          id: 'pneumatic-pistol',
          name: 'Pneumatic Pistol',
          source: 'Fumble',
          _fumble: true,
          category: 'firearms',
          subtitle: 'Firearm',
          entries: [],
        },
      ],
    };
    const hidden = renderPage('/compendium/firearms');
    expect(screen.getByRole('link', { name: 'Manage campaigns' })).toHaveAttribute(
      'href',
      '/campaigns/',
    );
    hidden.unmount();
    setExtras(true);
    renderPage('/compendium/firearms?q=nothing');
    expect(
      screen.queryByRole('link', { name: 'Manage campaigns' }),
    ).not.toBeInTheDocument();
  });

  it('renders a landing page and a not found page for invalid categories', () => {
    const landing = renderPage('/compendium');
    expect(screen.getByRole('heading', { name: 'Compendium' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Species Browse/ })).toBeInTheDocument();
    landing.unmount();

    renderPage('/compendium/unknown');
    expect(screen.getByRole('heading', { name: 'Natural 1.' })).toBeInTheDocument();
  });

  it('handles legacy missing entries and unknown selected entries', () => {
    const legacy = renderPage('/compendium/items/danoth-s-visor');
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/compendium/items/danoth-s-visor-dormant/',
    );
    legacy.unmount();

    renderPage('/compendium/species/missing');
    expect(screen.getByRole('heading', { name: 'Natural 1.' })).toBeInTheDocument();
  });

  it('redirects renamed compendium entries from the app', () => {
    const view = renderPage('/compendium/bestiary/mwaxanar');
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/compendium/bestiary/mwaxanare/',
    );
    view.unmount();
  });

  it('renders an equivalent older printing with a canonical to the preferred printing', () => {
    mocks.result = {
      status: 'ready',
      items: [
        { ...official, srd: true },
        {
          ...official,
          srd: true,
          id: 'dragon-old',
          source: 'PHB',
          hidden: true,
          otherVersions: [{ id: official.id, source: official.source }],
        },
      ],
    };

    renderPage('/compendium/species/dragon-old');

    expect(screen.getByText('Detail Dragon')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Player's Handbook \(2014\)/ }),
    ).toBeInTheDocument();
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'index, follow',
    );
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://fumble.krystianpinczak.com/compendium/species/dragon/',
    );
  });

  it('keeps entries outside the SRD out of search indexes', () => {
    mocks.result = { status: 'ready', items: [{ ...official, srd: false }] };
    renderPage(`/compendium/species/${official.id}`);
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );
  });

  it('links the print view of a class with its subclass', () => {
    mocks.result = {
      status: 'ready',
      items: generatedItems('classes') as Array<Record<string, unknown>>,
    };
    renderPage('/compendium/classes/wizard/abjurer-xphb');
    expect(screen.getByRole('link', { name: 'Print or save as PDF' })).toHaveAttribute(
      'href',
      '/print/classes/wizard/abjurer-xphb/',
    );
    expect(screen.queryByRole('link', { name: 'Spell card' })).toBeNull();
  });

  it('does not index an unknown class subclass route', () => {
    renderPage('/compendium/classes/dragon/missing-subclass');
    expect(screen.getByRole('heading', { name: 'Natural 1.' })).toBeInTheDocument();
  });

  it('shows loading, error and empty states', () => {
    mocks.result = { status: 'loading', items: [] };
    const loading = renderPage('/compendium/species');
    expect(screen.getByText(/Loading/)).toBeInTheDocument();
    loading.unmount();

    mocks.result = { status: 'error', items: [] };
    const error = renderPage('/compendium/species');
    expect(screen.getByText('Failed to load data.')).toBeInTheDocument();
    error.unmount();

    mocks.result = { status: 'ready', items: [] };
    renderPage('/compendium/species');
    expect(screen.getByText('No matches.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Random' }));
  });

  it('keeps the list scroll position and resets it only on a new page', () => {
    mocks.result = {
      status: 'ready',
      items: Array.from({ length: 120 }, (_, index) => ({
        ...official,
        id: `dragon-${index}`,
        name: `Dragon ${index}`,
      })),
    };
    const list = () => document.querySelector<HTMLElement>('ul[data-category]')!;
    const first = renderPage('/compendium/species?view=all');
    list().scrollTop = 240;
    fireEvent.scroll(list());
    first.unmount();
    renderPage('/compendium/species/dragon-3');
    expect(list().scrollTop).toBe(240);
    cleanup();
    renderPage('/compendium/species?view=all');
    expect(list().scrollTop).toBe(240);
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(list().scrollTop).toBe(0);
  });

  it('renders long lists in progressive batches', () => {
    mocks.result = {
      status: 'ready',
      items: Array.from({ length: 225 }, (_, index) => ({
        ...official,
        id: `dragon-${index}`,
        name: `Dragon ${index}`,
      })),
    };
    renderPage('/compendium/species');
    expect(screen.getAllByRole('link', { name: /Dragon/ })).toHaveLength(200);
    fireEvent.click(screen.getByRole('button', { name: 'Load 25 more' }));
    expect(screen.getAllByRole('link', { name: /Dragon/ })).toHaveLength(225);
  }, 20_000);

  it('keeps a selected detail area stable while data loads or fails', () => {
    mocks.result = { status: 'loading', items: [] };
    const loading = renderPage('/compendium/species/dragon');
    expect(loading.container.querySelector('[aria-busy="true"]')).not.toBeNull();
    loading.unmount();

    mocks.result = { status: 'error', items: [] };
    renderPage('/compendium/species/dragon');
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load data.');
  });

  it('waits for the details of a listed entry before rendering it', () => {
    mocks.result = {
      status: 'ready',
      items: [{ ...official, _chunk: 0 }],
      detailStatus: 'loading',
    };
    const loading = renderPage('/compendium/species/dragon');
    expect(loading.container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.queryByText('Detail Dragon')).toBeNull();
    expect(screen.getAllByRole('link', { name: /Dragon/ }).length).toBeGreaterThan(0);
    loading.unmount();

    mocks.result = {
      status: 'ready',
      items: [{ ...official, _chunk: 0 }],
      detailStatus: 'error',
    };
    renderPage('/compendium/species/dragon');
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load data.');
  });

  it('loads whole category data only for content search', () => {
    const list = renderPage('/compendium/species');
    expect(mocks.loadMode).toHaveBeenLastCalledWith('index');
    list.unmount();
    renderPage('/compendium/species?q=wing&searchIn=content');
    expect(mocks.loadMode).toHaveBeenLastCalledWith('full');
  });

  it.each(['loading', 'ready'] as const)(
    'shows the direct stat block with %s category data and loads the catalog on demand',
    (status) => {
      const fallback = document.createElement('main');
      fallback.id = 'prerendered-content';
      fallback.dataset.path = '/compendium/bestiary/wight/';
      const script = document.createElement('script');
      script.id = 'fumble-monster-snapshot';
      script.type = 'application/json';
      script.textContent = JSON.stringify({
        path: fallback.dataset.path,
        item: { ...official, id: 'wight', name: 'Wight', source: 'XMM' },
        indexable: true,
        locales: ['en', 'pl'],
      });
      document.body.append(fallback, script);
      mocks.result = { status, items: [official] };
      const view = renderPage('/compendium/bestiary/wight/');
      try {
        expect(mocks.loadCategory).toHaveBeenLastCalledWith(undefined);
        expect(screen.getByText('Detail Wight')).toBeInTheDocument();
        expect(fallback).not.toBeInTheDocument();
        expect(
          screen.getByRole('link', { name: 'Use in the Monster Builder' }),
        ).toHaveAttribute('href', '/dm/monster-builder/?from=wight');
        mocks.result.status = 'loading';
        fireEvent.focus(screen.getByRole('searchbox'));
        expect(mocks.loadCategory).toHaveBeenLastCalledWith(mocks.bestiaryCategory);
        expect(screen.getByText('Detail Wight')).toBeInTheDocument();
        mocks.result.status = 'error';
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'retry' } });
        expect(screen.getByRole('alert')).toHaveTextContent('Failed to load data.');
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(screen.getByText('Detail Wight')).toBeInTheDocument();
      } finally {
        view.unmount();
        script.remove();
        fallback.remove();
      }
    },
  );

  it('searches, filters, sorts and selects a random item', () => {
    mocks.result.items.push({
      ...official,
      id: 'wyvern',
      name: 'Wyvern',
      englishName: 'Wyvern',
      source: 'PHB',
    });
    renderPage('/compendium/species');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'missing' } });
    expect(screen.getByText('No matches.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    fireEvent.click(screen.getByRole('button', { name: 'Random' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'dragon' } });
    const dragon = within(document.querySelector('ul[data-category]')!).getByRole(
      'link',
      { name: /Dragon/ },
    );
    expect(dragon).toBeInTheDocument();
    expect(dragon).toHaveAttribute('href', '/compendium/species/dragon/');
    fireEvent.click(dragon);
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/compendium/species/dragon/?q=dragon',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Toggle Large' }));
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Large' }));
    fireEvent.click(screen.getByRole('button', { name: 'Toggle missing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sort source' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sort name' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sort direction' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sort direction' }));
    fireEvent.click(screen.getByRole('button', { name: 'Random' }));
    expect(screen.getByText('Detail Dragon')).toBeInTheDocument();
  });

  it('keeps generated SEO metadata and content when a category request fails', () => {
    const head = document.createElement('link');
    head.rel = 'canonical';
    head.href = 'https://fumble.krystianpinczak.com/compendium/species/dragon/';
    document.head.querySelector('link[rel="canonical"]')?.remove();
    document.head.append(head);
    const fallback = document.createElement('main');
    fallback.id = 'prerendered-content';
    fallback.dataset.path = '/compendium/species/dragon/';
    fallback.innerHTML = '<p data-prerendered-retry hidden>Retry</p>';
    document.body.append(fallback);
    mocks.result = { status: 'error', items: [] };
    renderPage('/compendium/species/dragon');
    expect(head).toBeInTheDocument();
    expect(fallback).toBeInTheDocument();
    expect(fallback.firstElementChild).not.toHaveAttribute('hidden');
    fallback.remove();
    head.remove();
  });

  it('keeps only compendium filters when opening a clean entry link', () => {
    renderPage('/compendium/species?q=dragon&utm_source=test');
    const entry = screen.getByRole('link', { name: /Dragon/ });
    fireEvent.click(entry, { ctrlKey: true });
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/compendium/species?q=dragon&utm_source=test',
    );
    fireEvent.click(entry);
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/compendium/species/dragon/?q=dragon',
    );
    expect(screen.getByTestId('location')).not.toHaveTextContent('utm_source');
  });

  it('restores search, filters and sorting from the URL', () => {
    mocks.result.items.push({
      ...official,
      id: 'wyvern',
      name: 'Wyvern',
      englishName: 'Wyvern',
      size: 'Medium',
    });
    renderPage('/compendium/species?q=dragon&size=Large&sort=size&order=desc');
    expect(screen.getByRole('searchbox')).toHaveValue('dragon');
    expect(screen.getByRole('link', { name: /Dragon/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Wyvern/ })).not.toBeInTheDocument();
  });

  it('opens an item without adding an empty search query', () => {
    renderPage('/compendium/species');
    fireEvent.click(screen.getByRole('link', { name: /Dragon/ }));
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/compendium/species/dragon/',
    );
  });

  it('adds an entry to favorites and keeps a note on it', async () => {
    useBookmarkStore.setState({ bookmarks: {} });
    renderPage('/compendium/species/dragon');
    expect(screen.queryByRole('img', { name: 'In favorites' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add to favorites' }));
    expect(screen.getByRole('button', { name: 'In favorites' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('img', { name: 'In favorites' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    const note = await screen.findByRole('textbox', { name: /Your note on/ });
    await waitFor(() => expect(note).toHaveFocus());
    fireEvent.change(note, { target: { value: 'Breath  weapon\nrecharge' } });
    expect(
      screen.getByText('23 of 5000 characters. Only you see this note.'),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('textbox', { name: /Your note on/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    fireEvent.change(screen.getByRole('textbox', { name: /Your note on/ }), {
      target: { value: 'Breath weapon' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Breath weapon')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Add note' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }));
    expect(screen.getByRole('textbox', { name: /Your note on/ })).toHaveValue(
      'Breath weapon',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }));
    expect(screen.queryByText('Breath weapon')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'In favorites' }));
    expect(useBookmarkStore.getState().bookmarks).toEqual({});
  });

  it('reports a full bookmark store', () => {
    useBookmarkStore.setState({ bookmarks: {} });
    const original = useBookmarkStore.getState();
    useBookmarkStore.setState({
      toggleFavorite: () => false,
      setNote: () => false,
    });
    renderPage('/compendium/species/dragon');
    fireEvent.click(screen.getByRole('button', { name: 'Add to favorites' }));
    expect(screen.getByRole('alert')).toHaveTextContent('limit of saved entries');
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    useBookmarkStore.setState(original, true);
  });

  it('hides and restores the entry list beside a selected entry', () => {
    useSidebarStore.setState({ listCollapsed: false });
    renderPage('/compendium/species/dragon');
    const search = screen.getByRole('searchbox');
    expect(search.closest('section')).toHaveClass('lg:flex');

    fireEvent.click(screen.getByRole('button', { name: 'Hide list' }));
    expect(useSidebarStore.getState().listCollapsed).toBe(true);
    expect(search.closest('section')).not.toHaveClass('lg:flex');
    expect(screen.getByRole('button', { name: 'Show list' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show list' }));
    expect(search.closest('section')).toHaveClass('lg:flex');
  });

  it('keeps the entry list visible without a selected entry', () => {
    useSidebarStore.setState({ listCollapsed: true });
    renderPage('/compendium/species');
    expect(screen.getByRole('searchbox').closest('section')).toHaveClass('flex');
    expect(screen.queryByRole('button', { name: 'Show list' })).not.toBeInTheDocument();
    useSidebarStore.setState({ listCollapsed: false });
  });

  it('keeps a direct Fumble link available while the library is hidden', () => {
    mocks.result = { status: 'ready', items: [fumble] };

    renderPage('/compendium/species/fumble-rule');

    expect(screen.getByRole('heading', { name: 'Fumble Rule' })).toBeInTheDocument();
    expect(screen.getByText('Fumble body')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Fumble Rule/ })).toBeInTheDocument();
  });

  it('updates the URL after a search change', () => {
    vi.useFakeTimers();
    renderPage('/compendium/species');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'dragon' } });
    act(() => vi.runAllTimers());
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/compendium/species?q=dragon',
    );
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    act(() => vi.runAllTimers());
    expect(screen.getByTestId('location')).toHaveTextContent('/compendium/species');
    vi.useRealTimers();
  });

  it('cancels a pending search update when unmounted', () => {
    vi.useFakeTimers();
    const view = renderPage('/compendium/species');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'dragon' } });
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it('evaluates valid and invalid sort parameters', () => {
    const validName = renderPage('/compendium/species?sort=name');
    validName.unmount();
    const validFilter = renderPage('/compendium/species?sort=size');
    validFilter.unmount();
    const validSource = renderPage('/compendium/species?sort=source');
    validSource.unmount();
    renderPage('/compendium/species?sort=invalid');
    expect(screen.getByRole('heading', { name: 'Species' })).toBeInTheDocument();
  });

  it('renders rich selected entry media, lore, gallery and source links', () => {
    const { container } = renderPage('/compendium/species/dragon');
    expect(screen.getByText('Detail Dragon')).toBeInTheDocument();
    expect(screen.getByText('Lore text')).toBeInTheDocument();
    expect(screen.getByText(/Artist/)).toBeInTheDocument();
    expect(screen.getByText('Unearthed Arcana')).toBeInTheDocument();

    const images = screen.getAllByRole('img');
    expect(images[0]).toHaveAttribute('src', 'https://5e.tools/img/dragon.webp');
    expect(screen.getByTitle('Token')).toHaveAttribute(
      'src',
      'https://5e.tools/img/dragon-token.webp',
    );
    expect(screen.getByAltText('Other')).toHaveAttribute(
      'src',
      'https://5e.tools/img/other.webp',
    );
    for (const image of images) fireEvent.click(image);
    expect(mocks.openLightbox).toHaveBeenCalledTimes(images.length);

    fireEvent.error(images[0]!);
    expect(images[0]).not.toBeVisible();
    fireEvent.error(screen.getByTitle('Token'));
    const galleryImage = screen.getByAltText('Other');
    fireEvent.error(galleryImage);
    expect(galleryImage.closest('figure')).toHaveStyle({ display: 'none' });

    expect(container.querySelector('a[href*="/books/xphb"]')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: /Player's Handbook \(2014\)/ }),
    ).toBeInTheDocument();
  });

  it('renders markup in gallery captions without exposing the source marker', () => {
    mocks.result = {
      status: 'ready',
      items: [
        {
          ...official,
          gallery: [
            { path: 'other.webp', title: '{#itemEntry Poczta Smoczej Łuski|XDMG}' },
          ],
        },
      ],
    };
    renderPage('/compendium/species/dragon');
    expect(screen.getByText('Poczta Smoczej Łuski')).toBeInTheDocument();
    expect(screen.queryByText('{#itemEntry Poczta Smoczej Łuski|XDMG}')).toBeNull();
    expect(screen.getByAltText('Poczta Smoczej Łuski')).toBeInTheDocument();
  });

  it('keeps constrained artwork sized by its CSS bounds', () => {
    mocks.result = {
      status: 'ready',
      items: [
        {
          ...official,
          image: 'classes/TEST/TestClass.webp',
          token: undefined,
          gallery: [],
        },
      ],
    };

    renderPage('/compendium/species/dragon');
    const image = screen.getByAltText('Dragon');
    Object.defineProperties(image, {
      naturalWidth: { configurable: true, value: 1700 },
      naturalHeight: { configurable: true, value: 2160 },
    });
    fireEvent.load(image);
    expect(image).toHaveAttribute('width', '440');
    expect(image).toHaveAttribute('height', '558');
    expect(image).toHaveClass('h-auto', 'max-h-80', 'max-w-full');
  });

  it('keeps personal artwork, tokens and gallery images behind individual requests', () => {
    const image = 'https://homebrew.invalid/cover.png';
    const token = 'https://homebrew.invalid/token.png';
    const gallery = 'https://homebrew.invalid/gallery.png';
    mocks.result.items = [
      {
        ...official,
        id: 'local-art',
        name: 'Local artwork',
        source: 'Homebrew',
        _homebrew: true,
        _manual: false,
        image,
        token,
        gallery: [{ path: gallery, title: 'Gallery image' }],
      },
    ];
    renderPage('/compendium/species/local-art?homebrewLibrary=q%3Dlocal');
    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Back to Homebrew' })).toHaveAttribute(
      'href',
      '/homebrew/?q=local',
    );
    const requests = screen.getAllByRole('button', { name: 'Show external image' });
    expect(requests).toHaveLength(3);
    for (const request of requests) fireEvent.click(request);
    const images = screen.getAllByRole('img');
    expect(images.map((element) => element.getAttribute('src'))).toEqual([
      image,
      token,
      gallery,
    ]);
    expect(
      images.every((element) => element.getAttribute('referrerPolicy') === 'no-referrer'),
    ).toBe(true);
  });

  it('renders manual and imported homebrew variants', () => {
    mocks.result = {
      status: 'ready',
      items: [
        {
          ...official,
          id: 'manual',
          name: 'Manual',
          _homebrew: true,
          _manual: true,
          subtitle: 'Own subtitle',
          body: 'Own body',
          entries: [],
          image: undefined,
          token: undefined,
          lore: [],
          gallery: [],
        },
        {
          ...official,
          id: 'imported',
          name: 'Imported',
          _homebrew: true,
          _manual: false,
          image: undefined,
          token: undefined,
          lore: [],
          gallery: [],
        },
      ],
    };
    const manual = renderPage('/compendium/species/manual');
    expect(screen.getAllByText('Own subtitle')).toHaveLength(2);
    manual.unmount();
    renderPage('/compendium/species/imported');
    expect(screen.getAllByText('Homebrew').length).toBeGreaterThan(0);
  });

  it('links own homebrew creatures to the monster builder', () => {
    mocks.result = {
      status: 'ready',
      items: [
        {
          ...official,
          id: 'own-beast',
          name: 'Own Beast',
          _homebrew: true,
          _manual: false,
        },
        {
          ...official,
          id: 'note-beast',
          name: 'Note Beast',
          _homebrew: true,
          _manual: true,
          entries: [],
        },
      ],
    };
    const own = renderPage('/compendium/bestiary/own-beast');
    expect(
      screen.getByRole('link', { name: 'Edit in the Monster Builder' }),
    ).toHaveAttribute('href', '/dm/monster-builder/?from=own-beast');
    own.unmount();
    renderPage('/compendium/bestiary/note-beast');
    expect(screen.queryByRole('link', { name: /Monster Builder/ })).toBeNull();
  });

  it('renders linked and plain sources without page numbers', () => {
    mocks.result = {
      status: 'ready',
      items: [{ ...official, id: 'linked', page: undefined }],
    };
    const linked = renderPage('/compendium/species/linked');
    expect(linked.container.querySelector('a[href*="/books/xphb"]')).toBeTruthy();
    linked.unmount();

    mocks.result = {
      status: 'ready',
      items: [{ ...official, id: 'plain', source: 'HB' }],
    };
    const plain = renderPage('/compendium/species/plain');
    expect(plain.container.querySelector('a[href*="/books/hb/"]')).toBeNull();
    plain.unmount();

    mocks.result = {
      status: 'ready',
      items: [{ ...official, id: 'plain-empty', source: 'HB', page: undefined }],
    };
    renderPage('/compendium/species/plain-empty');
    expect(screen.getByText('HB')).toBeInTheDocument();
  });

  it('names the book of entries that share a name, but not twice for own content', () => {
    mocks.result = {
      status: 'ready',
      items: [
        { ...official, id: 'new', name: 'Elf', otherVersions: [] },
        { ...official, id: 'old', name: 'Elf', source: 'PHB', otherVersions: [] },
        {
          ...official,
          id: 'own',
          name: 'Elf',
          source: 'HB',
          otherVersions: [],
          _homebrew: true,
        },
        { ...official, id: 'orc', name: 'Orc', otherVersions: [] },
      ] as never,
    };
    renderPage('/compendium/species');
    const label = (link: HTMLElement) => link.textContent;
    const elves = screen.getAllByRole('link', { name: /^Elf/ }).map(label);
    expect(elves).toHaveLength(3);
    expect(elves.filter((text) => /PHB'(?:14|24)/.test(text!))).toHaveLength(2);
    expect(label(screen.getByRole('link', { name: /^Orc/ }))).not.toContain('PHB');
  });

  it('renders a category without configured filters', () => {
    const filters = mocks.category.filters;
    Reflect.deleteProperty(mocks.category, 'filters');
    const view = renderPage('/compendium/species');
    expect(screen.getAllByText('Dragon')).not.toHaveLength(0);
    view.unmount();
    mocks.category.filters = filters;
  });

  it('lists spells from cantrips to the highest level by default', () => {
    const level = {
      id: 'level',
      label: 'Level',
      valuesFor: (item: { level?: number }) => [String(item.level ?? 0)],
      sortKey: (value: string) => Number(value),
    };
    mocks.spellsCategory.filters = [level] as never;
    mocks.result = {
      status: 'ready',
      items: [
        { id: 'aid', name: 'Aid', source: 'XPHB', level: 2 },
        { id: 'wish', name: 'Wish', source: 'XPHB', level: 9 },
        { id: 'light', name: 'Light', source: 'XPHB', level: 0 },
      ],
    };
    renderPage('/compendium/spells');
    const names = screen
      .getAllByRole('link')
      .map((link) =>
        ['Aid', 'Wish', 'Light'].find((name) => link.textContent?.startsWith(name)),
      )
      .filter(Boolean);
    expect(names).toEqual(['Light', 'Aid', 'Wish']);
    fireEvent.click(screen.getByRole('button', { name: 'Sort name' }));
    expect(screen.getByTestId('location')).toHaveTextContent('sort=name');
    mocks.spellsCategory.filters = [];
  });

  it('offers adding a spell to a spellbook on the spell detail', () => {
    localStorage.setItem(
      SPELLBOOKS_KEY,
      serializeSpellbooks({
        books: [
          createSpellbook({
            name: 'Mira',
            edition: '2024',
            classId: 'wizard',
            subclass: '',
            level: 3,
            modifier: 3,
            multiclass: [],
          }),
        ],
        activeId: null,
      }),
    );
    useSpellbookStore.getState().reload();
    mocks.result = {
      status: 'ready',
      items: [{ id: 'aid', name: 'Aid', source: 'XPHB', level: 2 }],
    };
    renderPage('/compendium/spells/aid');
    expect(
      screen.getByRole('button', { name: 'Add to a spellbook' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Print or save as PDF' })).toHaveAttribute(
      'href',
      '/print/spells/aid/',
    );
    expect(screen.getByRole('link', { name: 'Spell card' })).toHaveAttribute(
      'href',
      '/spell-cards/?spells=aid',
    );
    localStorage.clear();
    useSpellbookStore.getState().reload();
  });

  it('links a creature to its monster card', () => {
    mocks.result = {
      status: 'ready',
      items: [{ id: 'goblin', name: 'Goblin', source: 'XMM' }],
    };
    renderPage('/compendium/bestiary/goblin');
    expect(screen.getByRole('link', { name: 'Monster card' })).toHaveAttribute(
      'href',
      '/dm/monster-cards/?monsters=goblin',
    );
  });
});
