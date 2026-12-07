import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FitTable } from './FitTable';
import { labelTableCells, useStackedTables } from './useStackedTable';

let resize: ResizeObserverCallback = () => undefined;

function setWidths(element: HTMLElement, scroll: number, client: number) {
  Object.defineProperty(element, 'scrollWidth', { configurable: true, value: scroll });
  Object.defineProperty(element, 'clientWidth', { configurable: true, value: client });
  act(() => resize([], {} as ResizeObserver));
}

function Article({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useStackedTables(ref, '.wide', html);
  return <div ref={ref} dangerouslySetInnerHTML={{ __html: html }} />;
}

describe('stacked tables', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stacks a table only while it is wider than its container', () => {
    render(
      <FitTable aria-label="Prices" before={<p>Caption</p>}>
        <thead>
          <tr>
            <th>Item</th>
            <th>Cost</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Rope</td>
            <td>1 gp</td>
            <td>Extra</td>
          </tr>
        </tbody>
      </FitTable>,
    );
    const table = screen.getByRole('table');
    const wrap = table.parentElement!;
    expect(wrap).toHaveClass('table-scroll');
    expect(wrap).toHaveAttribute('aria-label', 'Prices');
    expect(screen.getByText('Caption')).toBeVisible();
    expect(table).toHaveClass('data-table');
    expect(screen.getByText('1 gp')).toHaveAttribute('data-label', 'Cost');
    expect(screen.getByText('Extra')).toHaveAttribute('data-label', '');

    setWidths(wrap, 640, 320);
    expect(table).toHaveAttribute('data-stacked');
    setWidths(wrap, 400, 400);
    expect(table).toHaveAttribute('data-stacked');
    setWidths(wrap, 700, 700);
    expect(table).not.toHaveAttribute('data-stacked');
  });

  it('keeps extra table and wrapper classes', () => {
    render(
      <FitTable className="mt-2" tableClassName="w-full" labelledBy="caption">
        <tbody>
          <tr>
            <td>Only</td>
          </tr>
        </tbody>
      </FitTable>,
    );
    const table = screen.getByRole('table');
    expect(table).toHaveClass('data-table', 'w-full');
    expect(table).toHaveAttribute('aria-labelledby', 'caption');
    expect(table.parentElement).toHaveClass('table-scroll', 'mt-2');
    expect(screen.getByText('Only')).toHaveAttribute('data-label', '');
  });

  it('labels cells from the last header row', () => {
    const table = document.createElement('table');
    table.innerHTML =
      '<thead><tr><th colspan="2">Group</th></tr><tr><th> A </th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody>';
    labelTableCells(table);
    expect(table.querySelector('td')).toHaveAttribute('data-label', 'A');
  });

  it('stacks wide tables inside rendered HTML', () => {
    render(
      <Article html='<div class="wide"><table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>Aria</td></tr></tbody></table></div><div class="wide"><table><tbody><tr><td>Plain</td></tr></tbody></table></div>' />,
    );
    const [first, second] = screen.getAllByRole('table');
    expect(screen.getByText('Aria')).toHaveAttribute('data-label', 'Name');
    setWidths(first!.parentElement!, 500, 300);
    expect(first).toHaveAttribute('data-stacked');
    expect(second).not.toHaveAttribute('data-stacked');
    setWidths(first!.parentElement!, 600, 600);
    expect(first).not.toHaveAttribute('data-stacked');
  });
});
