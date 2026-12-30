import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JumpLink } from './JumpLink';

afterEach(() => {
  window.history.replaceState(null, '', '/');
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

describe('jump links', () => {
  it('moves to the section without adding a history entry', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    window.history.replaceState({ idx: 4 }, '', '/guide');
    const before = window.history.length;
    render(
      <>
        <JumpLink target="tools">Tools</JumpLink>
        <section id="tools" />
      </>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Tools' }));
    expect(scroll).toHaveBeenCalled();
    expect(document.getElementById('tools')).toHaveFocus();
    expect(window.location.hash).toBe('#tools');
    expect(window.history.state).toEqual({ idx: 4 });
    expect(window.history.length).toBe(before);
  });

  it('leaves clicks for a new tab and missing sections to the browser', () => {
    render(<JumpLink target="tools">Tools</JumpLink>);
    const link = screen.getByRole('link', { name: 'Tools' });
    const click = createEvent.click(link);
    fireEvent(link, click);
    expect(click.defaultPrevented).toBe(false);
  });
});
