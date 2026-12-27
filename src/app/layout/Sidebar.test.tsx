import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSidebarStore } from '@/features/ui/sidebarStore';

vi.mock('@/features/search/GlobalSearch', () => ({
  GlobalSearch: ({ compact }: { compact: boolean }) => (
    <span>{compact ? 'Compact search' : 'Full search'}</span>
  ),
}));
vi.mock('@/features/ui/LanguageSwitcher', () => ({
  LanguageSwitcher: ({ compact }: { compact: boolean }) => (
    <span>{compact ? 'Compact language' : 'Full language'}</span>
  ),
}));

import { Sidebar } from './Sidebar';

const renderSidebar = (node: React.ReactNode, path = '/') =>
  render(<MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>);

describe('Sidebar', () => {
  beforeEach(() => useSidebarStore.setState({ collapsed: false, openSections: [] }));

  it('renders expanded navigation and toggles to compact controls', () => {
    renderSidebar(<Sidebar />);
    expect(screen.getByText('Fumble')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Fumble, home page' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(screen.getByText('Full search')).toBeInTheDocument();
    expect(screen.getByText('Full language')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Change theme/ })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^(Campaign|Reading|Install)/ }),
    ).toBeNull();
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(screen.queryByText('Fumble')).toBeNull();
    expect(screen.getByText('Compact search')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
    expect(screen.getByTitle('Home')).toBeInTheDocument();
  });

  it('opens the full menu instead of widening the narrow rail', () => {
    const onExpand = vi.fn();
    renderSidebar(<Sidebar onExpand={onExpand} />);
    expect(screen.getByText('Compact search')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(onExpand).toHaveBeenCalledOnce();
    expect(useSidebarStore.getState().collapsed).toBe(false);
  });

  it('stays labeled when collapse is disabled and reports navigation', () => {
    const onNavigate = vi.fn();
    useSidebarStore.setState({ collapsed: true });
    renderSidebar(<Sidebar collapsible={false} onNavigate={onNavigate} />, '/dice/');
    expect(screen.getByText('Full language')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Change theme/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sidebar/i })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Fumble, home page' }));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('link', { name: 'Home' }));
    expect(onNavigate).toHaveBeenCalledTimes(2);
  });

  it('never stays scrolled sideways', () => {
    renderSidebar(<Sidebar />);
    const nav = screen.getByRole('navigation', { name: 'Primary' });
    nav.scrollLeft = 12;
    fireEvent.scroll(nav);
    expect(nav.scrollLeft).toBe(0);
    nav.scrollTop = 40;
    fireEvent.scroll(nav);
    expect(nav.scrollTop).toBe(40);
  });

  it('marks the current page without an edge strip', () => {
    const { container } = renderSidebar(<Sidebar />, '/dice/');
    const current = screen.getByRole('link', { current: 'page' });
    expect(current).toHaveTextContent('Dice Roller');
    expect(current.querySelector('.bg-arcane-700')).not.toBeNull();
    expect(container.querySelector('[class*="w-[3px]"]')).toBeNull();
  });

  it('marks Compendium for the hub and for categories outside the menu', () => {
    const hub = renderSidebar(<Sidebar />, '/pl/compendium/');
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Kompendium');
    hub.unmount();

    const other = renderSidebar(<Sidebar />, '/compendium/deities/tyr');
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Compendium');
    other.unmount();

    const listed = renderSidebar(<Sidebar />, '/compendium/spells/fireball');
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Spells');
    listed.unmount();

    useSidebarStore.setState({ collapsed: true });
    renderSidebar(<Sidebar />, '/dice');
    expect(screen.getByTitle('Compendium')).not.toHaveAttribute('aria-current');
  });

  it('shows pinned tools and opens the rest of a section on request', () => {
    renderSidebar(<Sidebar />);
    expect(screen.getByRole('link', { name: 'Initiative' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Soundboard' })).toBeNull();
    const more = screen.getByRole('button', { name: /^More \(\d+\): Dungeon Master$/ });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(more).toHaveTextContent(/^More \(\d+\)$/);

    fireEvent.click(more);
    expect(screen.getByRole('link', { name: 'Soundboard' })).toBeInTheDocument();
    const fewer = screen.getByRole('button', { name: 'Fewer: Dungeon Master' });
    expect(fewer).toHaveAttribute('aria-expanded', 'true');
    expect(fewer).toHaveTextContent('Fewer');
    expect(useSidebarStore.getState().openSections).toEqual(['nav.sectionDm']);

    fireEvent.click(fewer);
    expect(screen.queryByRole('link', { name: 'Soundboard' })).toBeNull();
    expect(useSidebarStore.getState().openSections).toEqual([]);
  });

  it('keeps the current tool visible in a closed section', () => {
    renderSidebar(<Sidebar />, '/dm/soundboard/');
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Soundboard');
    expect(
      screen.getByRole('button', { name: /^More \(\d+\): Dungeon Master$/ }),
    ).toBeInTheDocument();
  });

  it('names the section toggles in the compact sidebar', () => {
    useSidebarStore.setState({ collapsed: true, openSections: ['nav.sectionDm'] });
    renderSidebar(<Sidebar />);
    expect(screen.getByTitle('Fewer: Dungeon Master')).not.toHaveTextContent('Fewer');
    expect(screen.getByTitle(/^More \(\d+\): Player$/)).toBeInTheDocument();
  });

  it('renders inactive navigation states', () => {
    renderSidebar(<Sidebar />, '/not-a-route');
    expect(screen.queryByRole('link', { current: 'page' })).toBeNull();
  });

  it('shows a short rail with names on touch screens', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const onExpand = vi.fn();
    const rail = renderSidebar(<Sidebar onExpand={onExpand} />, '/dm/initiative');
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Home',
      'Compendium',
    ]);
    const section = screen.getByRole('button', { name: 'Dungeon Master' });
    expect(section.querySelector('.bg-arcane-700')).not.toBeNull();
    expect(
      screen.getByRole('button', { name: 'Player' }).querySelector('.bg-arcane-700'),
    ).toBeNull();
    fireEvent.click(section);
    expect(onExpand).toHaveBeenCalledOnce();
    rail.unmount();

    useSidebarStore.setState({ collapsed: true });
    const collapsed = renderSidebar(<Sidebar />);
    fireEvent.click(screen.getByRole('button', { name: 'Campaign' }));
    expect(useSidebarStore.getState().collapsed).toBe(false);
    expect(screen.getByRole('link', { name: 'Initiative' })).toBeInTheDocument();
    collapsed.unmount();

    const home = renderSidebar(<Sidebar onExpand={onExpand} />, '/pl/');
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent(
      'Strona główna',
    );
    home.unmount();
    renderSidebar(<Sidebar onExpand={onExpand} />, '/compendium');
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Compendium');
    vi.unstubAllGlobals();
  });
});
