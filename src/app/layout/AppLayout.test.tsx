import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSearchStore } from '@/features/search/searchStore';
import { STORAGE_ERROR_EVENT } from '@/features/storage/safeStorage';
import { useSidebarStore } from '@/features/ui/sidebarStore';

vi.mock('./Sidebar', () => ({
  Sidebar: ({
    onNavigate,
    onExpand,
  }: {
    onNavigate?: () => void;
    onExpand?: () => void;
  }) => (
    <>
      <button type="button" onClick={onNavigate}>
        Sidebar
      </button>
      {onExpand && (
        <button type="button" onClick={onExpand}>
          Expand rail
        </button>
      )}
    </>
  ),
}));
vi.mock('@/features/dice/RollResultDock', () => ({
  RollResultDock: () => <div>Roll dock</div>,
}));
vi.mock('@/features/ui/ConfirmDialog', () => ({
  ConfirmDialog: () => <div>Confirm dialog</div>,
}));
vi.mock('@/features/ui/Lightbox', () => ({ Lightbox: () => <div>Lightbox</div> }));
vi.mock('@/features/search/SearchPalette', () => ({
  SearchPalette: () => <div>Search palette</div>,
}));

vi.mock('@/features/ui/DialogBackGuard', () => ({ DialogBackGuard: () => null }));

import { AppLayout } from './AppLayout';

const renderLayout = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="*" element={<div>Page content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

function NavigationProbe() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate('/next')}>
        Next page
      </button>
      <button type="button" onClick={() => navigate('/compendium/classes/wizard/evoker')}>
        Select subclass
      </button>
    </>
  );
}

function NavigationOutside() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate('/dice')}>
      Open dice
    </button>
  );
}

describe('AppLayout', () => {
  beforeEach(() => {
    useSidebarStore.setState({ collapsed: false });
    useSearchStore.setState({ open: false });
  });

  it('renders page content and changes desktop width with sidebar state', () => {
    const { container, rerender } = renderLayout();
    expect(screen.getByText('Page content')).toBeInTheDocument();
    expect(container.querySelector('.w-64, .w-16')).toHaveClass('w-64');

    useSidebarStore.setState({ collapsed: true });
    rerender(
      <MemoryRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="*" element={<div>Page content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(container.querySelector('.w-64, .w-16')).toHaveClass('w-16');
  });

  it('keeps prerendered content on compendium routes', () => {
    const prerendered = document.createElement('main');
    prerendered.id = 'prerendered-content';
    document.body.append(prerendered);
    const view = renderLayout('/compendium/species');

    expect(document.getElementById('prerendered-content')).toBe(prerendered);
    view.unmount();
    prerendered.remove();
  });

  it('opens and closes the mobile sidebar from every control', () => {
    renderLayout();
    const menu = screen.getByRole('button', { name: 'Open menu' });
    fireEvent.click(menu);
    expect(
      screen
        .getAllByRole('button', { name: 'Close menu' })
        .find((button) => button.hasAttribute('aria-expanded')),
    ).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getAllByRole('button', { name: 'Close menu' })[0]!);
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Close menu' }),
    );
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Sidebar' })[1]!);
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeInTheDocument();
  });

  it('keeps a narrow rail on small windows and opens the menu from it', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    useSidebarStore.setState({ collapsed: false });
    renderLayout();
    const expand = screen.getByRole('button', { name: 'Expand rail' });
    expect(expand.parentElement).toHaveClass('w-16');
    fireEvent.click(expand);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(useSidebarStore.getState().collapsed).toBe(false);
    vi.unstubAllGlobals();
  });

  it('gives the rail room for names on touch screens', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    renderLayout();
    expect(screen.getByRole('button', { name: 'Expand rail' }).parentElement).toHaveClass(
      'w-22',
    );
    vi.unstubAllGlobals();
  });

  it('keeps the skip link out of the page flow', () => {
    renderLayout();
    const link = screen.getByRole('link', { name: 'Skip to content' });
    expect(link).toHaveAttribute('href', '#main-content');
    expect(link).toHaveClass('skip-link');
    expect(link).not.toHaveClass('sr-only');
  });

  it('lazy-loads the search palette when opened', async () => {
    useSearchStore.setState({ open: true });
    renderLayout();
    await waitFor(() => expect(screen.getByText('Search palette')).toBeInTheDocument());
  });

  it('shows a dismissible storage notice with a link to Data backup', () => {
    renderLayout('/pl/dice');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    act(() => {
      window.dispatchEvent(
        new CustomEvent(STORAGE_ERROR_EVENT, { detail: { key: 'fumble-test' } }),
      );
    });
    const notice = screen.getByRole('alert');
    expect(within(notice).getByRole('link')).toHaveAttribute('href', '/pl/data/');
    const close = within(notice).getByRole('button', { name: 'Zamknij' });
    expect(close.className).not.toContain('red');
    fireEvent.click(close);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('opens search and returns home from the mobile header', () => {
    renderLayout('/dice');
    expect(screen.getByRole('link', { name: 'Fumble, home page' })).toHaveAttribute(
      'href',
      '/',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(useSearchStore.getState().open).toBe(true);
  });

  it('announces a new page and moves focus to the content between sections', async () => {
    render(
      <MemoryRouter initialEntries={['/compendium/classes/wizard']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="*" element={<NavigationProbe />} />
          </Route>
        </Routes>
        <NavigationOutside />
      </MemoryRouter>,
    );
    const main = document.getElementById('main-content')!;
    const status = screen
      .getAllByRole('status')
      .find((node) => node.classList.contains('sr-only'))!;
    expect(status).toBeEmptyDOMElement();

    document.title = 'Evoker - Fumble';
    const subclass = screen.getByRole('button', { name: 'Select subclass' });
    subclass.focus();
    fireEvent.click(subclass);
    expect(status).toHaveTextContent('Evoker - Fumble');
    expect(subclass).toHaveFocus();

    const inside = screen.getByRole('button', { name: 'Next page' });
    inside.focus();
    fireEvent.click(inside);
    expect(inside).toHaveFocus();

    const outside = screen.getByRole('button', { name: 'Open dice' });
    outside.focus();
    fireEvent.click(outside);
    expect(main).toHaveFocus();

    document.title = 'Dice Roller - Fumble';
    await waitFor(() => expect(status).toHaveTextContent('Dice Roller - Fumble'));

    inside.blur();
    fireEvent.click(inside);
    expect(main).toHaveFocus();
  });

  it('does not announce title changes before the first navigation', async () => {
    renderLayout('/dice');
    document.title = 'Loaded - Fumble';
    await Promise.resolve();
    const status = screen
      .getAllByRole('status')
      .find((node) => node.classList.contains('sr-only'))!;
    expect(status).toBeEmptyDOMElement();
  });

  it('returns the app scroll container to the top after navigation', () => {
    render(
      <MemoryRouter initialEntries={['/start']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="*" element={<NavigationProbe />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const main = document.getElementById('app-scroll');
    expect(main).not.toBeNull();
    main!.scrollTop = 480;

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

    expect(main).toHaveProperty('scrollTop', 0);
  });

  it('handles a missing app scroll container', () => {
    const getElementById = vi.spyOn(document, 'getElementById').mockReturnValue(null);

    renderLayout('/start');

    getElementById.mockRestore();
  });

  it('keeps the current position when selecting a class subclass', () => {
    render(
      <MemoryRouter initialEntries={['/compendium/classes/wizard']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="*" element={<NavigationProbe />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const main = document.getElementById('app-scroll');
    expect(main).not.toBeNull();
    main!.scrollTop = 480;

    fireEvent.click(screen.getByRole('button', { name: 'Select subclass' }));

    expect(main).toHaveProperty('scrollTop', 480);
  });
});
