import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import classes from '@/data/generated/classes.json';
import { linkedOptions, listedOptions, loadLinkedOptions } from './classOptions';
import { ClassDetail } from './details';
import { loadReferenceEntry } from './referenceHint';

const items = classes.items as unknown as ClassEntry[];
const find = (id: string) => items.find((item) => item.id === id)!;

async function linkedNames(id: string): Promise<[string, string[]][]> {
  const cls = find(id);
  const listed = listedOptions(cls.features);
  const lists = await Promise.all(
    linkedOptions(cls.features).map(async (query, index) => {
      if (!query) return [];
      const options = await loadLinkedOptions(query, cls.source, listed, 'en');
      return options.length > 0
        ? [[cls.features[index]!.name, options.map(({ name }) => name)] as const]
        : [];
    }),
  );
  return lists.flat().map(([name, options]) => [name, options]);
}

describe('class options in the compendium data', () => {
  beforeAll(() => {
    vi.stubGlobal('fetch', async (url: string) => ({
      ok: true,
      json: async () => JSON.parse(readFileSync(url.replace(/^\//, ''), 'utf8')),
    }));
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('has a record for every option a class lists', async () => {
    const references = new Set(
      [
        ...JSON.stringify(items).matchAll(
          /"(optionalfeature|feat)":"([^"|]+)\|?([^"]*)"/g,
        ),
      ].map(([, field, name, source]) =>
        JSON.stringify({ category: `${field}s`, name, source: source || 'PHB' }),
      ),
    );
    expect(references.size).toBeGreaterThan(100);
    for (const reference of references)
      expect(
        await loadReferenceEntry(JSON.parse(reference), 'pl'),
        reference,
      ).toMatchObject({ source: JSON.parse(reference).source });
  });

  it('adds the options a class only links to', async () => {
    const [[invocations, warlock]] = (await linkedNames('warlock-phb')) as [
      [string, string[]],
    ];
    expect(invocations).toBe('Eldritch Invocations');
    expect(warlock).toHaveLength(54);
    expect(warlock).not.toContain('Pact of the Blade');
    expect((await linkedNames('artificer-tce')).map(([, list]) => list.length)).toEqual([
      16,
    ]);
    for (const id of ['fighter', 'paladin', 'ranger'])
      expect(await linkedNames(id)).toEqual([
        ['Fighting Style', expect.arrayContaining(['Archery', 'Unarmed Fighting'])],
      ]);
    for (const id of ['warlock', 'sorcerer', 'sorcerer-phb', 'fighter-phb', 'wizard'])
      expect(await linkedNames(id)).toEqual([]);
  });

  it('shows the linked options on the class page', async () => {
    render(
      <MemoryRouter>
        <ClassDetail cls={{ ...find('fighter'), subclasses: [] }} />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole('heading', { level: 4, name: 'Unarmed Fighting' }),
    ).toBeVisible();
  });
});
