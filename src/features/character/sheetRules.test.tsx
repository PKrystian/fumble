import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { useRollStore } from '@/features/dice/rollStore';
import { AttacksSection } from './AttacksSection';
import { ItemDetails } from './ItemDetails';
import { AbilityScoresPanel, CombatPanel, SpellcastingPanel } from './sections';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';
import { SpellsTab } from './SpellsTab';
import { TrackingPanel } from './TrackingPanel';
import {
  applyItemPatch,
  createCharacter,
  type Character,
  type InventoryItem,
  type ItemPatch,
} from './model';

vi.mock('./CompendiumPicker', () => ({ CompendiumPicker: () => null }));

const item = (id: string, changes: Partial<InventoryItem> = {}): InventoryItem => ({
  id,
  name: id,
  quantity: 1,
  notes: '',
  ...changes,
});
const hero = (changes: Partial<Character> = {}): Character => ({
  ...createCharacter('Mira'),
  ...changes,
});

function mountItem(start: InventoryItem) {
  let current = start;
  const view = render(<div />);
  const show = () =>
    view.rerender(
      <MemoryRouter>
        <ItemDetails
          item={current}
          containers={[]}
          onPatch={(patch: ItemPatch) => {
            current = applyItemPatch(current, patch);
            show();
          }}
        />
      </MemoryRouter>,
    );
  show();
  return () => current;
}

const pick = (name: string, value: string) =>
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });

describe('item rules in the editor', () => {
  it('edits ability score changes', () => {
    const get = mountItem(item('belt'));
    pick('Changed ability', 'str');
    expect(get()).toMatchObject({
      equipped: true,
      abilityBonuses: [{ ability: 'str', value: 2 }],
    });
    pick('How it changes', 'set');
    expect(get().abilityBonuses).toEqual([{ ability: 'str', value: 19, set: true }]);
    type('Value', '21');
    expect(get().abilityBonuses).toEqual([{ ability: 'str', value: 21, set: true }]);
    pick('How it changes', 'add');
    expect(get().abilityBonuses).toEqual([{ ability: 'str', value: 2 }]);
    pick('Changed ability', '');
    expect(get()).not.toHaveProperty('abilityBonuses');
  });

  it('edits armor limits and when an Armor Class bonus works', () => {
    const get = mountItem(
      item('mail', { armorType: 'heavy', bonuses: { ac: 1 }, equipped: true }),
    );
    type('Required Strength', '13');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Disadvantage on Stealth' }));
    pick('Armor Class bonus works', 'noShield');
    expect(get()).toMatchObject({ strength: 13, stealth: true, bonusWhen: 'noShield' });
    type('Required Strength', '0');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Disadvantage on Stealth' }));
    pick('Armor Class bonus works', '');
    expect(get()).toEqual(
      item('mail', { armorType: 'heavy', bonuses: { ac: 1 }, equipped: true }),
    );
  });

  it('edits two-handed damage and any attack ability', () => {
    const get = mountItem(
      item('blade', {
        weapon: {
          damage: '1d8',
          damageType: 'slashing',
          ability: 'auto',
          ranged: false,
          finesse: false,
          proficient: true,
          range: '',
          properties: '',
          mastery: '',
        },
      }),
    );
    type('Damage dice with two hands', '1d10');
    pick('Attack ability', 'cha');
    expect(get().weapon).toMatchObject({ versatile: '1d10', ability: 'cha' });
    type('Damage dice with two hands', ' ');
    expect(get().weapon).not.toHaveProperty('versatile');
  });
});

describe('sheet rules', () => {
  it('rolls two-handed damage', () => {
    const roll = vi.spyOn(useRollStore.getState(), 'roll');
    const character = hero({
      inventory: [
        item('Longsword', {
          equipped: true,
          weapon: {
            damage: '1d8',
            damageType: 'slashing',
            ability: 'auto',
            ranged: false,
            finesse: false,
            proficient: true,
            range: '',
            properties: '',
            mastery: '',
            versatile: '1d10',
          },
        }),
      ],
    });
    render(
      <MemoryRouter>
        <AttacksSection character={character} />
      </MemoryRouter>,
    );
    const button = screen.getByRole('button', {
      name: 'Longsword, two hands: 1d10',
    });
    expect(button).toHaveTextContent('Two hands: 1d10');
    fireEvent.click(button);
    expect(roll).toHaveBeenCalledWith(
      '1d10',
      'normal',
      'Mira: Longsword, two hands: 1d10',
    );
    roll.mockRestore();
  });

  it('shows raised scores next to the base value', () => {
    render(
      <SheetHarness
        initial={hero({
          inventory: [
            item('Belt', {
              equipped: true,
              abilityBonuses: [{ ability: 'str', value: 21, set: true }],
            }),
          ],
        })}
        component={AbilityScoresPanel}
      />,
    );
    expect(screen.getByText('21 with Belt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Strength.*\+5/ })).toBeInTheDocument();
    expect(currentCharacter().abilities.str).toBe(10);
  });

  it('explains what slows or hinders the character', () => {
    render(
      <SheetHarness
        initial={hero({ exhaustion: 1, conditionIds: ['poisoned'] })}
        component={CombatPanel}
      />,
    );
    expect(screen.getByText('Current speed: 25 ft')).toBeInTheDocument();
    expect(screen.getByText('Exhaustion: -2 on every d20 roll.')).toBeInTheDocument();
    expect(screen.getByText('Disadvantage on attack rolls.')).toBeInTheDocument();
    expect(screen.getByText('Disadvantage on ability checks.')).toBeInTheDocument();
  });

  it('lists a save DC and attack for every spellcasting class', () => {
    const character = hero({
      level: 6,
      spellcastingAbility: 'wis',
      abilities: { ...createCharacter().abilities, wis: 20, int: 14 },
      casting: [
        { name: 'Cleric', ability: 'wis', classId: 'cleric' },
        { name: 'Wizard', ability: 'int', classId: 'wizard' },
      ],
    });
    const view = render(
      <SheetHarness initial={character} component={SpellcastingPanel} />,
    );
    const row = (label: string) => screen.getByText(label).closest('div')!;
    expect(within(row('Save DC (Cleric)')).getByText('16')).toBeInTheDocument();
    expect(within(row('Save DC (Wizard)')).getByText('13')).toBeInTheDocument();
    view.unmount();
    render(<SheetHarness initial={character} component={SpellsTab} />);
    const values = screen
      .getAllByRole('listitem')
      .map((entry) => entry.textContent)
      .slice(0, 4);
    expect(values).toEqual(['Cleric 16', 'Wizard 13', 'Cleric +8', 'Wizard +5']);
  });

  it('shows resistances from the species and 2014 exhaustion effects', () => {
    render(
      <SheetHarness
        initial={hero({
          edition: '2014',
          exhaustion: 2,
          features: [
            {
              id: 'dwarf',
              name: 'Dwarf',
              source: 'Species',
              notes: '',
              grants: { resist: ['poison'] },
            },
          ],
        })}
        component={TrackingPanel}
      />,
    );
    expect(
      screen.getByText('Resistances from your species: poison (Dwarf)'),
    ).toBeInTheDocument();
    expect(screen.getByText(/speed halved \(2014 rules\)/)).toBeInTheDocument();
  });
});
