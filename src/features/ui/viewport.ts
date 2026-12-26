import { useCallback, useSyncExternalStore } from 'react';
import { type ReadingSize, useReadingStore } from './readingStore';

export function widthQuery(pixels: number, size: ReadingSize): string {
  return `(min-width: ${pixels * (size >= 125 ? size / 100 : 1)}px)`;
}

function useMedia(query: string, fallback: boolean): boolean {
  const subscribe = useCallback(
    (callback: () => void) => {
      const media = window.matchMedia?.(query);
      media?.addEventListener('change', callback);
      return () => media?.removeEventListener('change', callback);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(query).matches ?? fallback,
    () => fallback,
  );
}

export function useMinWidth(pixels: number): boolean {
  return useMedia(
    useReadingStore((state) => widthQuery(pixels, state.size)),
    true,
  );
}

export function useCoarsePointer(): boolean {
  return useMedia('(pointer: coarse)', false);
}
