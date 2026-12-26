import { describe, expect, it } from 'vitest';
import bestiaryData from '@/data/generated/bestiary.json';
import builderData from '@/data/generated/builder.json';
import itemsData from '@/data/generated/items.json';
import bestiaryPolish from '@/data/generated/pl/bestiary.json';
import speciesPolish from '@/data/generated/pl/species.json';
import speciesData from '@/data/generated/species.json';
import type { MonsterEntry } from './types';

interface Versioned {
  id: string;
  source: string;
  hidden?: boolean;
  otherVersions?: Array<{ id: string; source: string }>;
}

const CORE = new Set(['XPHB', 'XDMG', 'XMM']);
const list = (data: unknown) => (data as { items: Versioned[] }).items;

describe('entries printed in several books', () => {
  it('shows the version from the 2024 core books first', () => {
    const wrong = [bestiaryData, itemsData, speciesData]
      .flatMap(list)
      .filter(
        (entry) =>
          !entry.hidden &&
          !CORE.has(entry.source) &&
          entry.otherVersions?.some((version) => CORE.has(version.source)),
      );
    expect(wrong.map((entry) => entry.id)).toEqual([]);
  });

  it('keeps each elf with its own text and skill choice', () => {
    const table = (id: 'elf' | 'elf-xphb') => JSON.stringify(speciesPolish[id].entries);
    expect(speciesPolish['elf-xphb'].name).toBe('Elf');
    expect(table('elf-xphb')).toContain('Leśny Elf');
    expect(table('elf-xphb')).not.toContain('Shadowmoor');
    expect(table('elf')).toContain('Shadowmoor');
    expect(table('elf')).not.toContain('Wysoki Elf');
    expect(builderData.species.elf.skills).toEqual({
      count: 1,
      from: ['insight', 'perception', 'survival'],
    });
  });

  it('repeats the average damage of every monster attack in Polish', () => {
    const monsters = (bestiaryData as unknown as { items: MonsterEntry[] }).items;
    const polish = bestiaryPolish as unknown as Record<string, Partial<MonsterEntry>>;
    const averages = (value: unknown) =>
      [
        ...JSON.stringify(value ?? []).matchAll(
          /(\d+) \((\{@(?:damage|dice) [^}]*\})\)/g,
        ),
      ].map((match) => `${match[1]} ${match[2]}`);
    const wrong = monsters.filter((monster) => {
      const original = new Set(averages(monster));
      const dice = new Set([...original].map((value) => value.replace(/^\d+ /, '')));
      return averages(polish[monster.id]).some(
        (value) => dice.has(value.replace(/^\d+ /, '')) && !original.has(value),
      );
    });
    expect(wrong.map((monster) => monster.id)).toEqual([]);
  });
});
