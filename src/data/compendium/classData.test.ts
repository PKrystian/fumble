import { describe, expect, it } from 'vitest';
import classes from '@/data/generated/classes.json';
import feats from '@/data/generated/feats.json';
import polishClasses from '@/data/generated/pl/classes.json';

const entry = (id: string) =>
  classes.items.find((item) => item.id === id)! as unknown as {
    table: { headers: string[]; rows: string[][] };
    proficiencies: string;
    startingEquipment?: unknown[];
    multiclassRequirement?: string;
  };

describe('generated class and feat data', () => {
  it('fills the dice columns of class tables', () => {
    const column = (id: string, header: string) => {
      const { headers, rows } = entry(id).table;
      return rows.map((row) => row[headers.indexOf(header)]);
    };
    expect(column('bard', 'Bardic Die').slice(0, 5)).toEqual([
      '1d6',
      '1d6',
      '1d6',
      '1d6',
      '1d8',
    ]);
    expect(column('rogue', 'Sneak Attack')[2]).toBe('2d6');
    expect(column('monk', 'Martial Arts')[0]).toBe('1d6');
  });

  it('describes starting equipment, multiclassing, and free skill choices', () => {
    for (const id of ['bard', 'fighter', 'wizard']) {
      expect(entry(id).startingEquipment, id).toBeDefined();
      expect(entry(id).multiclassRequirement, id).toMatch(/13/);
    }
    expect(entry('bard').proficiencies).toMatch(/any 3/);
    const polish = polishClasses as Record<string, { multiclassRequirement?: string }>;
    expect(polish.bard!.multiclassRequirement).toBe('Charyzma 13');
  });

  it('keeps every feat prerequisite', () => {
    const feat = (id: string) =>
      (feats.items as Array<{ id: string; prerequisite?: string }>).find(
        (item) => item.id === id,
      )!;
    expect(feat('heavily-armored').prerequisite).toMatch(/Medium Armor training/);
    expect(
      feats.items.every((item) => !/undefined|\[object/.test(JSON.stringify(item))),
    ).toBe(true);
  });
});
