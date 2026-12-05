import type { CSSProperties } from 'react';
import type { Locale } from '@/i18n/locales';

export type Paper = 'letter' | 'a4';
export type Columns = 1 | 2;
export type PrintMode = 'document' | 'block' | 'statblock';

export const PAPERS: Record<Paper, { size: string; width: string; height: string }> = {
  letter: { size: 'letter', width: '215.9mm', height: '279.4mm' },
  a4: { size: 'A4', width: '210mm', height: '297mm' },
};

const DOCUMENT_CATEGORIES = new Set([
  'classes',
  'species',
  'backgrounds',
  'rules',
  'charoptions',
  'facilities',
  'deities',
  'psionics',
  'life',
  'names',
  'loot',
  'encounters',
  'homecrafts',
]);

export function printMode(categoryId: string, statblock: boolean): PrintMode {
  if (statblock) return 'statblock';
  return DOCUMENT_CATEGORIES.has(categoryId) ? 'document' : 'block';
}

export function paperStyle(paper: Paper): CSSProperties {
  return {
    '--hb-paper-width': PAPERS[paper].width,
    '--hb-paper-height': PAPERS[paper].height,
  } as CSSProperties;
}

export function defaultPaper(locale: Locale): Paper {
  return locale === 'en' ? 'letter' : 'a4';
}

function cssString(value: string): string {
  return `"${value.replace(/[\\"]/g, (match) => `\\${match}`).replace(/\s+/g, ' ')}"`;
}

const FOOTER =
  "font-family: 'BookInsanityRemake', Georgia, serif; font-size: 8pt; color: #c9ad6a; text-transform: uppercase; vertical-align: middle;";

export function documentPageCss(paper: Paper, footnote: string): string {
  const note = cssString(footnote);
  return [
    `@page { size: ${PAPERS[paper].size}; margin: 1.4cm 1.9cm 1.7cm; }`,
    `@page :right { @bottom-right { content: ${note} "\\2003" counter(page); ${FOOTER} } }`,
    `@page :left { @bottom-left { content: counter(page) "\\2003" ${note}; ${FOOTER} } }`,
  ].join('\n');
}

const SKIPPED_PARENTS =
  'header, table, aside, blockquote, li, dl, figure, .metadata-list, .monster';

export function prepareDocument(root: HTMLElement, dropCap: boolean): void {
  for (const details of root.querySelectorAll('details')) details.open = true;
  const current = root.querySelector('.hb-drop-cap');
  const target = dropCap
    ? [...root.querySelectorAll('p')].find((paragraph) => {
        const text = paragraph.textContent!.trim();
        return (
          !paragraph.closest(SKIPPED_PARENTS) &&
          !paragraph.classList.contains('metadata-row') &&
          text.length >= 200 &&
          /^\p{L}/u.test(text)
        );
      })
    : undefined;
  if (current === target) return;
  current?.classList.remove('hb-drop-cap');
  target?.classList.add('hb-drop-cap');
}

export async function printWhenReady(): Promise<void> {
  await document.fonts?.ready;
  window.print();
}
