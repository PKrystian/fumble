import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from './model';
import { useCharacterLabels } from './useCharacterLabels';

const loaded = vi.hoisted(() => ({ items: [] as unknown[] }));
vi.mock('@/features/compendium/useCategoryItems', () => ({
  useCategoryItems: () => ({ items: loaded.items }),
}));

const character = {
  ...createCharacter('Mira'),
  className: 'wizard',
  species: 'wood-elf',
  background: 'My Own Past',
};
const labels = () => renderHook(() => useCharacterLabels()).result.current(character);

beforeEach(() => {
  loaded.items = [];
});

describe('character labels', () => {
  it('shows no raw ids while the compendium loads', () => {
    expect(labels()).toMatchObject({
      className: '',
      species: '',
      background: 'My Own Past',
    });
  });

  it('shows translated names once loaded and keeps unknown text', () => {
    loaded.items = [{ id: 'wizard', name: 'Czarodziej', englishName: 'Wizard' }];
    expect(labels()).toMatchObject({
      className: 'Czarodziej',
      englishClass: 'Wizard',
      species: 'wood-elf',
      background: 'My Own Past',
    });
  });
});
