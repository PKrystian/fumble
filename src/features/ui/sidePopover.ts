import { type CSSProperties, type RefObject, useLayoutEffect, useState } from 'react';

export function useSidePopover(
  active: boolean,
  anchorRef: RefObject<HTMLElement | null>,
): CSSProperties | undefined {
  const [style, setStyle] = useState<CSSProperties>();

  useLayoutEffect(() => {
    if (!active || !anchorRef.current) return;
    const anchor = anchorRef.current;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      setStyle({ top: rect.top, left: rect.right + 8 });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [active, anchorRef]);

  return active ? style : undefined;
}
