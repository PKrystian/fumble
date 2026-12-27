import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useScrollMemory } from './useScrollMemory';

const keeps = (from: string, to: string) => from === '/tabs/a' && to === '/tabs/b';

function Page() {
  const navigate = useNavigate();
  useScrollMemory('scroller', keeps);
  return (
    <div id="scroller" data-testid="scroller">
      {['/list', '/entry', '/tabs/a', '/tabs/b'].map((to) => (
        <button key={to} type="button" onClick={() => navigate(to)}>
          {to}
        </button>
      ))}
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
    </div>
  );
}

const open = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const scroller = () => screen.getByTestId('scroller');
const scrollTo = (top: number) => {
  scroller().scrollTop = top;
  fireEvent.scroll(scroller());
};

beforeEach(() => {
  vi.useFakeTimers();
  render(
    <MemoryRouter initialEntries={['/list']}>
      <Page />
    </MemoryRouter>,
  );
});

afterEach(() => {
  vi.useRealTimers();
});

it('returns to the saved place after Back and starts new pages at the top', () => {
  scrollTo(800);
  open('/entry');
  expect(scroller().scrollTop).toBe(0);
  scrollTo(120);
  open('Back');
  expect(scroller().scrollTop).toBe(800);
});

it('keeps trying while the list is still loading and stops when the user scrolls', () => {
  scrollTo(800);
  open('/entry');
  open('Back');
  scroller().scrollTop = 0;
  act(() => vi.advanceTimersByTime(60));
  expect(scroller().scrollTop).toBe(800);

  open('/entry');
  open('Back');
  fireEvent.wheel(scroller());
  scroller().scrollTop = 40;
  act(() => vi.advanceTimersByTime(500));
  expect(scroller().scrollTop).toBe(40);
});

it('leaves the position alone between views of one page', () => {
  open('/tabs/a');
  scrollTo(300);
  open('/tabs/b');
  expect(scroller().scrollTop).toBe(300);
});
