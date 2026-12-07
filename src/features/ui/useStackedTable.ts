import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';

export function labelTableCells(table: HTMLTableElement) {
  const headers = table.tHead?.rows[table.tHead.rows.length - 1]?.cells;
  const labels = [...(headers ?? [])].map((header) => header.textContent!.trim());
  for (const body of table.tBodies) {
    for (const row of body.rows) {
      [...row.cells].forEach((cell, index) =>
        cell.setAttribute('data-label', labels[index] ?? ''),
      );
    }
  }
}

export function useStackedTable<T extends HTMLElement = HTMLDivElement>() {
  const wrapRef = useRef<T>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const [required, setRequired] = useState(0);
  const [width, setWidth] = useState(Number.POSITIVE_INFINITY);

  useLayoutEffect(() => {
    if (tableRef.current) labelTableCells(tableRef.current);
  });

  useEffect(() => {
    const wrap = wrapRef.current!;
    const observer = new ResizeObserver(() => {
      if (wrap.scrollWidth > wrap.clientWidth) setRequired(wrap.scrollWidth);
      setWidth(wrap.clientWidth);
    });
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  return { wrapRef, tableRef, stacked: width < required };
}

export function useStackedTables(
  rootRef: RefObject<HTMLElement | null>,
  selector: string,
  content: unknown,
) {
  useEffect(() => {
    const wrappers = [...rootRef.current!.querySelectorAll<HTMLElement>(selector)];
    const required = new Map<HTMLElement, number>();
    const observer = new ResizeObserver(() => {
      for (const wrap of wrappers) {
        if (wrap.scrollWidth > wrap.clientWidth) required.set(wrap, wrap.scrollWidth);
        wrap
          .querySelector('table')!
          .toggleAttribute('data-stacked', wrap.clientWidth < (required.get(wrap) ?? 0));
      }
    });
    for (const wrap of wrappers) {
      labelTableCells(wrap.querySelector('table')!);
      observer.observe(wrap);
    }
    return () => observer.disconnect();
  }, [rootRef, selector, content]);
}
