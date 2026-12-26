import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCreatorData } from '@/features/creator/data';
import { premadeSheet } from './premadeSheet';
import { PREMADES } from './premades';

describe('premade sheets', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', async (url: string) => ({
      ok: true,
      json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
    }));
    loadCreatorData.clear();
  });

  it('works out armor class, hit points and equipment for every premade', async () => {
    const data = await loadCreatorData('en');
    for (const item of PREMADES) {
      const sheet = premadeSheet(data, item)!;
      expect(sheet.armorClass).toBeGreaterThanOrEqual(10);
      expect(sheet.hitPoints).toBeGreaterThanOrEqual(6);
      expect(sheet.items.length).toBeGreaterThan(2);
      expect(sheet.feat?.name).toBeTruthy();
    }
    const wizard = PREMADES.find((item) => item.id === 'wizard')!;
    expect(
      premadeSheet(data, {
        ...wizard,
        draft: { ...wizard.draft, classId: 'missing' },
      }),
    ).toBeNull();
  });
});
