import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSidePopover } from './sidePopover';

function anchorAt(right: number, top: number) {
  const anchor = document.createElement('button');
  anchor.getBoundingClientRect = () =>
    ({ top, right, left: right - 40, bottom: top + 40 }) as DOMRect;
  return { current: anchor };
}

describe('useSidePopover', () => {
  it('places the popover beside the anchor and follows resizes', () => {
    const ref = anchorAt(64, 120);
    const { result, rerender } = renderHook(({ active }) => useSidePopover(active, ref), {
      initialProps: { active: true },
    });
    expect(result.current).toEqual({ top: 120, left: 72 });

    ref.current.getBoundingClientRect = () =>
      ({ top: 30, right: 80, left: 40, bottom: 70 }) as DOMRect;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toEqual({ top: 30, left: 88 });

    rerender({ active: false });
    expect(result.current).toBeUndefined();
  });

  it('stays unplaced without an anchor', () => {
    const { result } = renderHook(() => useSidePopover(true, { current: null }));
    expect(result.current).toBeUndefined();
  });
});
