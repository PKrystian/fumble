import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import en from '@/i18n/dictionaries/en';
import pl from '@/i18n/dictionaries/pl';
import { renderToolGuide } from '@/seo/staticEntryRenderer';
import { TOOL_GUIDE_PATHS, toolGuideFor, toolGuideKeys } from './guides';
import { ToolGuide } from './ToolGuide';

type Tree = Record<string, unknown>;

function at(tree: Tree, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => (node as Tree)?.[key], tree);
}

describe('tool guides', () => {
  it('has every text in English and Polish without typographic symbols', () => {
    for (const dictionary of [en, pl] as unknown as Tree[]) {
      for (const key of ['toolGuides.title', 'toolGuides.faqTitle']) {
        expect(typeof at(dictionary, key), key).toBe('string');
      }
      for (const id of Object.values(TOOL_GUIDE_PATHS)) {
        for (const key of toolGuideKeys(id)) {
          const value = at(dictionary, key);
          expect(typeof value === 'string' && value.length > 0, key).toBe(true);
          expect(value as string).not.toMatch(/[–—‘’“”„…·×→]/);
        }
      }
    }
  });

  it('matches tool paths with or without a trailing slash', () => {
    expect(toolGuideFor('/dm/encounter')).toBe('encounter');
    expect(toolGuideFor('/dm/encounter/')).toBe('encounter');
    expect(toolGuideFor('/')).toBeUndefined();
    expect(toolGuideFor('/compendium')).toBeUndefined();
  });

  it('renders the guide for a tool page in the current language', () => {
    render(
      <MemoryRouter initialEntries={['/pl/dice']}>
        <ToolGuide />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole('heading', { name: 'Jak korzystać z rzutów kośćmi' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Pytania i odpowiedzi' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByText('Czy rzuty są uczciwe?')).toBeInTheDocument();
  });

  it('renders nothing outside tool pages', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/compendium']}>
        <ToolGuide />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('prerenders the guide for static pages', () => {
    expect(renderToolGuide('/dm/encounter')).toContain(
      'How to use the encounter builder',
    );
    expect(renderToolGuide('/pl/dm/encounter')).toContain(
      'Jak korzystać z kreatora starć',
    );
    expect(renderToolGuide('/compendium')).toBe('');
  });
});
