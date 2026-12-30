import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useImageAspect } from './image';

class FakeImage {
  static made: FakeImage[] = [];
  onload: () => void = () => undefined;
  onerror: () => void = () => undefined;
  naturalWidth = 0;
  naturalHeight = 0;
  src = '';
  constructor() {
    FakeImage.made.push(this);
  }
}

describe('map image proportions', () => {
  beforeEach(() => {
    FakeImage.made = [];
    vi.stubGlobal('Image', FakeImage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads the proportions of the current image', async () => {
    const { result, rerender, unmount } = renderHook(
      ({ source }) => useImageAspect(source),
      { initialProps: { source: '' } },
    );
    expect(result.current).toBeNull();
    expect(FakeImage.made).toHaveLength(0);
    rerender({ source: 'blob:a' });
    act(() => {
      Object.assign(FakeImage.made[0]!, { naturalWidth: 300, naturalHeight: 200 });
      FakeImage.made[0]!.onload();
    });
    await waitFor(() => expect(result.current).toBe(1.5));
    rerender({ source: 'blob:b' });
    expect(result.current).toBeNull();
    act(() => FakeImage.made[1]!.onerror());
    await act(async () => undefined);
    expect(result.current).toBeNull();
    rerender({ source: 'blob:c' });
    unmount();
    await act(async () => FakeImage.made[2]!.onload());
    expect(result.current).toBeNull();
  });
});
