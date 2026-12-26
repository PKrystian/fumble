import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDialogStore } from '@/features/ui/confirmStore';
import { CUSTOM_LIMIT, emptySheet } from './model';
import { SessionZeroPage } from './SessionZeroPage';
import { useSafetyStore } from './store';

function mount(path = '/session-zero') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/session-zero" element={<SessionZeroPage />} />
        <Route path="/pl/session-zero" element={<SessionZeroPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const panel = (name: string) =>
  screen.getByRole('heading', { level: 2, name }).closest('section')!;
const rate = (topic: string, value: string) =>
  fireEvent.click(
    within(screen.getByRole('radiogroup', { name: new RegExp(`^${topic}`) })).getByRole(
      'radio',
      {
        name: value,
      },
    ),
  );
const change = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });
const state = () => useSafetyStore.getState();

beforeEach(() => {
  localStorage.clear();
  state().reset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('session zero', () => {
  it('collects your answers and adds them up', () => {
    mount();
    expect(screen.getByRole('heading', { level: 1, name: 'Session Zero' })).toBeVisible();
    const answers = panel('Your answers');
    change(within(answers).getByLabelText('Your name'), 'Ana');
    rate('Torture', 'Line');
    rate('Spiders and insects', 'Veil');
    rate('Romance between characters', 'Ask first');
    rate('Romance between characters', 'Fine');
    expect(state().sheet).toMatchObject({
      name: 'Ana',
      ratings: { torture: 'line', insects: 'veil', romance: 'ok' },
    });
    const group = panel('Group answers');
    expect(within(group).getByText('Lines (1)')).toBeVisible();
    expect(within(group).getByText('Torture')).toBeVisible();
    expect(within(group).getByText('Veils (1)')).toBeVisible();
    expect(within(group).getByText('Ask first (0)')).toBeVisible();
    expect(within(group).queryByText(/of 1/)).not.toBeInTheDocument();

    change(within(answers).getByLabelText('Another topic'), '  Clowns ');
    fireEvent.click(within(answers).getByRole('button', { name: 'Add topic' }));
    expect(within(answers).getByLabelText('Another topic')).toHaveValue('');
    rate('Clowns', 'Ask first');
    expect(within(group).getByText('Clowns')).toBeVisible();
    fireEvent.click(within(answers).getByRole('button', { name: 'Remove Clowns' }));
    expect(state().sheet.custom).toEqual([]);
    change(
      within(answers).getByLabelText('Anything else the group should know'),
      'No jump scares',
    );
    expect(state().sheet.notes).toBe('No jump scares');
    expect(within(answers).getByRole('button', { name: 'Share' })).toBeVisible();
    act(() => {
      for (let index = 0; index < CUSTOM_LIMIT; index += 1)
        state().addCustom(`T${index}`);
    });
    change(within(answers).getByLabelText('Another topic'), 'One more');
    expect(within(answers).getByRole('button', { name: 'Add topic' })).toBeDisabled();
  });

  it('shows and removes player answers', () => {
    state().setRating('torture', 'veil');
    state().addResponse({
      ...emptySheet(),
      name: 'Bo',
      ratings: { torture: 'line' },
      notes: 'Hates rats',
    });
    state().addResponse({ ...emptySheet(), ratings: { drowning: 'discuss' } });
    mount();
    const group = panel('Group answers');
    expect(within(group).getByText('Bo')).toBeVisible();
    expect(within(group).getByText('Hates rats')).toBeVisible();
    expect(within(group).getByText('Player 2')).toBeVisible();
    expect(within(group).getAllByText('1 of 3')).toHaveLength(2);
    expect(within(group).getByText('Drowning')).toBeVisible();
    fireEvent.click(
      within(group).getByRole('button', { name: 'Remove the answers of Bo' }),
    );
    fireEvent.click(
      within(group).getByRole('button', { name: 'Remove the answers of Player 1' }),
    );
    expect(within(group).getByText(/No player answers yet/)).toBeVisible();
    expect(within(group).getByText('Veils (1)')).toBeVisible();
  });

  it('sets campaign expectations', () => {
    mount();
    const expectations = panel('Campaign expectations');
    change(within(expectations).getByLabelText('Tone'), 'horror');
    change(within(expectations).getByLabelText('Character death'), 'frequent');
    change(within(expectations).getByLabelText('Conflict between characters'), 'no');
    change(within(expectations).getByLabelText('Amount of combat'), '5');
    fireEvent.click(within(expectations).getByLabelText('Script Change'));
    fireEvent.click(within(expectations).getByLabelText('X-Card'));
    change(within(expectations).getByLabelText('House rules'), 'Flanking');
    change(within(expectations).getByLabelText('Schedule and attendance'), 'Fridays');
    change(within(expectations).getByLabelText('Other notes'), 'Snacks');
    expect(state().expectations).toMatchObject({
      tone: 'horror',
      death: 'frequent',
      pvp: 'no',
      pillars: { combat: 5, social: 3, exploration: 3 },
      tools: ['linesVeils', 'scriptChange'],
      houseRules: 'Flanking',
      schedule: 'Fridays',
      notes: 'Snacks',
    });
  });

  it('copies the summary', async () => {
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('no'));
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    state().setRating('torture', 'line');
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Copy summary' }));
    expect(await screen.findByText(/The summary was copied\./)).toBeVisible();
    expect(writeText.mock.calls[0]![0]).toContain('Line: Torture');
    fireEvent.click(screen.getByRole('button', { name: 'Copy summary' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be copied');
  });

  it('shows table cards', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Table cards' }));
    const dialog = screen.getByRole('dialog', { name: 'Table cards' });
    expect(dialog).toHaveClass('overflow-y-auto');
    const fastForward = within(dialog).getByRole('button', { name: /^Fast forward/ });
    expect(fastForward.parentElement).toHaveClass('grid-cols-2', 'grid-rows-2');
    fireEvent.click(within(dialog).getByRole('button', { name: /^X-Card/ }));
    expect(within(dialog).getByRole('status')).toHaveTextContent(
      'Skip that and move on. No explanation needed.',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Back to the cards' }));
    fireEvent.click(within(dialog).getByRole('button', { name: /^Pause/ }));
    expect(within(dialog).getByRole('status')).toHaveTextContent('Stop for a moment');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Table cards' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('starts over after confirmation', async () => {
    state().updateSheet({ name: 'Ana' });
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await act(async () => useDialogStore.getState().respond(false));
    expect(state().sheet.name).toBe('Ana');
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await act(async () => useDialogStore.getState().respond(true));
    await waitFor(() => expect(state().sheet.name).toBe(''));
  });

  it('shows Polish labels', () => {
    mount('/pl/session-zero');
    expect(screen.getByRole('heading', { level: 1, name: 'Sesja zero' })).toBeVisible();
    expect(screen.getByRole('radiogroup', { name: /^Tortury/ })).toBeVisible();
    expect(
      screen.getAllByRole('option', { name: '3, w równowadze', selected: true }),
    ).toHaveLength(3);
  });
});
