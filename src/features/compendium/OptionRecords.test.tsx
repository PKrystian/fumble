import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entry } from '@/data/compendium/entry';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import type { Locale } from '@/i18n/locales';
import { linkedOptions, listedOptions, loadLinkedOptions } from './classOptions';
import { EntryLanguage } from './entryLanguage';
import { EntryRenderer } from './EntryRenderer';
import { LinkedOptions } from './OptionRecords';

const loadReferenceItems = vi.fn();
const loadReferenceEntry = vi.fn();

vi.mock('./referenceHint', () => ({
  loadReferenceItems: (...args: unknown[]) => loadReferenceItems(...args),
  loadReferenceEntry: (...args: unknown[]) => loadReferenceEntry(...args),
}));

vi.mock('./ReferenceLink', () => ({
  ReferenceLink: ({ label, source }: { label: string; source: string }) => (
    <a href={`/${label}/${source}`}>{label}</a>
  ),
}));

const option = (
  id: string,
  name: string,
  extra: Record<string, unknown> = {},
): CompendiumEntryBase =>
  ({
    id,
    name,
    source: 'XPHB',
    srd: true,
    entries: [`${name} text.`],
    ...extra,
  }) as never;

const show = (entries: Entry[], locale: Locale = 'en') =>
  render(
    <MemoryRouter>
      <EntryLanguage.Provider value={locale}>
        <EntryRenderer entries={entries} />
      </EntryLanguage.Provider>
    </MemoryRouter>,
  );

const reference = (value: string): Entry => ({
  type: 'refOptionalfeature',
  optionalfeature: value,
});

beforeEach(() => {
  loadReferenceItems.mockReset();
  loadReferenceEntry.mockReset();
});

describe('option records', () => {
  it('shows every option with its requirements and rules', async () => {
    loadReferenceEntry.mockImplementation(async ({ name }: { name: string }) =>
      name === 'Agonizing Blast'
        ? option('agonizing-blast', name, { prerequisite: 'Level 2+ Warlock' })
        : option('armor-of-shadows', name),
    );
    show([
      {
        type: 'options',
        entries: [reference('Agonizing Blast|XPHB'), reference('Armor of Shadows')],
      },
    ]);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    const heading = await screen.findByRole('heading', {
      level: 4,
      name: 'Agonizing Blast',
    });
    expect(within(heading).getByRole('link')).toHaveAttribute(
      'href',
      '/compendium/optionalfeatures/agonizing-blast/',
    );
    expect(screen.getByText('Agonizing Blast text.')).toBeVisible();
    expect(screen.getByText('Armor of Shadows text.')).toBeVisible();
    expect(screen.getAllByText('Prerequisite:')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Warlock' })).toBeVisible();
    expect(screen.queryByRole('listitem')).toBeNull();
    expect(loadReferenceEntry).toHaveBeenCalledWith(
      { category: 'optionalfeatures', name: 'Armor of Shadows', source: 'PHB' },
      'en',
    );
  });

  it('sorts an alphabetical list by the translated names', async () => {
    const names: Record<string, string> = { Archery: 'Walka', Defense: 'Obrona' };
    loadReferenceEntry.mockImplementation(async ({ name }: { name: string }) =>
      option(name.toLowerCase(), names[name]!, { englishName: name }),
    );
    show(
      [{ type: 'options', entries: [reference('Archery'), reference('Defense')] }],
      'pl',
    );
    await screen.findByText('Obrona text.');
    expect(screen.getAllByRole('heading').map((item) => item.textContent)).toEqual([
      'ObronaDefense',
      'WalkaArchery',
    ]);
  });

  it('keeps the order of a list that is not alphabetical and names a missing option', async () => {
    loadReferenceEntry.mockImplementation(async ({ name }: { name: string }) =>
      name === 'Tome' ? null : option(name.toLowerCase(), name, { entries: undefined }),
    );
    show([
      {
        type: 'options',
        entries: [reference('Tome'), reference('Chain'), reference('Blade')],
      },
    ]);
    await screen.findAllByRole('heading');
    expect(screen.getAllByRole('heading').map((item) => item.textContent)).toEqual([
      'Tome',
      'Chain',
      'Blade',
    ]);
  });

  it('keeps the list of names when nothing loads', async () => {
    loadReferenceEntry.mockResolvedValue(null);
    show([reference('Archery'), { type: 'refFeat' }]);
    await waitFor(() => expect(loadReferenceEntry).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('link', { name: 'Archery' })).toBeVisible();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('ignores options that load after leaving the page', async () => {
    let finish: (value: null) => void = () => undefined;
    loadReferenceEntry.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const view = show([reference('Archery')]);
    view.unmount();
    finish(null);
    await expect(loadReferenceEntry.mock.results[0]!.value).resolves.toBeNull();
  });
});

describe('options named only by a filter', () => {
  const feature = (text: string) => ({ entries: [text] });

  it('finds the first feature that points to each list', () => {
    expect(
      linkedOptions([
        feature('Plain.'),
        feature('{@filter options|optionalfeatures|Feature Type=EI}'),
        feature('{@filter options|optionalfeatures|feature type=EI|source=XPHB}'),
        feature('{@filter infusions|optionalfeatures|feature type=ai|source=TCE}'),
        feature('{@filter styles|feats|category=FS}'),
        feature('{@filter boons|feats|category=EB} {@filter any|feats|search}'),
      ]),
    ).toEqual([
      undefined,
      { category: 'optionalfeatures', type: 'Eldritch Invocation' },
      undefined,
      { category: 'optionalfeatures', type: 'Artificer Infusion', source: 'TCE' },
      { category: 'feats', type: 'Fighting Style' },
      undefined,
    ]);
  });

  const invocations = [
    option('b', 'Beast Speech', { source: 'PHB', featureType: 'Eldritch Invocation' }),
    option('a', 'Bolesny Wybuch', {
      source: 'XGE',
      englishName: 'Agonizing Blast',
      _filterData: { featureType: 'Eldritch Invocation' },
    }),
    option('n', 'New One', { featureType: 'Eldritch Invocation' }),
    option('m', 'Metamagic', { source: 'PHB', featureType: 'Metamagic' }),
  ];
  const query = { category: 'optionalfeatures', type: 'Eldritch Invocation' } as const;

  it('takes the options of the same rules edition or of the named book', async () => {
    loadReferenceItems.mockResolvedValue(invocations);
    await expect(loadLinkedOptions(query, 'PHB', new Set(), 'pl')).resolves.toEqual([
      { category: 'optionalfeatures', name: 'Agonizing Blast', source: 'XGE' },
      { category: 'optionalfeatures', name: 'Beast Speech', source: 'PHB' },
    ]);
    await expect(
      loadLinkedOptions({ ...query, source: 'XPHB' }, 'PHB', new Set(), 'pl'),
    ).resolves.toEqual([
      { category: 'optionalfeatures', name: 'New One', source: 'XPHB' },
    ]);
  });

  it('skips a list the class already shows', async () => {
    loadReferenceItems.mockResolvedValue(invocations);
    const listed = listedOptions([{ entries: [reference('New One|XPHB')] }]);
    await expect(loadLinkedOptions(query, 'XPHB', listed, 'en')).resolves.toEqual([]);
  });

  const showLinked = (source?: string) =>
    render(
      <MemoryRouter>
        <LinkedOptions
          query={{ ...query, ...(source ? { source } : {}) }}
          classSource="PHB"
          listed={new Set()}
        />
      </MemoryRouter>,
    );

  it('shows the linked options under the feature', async () => {
    loadReferenceItems.mockResolvedValue(invocations);
    loadReferenceEntry.mockImplementation(async ({ name }: { name: string }) =>
      option(name, name),
    );
    showLinked();
    expect(await screen.findByText('Beast Speech text.')).toBeVisible();
  });

  it('shows nothing when the options do not load', async () => {
    loadReferenceItems.mockRejectedValue(new Error('offline'));
    const view = showLinked('XPHB');
    await waitFor(() => expect(loadReferenceItems).toHaveBeenCalled());
    view.unmount();
    expect(view.container).toBeEmptyDOMElement();
  });
});
