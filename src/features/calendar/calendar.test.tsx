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
import { CalendarPage } from './CalendarPage';
import { EVENT_LIMIT, startDay } from './model';
import { useCalendarStore } from './store';

function mount(path = '/calendar') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/pl/calendar" element={<CalendarPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const panel = (name: string | RegExp) =>
  screen.getByRole('heading', { level: 2, name }).closest('section')!;
const todayPanel = () => panel('Today');
const todayText = () => todayPanel().querySelector('[aria-live]')!.textContent;
const monthPanel = () => panel(/1492 DR$|1493 DR$|1491 DR$/);
const change = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });
const click = (name: string | RegExp, scope: HTMLElement = document.body) =>
  fireEvent.click(within(scope).getByRole('button', { name }));
const state = () => useCalendarStore.getState();

beforeEach(() => {
  localStorage.clear();
  state().reset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('campaign calendar', () => {
  it('shows today and moves time', () => {
    mount();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Campaign Calendar' }),
    ).toBeVisible();
    expect(todayText()).toBe('1 Hammer 1492 DR');
    expect(todayPanel()).toHaveTextContent('8:00 AM, Day 1 of the tenday, Winter, Moon:');
    click('+1 hour');
    click('Long Rest (8 hours)');
    expect(todayPanel()).toHaveTextContent('5:00 PM');
    click('+1 day');
    click('+10 days');
    expect(todayText()).toBe('12 Hammer 1492 DR');
    change(within(todayPanel()).getByLabelText('Amount'), '3');
    change(within(todayPanel()).getByLabelText('Unit'), 'days');
    click('Advance', todayPanel());
    expect(todayText()).toBe('15 Hammer 1492 DR');
    click('Go back', todayPanel());
    click('Go back', todayPanel());
    expect(todayText()).toBe('9 Hammer 1492 DR');
    change(within(todayPanel()).getByLabelText('Unit'), 'minutes');
    click('Advance', todayPanel());
    expect(state().minute).toBe(17 * 60 + 3);
  });

  it('sets the date', () => {
    mount();
    fireEvent.click(within(todayPanel()).getByText('Set the date'));
    change(within(todayPanel()).getByLabelText('Year'), '1493');
    change(within(todayPanel()).getByLabelText('Month'), '6');
    change(within(todayPanel()).getByLabelText('Day'), '5');
    change(within(todayPanel()).getByLabelText('Time'), '25:00');
    expect(within(todayPanel()).getByText('Enter the time as HH:MM.')).toBeVisible();
    expect(within(todayPanel()).getByRole('button', { name: 'Set date' })).toBeDisabled();
    change(within(todayPanel()).getByLabelText('Time'), '18:30');
    click('Set date', todayPanel());
    expect(todayText()).toBe('5 Mirtul 1493 DR');
    expect(todayPanel()).toHaveTextContent('6:30 PM');
    expect(within(todayPanel()).getByLabelText('Year')).toHaveValue('1493');
    expect(
      within(within(todayPanel()).getByLabelText('Month')).queryByRole('option', {
        name: 'Shieldmeet',
      }),
    ).not.toBeInTheDocument();
    change(within(todayPanel()).getByLabelText('Year'), '1492');
    expect(
      within(within(todayPanel()).getByLabelText('Month')).getByRole('option', {
        name: 'Shieldmeet',
      }),
    ).toBeInTheDocument();
  });

  it('adds, edits, and removes events on a chosen day', async () => {
    mount();
    click('10 Hammer 1492 DR', monthPanel());
    expect(within(monthPanel()).getByRole('heading', { level: 3 })).toHaveTextContent(
      '10 Hammer 1492 DR',
    );
    expect(within(monthPanel()).getByText('No events on this day.')).toBeVisible();
    const add = within(monthPanel()).getByRole('button', { name: 'Add event' });
    expect(add).toBeDisabled();
    change(within(monthPanel()).getByLabelText('Event name'), 'Council of Waterdeep');
    change(within(monthPanel()).getByLabelText('Type'), 'session');
    change(within(monthPanel()).getByLabelText('Notes'), 'Bring the map');
    fireEvent.click(add);
    expect(within(monthPanel()).getByText('Council of Waterdeep')).toBeVisible();
    expect(within(monthPanel()).getByText('Bring the map')).toBeVisible();
    expect(
      within(monthPanel()).getByRole('button', { name: '10 Hammer 1492 DR, events: 1' }),
    ).toHaveAttribute('aria-pressed', 'true');

    click('Edit Council of Waterdeep', monthPanel());
    expect(within(monthPanel()).getByLabelText('Event name')).toHaveValue(
      'Council of Waterdeep',
    );
    click('Cancel', monthPanel());
    expect(within(monthPanel()).getByLabelText('Event name')).toHaveValue('');
    click('Edit Council of Waterdeep', monthPanel());
    change(within(monthPanel()).getByLabelText('Event name'), 'Council');
    change(within(monthPanel()).getByLabelText('Notes'), '');
    click('Save changes', monthPanel());
    expect(state().events[0]).toMatchObject({
      title: 'Council',
      note: '',
      kind: 'session',
    });

    const upcoming = panel('Upcoming');
    expect(within(upcoming).getByText('10 Hammer 1492 DR, Session')).toBeVisible();
    click('Today', monthPanel());
    expect(within(monthPanel()).getByRole('heading', { level: 3 })).toHaveTextContent(
      '1 Hammer 1492 DR',
    );
    fireEvent.click(within(upcoming).getByText('Council'));
    expect(within(monthPanel()).getByRole('heading', { level: 3 })).toHaveTextContent(
      '10 Hammer 1492 DR',
    );

    change(within(monthPanel()).getByLabelText('Event name'), 'Feast');
    click('Add event', monthPanel());
    click('Remove Feast', monthPanel());
    expect(state().events).toHaveLength(1);
    click('Edit Council', monthPanel());
    click('Remove Council', monthPanel());
    expect(state().events).toHaveLength(0);
    expect(within(monthPanel()).getByLabelText('Event name')).toHaveValue('');
    expect(within(panel('Upcoming')).getByText('No upcoming events.')).toBeVisible();
  });

  it('moves an event to another day while editing', () => {
    mount();
    state().addEvent({ day: startDay(), title: 'Council', kind: 'session', note: '' });
    cleanup();
    mount();
    click('Edit Council', monthPanel());
    const save = within(monthPanel()).getByRole('button', { name: 'Save changes' });
    const form = within(save.closest('form')!);
    change(form.getByLabelText('Year'), '1493');
    change(form.getByLabelText('Month'), '6');
    change(form.getByLabelText('Day'), '5');
    fireEvent.click(save);
    expect(within(monthPanel()).getByRole('heading', { level: 3 })).toHaveTextContent(
      '5 Mirtul 1493 DR',
    );
    expect(within(monthPanel()).getByText('Council')).toBeVisible();
  });

  it('asks before changing the calendar and brings the dates back', async () => {
    const last = startDay() + 364;
    state().addEvent({ day: last, title: 'Eve', kind: 'event', note: '' });
    state().addEvent({ day: last - 5, title: 'Feast', kind: 'event', note: '' });
    mount();
    const settings = () => within(panel('Calendar'));
    const choose = async (value: string, answer: boolean) => {
      change(settings().getByLabelText('Calendar'), value);
      await act(async () => useDialogStore.getState().respond(answer));
    };
    await choose('galifar', false);
    expect(state().preset).toBe('harptos');
    await choose('galifar', true);
    expect(state().preset).toBe('galifar');
    expect(state().events.map((event) => event.day)).not.toEqual([last, last - 5]);
    state().addEvent({ day: startDay(), title: 'New', kind: 'event', note: '' });
    click('Undo');
    expect(screen.getByRole('status')).toHaveTextContent(
      'The previous calendar and dates are back.',
    );
    expect(state()).toMatchObject({ preset: 'harptos', day: startDay() });
    expect(
      state()
        .events.slice(0, 2)
        .map((event) => event.day),
    ).toEqual([last, last - 5]);
    await choose('galifar', true);
    act(() => state().advance(5 * 1440));
    act(() => state().setMoment(state().day, 60));
    click('Undo');
    expect(state().day).not.toBe(startDay());
  });

  it('says when a journey could not be saved', () => {
    useCalendarStore.setState({
      events: Array.from({ length: EVENT_LIMIT }, (_, index) => ({
        id: `e${index}`,
        day: startDay(),
        title: `Event ${index}`,
        kind: 'event' as const,
        note: '',
      })),
    });
    mount();
    click('Start the journey', panel('Journey'));
    expect(screen.getByRole('alert')).toHaveTextContent('the journey was not saved');
    expect(state().day).toBeGreaterThan(startDay());
  });

  it('lists past events and stops at the event limit', () => {
    useCalendarStore.setState({
      events: Array.from({ length: EVENT_LIMIT }, (_, index) => ({
        id: `e${index}`,
        day: startDay() - 1 - (index % 3),
        title: `Old ${index}`,
        note: '',
        kind: 'event' as const,
      })),
    });
    mount();
    expect(within(panel('Upcoming')).getByText('Past events (20)')).toBeVisible();
    change(within(monthPanel()).getByLabelText('Event name'), 'One more');
    click('Add event', monthPanel());
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The calendar can hold up to 500 events.',
    );
  });

  it('pages through months and festivals', () => {
    mount();
    click('Next month', monthPanel());
    expect(
      screen.getByRole('heading', { level: 2, name: 'Midwinter 1492 DR' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Midwinter 1492 DR' })).toBeVisible();
    click('Next month', panel('Midwinter 1492 DR'));
    click('Previous month', panel('Alturiak 1492 DR'));
    click('Previous month', panel('Midwinter 1492 DR'));
    expect(
      screen.getByRole('heading', { level: 2, name: 'Hammer 1492 DR' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: '1 Hammer 1492 DR, today' })).toBeVisible();
  });

  it('rolls the weather', () => {
    mount();
    const weather = panel('Weather');
    expect(within(weather).getByText('Season: Winter')).toBeVisible();
    expect(within(weather).getByText('No weather rolled for today yet.')).toBeVisible();
    change(within(weather).getByLabelText('Climate'), 'arctic');
    const queue = [17, 3, 19, 19, 0, 0, 0];
    vi.spyOn(Math, 'random').mockImplementation(() => (queue.shift() ?? 0) / 20);
    click("Roll today's weather", weather);
    expect(state().weather[0]).toMatchObject({
      climate: 'arctic',
      temperature: -22,
      wind: 'strong',
      precipitation: 'heavy',
    });
    expect(within(weather).getByText('-8 °F, extreme cold')).toBeVisible();
    expect(within(weather).getByText(/^Extreme cold: /)).toBeVisible();
    expect(within(weather).getByText('Strong wind')).toBeVisible();
    expect(within(weather).getByText('Heavy snowfall')).toBeVisible();
    expect(within(weather).getByText(/^Strong wind: /)).toBeVisible();
    expect(within(weather).getByText(/^Heavy snowfall: /)).toBeVisible();
    expect(within(monthPanel()).getByText('Heavy snowfall')).toBeVisible();

    act(() =>
      useCalendarStore.setState({
        weather: [
          {
            day: startDay(),
            climate: 'desert',
            temperature: 45,
            wind: 'calm',
            precipitation: 'light',
          },
        ],
      }),
    );
    expect(within(weather).getByText('113 °F, extreme heat')).toBeVisible();
    expect(within(weather).getByText('Light rain')).toBeVisible();
    expect(within(weather).getByText(/^Extreme heat: /)).toBeVisible();
    act(() =>
      useCalendarStore.setState({
        weather: [
          {
            day: startDay(),
            climate: 'arctic',
            temperature: -30,
            wind: 'light',
            precipitation: 'none',
          },
        ],
      }),
    );
    expect(within(weather).getByText(/^Extreme cold: /)).toBeVisible();
    expect(within(weather).getByText('None')).toBeVisible();
    act(() =>
      useCalendarStore.setState({
        weather: [
          {
            day: startDay(),
            climate: 'temperate',
            temperature: 10,
            wind: 'calm',
            precipitation: 'heavy',
          },
        ],
      }),
    );
    expect(within(weather).getByText(/^Heavy rain: /)).toBeVisible();
    act(() =>
      useCalendarStore.setState({
        weather: [
          {
            day: startDay(),
            climate: 'temperate',
            temperature: 10,
            wind: 'calm',
            precipitation: 'none',
          },
        ],
      }),
    );
    expect(within(weather).queryByRole('list')).not.toBeInTheDocument();
    click('Roll again', weather);
  });

  it('plans and starts a journey', () => {
    mount();
    const travel = panel('Journey');
    expect(within(travel).getByText('3 miles per hour, 24 miles per day')).toBeVisible();
    expect(within(travel).getByText('20 hours over 3 days')).toBeVisible();
    expect(within(travel).getByText('2 d 4 h 0 min')).toBeVisible();
    expect(within(travel).getByText('12 lb of food, 12 gallons of water')).toBeVisible();
    change(within(travel).getByLabelText('Pace'), 'fast');
    change(within(travel).getByLabelText('Travel hours per day'), '10');
    expect(within(travel).getByRole('note')).toHaveTextContent('up to DC 12');
    fireEvent.click(within(travel).getByLabelText('Difficult terrain (half speed)'));
    fireEvent.click(within(travel).getByLabelText('Hot weather (double water)'));
    change(within(travel).getByLabelText('Travelers'), '2');
    change(within(travel).getByLabelText('Distance (miles)'), '120');
    change(within(travel).getByLabelText('Travel by'), 'airship');
    expect(within(travel).queryByLabelText('Pace')).not.toBeInTheDocument();
    expect(within(travel).getByLabelText('Travel hours per day')).toHaveValue('24');
    expect(within(travel).queryByRole('note')).not.toBeInTheDocument();
    click('Start the journey', travel);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Journey of 120 miles (Airship). The calendar moved to the arrival time.',
    );
    expect(todayPanel()).toHaveTextContent('2 Hammer 1492 DR');
    expect(state().events[0]).toMatchObject({
      day: startDay(),
      kind: 'travel',
      note: 'Days on the road: 2. Food: 4 lb. Water: 8 gallons.',
    });
    change(within(travel).getByLabelText('Travel by'), 'foot');
    expect(within(travel).getByLabelText('Travel hours per day')).toHaveValue('8');
  });

  it('switches calendars and edits a custom calendar', () => {
    mount();
    const settings = () => panel('Calendar');
    change(within(settings()).getByLabelText('Calendar'), 'gregorian');
    expect(todayText()).toBe('January 1 1492');
    change(within(settings()).getByLabelText('Calendar'), 'galifar');
    expect(todayText()).toBe('1 Zarantyr 1492 YK');
    expect(screen.getByTitle('Sul')).toBeInTheDocument();
    change(within(settings()).getByLabelText('Calendar'), 'custom');
    expect(todayText()).toBe('1 Month 1 1492');
    change(within(settings()).getByLabelText('Name of month 1'), 'Frost');
    change(within(settings()).getByLabelText('Days in month 1'), '40');
    click('Remove month 12', settings());
    click('Add month', settings());
    expect(within(settings()).getByLabelText('Name of month 12')).toHaveValue('Month 12');
    change(
      within(settings()).getByLabelText('Days of the week'),
      Array.from({ length: 21 }, (_, i) => `D${i}`).join(', '),
    );
    expect(within(settings()).getByRole('alert')).toBeVisible();
    expect(
      within(settings()).getByRole('button', { name: 'Save calendar' }),
    ).toBeDisabled();
    change(within(settings()).getByLabelText('Days of the week'), 'Sun, Moon, ');
    change(within(settings()).getByLabelText('Moon cycle in days'), '0');
    change(within(settings()).getByLabelText('Year suffix'), 'AF');
    click('Save calendar', settings());
    expect(screen.getByRole('status')).toHaveTextContent('The calendar was saved.');
    expect(state().custom).toMatchObject({
      weekdays: ['Sun', 'Moon'],
      moon: 0,
      suffix: 'AF',
    });
    expect(todayText()).toBe('1 Frost 1492 AF');
    expect(todayPanel()).not.toHaveTextContent('Moon:');
    change(within(settings()).getByLabelText('Days of the week'), '');
    click('Save calendar', settings());
    expect(state().custom.weekdays).toEqual([]);
    expect(within(todayPanel()).getByRole('button', { name: '+7 days' })).toBeVisible();
    expect(todayPanel()).not.toHaveTextContent('Sun');
    expect(screen.getByRole('button', { name: '1 Frost 1492 AF, today' })).toBeVisible();
    click('Restore 12 months', settings());
    expect(within(settings()).getByLabelText('Name of month 1')).toHaveValue('Month 1');
    for (let index = 12; index > 1; index -= 1)
      click(`Remove month ${index}`, settings());
    expect(
      within(settings()).getByRole('button', { name: 'Remove month 1' }),
    ).toBeDisabled();
    for (let index = 0; index < 29; index += 1) click('Add month', settings());
    expect(within(settings()).getByRole('button', { name: 'Add month' })).toBeDisabled();
    change(within(settings()).getByLabelText('Calendar'), 'harptos');
    change(within(settings()).getByLabelText('Calendar'), 'custom');
    expect(within(settings()).getByLabelText('Name of month 1')).toHaveValue('Frost');
  });

  it('starts over after confirmation', async () => {
    state().advance(5000);
    mount();
    click('Start over');
    await act(async () => useDialogStore.getState().respond(false));
    expect(state().minute).not.toBe(480);
    click('Start over');
    await act(async () => useDialogStore.getState().respond(true));
    await waitFor(() => expect(state().minute).toBe(480));
  });

  it('shows Polish dates', () => {
    state().setCalendar('gregorian', state().custom);
    mount('/pl/calendar');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Kalendarz kampanii' }),
    ).toBeVisible();
    expect(panel('Dzisiaj').querySelector('[aria-live]')!.textContent).toBe(
      '1 stycznia 1492',
    );
    expect(panel('Dzisiaj')).toHaveTextContent('8:00, piątek');
    change(within(panel('Pogoda')).getByLabelText('Klimat'), 'tropical');
    click('Wylosuj dzisiejszą pogodę', panel('Pogoda'));
    expect(within(panel('Pogoda')).getByText(/°C/)).toBeVisible();
  });
});
