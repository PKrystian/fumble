import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import type { CategoryFilter } from './categories';
import { FilterBar } from './FilterBar';

const sizeFilter: CategoryFilter = {
  id: 'size',
  label: 'compendium.filters.labels.size',
  valuesFor: (item: CompendiumEntryBase) => [
    (item as CompendiumEntryBase & { size: string }).size,
  ],
  sortKey: (value: string) => Number(value.replace('Size ', '')),
};

const sourceFilter: CategoryFilter = {
  id: 'source',
  label: 'compendium.filters.labels.source',
  valuesFor: (item: CompendiumEntryBase) => [item.source],
  labelFor: (value: string) => (value === 'XPHB' ? 'Core Book' : value),
};

const habitatFilter: CategoryFilter = {
  id: 'habitat',
  label: 'Habitat',
  includeAny: true,
  valuesFor: (item: CompendiumEntryBase) =>
    'habitat' in item && typeof item.habitat === 'string' ? [item.habitat] : [],
};

const items = [
  ...Array.from({ length: 18 }, (_, index) => ({
    id: `item-${index}`,
    name: `Item ${index}`,
    source: index === 0 ? 'Homebrew' : 'XPHB',
    srd: true,
    size: `Size ${index + 1}`,
  })),
];

function setup(
  selected: Record<string, string[]> = {},
  filters: CategoryFilter[] = [sizeFilter, sourceFilter],
  availableItems: CompendiumEntryBase[] = items,
  includeAny: Record<string, boolean> = {},
  onToggleIncludeAny = vi.fn(),
) {
  const props = {
    filters,
    items: availableItems,
    selected,
    includeAny,
    onToggle: vi.fn(),
    onSetFilter: vi.fn(),
    onToggleIncludeAny,
    onClear: vi.fn(),
    onRandom: vi.fn(),
    sortField: 'name',
    sortDir: 'asc' as const,
    onSortField: vi.fn(),
    onToggleSortDir: vi.fn(),
  };
  return {
    ...render(
      <MemoryRouter>
        <FilterBar {...props} />
      </MemoryRouter>,
    ),
    props,
  };
}

describe('FilterBar', () => {
  it('keeps filters, sorting and random entry in one toolbar row', () => {
    setup({ size: ['Size 1'] });
    const row = screen.getByRole('button', { name: /Filters/ }).parentElement!;
    expect(row).not.toHaveClass('flex-wrap');
    expect(within(row).getByRole('combobox', { name: 'Sort by' })).toHaveClass('flex-1');
    expect(
      within(row).getByRole('button', { name: 'Jump to a random entry' }),
    ).toBeVisible();
  });

  it('opens the filters above the whole page', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }));
    expect(screen.getByRole('dialog', { name: 'Filters' }).parentElement).toBe(
      document.body,
    );
  });

  it('uses checkbox lists for large facets and collapses sections', () => {
    const many = Array.from({ length: 45 }, (_, index) => ({
      ...items[0]!,
      id: String(index),
      size: `Size ${index + 1}`,
    }));
    const { props } = setup({}, [sizeFilter], many);
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Size 1' }));
    expect(props.onToggle).toHaveBeenCalledWith('size', 'Size 1');
    fireEvent.click(screen.getByRole('button', { name: 'Show all (45)' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(45);
    fireEvent.click(screen.getByRole('button', { name: 'Size' }));
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Size' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(45);
  });
  it('keeps unavailable URL selections removable with zero results', () => {
    const { props } = setup({ size: ['Missing size'] });
    expect(screen.getByRole('button', { name: 'Jump to a random entry' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Missing size' }));
    expect(props.onToggle).toHaveBeenCalledWith('size', 'Missing size');
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    expect(
      screen.getByRole('button', { name: /Missing size.*unavailable/ }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'no such option' },
    });
    expect(screen.getByText('No matching filter options.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show results (0)' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('opens facets, expands values, searches and invokes selection actions', () => {
    const { props } = setup({ size: ['Size 1'], source: ['Homebrew'] });
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument();
    expect(screen.getByText('Core/Supplements')).toBeInTheDocument();
    expect(screen.getAllByText('Homebrew')).toHaveLength(3);
    const dialog = screen.getByRole('dialog', { name: 'Filters' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Homebrew' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Homebrew' }));

    fireEvent.click(screen.getByRole('button', { name: 'Show all (18)' }));
    expect(screen.getByRole('button', { name: 'Size 18' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search filter options' }), {
      target: { value: 'Size 18' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('searchbox', { name: 'Search filter options' })).toHaveValue(
      '',
    );
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search filter options' }), {
      target: { value: 'Size 18' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Size 18' }));
    expect(props.onToggle).toHaveBeenCalledWith('size', 'Size 18');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search filter options' }), {
      target: { value: '' },
    });
    for (const button of screen.getAllByRole('button', { name: 'All' })) {
      fireEvent.click(button);
    }
    for (const button of screen.getAllByRole('button', { name: 'Clear' })) {
      fireEvent.click(button);
    }
    expect(props.onToggle).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(props.onClear).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Close filters' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('controls sorting, random choice, reset and active summary chips', () => {
    const { props } = setup({ size: ['Size 1'], source: ['Homebrew'] });
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort by' }), {
      target: { value: 'size' },
    });
    expect(props.onSortField).toHaveBeenCalledWith('size');
    fireEvent.click(screen.getByRole('button', { name: 'Sorted ascending' }));
    expect(props.onToggleSortDir).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Jump to a random entry' }));
    expect(props.onRandom).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(props.onClear).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Size 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Homebrew' }));
    expect(props.onToggle).toHaveBeenCalledWith('size', 'Size 1');
    expect(props.onToggle).toHaveBeenCalledWith('source', 'Homebrew');
  });

  it('shows a few active filters and opens the rest on request', () => {
    const chosen = Array.from({ length: 8 }, (_, index) => `Size ${index + 1}`);
    setup({ size: chosen });
    expect(screen.getByRole('button', { name: 'Size 6' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Size 7' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show all (8)' }));
    expect(screen.getByRole('button', { name: 'Size 8' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
    expect(screen.queryByRole('button', { name: 'Size 8' })).toBeNull();
  });

  it('updates all visible values in one operation', () => {
    const { props } = setup({ size: ['Size 1'] });
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));

    const allButtons = screen.getAllByRole('button', { name: 'All' });
    fireEvent.click(allButtons[0]!);
    expect(props.onSetFilter).toHaveBeenCalledWith(
      'size',
      expect.arrayContaining(['Size 1', 'Size 18']),
    );
    expect(props.onSetFilter).toHaveBeenCalledTimes(1);

    const clearButtons = screen.getAllByRole('button', { name: 'Clear' });
    fireEvent.click(clearButtons[0]!);
    expect(props.onSetFilter).toHaveBeenLastCalledWith('size', []);
    expect(props.onSetFilter).toHaveBeenCalledTimes(2);
  });

  it('toggles include any for a selected habitat', () => {
    const habitatItems = [
      { ...items[0]!, habitat: 'Urban' },
      { ...items[1]!, habitat: 'Any' },
    ];
    const { props } = setup({ habitat: ['Urban'] }, [habitatFilter], habitatItems, {
      habitat: false,
    });
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));

    const checkbox = screen.getByRole('checkbox', {
      name: 'Include any habitat',
    });
    expect(checkbox).not.toBeDisabled();
    fireEvent.click(checkbox);
    expect(props.onToggleIncludeAny).toHaveBeenCalledWith('habitat');
  });

  it('closes the modal with Escape and the backdrop', () => {
    setup();
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    open();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    open();
    fireEvent.click(screen.getByRole('dialog'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders descending sort state and omits reset without selections', () => {
    const initial = setup();
    const props = {
      ...initial.props,
      sortDir: 'desc' as const,
    };
    initial.rerender(
      <MemoryRouter>
        <FilterBar {...props} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Sorted descending' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reset filters' }),
    ).not.toBeInTheDocument();
  });

  it('keeps filter options in place when a value becomes selected', () => {
    const initial = setup();
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));

    const optionLabels = () =>
      within(screen.getByRole('dialog', { name: 'Filters' }))
        .getAllByRole('button')
        .map((button) => button.querySelector('span')?.textContent ?? '')
        .filter((label) => /^Size \d+$/.test(label));

    expect(optionLabels().slice(0, 4)).toEqual(['Size 1', 'Size 2', 'Size 3', 'Size 4']);

    initial.rerender(
      <MemoryRouter>
        <FilterBar {...initial.props} selected={{ size: ['Size 3'] }} />
      </MemoryRouter>,
    );

    expect(optionLabels().slice(0, 4)).toEqual(['Size 1', 'Size 2', 'Size 3', 'Size 4']);
    expect(
      within(screen.getByRole('dialog', { name: 'Filters' })).getByRole('button', {
        name: 'Size 3',
      }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('handles missing and single source groups', () => {
    const missing = setup({}, [sizeFilter]);
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.queryByText('Core/Supplements')).not.toBeInTheDocument();
    missing.unmount();

    const core = setup(
      {},
      [sourceFilter],
      items.filter((item) => item.source === 'XPHB'),
    );
    expect(screen.queryByRole('button', { name: 'Filters' })).not.toBeInTheDocument();
    core.unmount();

    setup(
      {},
      [sourceFilter],
      items.filter((item) => item.source === 'Homebrew'),
    );
    expect(screen.queryByRole('button', { name: 'Filters' })).not.toBeInTheDocument();
  });
});
