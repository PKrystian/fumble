import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export const MASONRY_ROW = 4;
const GAP = 16;

export function MasonryItem({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [span, setSpan] = useState(1);
  useLayoutEffect(() => {
    const element = ref.current!;
    const measure = () =>
      setSpan(Math.max(1, Math.ceil((element.offsetHeight + GAP) / MASONRY_ROW)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="min-w-0" style={{ gridRowEnd: `span ${span}` }}>
      <div ref={ref}>{children}</div>
    </div>
  );
}
