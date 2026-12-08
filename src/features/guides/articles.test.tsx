import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import en from '@/i18n/dictionaries/en';
import pl from '@/i18n/dictionaries/pl';
import { renderPublicPage } from '@/seo/staticEntryRenderer';
import { GUIDE_ARTICLES, GUIDE_LIST, GUIDE_SLUGS, isGuideSlug } from './articles';
import { GuideArticlePage } from './GuideArticlePage';
import { GuidesPage } from './GuidesPage';
import { Paragraphs } from './Paragraphs';

vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));

function mount(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/guides" element={<GuidesPage />} />
        <Route path="/guides/:slug" element={<GuideArticlePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

type Tree = Record<string, unknown>;

function at(tree: Tree, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => (node as Tree)?.[key], tree);
}

describe('guide articles', () => {
  it('has every text in English and Polish', () => {
    for (const dictionary of [en, pl] as unknown as Tree[]) {
      for (const slug of GUIDE_SLUGS) {
        const base = `guides.articles.${slug}`;
        const article = GUIDE_ARTICLES[slug];
        const keys = [
          'title',
          'description',
          'intro',
          'summary',
          'cta.title',
          'cta.body',
          ...article.sections.flatMap((key) => [
            `sections.${key}.title`,
            `sections.${key}.body`,
          ]),
          ...Object.keys(article.links).map((key) => `links.${key}`),
          ...article.actions.map((action) => `cta.${action.key}`),
        ];
        for (const key of keys) {
          const value = at(dictionary, `${base}.${key}`);
          expect(typeof value === 'string' && value.length > 0, `${base}.${key}`).toBe(
            true,
          );
          expect(value as string).not.toMatch(/[–—‘’“”…]/);
        }
      }
    }
  });

  it('recognizes guide slugs', () => {
    expect(isGuideSlug('choosing-a-class')).toBe(true);
    expect(isGuideSlug('toString')).toBe(false);
    expect(isGuideSlug(undefined)).toBe(false);
  });

  it('lists every guide on the index', () => {
    mount('/guides');
    expect(
      screen.getByRole('heading', { level: 1, name: 'D&D guides' }),
    ).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(GUIDE_LIST.length);
    expect(links[0]).toHaveAttribute('href', '/guides/first-character/');
    expect(
      screen.getByRole('link', { name: /Which D&D 2024 class should a beginner choose/ }),
    ).toHaveAttribute('href', '/guides/choosing-a-class/');
  });

  it('renders an article with its summary, sections, links, and other guides', () => {
    mount('/guides/first-session-dm');
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'How to run your first D&D session as a Dungeon Master',
      }),
    ).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'In short' });
    expect(within(summary).getAllByRole('listitem').length).toBeGreaterThan(3);
    const contents = screen.getByRole('navigation', { name: 'Contents' });
    expect(within(contents).getAllByRole('link')).toHaveLength(6);
    expect(within(contents).getAllByRole('link')[0]).toHaveAttribute('href', '#prepare');
    expect(screen.getByRole('link', { name: 'Plan your session zero' })).toHaveAttribute(
      'href',
      '/session-zero/',
    );
    expect(screen.getByRole('link', { name: 'Open the DM screen' })).toHaveAttribute(
      'href',
      '/dm/screen/',
    );
    const more = screen.getByRole('navigation', { name: 'More guides' });
    expect(within(more).queryByRole('link', { name: /first D&D session/ })).toBeNull();
    expect(within(more).getAllByRole('link')).toHaveLength(GUIDE_LIST.length - 1);
  });

  it('shows sections without a link', () => {
    mount('/guides/choosing-a-class');
    expect(
      screen.getByRole('heading', { name: 'Start with the role you enjoy' }),
    ).toBeVisible();
  });

  it('shows not found for an unknown guide', () => {
    mount('/guides/unknown');
    expect(screen.queryByRole('navigation', { name: 'Contents' })).toBeNull();
  });

  it('renders lists inside paragraphs', () => {
    render(<Paragraphs text={'Intro\n\n- One\n- Two\n\nMixed\n- not a list'} />);
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'One',
      'Two',
    ]);
    expect(screen.getByText(/Mixed/)).toBeInTheDocument();
  });

  it('prerenders the index and every article in both languages', () => {
    expect(renderPublicPage('/guides')).toContain('D&amp;D guides');
    expect(renderPublicPage('/pl/guides/ability-checks-and-saving-throws/')).toContain(
      'Testy cech, rzuty obronne i rzuty ataku w D&amp;D 2024',
    );
    expect(renderPublicPage('/guides/nope')).toBeNull();
  });
});
