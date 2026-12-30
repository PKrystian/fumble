import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from './model';
import { useCharacterLabels } from './useCharacterLabels';

const loaded = vi.hoisted(() => ({ items: [] as unknown[], status: 'loading' }));
vi.mock('@/features/compendium/useCategoryItems', () => ({
  useCategoryItems: () => ({ items: loaded.items, status: loaded.status }),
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
  loaded.status = 'loading';
});

describe('character labels', () => {
  it('shows no raw ids while the compendium loads', () => {
    expect(labels()).toMatchObject({
      className: '',
      species: '',
      background: 'My Own Past',
    });
  });

  it('hides raw ids while only the own content is there', () => {
    loaded.items = [{ id: 'hb-own', name: 'Own class' }];
    expect(labels()).toMatchObject({ className: '', species: '' });
    const { result } = renderHook(() => useCharacterLabels());
    expect(
      result.current({
        ...character,
        multiclass: [{ className: 'cleric', subclass: '', level: 2 }],
      } as never).className,
    ).toBe('');
  });

  it('shows translated names once loaded and keeps unknown text', () => {
    loaded.items = [{ id: 'wizard', name: 'Czarodziej', englishName: 'Wizard' }];
    loaded.status = 'ready';
    expect(labels()).toMatchObject({
      className: 'Czarodziej',
      englishClass: 'Wizard',
      species: 'wood-elf',
      background: 'My Own Past',
    });
  });

  it('shows the remembered name of an entry that is gone', () => {
    const { result } = renderHook(() => useCharacterLabels());
    expect(
      result.current({
        ...character,
        className: 'hb-rune-1',
        species: 'hb-owl-folk-2',
        ownNames: { 'hb-rune-1': 'Rune Smith' },
      }),
    ).toMatchObject({
      className: 'Rune Smith',
      englishClass: 'Rune Smith',
      species: 'Owl folk 2',
    });
  });
});
