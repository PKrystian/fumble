import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { syncClassFeatures, type SyncedClass } from './compendiumSync';
import { FeaturesTab } from './FeaturesTab';
import { createCharacter, type Character } from './model';
import { optionalOptions, withOptionalChoices } from './optionalFeatures';

vi.mock('@/features/compendium/categories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/compendium/categories')>();
  const categories = new Map(
    actual.categories.map((category) => [
      category.id as string,
      { ...category, load: async () => generatedItems(category.id) },
    ]),
  );
  return { ...actual, getCategory: (id: string) => categories.get(id) };
});

const cls = (id: string) =>
  (generatedItems('classes') as ClassEntry[]).find((entry) => entry.id === id)!;
const row = (id: string, level: number, subclass?: string): SyncedClass => ({
  level,
  cls: cls(id),
  subclass: subclass
    ? cls(id).subclasses.find((entry) => entry.name === subclass)
    : undefined,
});
const names = (entry: SyncedClass) =>
  entry
    .cls!.features.filter((feature) => feature.level <= entry.level)
    .map((feature) => feature.name);

describe('optional class features', () => {
  it('starts with the original features and keeps the added ones', () => {
    const start = names(withOptionalChoices(row('ranger-phb', 10)));
    expect(start).toEqual(
      expect.arrayContaining([
        'Favored Enemy',
        'Natural Explorer',
        'Martial Versatility',
      ]),
    );
    expect(start).not.toContain('Favored Foe');
    expect(start).not.toContain('Deft Explorer Improvement');
  });

  it('swaps a feature together with its improvements', () => {
    const chosen = names(
      withOptionalChoices(row('ranger-phb', 10), {
        'ranger-phb/Deft Explorer': true,
        'ranger-phb/Martial Versatility': false,
      }),
    );
    expect(chosen).toEqual(
      expect.arrayContaining(['Deft Explorer', 'Deft Explorer Improvement']),
    );
    expect(chosen).toContain('Favored Enemy and Natural Explorer improvements');
    expect(chosen).not.toContain('Natural Explorer');
    expect(chosen).not.toContain('Natural Explorer improvement');
    expect(chosen).not.toContain('Martial Versatility');
    const both = names(
      withOptionalChoices(row('ranger-phb', 10), {
        'ranger-phb/Deft Explorer': true,
        'ranger-phb/Favored Foe': true,
      }),
    );
    expect(both).not.toContain('Favored Enemy and Natural Explorer improvements');
  });

  it('lists the choices of a class and its subclass', () => {
    const list = optionalOptions(row('cleric-phb', 8, 'War Domain'), {
      'cleric-phb/Blessed Strikes': true,
    });
    expect(list).toContainEqual({
      key: 'cleric-phb/Blessed Strikes',
      name: 'Blessed Strikes',
      level: 8,
      replaces: 'Divine Strike',
      on: true,
    });
    expect(optionalOptions(row('ranger-phb', 6)).map((item) => item.name)).not.toContain(
      'Deft Explorer Improvement',
    );
    expect(optionalOptions({ level: 3, cls: undefined, subclass: undefined })).toEqual(
      [],
    );
    const plain = row('ranger', 5);
    expect(withOptionalChoices(plain).cls).toBe(plain.cls);
  });

  it('decides which features reach the sheet', () => {
    const synced = (optionalFeatures?: Record<string, boolean>) =>
      syncClassFeatures(
        {
          ...createCharacter(),
          className: 'ranger-phb',
          ...(optionalFeatures ? { optionalFeatures } : {}),
        },
        cls('ranger-phb'),
        undefined,
        undefined,
        undefined,
      ).features!.map((feature) => feature.name);
    expect(synced()).toEqual(['Favored Enemy', 'Natural Explorer']);
    expect(synced({ 'ranger-phb/Favored Foe': true })).toEqual([
      'Favored Foe',
      'Natural Explorer',
    ]);
  });

  it('can be switched on the features tab', async () => {
    const update = vi.fn();
    const character: Character = { ...createCharacter(), className: 'ranger-phb' };
    render(
      <MemoryRouter>
        <FeaturesTab character={character} update={update} />
      </MemoryRouter>,
    );
    const box = await screen.findByRole('checkbox', { name: /Favored Foe/ });
    expect(box).not.toBeChecked();
    fireEvent.click(box);
    expect(update).toHaveBeenCalledWith({
      optionalFeatures: { 'ranger-phb/Favored Foe': true },
    });
  });
});
