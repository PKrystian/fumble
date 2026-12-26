import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MASONRY_ROW, MasonryItem } from './MasonryItem';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('spans as many rows as the content needs and follows its size', () => {
  let resize = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get');
  height.mockReturnValue(100);
  const view = render(
    <MasonryItem>
      <p>Widget</p>
    </MasonryItem>,
  );
  const item = screen.getByText('Widget').parentElement!.parentElement!;
  expect(item.style.gridRowEnd).toBe(`span ${116 / MASONRY_ROW}`);
  height.mockReturnValue(41);
  act(() => resize());
  expect(item.style.gridRowEnd).toBe(`span ${Math.ceil(57 / MASONRY_ROW)}`);
  view.unmount();
  expect(disconnect).toHaveBeenCalled();
});
