import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Entry } from '@/data/compendium/entry';
import { useLightbox } from '@/features/ui/lightboxStore';
import { useRollStore } from '@/features/dice/rollStore';
import { EntryRenderer } from './EntryRenderer';
import { PrivateArtwork } from '@/features/homebrew/artworkPolicy';
import {
  renderBookChapter,
  renderMonster,
  renderStaticShell,
} from '@/seo/staticEntryRenderer';
import type { MonsterEntry } from '@/data/compendium/types';

const show = (entries: Entry[]) =>
  render(
    <MemoryRouter>
      <EntryRenderer entries={entries} />
    </MemoryRouter>,
  );
const roll = useRollStore.getState().roll;

describe('entry renderer', () => {
  it('preserves a nested heading hierarchy and caps deeply nested sections at h6', () => {
    let entry: Entry = 'Body';
    for (let index = 6; index >= 0; index -= 1)
      entry = { type: 'section', name: `Section ${index}`, entries: [entry] };
    show([entry]);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Section 0' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Section 1' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 6, name: 'Section 6' }),
    ).toBeInTheDocument();
  });

  it('shows footnotes, list names, ordered lists, and quote authors', () => {
    const { container } = show([
      {
        type: 'table',
        colLabels: ['Language'],
        rows: [['Primordial*']],
        footnotes: ['* Includes the {@i Aquan} dialect.'],
      } as Entry,
      { type: 'table', colLabels: ['A'], rows: [['1']] } as Entry,
      { type: 'list', name: 'Part 1', style: 'list-decimal', items: ['First'] } as Entry,
      {
        type: 'list',
        items: [
          { type: 'itemSub', name: 'Running Water.', entry: 'It hurts.' },
          { type: 'itemSpell', name: 'At will:', entry: '{@spell light}' },
        ],
      } as Entry,
      { type: 'quote', entries: ['Beware.'], by: 'Elminster' } as Entry,
      { type: 'quote', entries: ['Nobody.'] } as Entry,
      '{@atkr m} {@hom}The dagger returns.',
    ]);
    const notes = container.querySelectorAll('[data-table-footnotes]');
    expect(notes).toHaveLength(1);
    expect(notes[0]).toHaveTextContent('* Includes the Aquan dialect.');
    expect(screen.getByText('Part 1').nextElementSibling?.tagName).toBe('OL');
    expect(screen.getByText('Running Water.')).toBeInTheDocument();
    expect(screen.getByText('At will:')).toBeInTheDocument();
    expect([...container.querySelectorAll('footer')].map((el) => el.textContent)).toEqual(
      ['- Elminster'],
    );
    expect(container).toHaveTextContent('Hit or Miss: The dagger returns.');
  });

  it('keeps static catalogs navigable and localized without JavaScript', () => {
    const html = renderStaticShell(
      '<h1 class="page-title">Catalog</h1><a href="/pl/compendium/spells/alarm/">Alarm</a>',
      '/pl/compendium/spells/browse/1/',
    );
    expect(html).toContain('static-sidebar');
    expect(html).toContain('id="static-main" data-prerendered="true"');
    expect(html).toContain('<footer');
    expect(html).toContain('href="/pl/legal/privacy/"');
    expect(html).toContain('Polityka prywatności');
    expect(html).toContain('<details');
    expect(html).not.toContain('<button');
  });
  beforeEach(() => {
    useLightbox.setState({ src: null, caption: '' });
    useRollStore.setState({ log: [], dockOpen: false, roll });
  });

  it('renders the chapter as readable HTML with tables and no inert dice buttons', () => {
    const html = renderBookChapter(
      {
        type: 'section',
        name: 'Chapter',
        entries: [
          'Roll {@dice 1d6} {@recharge 5}.',
          { type: 'table', colLabels: ['d6', 'Treasure'], rows: [['1', 'A gold ring']] },
        ],
      },
      '/books/test/0/',
    );
    expect(html).toContain('<table');
    expect(html).toContain('A gold ring');
    expect(html).toContain('1d6');
    expect(html).toContain('Recharge');
    expect(html).not.toContain('<button');
  });

  it('renders monster mechanics in static HTML', () => {
    const monster = {
      id: 'wight',
      name: 'Wight',
      source: 'XMM',
      size: 'Medium',
      creatureType: 'Undead',
      dex: 14,
      ac: '14',
      hp: '82 (11d8 + 33)',
      str: 15,
      con: 16,
      int: 10,
      wis: 13,
      cha: 15,
      cr: '3',
      traits: [],
      actions: [],
      spellcasting: [],
      bonusActions: [],
      reactions: [],
      legendaryActions: [],
      lairActions: [],
      regionalEffects: [],
    } as unknown as MonsterEntry;
    const html = renderMonster(monster, '/compendium/bestiary/wight/');
    expect(html).toContain('Wight');
    expect(html).toContain('82');
    expect(html).not.toContain('<button');
    const fumbleMonster = { ...monster, _fumble: true, category: 'bestiary' };
    expect(renderMonster(fumbleMonster, '/compendium/bestiary/wight/')).toContain(
      'Fumble',
    );
  });

  it('preserves grouped tables, dice ranges, flow steps and formula text', () => {
    const view = show([
      {
        type: 'tableGroup',
        name: 'Tables',
        tables: [
          {
            type: 'table',
            rows: [
              [
                { type: 'cell', roll: { exact: 7 } },
                { type: 'cell', roll: { min: 8, max: 12 } },
                { type: 'cell', entry: 'Explicit cell' },
                { type: 'cell' },
              ],
            ],
          },
        ],
      },
      {
        type: 'flowchart',
        blocks: [
          { type: 'flowBlock', name: 'Next step', entries: ['Resolve the check.'] },
        ],
      },
      { type: 'tableGroup' },
      { type: 'flowchart' },
      { type: 'abilityGeneric', text: 'Add the proficiency bonus.' },
      { type: 'abilityGeneric' },
      { type: 'hr' },
    ]);
    expect(screen.getByRole('table')).toHaveTextContent('78-12Explicit cell');
    expect(view.container).toHaveTextContent('Next stepResolve the check.');
    expect(view.container).toHaveTextContent('Add the proficiency bonus.');
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  it('renders structured entry variants', () => {
    const entries = [
      'Plain {@b text}.',
      {
        type: 'section',
        name: 'Section Name',
        page: 12,
        entries: ['Section body'],
      },
      { type: 'entries' },
      {
        type: 'list',
        items: ['First item', { type: 'item', name: 'Named', entry: 'Item body' }],
      },
      { type: 'list' },
      { type: 'item', entries: ['Nested item'] },
      {
        type: 'attack',
        attackEntries: ['Attack', 'roll.'],
        hitEntries: ['Damage', 'dealt.'],
      },
      { type: 'attack' },
      {
        type: 'statblock',
        tag: 'creature',
        name: 'Ancient Dragon',
      },
      { type: 'statblock', tag: 1 },
      {
        type: 'statblock',
        tag: 'unknown',
        name: 'Unknown Block',
      },
      {
        type: 'inset',
        name: 'Tip',
        entries: ['Inset body'],
      },
      {
        type: 'insetReadaloud',
        entries: ['Read aloud'],
      },
      {
        type: 'quote',
        entries: ['A famous quote'],
      },
      {
        type: 'unknown',
        entries: ['Fallback entries'],
      },
      {
        type: 'unknown',
        entry: 'Fallback entry',
      },
      { type: 'unknown' },
    ] as Entry[];
    const view = show(entries);
    expect(view.container).toHaveTextContent('Plain text.');
    expect(view.container.querySelector('[data-page="12"]')).toHaveAttribute(
      'data-entry-name',
      'section-name',
    );
    expect(screen.queryByRole('link', { name: 'Ancient Dragon' })).toBeNull();
    expect(view.container).toHaveTextContent('Ancient Dragon');
    expect(view.container.querySelector('aside')).toHaveTextContent('TipInset body');
    expect(view.container).toHaveTextContent('Unknown Block');
    expect(view.container).toHaveTextContent('Fallback entries');
    expect(view.container).toHaveTextContent('Fallback entry');
  });

  it('localizes statblock names without changing their source slug', () => {
    const view = render(
      <MemoryRouter initialEntries={['/pl/']}>
        <EntryRenderer
          entries={
            [{ type: 'statblock', tag: 'unknown', name: 'Adult Black Dragon' }] as Entry[]
          }
        />
      </MemoryRouter>,
    );
    expect(view.container).toHaveTextContent('Dorosły Czarny Smok');
    expect(view.container.querySelector('[data-entry-name]')).toHaveAttribute(
      'data-entry-name',
      'adult-black-dragon',
    );
  });

  it('requires a request for external images embedded in personal entries', () => {
    const url = 'https://homebrew.invalid/detail.png';
    render(
      <MemoryRouter>
        <PrivateArtwork.Provider value>
          <EntryRenderer entries={[{ type: 'image', title: 'Detail', href: { url } }]} />
        </PrivateArtwork.Provider>
      </MemoryRouter>,
    );
    expect(screen.queryByRole('img', { name: 'Detail' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show external image' }));
    expect(screen.getByRole('img', { name: 'Detail' })).toHaveAttribute(
      'referrerPolicy',
      'no-referrer',
    );
    fireEvent.click(screen.getByRole('img', { name: 'Detail' }));
    expect(useLightbox.getState().src).toBe(url);
  });

  it('renders images, galleries and opens the lightbox', () => {
    const view = show([
      {
        type: 'gallery',
        images: [
          {
            type: 'image',
            title: '{@b Dragon}',
            href: { url: 'https://example.test/dragon.webp' },
          },
          {
            type: 'image',
            href: { path: 'book/dragon.webp' },
          },
          { type: 'image', href: {} },
        ],
      },
      { type: 'gallery' },
    ] as Entry[]);
    const image = screen.getByRole('img', { name: 'Dragon' });
    fireEvent.click(image);
    expect(useLightbox.getState()).toMatchObject({
      src: 'https://example.test/dragon.webp',
      caption: 'Dragon',
    });
    fireEvent.error(image);
    expect(view.container.querySelector('figure')).toHaveStyle({ display: 'none' });
  });

  it('rolls on tables and highlights matching rows', () => {
    const view = show([
      {
        type: 'table',
        caption: 'Outcome',
        colLabels: ['d1', 'Result'],
        rows: [
          ['1', 'Exact'],
          ['1-0', 'Reversed'],
          [],
          [{ type: 'item', entry: 'Object cell' }],
          {
            type: 'row',
            style: 'row-indent-first',
            row: ['2-3', 'Range'],
          },
        ],
      },
      {
        type: 'table',
        colLabels: ['Name'],
        rows: [
          ['No roll'],
          { type: 'row', row: 'invalid' },
          [{ type: 'item', entry: 'Object cell' }],
        ],
      },
      { type: 'table' },
    ] as Entry[]);
    fireEvent.click(screen.getByRole('button', { name: 'd1' }));
    expect(useRollStore.getState().log).toHaveLength(1);
    expect(view.container.querySelector('tbody tr')).toHaveClass('bg-arcane-700/30');
    expect(view.container.querySelector('.pl-6')).toHaveTextContent('2-3');
  });

  it('renders numeric table cells and rolls against them', () => {
    useRollStore.setState({ roll: () => ({ total: 2 }) as never });
    const view = show([
      {
        type: 'table',
        caption: 'Multiclass Spellcaster',
        colLabels: ['d4', '1st', '2nd'],
        rows: [
          [1, 2, '-'],
          [2, 3, 0],
        ],
      },
    ] as Entry[]);
    const cells = [...view.container.querySelectorAll('tbody td')].map(
      (cell) => cell.textContent,
    );
    expect(cells).toEqual(['1', '2', '-', '2', '3', '0']);
    fireEvent.click(screen.getByRole('button', { name: 'd4' }));
    expect(view.container.querySelectorAll('tbody tr')[1]).toHaveClass(
      'bg-arcane-700/30',
    );
  });

  it('handles a table roll without a caption or outcome', () => {
    useRollStore.setState({ roll: () => null as never });
    show([
      {
        type: 'table',
        colLabels: ['d1'],
        rows: [['1']],
      },
    ] as Entry[]);
    fireEvent.click(screen.getByRole('button', { name: 'd1' }));
    expect(screen.getByRole('button', { name: 'd1' })).toBeInTheDocument();
  });

  it('does not nest interactive dice markup inside the table roll control', () => {
    show([
      {
        type: 'table',
        colLabels: ['{@dice 1d12}', 'Result'],
        rows: [['1', 'Exact']],
      },
    ] as Entry[]);

    const buttons = within(screen.getByRole('table')).getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAttribute('title', 'Roll 1d12 on this table');
  });
  it('matches percentile zero endpoints and renders unique page anchors', () => {
    useRollStore.setState({ roll: () => ({ total: 100 }) as never });
    const view = show([
      { type: 'entries', name: 'First', page: 12 },
      { type: 'entries', name: 'Second', page: 12 },
      {
        type: 'table',
        caption: 'Percentile',
        colLabels: ['{@dice 1d100}', 'Result'],
        rows: [
          ['99-00', 'Range'],
          ['00', 'Exact'],
          [{ type: 'cell', roll: { min: 97, max: 0 } }, 'Cell'],
          [{ type: 'cell', roll: { exact: 0 } }, 'Zero'],
          ['Text', 'No match'],
        ],
      },
    ] as Entry[]);
    const anchors = [...view.container.querySelectorAll('[data-page="12"]')];
    expect(new Set(anchors.map((node) => node.id)).size).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'd100' }));
    expect(view.container.querySelectorAll('tr.bg-arcane-700\\/30')).toHaveLength(4);
    expect(screen.getByRole('status')).toHaveTextContent('Result: 100');
    expect(view.container).toHaveTextContent('97-00');
  });

  it('shows two header rows and rolls on the lower one', () => {
    show([
      {
        type: 'table',
        colLabelRows: [
          ['', { type: 'cellHeader', width: 2, entry: 'Distance' }],
          ['d4', 'Minute', 3, { type: 'cellHeader' }],
        ],
        rows: [['1', '200 feet', '2 miles', '']],
      } as unknown as Entry,
    ]);
    const wide = screen.getByRole('columnheader', { name: 'Distance' });
    expect(wide).toHaveAttribute('colspan', '2');
    expect(wide).toHaveAttribute('scope', 'colgroup');
    expect(screen.getByRole('columnheader', { name: 'Minute' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'd4' })).toBeInTheDocument();
    expect(screen.getByRole('region')).toHaveAccessibleName(/^d4, Minute, 3/);
  });

  it('shows shared spells, named variants, conditions and work titles', () => {
    const { container } = show([
      {
        type: 'spellcasting',
        name: 'Shared Spellcasting',
        headerEntries: ['Share these:'],
        spells: { '1': { slots: 4, spells: ['{@spell identify}'] } },
      },
      { type: 'spellcasting', will: ['light'] },
      { type: 'variantSub', name: 'Gentle Lullaby', entries: ['Sleep.'] },
      { name: 'Slam', entries: ['Hits hard.'] },
      { type: 'special', condition: 'Until the stone stops' },
      { type: 'special' },
      { type: 'quote', entries: ['Beware.'], by: 'Evard', from: 'Sighs' },
      { type: 'quote', entries: ['Amen.'], from: 'Prayer' },
    ] as unknown as Entry[]);
    for (const name of ['Shared Spellcasting', 'Gentle Lullaby', 'Slam'])
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    expect(container).toHaveTextContent('Level 1 (4 slots): identify');
    expect(container).toHaveTextContent('At will: light');
    expect(container).toHaveTextContent('Until the stone stops');
    expect(container).toHaveTextContent('- Evard, Sighs');
    expect(container).toHaveTextContent('- Prayer');
  });

  it('links inline references', () => {
    show([
      {
        type: 'inline',
        entries: [
          'See the ',
          {
            type: 'link',
            href: { type: 'internal', path: 'statgen.html' },
            text: 'Calculator',
          },
        ],
      },
      { type: 'inline' },
      {
        type: 'link',
        href: { type: 'external', url: 'https://example.com' },
        text: 'Site',
      },
      { type: 'link', text: 'Plain' },
      { type: 'link', href: {} },
    ] as unknown as Entry[]);
    expect(screen.getByRole('link', { name: 'Calculator' })).toHaveAttribute(
      'href',
      '/stat-generator/',
    );
    expect(screen.getByRole('link', { name: 'Site' })).toHaveAttribute(
      'href',
      'https://example.com',
    );
    expect(screen.queryByRole('link', { name: 'Plain' })).toBeNull();
  });
});
