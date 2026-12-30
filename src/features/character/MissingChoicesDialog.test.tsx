import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { loadCreatorData } from '@/features/creator/data';
import { generatedItems } from '@/features/spellbook/testCatalog';
import type { EntryLists } from './compendiumSync';
import { FeaturesTab } from './FeaturesTab';
import { MissingChoicesDialog } from './MissingChoicesDialog';
import { choiceRows, missingSpells, missingSteps } from './missingChoices';
import {
  createCharacter,
  type Character,
  type FeatureItem,
  type KnownSpell,
} from './model';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';

const state = vi.hoisted(() => ({ fail: false }));
vi.mock('@/features/compendium/categories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/compendium/categories')>();
  const categories = new Map(
    actual.categories.map((category) => [
      category.id as string,
      {
        ...category,
        load: async () => {
          if (state.fail) throw new Error('offline');
          return generatedItems(category.id);
        },
      },
    ]),
  );
  return { ...actual, getCategory: (id: string) => categories.get(id) };
});

const english = generatedItems('classes') as ClassEntry[];
const lists: EntryLists<ClassEntry> = { localized: english, english, ready: true };
const data = await loadCreatorData('en');

const hero = (patch: Partial<Character>): Character => ({
  ...createCharacter('Vex'),
  abilities: { str: 16, dex: 12, con: 14, int: 16, wis: 10, cha: 8 },
  ...patch,
});
const option = (id: string, source = 'Battle Master'): FeatureItem => ({
  id: `f-${id}`,
  name: id,
  source,
  notes: '',
  optionalFeatureId: id,
});
const spell = (
  id: string,
  level: number,
  patch: Partial<KnownSpell> = {},
): KnownSpell => ({
  id: `s-${id}`,
  spellId: id,
  name: id,
  level,
  prepared: true,
  ...patch,
});
const master = (patch: Partial<Character> = {}) =>
  hero({
    className: 'fighter',
    subclass: 'Battle Master|XPHB',
    level: 7,
    ...patch,
  });
const stepsOf = (character: Character) =>
  missingSteps(choiceRows(character, lists)[0]!, character, data);
const optionCounts = (character: Character) =>
  stepsOf(character).flatMap((step) => (step.options ?? []).map(({ count }) => count));

beforeEach(() => {
  state.fail = false;
  loadCreatorData.clear();
});

describe('missing subclass choices', () => {
  it('lists only classes whose subclass leaves something to choose', () => {
    const keys = (patch: Partial<Character>) =>
      choiceRows(hero(patch), lists).map((row) => row.key);
    expect(
      keys({ className: 'fighter', subclass: 'Battle Master|XPHB', level: 3 }),
    ).toEqual(['primary']);
    expect(keys({ className: 'fighter', subclass: 'Champion|XPHB', level: 3 })).toEqual(
      [],
    );
    expect(keys({ className: 'fighter', subclass: '', level: 3 })).toEqual([]);
    expect(keys({ className: 'own', subclass: 'Own|HB', level: 3 })).toEqual([]);
    expect(keys({ className: 'wizard', subclass: 'Evoker|XPHB', level: 2 })).toEqual([]);
    expect(
      keys({
        className: 'fighter',
        subclass: 'Champion|XPHB',
        level: 6,
        multiclass: [
          { id: 'r', className: 'rogue', subclass: 'Arcane Trickster|XPHB', level: 3 },
        ],
      }),
    ).toEqual(['r']);
  });

  it('counts the options that are already on the sheet', () => {
    const maneuvers = ['ambush', 'bait-and-switch', 'commander-s-strike', 'parry'];
    const known = data.options.filter(({ en }) => en.featureType === 'Maneuver');
    const all = optionCounts(master());
    expect(all.reduce((sum, count) => sum + count, 0)).toBe(5);
    expect(maneuvers.length).toBeLessThanOrEqual(known.length);
    const owned = known.slice(0, 4).map(({ id }) => option(id));
    expect(optionCounts(master({ features: owned }))).toEqual([0, 1]);
  });

  it('counts trained tools and spells given by the subclass', () => {
    const tools = (features: FeatureItem[]) =>
      stepsOf(master({ features })).flatMap((step) =>
        (step.training ?? []).filter((choice) => choice.tools).map(({ count }) => count),
      );
    expect(tools([])).toEqual([1]);
    expect(
      tools([
        {
          id: 't',
          name: 'Proficiencies',
          source: 'Battle Master',
          notes: '',
          grants: { tools: ["Smith's Tools"] },
        },
      ]),
    ).toEqual([0]);
    const arcana = (spells: KnownSpell[]) =>
      stepsOf(
        hero({ className: 'cleric', subclass: 'Arcana Domain|SCAG', level: 3, spells }),
      ).flatMap((step) => (step.spellChoices ?? []).map(({ count }) => count));
    expect(arcana([])).toEqual([2]);
    expect(
      arcana([
        spell('light', 0, { extra: true, source: 'Arcana Domain' }),
        spell('guidance', 0),
      ]),
    ).toEqual([1]);
    const style = hero({
      className: 'bard',
      subclass: 'College of Swords|XGE',
      level: 3,
    });
    expect(stepsOf(style).some((step) => step.styles)).toBe(true);
    expect(
      stepsOf({
        ...style,
        features: [
          {
            id: 's',
            name: 'Dueling',
            source: 'College of Swords',
            notes: '',
            featId: 'dueling',
          },
        ],
      }).some((step) => step.styles),
    ).toBe(false);
  });

  it('counts missing spells of a third caster and of a specialist Wizard', () => {
    const missing = (patch: Partial<Character>) => {
      const character = hero(patch);
      const row = choiceRows(character, lists).at(-1)!;
      const result = missingSpells(row, character, data, 3);
      return (
        result && {
          cantrips: result.after.cantrips - result.before.cantrips,
          spells: result.after.limit - result.before.limit,
          school: result.after.schoolSpells - result.before.schoolSpells,
        }
      );
    };
    const knight = { className: 'fighter', subclass: 'Eldritch Knight|XPHB', level: 3 };
    expect(missing(knight)).toEqual({ cantrips: 2, spells: 3, school: 0 });
    const own = [
      spell('light', 0),
      spell('shield', 1),
      spell('own', 1, { spellId: 'x' }),
    ];
    expect(missing({ ...knight, spells: own })).toEqual({
      cantrips: 1,
      spells: 2,
      school: 0,
    });
    expect(missing({ ...knight, spellbookId: 'book' })).toBeNull();
    expect(missing(master())).toBeNull();
    expect(
      missing({
        className: 'wizard',
        subclass: '',
        level: 6,
        spells: own,
        multiclass: [{ ...knight, id: 'f' }],
      }),
    ).toEqual({ cantrips: 2, spells: 3, school: 0 });
    const evoker = { className: 'wizard', subclass: 'Evoker|XPHB', level: 3 };
    expect(missing(evoker)).toEqual({ cantrips: 0, spells: 0, school: 2 });
    const wizardSpells = (
      generatedItems('spells') as {
        id: string;
        level: number;
        classes?: string[];
        hidden?: boolean;
      }[]
    )
      .filter(
        (entry) =>
          !entry.hidden && entry.level === 1 && entry.classes?.includes('Wizard'),
      )
      .slice(0, 11)
      .map((entry) => spell(entry.id, 1));
    expect(missing({ ...evoker, spells: wizardSpells })).toEqual({
      cantrips: 0,
      spells: 0,
      school: 1,
    });
  });

  it('adds what is missing from the features tab', async () => {
    render(
      <SheetHarness
        component={FeaturesTab}
        initial={hero({
          className: 'fighter',
          subclass: 'Eldritch Knight|XPHB',
          level: 3,
        })}
      />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add missing subclass choices' }),
    );
    const cantrips = await screen.findByRole(
      'group',
      { name: /cantrips/i },
      { timeout: 8000 },
    );
    const add = screen.getByRole('button', { name: 'Add to the sheet' });
    expect(add).toBeDisabled();
    fireEvent.click(within(cantrips).getByRole('checkbox', { name: /^Light/ }));
    fireEvent.click(add);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      screen.getByText('Added the subclass choices to the sheet.'),
    ).toBeInTheDocument();
    expect(currentCharacter()).toMatchObject({
      spellcastingAbility: 'int',
      spells: [{ spellId: 'light', source: 'Fighter' }],
    });
  });

  it('adds options and says when nothing is missing', async () => {
    const character = master({ level: 3 });
    const onDone = vi.fn();
    const mount = (value: Character) =>
      render(
        <MemoryRouter>
          <MissingChoicesDialog
            character={value}
            rows={choiceRows(value, lists)}
            onDone={onDone}
            onClose={vi.fn()}
          />
        </MemoryRouter>,
      );
    const view = mount(character);
    const maneuvers = await screen.findByRole(
      'group',
      { name: /maneuvers/ },
      { timeout: 8000 },
    );
    fireEvent.click(within(maneuvers).getAllByRole('checkbox')[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Add to the sheet' }));
    expect(onDone.mock.calls[0]![0].features).toMatchObject([
      { source: 'Battle Master', optionalFeatureId: expect.any(String) },
    ]);
    view.unmount();

    mount(
      hero({
        className: 'cleric',
        subclass: 'Arcana Domain|SCAG',
        level: 3,
        skillProficiencies: ['arcana'],
        spells: [
          spell('light', 0, { extra: true, source: 'Arcana Domain' }),
          spell('mending', 0, { extra: true, source: 'Arcana Domain' }),
        ],
      }),
    );
    expect(
      await screen.findByText('This sheet already has everything your subclass gives.'),
    ).toBeInTheDocument();
  });

  it('reports a failed load', async () => {
    state.fail = true;
    const character = master();
    render(
      <MemoryRouter>
        <MissingChoicesDialog
          character={character}
          rows={choiceRows(character, lists)}
          onDone={vi.fn()}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
