import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useReadingStore } from './readingStore';
import { useCoarsePointer, useMinWidth, widthQuery } from './viewport';

function media(width: number) {
  const listeners = new Set<() => void>();
  const state = { width };
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return state.width >= Number(/([\d.]+)px/.exec(query)![1]);
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }));
  return {
    listeners,
    resize: (next: number) => {
      state.width = next;
      listeners.forEach((listener) => listener());
    },
  };
}

beforeEach(() => useReadingStore.getState().reset());
afterEach(() => {
  vi.unstubAllGlobals();
  act(() => useReadingStore.getState().reset());
});

describe('viewport width', () => {
  it('moves the limit only for text that breaks the layout', () => {
    expect(widthQuery(1024, 100)).toBe('(min-width: 1024px)');
    expect(widthQuery(1024, 112)).toBe('(min-width: 1024px)');
    expect(widthQuery(1024, 125)).toBe('(min-width: 1280px)');
    expect(widthQuery(1024, 150)).toBe('(min-width: 1536px)');
  });

  it('follows the window and the text size', () => {
    const screen = media(1100);
    const { result, unmount } = renderHook(() => useMinWidth(1024));
    expect(result.current).toBe(true);
    act(() => screen.resize(800));
    expect(result.current).toBe(false);
    act(() => screen.resize(1100));
    act(() => useReadingStore.getState().set({ size: 125 }));
    expect(result.current).toBe(false);
    unmount();
    expect(screen.listeners.size).toBe(0);
  });

  it('assumes a wide window without media queries', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(renderHook(() => useMinWidth(1024)).result.current).toBe(true);
  });

  it('knows a touch screen', () => {
    expect(renderHook(() => useCoarsePointer()).result.current).toBe(false);
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    expect(renderHook(() => useCoarsePointer()).result.current).toBe(true);
  });
});
