import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setExtras } from '@/features/campaign/testCampaign';
import { useContentModeStore } from '@/features/ui/contentModeStore';
import { ContentStatus } from './ContentStatus';
import { SettingsPage } from './SettingsPage';

vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));

function mount(node: React.ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

describe('settings', () => {
  beforeEach(() => {
    localStorage.clear();
    setExtras(false);
    useContentModeStore.setState({ mode: 'all' });
  });

  it('gathers edition, campaign, reading, and install in one page', () => {
    mount(<SettingsPage />);
    expect(
      screen.getByRole('heading', { name: 'Settings', level: 1 }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('D&D 2014 only'));
    expect(useContentModeStore.getState().mode).toBe('2014');
    expect(
      screen.getByRole('button', { name: 'Campaign: No campaign' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage campaigns' })).toHaveAttribute(
      'href',
      '/campaigns/',
    );
    expect(screen.getByLabelText('Atkinson Hyperlegible')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Install Fumble' })).toBeInTheDocument();
  });

  it('shows the edition and campaign in use with a link to settings', () => {
    mount(<ContentStatus />);
    expect(
      screen.getByText(/Edition: All content. Campaign: No campaign./),
    ).toBeVisible();
    act(() => {
      useContentModeStore.setState({ mode: '2024' });
      setExtras(true);
    });
    expect(screen.getByText(/Edition: D&D 2024 & newer. Campaign: Test./)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Change' })).toHaveAttribute(
      'href',
      '/settings/',
    );
  });
});
