import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useContentModeStore } from '@/features/ui/contentModeStore';
import { CampaignBlockButton } from './CampaignBlockButton';
import { CampaignsPage } from './CampaignsPage';
import { CampaignSwitcher } from './CampaignSwitcher';
import { profileName, profileSummary } from './labels';
import { PROFILE_LIMIT, exampleId } from './model';
import { activeProfile, useCampaignStore } from './store';
import { setExtras, testProfile } from './testCampaign';

vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${Object.values(values).join(' ')}` : key;
const store = () => useCampaignStore.getState();
const button = (name: string | RegExp) => screen.getByRole('button', { name });

function page() {
  return render(
    <MemoryRouter>
      <CampaignsPage />
    </MemoryRouter>,
  );
}

describe('campaign interface', () => {
  beforeEach(() => {
    localStorage.clear();
    setExtras(false);
    useContentModeStore.setState({ mode: 'all' });
  });

  it('names and summarizes campaigns', () => {
    expect(profileName(testProfile({ name: '  ' }), t)).toBe('campaigns.untitled');
    expect(profileName(testProfile({ id: exampleId('glod-smoka') }), t)).toBe(
      'homebrew.fumbleCampaigns.dragonHunger',
    );
    expect(profileSummary(testProfile(), t)).toEqual(['campaigns.summary.allSources']);
    expect(
      profileSummary(
        testProfile({
          edition: '2024',
          sources: ['XPHB'],
          extras: ['glod-smoka'],
          blocked: [{ id: 'a', name: 'A', category: 'spells' }],
          multiclass: false,
        }),
        t,
      ),
    ).toEqual([
      'campaigns.summary.edition2024',
      'campaigns.summary.sources 1',
      'campaigns.summary.extras 44',
      'campaigns.summary.blocked 1',
      'campaigns.summary.noMulticlass',
    ]);
  });

  it('creates a campaign with chosen sources, extras, and rules', () => {
    page();
    expect(screen.getByText('No campaign')).toBeInTheDocument();
    fireEvent.click(button('New campaign'));
    const dialog = screen.getByRole('dialog', { name: 'New campaign' });
    const inside = within(dialog);
    fireEvent.click(inside.getByRole('button', { name: 'Save' }));
    expect(inside.getByText('Enter a name.')).toBeInTheDocument();
    expect(inside.getByLabelText('Name')).toHaveFocus();
    fireEvent.change(inside.getByLabelText('Name'), { target: { value: ' Strahd ' } });
    fireEvent.change(inside.getByLabelText('Rules edition'), {
      target: { value: '2014' },
    });
    fireEvent.change(inside.getByLabelText('House rules and notes'), {
      target: { value: ' Gritty rest ' },
    });

    fireEvent.click(inside.getByLabelText('Only the sources I choose'));
    expect(inside.getByText('Selected sources: 3 of 175')).toBeInTheDocument();
    fireEvent.click(inside.getByRole('checkbox', { name: "Player's Handbook (2024)" }));
    expect(inside.getByText('Selected sources: 2 of 175')).toBeInTheDocument();
    fireEvent.change(inside.getByRole('searchbox', { name: 'Search sources' }), {
      target: { value: 'curse of strahd' },
    });
    const adventures = inside.getByText(/^Adventures \(/).closest('details')!;
    fireEvent.click(within(adventures).getByRole('button', { name: 'Select all' }));
    expect(inside.getByText('Selected sources: 3 of 175')).toBeInTheDocument();
    fireEvent.change(inside.getByRole('searchbox'), {
      target: { value: 'nothing like this' },
    });
    expect(inside.queryByText(/^Adventures \(/)).not.toBeInTheDocument();
    fireEvent.click(inside.getByRole('button', { name: 'Clear search' }));
    const books = inside.getByText(/^2024 books \(/).closest('details')!;
    fireEvent.click(within(books).getByRole('button', { name: 'Clear' }));
    fireEvent.click(
      within(inside.getByText(/^Adventures \(/).closest('details')!).getByRole('button', {
        name: 'Clear',
      }),
    );
    fireEvent.click(inside.getByRole('button', { name: 'Save' }));
    expect(inside.getByText('Choose at least one source.')).toBeInTheDocument();
    expect(inside.getByLabelText('Only the sources I choose')).toHaveFocus();
    fireEvent.click(within(books).getByRole('button', { name: 'Select all' }));

    fireEvent.click(inside.getByRole('checkbox', { name: "Dragon's Hunger" }));
    fireEvent.click(inside.getByRole('checkbox', { name: 'Seven Fugitives' }));
    fireEvent.click(inside.getByRole('checkbox', { name: 'Seven Fugitives' }));
    fireEvent.click(inside.getByRole('checkbox', { name: 'Spells' }));
    fireEvent.click(inside.getByRole('checkbox', { name: 'Allow multiclassing' }));
    fireEvent.click(inside.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Campaign created and in use.')).toBeInTheDocument();
    expect(activeProfile()).toMatchObject({
      name: 'Strahd',
      notes: 'Gritty rest',
      edition: '2014',
      extras: ['glod-smoka'],
      multiclass: false,
    });
    expect(activeProfile()!.sources).toHaveLength(12);
    expect(activeProfile()!.extraCategories).not.toContain('spells');
    expect(useContentModeStore.getState().mode).toBe('2014');
    expect(screen.getByText('Gritty rest')).toBeInTheDocument();
    expect(screen.getAllByText('Strahd')).toHaveLength(2);
  });

  it('edits, blocks, stops, deletes, and restores your campaign', () => {
    useCampaignStore.setState({
      profiles: [
        testProfile({
          sources: ['XPHB'],
          extras: ['glod-smoka'],
          extraCategories: ['spells'],
          blocked: [{ id: 'a', name: 'Aid', category: 'spells' }],
        }),
      ],
      activeId: 'test-campaign',
    });
    page();
    expect(screen.getByText('In use')).toBeInTheDocument();
    fireEvent.click(button('Edit'));
    const dialog = within(screen.getByRole('dialog', { name: 'Edit campaign' }));
    expect(dialog.getByRole('checkbox', { name: 'Spells' })).toBeChecked();
    fireEvent.click(dialog.getByRole('button', { name: 'Unblock Aid' }));
    expect(dialog.getByText('Nothing is blocked.')).toBeInTheDocument();
    fireEvent.click(dialog.getByLabelText('Every source'));
    fireEvent.click(dialog.getByRole('checkbox', { name: "Dragon's Hunger" }));
    expect(dialog.queryByRole('checkbox', { name: 'Spells' })).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole('checkbox', { name: "Dragon's Hunger" }));
    for (const box of dialog
      .getAllByRole('checkbox')
      .filter((item) => !(item as HTMLInputElement).checked))
      if (box.closest('fieldset fieldset')) fireEvent.click(box);
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Campaign saved.')).toBeInTheDocument();
    expect(activeProfile()).toMatchObject({
      sources: null,
      blocked: [],
      extraCategories: null,
    });

    fireEvent.click(button('Edit'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(button('Stop using'));
    expect(store().activeId).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Use' })[0]!);
    expect(store().activeId).toBe('test-campaign');
    expect(button('Share')).toBeInTheDocument();

    fireEvent.click(button('Delete Test'));
    expect(screen.getByText('Deleted Test.')).toBeInTheDocument();
    expect(store().profiles).toEqual([]);
    expect(
      screen.getByText(
        'You have no campaigns yet. Create one, or copy one of the examples below.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(button('Undo'));
    expect(store().profiles).toHaveLength(1);
    fireEvent.click(button('Delete Test'));
    fireEvent.click(button('New campaign'));
    expect(screen.queryByText('Deleted Test.')).not.toBeInTheDocument();
  });

  it('uses and copies the example campaigns', () => {
    page();
    const cards = screen.getAllByRole('listitem');
    const hunger = cards.find((card) => within(card).queryByText("Dragon's Hunger"))!;
    expect(
      within(hunger).getByRole('link', { name: 'Browse its content' }),
    ).toHaveAttribute('href', '/fumble-homebrew/?campaign=glod-smoka');
    fireEvent.click(within(hunger).getByRole('button', { name: 'Use' }));
    expect(store().activeId).toBe(exampleId('glod-smoka'));
    fireEvent.click(within(hunger).getByRole('button', { name: 'Copy as my own' }));
    const dialog = within(screen.getByRole('dialog', { name: 'New campaign' }));
    expect(dialog.getByLabelText('Name')).toHaveValue("Dragon's Hunger (copy)");
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(activeProfile()).toMatchObject({
      name: "Dragon's Hunger (copy)",
      extras: ['glod-smoka'],
    });
  });

  it('stops adding campaigns at the limit', () => {
    useCampaignStore.setState({
      profiles: Array.from({ length: PROFILE_LIMIT }, (_, index) =>
        testProfile({ id: `p${index}`, name: `P${index}` }),
      ),
    });
    page();
    expect(button('New campaign')).toBeDisabled();
    expect(screen.getByText(/You can keep up to 50 campaigns/)).toBeInTheDocument();
  });

  it('reports a full list when saving a new campaign races the limit', () => {
    page();
    fireEvent.click(button('New campaign'));
    act(() =>
      useCampaignStore.setState({
        profiles: Array.from({ length: PROFILE_LIMIT }, (_, index) =>
          testProfile({ id: `p${index}` }),
        ),
      }),
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Late' } });
    fireEvent.click(button('Save'));
    expect(screen.getAllByText(/You can keep up to 50 campaigns/)).toHaveLength(2);
  });

  it('switches the campaign in use from the sidebar', () => {
    useCampaignStore.setState({ profiles: [testProfile({ name: 'Strahd' })] });
    render(
      <MemoryRouter>
        <CampaignSwitcher />
      </MemoryRouter>,
    );
    const toggle = button('Campaign: No campaign');
    fireEvent.keyDown(toggle, { key: 'Enter' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.keyDown(toggle, { key: 'ArrowDown' });
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(7);
    expect(options[0]).toHaveFocus();
    fireEvent.keyDown(options[0]!, { key: 'ArrowUp' });
    expect(screen.getByRole('link', { name: 'Manage campaigns' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('link'), { key: 'ArrowDown' });
    expect(options[0]).toHaveFocus();
    fireEvent.keyDown(options[0]!, { key: 'End' });
    expect(screen.getByRole('link')).toHaveFocus();
    fireEvent.keyDown(options[0]!, { key: 'Home' });
    expect(options[0]).toHaveFocus();
    fireEvent.keyDown(options[0]!, { key: 'ArrowDown' });
    fireEvent.keyDown(options[1]!, { key: 'x' });
    expect(options[1]).toHaveFocus();
    fireEvent.click(options[1]!);
    expect(store().activeId).toBe('test-campaign');
    expect(toggle).toHaveFocus();
    expect(button('Campaign: Strahd')).toBeInTheDocument();

    fireEvent.click(toggle);
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('listbox'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.click(document.body);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('link', { name: 'Manage campaigns' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    fireEvent.click(screen.getAllByRole('option')[0]!);
    expect(store().activeId).toBeNull();
  });

  it('blocks Compendium entries in your campaign in use', () => {
    const entry = { id: 'fireball', name: 'Fireball', source: 'XPHB', srd: true };
    const { container, rerender } = render(
      <MemoryRouter>
        <CampaignBlockButton entry={entry} category="spells" />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
    act(() => setExtras(true));
    rerender(
      <MemoryRouter>
        <CampaignBlockButton
          entry={{ ...entry, _homebrew: true } as never}
          category="spells"
        />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(
      <MemoryRouter>
        <CampaignBlockButton
          entry={{ ...entry, _fumble: true } as never}
          category="spells"
        />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(
      <MemoryRouter>
        <CampaignBlockButton entry={entry} category="spells" />
      </MemoryRouter>,
    );
    fireEvent.click(button('Block in Test'));
    expect(activeProfile()!.blocked).toEqual([
      { id: 'fireball', name: 'Fireball', category: 'spells' },
    ]);
    expect(button('Unblock in Test')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(button('Unblock in Test'));
    expect(activeProfile()!.blocked).toEqual([]);
  });
});
