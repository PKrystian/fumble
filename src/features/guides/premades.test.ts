import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCreatorData } from '@/features/creator/data';
import { resolve } from '@/features/creator/resolve';
import { clearSpellbookCatalog } from '@/features/spellbook/catalog';
import { generatedItems } from '@/features/spellbook/testCatalog';
import {
  PREMADES,
  findPremade,
  premadeDraft,
  premadeScores,
  premadeSkills,
  recommend,
} from './premades';

vi.mock('@/features/compendium/categories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/compendium/categories')>();
  return {
    ...actual,
    getCategory: (id: string) => {
      const category = actual.getCategory(id);
      return category && { ...category, load: () => Promise.resolve(generatedItems(id)) };
    },
  };
});

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
  loadCreatorData.clear();
  clearSpellbookCatalog();
});
afterEach(() => vi.unstubAllGlobals());

describe('premade characters', () => {
  it('builds every premade without open choices', async () => {
    const data = await loadCreatorData('en');
    const problems = Object.fromEntries(
      PREMADES.map((item) => [
        item.id,
        resolve(data, premadeDraft(item, item.name)).issues,
      ]),
    );
    expect(problems).toEqual(Object.fromEntries(PREMADES.map((item) => [item.id, []])));
    for (const item of PREMADES) {
      const skills = data.builder.backgrounds[item.draft.backgroundId!]!.skills;
      expect(premadeSkills(item)).toEqual(expect.arrayContaining(skills as string[]));
    }
  });

  it('finds premades and adds background bonuses', () => {
    expect(findPremade('wizard')?.name).toBe('Elara');
    expect(findPremade('nope')).toBeNull();
    expect(findPremade(undefined)).toBeNull();
    expect(premadeScores(findPremade('wizard')!)).toMatchObject({ int: 17, con: 14 });
    expect(premadeScores({ ...findPremade('fighter')!, draft: {} })).toMatchObject({
      str: 15,
    });
  });

  it('recommends characters from the answers', () => {
    const ids = (answers: Parameters<typeof recommend>[0]) =>
      recommend(answers).map((item) => item.id);
    expect(ids({ style: 'magic', scene: 'talk', complexity: null })).toEqual([
      'sorcerer',
      'warlock',
      'druid',
    ]);
    expect(ids({ style: 'melee', scene: null, complexity: 'simple' })).toEqual([
      'barbarian',
      'fighter',
      'monk',
    ]);
    expect(ids({ style: null, scene: null, complexity: null })).toHaveLength(3);
  });
});
