import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCampaignStore } from '@/features/campaign/store';
import {
  setExtras,
  TEST_PROFILE_ID,
  testProfile,
} from '@/features/campaign/testCampaign';
import { useRollStore } from '@/features/dice/rollStore';
import { useSessionStore } from '@/features/session-log/store';
import { defaultStatgen } from '@/features/statgen/model';
import { useStatgenStore } from '@/features/statgen/store';
import { useLightbox } from '@/features/ui/lightboxStore';
import { createCharacter, setSpellSlot, type Character } from './model';
import {
  AbilityScoresPanel,
  CombatPanel,
  IdentityHeader,
  PassivesPanel,
  ProficienciesPanel,
  SavingThrowsPanel,
  SessionLogQuickPanel,
  SkillsPanel,
  SpellcastingPanel,
  type SectionProps,
} from './sections';
import { TrackingPanel } from './TrackingPanel';
import { useSheetRollMode } from './rolls';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';

vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({ id }),
}));

vi.mock('@/features/compendium/useCategoryItems', () => ({
  useCategoryItems: () => ({
    items: [
      { id: 'wizard', name: 'Wizard', hidden: false },
      { id: 'barbarian', name: 'Barbarian', hidden: false },
      { id: 'hidden', name: 'Hidden', hidden: true },
    ],
  }),
}));

vi.mock('./compendiumSync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./compendiumSync')>();
  const cls = {
    id: 'wizard',
    name: 'Wizard',
    source: 'XPHB',
    srd: false,
    subclassTitle: 'Tradition',
    subclasses: [
      { name: 'Evoker', source: 'PHB', features: [] },
      { name: 'Evoker', source: 'XPHB', features: [] },
      { name: 'Evoker', source: 'PHB', features: [] },
      { name: 'Illusionist', source: 'XPHB', features: [] },
      { id: 'warlock-great-serpent', name: 'Serpent', source: 'Fumble', features: [] },
    ],
  };
  const english: Record<string, { name: string; primaryAbility: string }> = {
    wizard: { name: 'Wizard', primaryAbility: 'Intelligence' },
    barbarian: { name: 'Barbarian', primaryAbility: 'Strength or Constitution' },
  };
  const entries = [
    { ...cls, hitDie: 'd6' },
    { id: 'barbarian', name: 'Barbarian', hitDie: 'd12' },
  ];
  const classLists = { localized: entries, english: entries, ready: true };
  return {
    ...actual,
    useClassLists: () => classLists,
    useClassEntry: (id: string) => (id === 'wizard' ? cls : undefined),
    useClassEntryPair: (id: string) => ({
      localized: id === 'wizard' ? { ...cls, ...english[id] } : english[id],
      english: id === 'wizard' ? { ...cls, ...english[id] } : english[id],
      ready: true,
    }),
  };
});

const onAddClass = vi.fn();
const Identity = (props: SectionProps) => (
  <IdentityHeader {...props} onAddClass={onAddClass} />
);

vi.mock('./CompendiumPicker', () => ({
  CompendiumSelectField: ({
    label,
    onChange,
  }: {
    label: string;
    onChange: (value: string) => void;
  }) => (
    <button type="button" onClick={() => onChange(`picked-${label}`)}>
      {label}
    </button>
  ),
}));

vi.mock('@/features/ui/ImageCropperModal', () => ({
  ImageCropperModal: ({
    onSave,
    onCancel,
  }: {
    onSave: (value: string) => void;
    onCancel: () => void;
  }) => (
    <div>
      <button type="button" onClick={() => onSave('data:image/jpeg;base64,x')}>
        save crop
      </button>
      <button type="button" onClick={onCancel}>
        cancel crop
      </button>
    </div>
  ),
}));

function mount(
  component: Parameters<typeof SheetHarness>[0]['component'],
  initial?: Character,
  computed: Partial<Character> | null = null,
) {
  return render(
    <SheetHarness
      initial={initial ?? createCharacter('Hero')}
      component={component}
      computed={computed}
    />,
  );
}

function commit(name: string, value: string) {
  const input = screen.getByRole('textbox', { name });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

function setWide(wide: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: wide,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

describe('character sheet sections', () => {
  beforeEach(() => {
    setWide(true);
    useRollStore.setState({ log: [], dockOpen: false, error: null });
    useSheetRollMode.setState({ mode: 'normal' });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps a hidden campaign subclass that the character already uses', () => {
    mount(Identity, {
      ...createCharacter('Hero'),
      className: 'wizard',
      subclass: 'warlock-great-serpent',
    });
    const subclass = screen.getByRole('combobox', { name: 'Tradition' });
    expect(within(subclass).getAllByRole('option')).toHaveLength(4);
    expect(within(subclass).getByRole('option', { name: 'Serpent' })).toHaveProperty(
      'selected',
      true,
    );
  });

  it('edits identity, class, subclass, level and portrait', () => {
    mount(Identity);
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Mira' },
    });
    const classSelect = screen.getByRole('combobox', { name: 'Class' });
    expect(within(classSelect).queryByText('Hidden')).toBeNull();
    fireEvent.change(classSelect, { target: { value: 'wizard' } });
    const subclass = screen.getByRole('combobox', { name: 'Tradition' });
    expect(within(subclass).getAllByRole('option')).toHaveLength(3);
    expect(within(subclass).queryByText('Serpent')).toBeNull();
    fireEvent.change(subclass, { target: { value: 'Evoker|XPHB' } });
    commit('Level', '5');
    fireEvent.click(screen.getByRole('button', { name: 'Species' }));
    fireEvent.click(screen.getByRole('button', { name: 'Background' }));
    expect(currentCharacter()).toMatchObject({
      name: 'Mira',
      className: 'wizard',
      subclass: 'Evoker|XPHB',
      level: 5,
      species: 'picked-Species',
      background: 'picked-Background',
    });

    const file = new File(['x'], 'portrait.png', { type: 'image/png' });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'Add portrait' }));
    fireEvent.change(input, { target: { files: [] } });
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(screen.getByText('cancel crop'));
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(screen.getByText('save crop'));
    expect(currentCharacter().portrait).toBe('data:image/jpeg;base64,x');
    fireEvent.click(screen.getByRole('button', { name: 'View portrait' }));
    expect(useLightbox.getState()).toMatchObject({
      src: 'data:image/jpeg;base64,x',
      caption: 'Mira',
    });
    act(() => useLightbox.getState().close());
    const pick = vi.spyOn(input, 'click');
    fireEvent.click(screen.getByRole('button', { name: 'Change portrait' }));
    expect(pick).toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: ' ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'View portrait' }));
    expect(useLightbox.getState().caption).toBe('Unnamed');
    act(() => useLightbox.getState().close());
    fireEvent.click(screen.getByRole('button', { name: 'Remove portrait' }));
    expect(currentCharacter().portrait).toBe('');
  });

  it('shows the header background behind the identity fields', () => {
    mount(Identity, {
      ...createCharacter('Hero'),
      className: 'wizard',
      backdrop: 'data:image/jpeg;base64,b',
    });
    const section = screen.getByRole('region', { name: 'Character identity' });
    expect(section).toHaveClass('sheet-backdrop');
    expect(section.style.getPropertyValue('--backdrop')).toBe(
      'url("data:image/jpeg;base64,b")',
    );
  });

  it('names an own class and subclass that are not on this device', () => {
    mount(Identity, {
      ...createCharacter('Hero'),
      className: 'hb-rune-singer',
      subclass: 'hb-choir',
      ownNames: { 'hb-choir': 'The Choir' },
    });
    expect(screen.getByLabelText('Class')).toHaveDisplayValue('Rune singer');
    expect(screen.getByLabelText('Subclass')).toHaveDisplayValue('The Choir');
    expect(screen.getByLabelText('Subclass')).toBeEnabled();
  });

  it('adds, edits and removes extra classes for multiclassing', () => {
    const hero: Character = {
      ...createCharacter('Hero'),
      className: 'wizard',
      level: 3,
      abilities: { str: 8, dex: 10, con: 8, int: 10, wis: 10, cha: 10 },
    };
    const first = mount(Identity, hero);
    expect(screen.getByText(/Add another class to take levels in it/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Add a class' }));
    expect(onAddClass).toHaveBeenCalledOnce();
    first.unmount();
    mount(Identity, {
      ...hero,
      level: 4,
      multiclass: [{ id: 'second', className: '', subclass: '', level: 1 }],
    });
    expect(screen.getByText('Character level: 4')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Class level' })).toHaveValue('3');
    expect(
      screen.getByText('Wizard needs Intelligence of 13 or higher for multiclassing.'),
    ).toBeVisible();

    const extra = screen.getByRole('combobox', { name: 'Class 2' });
    fireEvent.change(extra, { target: { value: 'wizard' } });
    fireEvent.change(screen.getAllByRole('combobox', { name: 'Tradition' })[1]!, {
      target: { value: 'Illusionist|XPHB' },
    });
    expect(currentCharacter().multiclass[0]).toMatchObject({
      className: 'wizard',
      subclass: 'Illusionist|XPHB',
    });
    fireEvent.change(extra, { target: { value: 'barbarian' } });
    expect(currentCharacter().multiclass[0]).toMatchObject({
      className: 'barbarian',
      subclass: '',
    });
    expect(
      screen.getByText(
        'Wizard needs Intelligence of 13 or higher for multiclassing. Barbarian needs Strength or Constitution of 13 or higher for multiclassing.',
      ),
    ).toBeVisible();
    commit('Level', '3');
    expect(currentCharacter().level).toBe(6);
    commit('Class level', '5');
    expect(currentCharacter()).toMatchObject({ level: 8, multiclass: [{ level: 3 }] });
    fireEvent.click(screen.getByRole('button', { name: 'Remove class 2' }));
    expect(currentCharacter()).toMatchObject({ level: 5, multiclass: [] });
    expect(screen.getByRole('textbox', { name: 'Level' })).toHaveValue('5');
  });

  it('does not add a class when the campaign has no multiclassing', () => {
    useCampaignStore.setState({
      profiles: [testProfile({ name: 'Strahd', multiclass: false })],
      activeId: TEST_PROFILE_ID,
    });
    mount(Identity, { ...createCharacter('Hero'), className: 'wizard', level: 3 });
    expect(screen.getByRole('button', { name: 'Add a class' })).toBeDisabled();
    expect(screen.getByText('Multiclassing is off in Strahd.')).toBeVisible();
    setExtras(false);
  });

  it('recalculates hit points after class and level changes', () => {
    const hero = createCharacter('Hero');
    hero.abilities.con = 14;
    mount(Identity, hero);
    const pick = (value: string) =>
      fireEvent.change(screen.getByRole('combobox', { name: 'Class' }), {
        target: { value },
      });
    pick('barbarian');
    expect(currentCharacter().hp).toEqual({ current: 14, max: 14, temp: 0 });
    commit('Level', '12');
    expect(currentCharacter().hp).toEqual({ current: 113, max: 113, temp: 0 });
    pick('wizard');
    expect(currentCharacter().hp).toEqual({ current: 74, max: 74, temp: 0 });
    commit('Level', '1');
    expect(currentCharacter().hp).toEqual({ current: 8, max: 8, temp: 0 });
  });

  it('uses the hit die of each class for multiclass hit points', () => {
    mount(Identity, {
      ...createCharacter('Hero'),
      className: 'barbarian',
      level: 3,
      multiclass: [{ id: 'second', className: 'wizard', subclass: '', level: 1 }],
      hp: { current: 20, max: 25, temp: 0 },
    });
    commit('Level', '3');
    expect(currentCharacter().hp).toMatchObject({ current: 28, max: 33 });
    commit('Class level', '3');
    expect(currentCharacter().hp).toMatchObject({ current: 35, max: 40 });
    fireEvent.click(screen.getByRole('button', { name: 'Remove class 2' }));
    expect(currentCharacter().hp).toMatchObject({ current: 28, max: 28 });
  });

  it('keeps multiclassing closed without a class or at level 20', () => {
    const { unmount } = mount(Identity);
    expect(screen.getByRole('button', { name: 'Add a class' })).toBeDisabled();
    unmount();
    mount(Identity, {
      ...createCharacter('Hero'),
      className: 'wizard',
      level: 20,
      abilities: { str: 13, dex: 10, con: 10, int: 13, wis: 10, cha: 10 },
      multiclass: [
        { id: 'b', className: 'barbarian', subclass: '', level: 2 },
        { id: 'w', className: '', subclass: '', level: 1 },
      ],
    });
    expect(screen.getByRole('button', { name: 'Add a class' })).toBeDisabled();
    expect(screen.queryByText(/needs/)).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Class 3' }), {
      target: { value: 'wizard' },
    });
    expect(currentCharacter().multiclass).toEqual([
      { id: 'b', className: 'barbarian', subclass: '', level: 2 },
      { id: 'w', className: 'wizard', subclass: '', level: 1 },
    ]);
  });

  it('collapses identity details on narrow screens once a class is set', () => {
    setWide(false);
    const character = { ...createCharacter('Hero'), className: 'wizard' };
    mount(Identity, character);
    const open = screen.getByRole('button', {
      name: 'Name, class, species, and background',
    });
    expect(open).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(open);
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Name, class, species, and background' }),
    );
    expect(screen.queryByRole('textbox', { name: 'Name' })).toBeNull();
  });

  it('takes ability scores from the generator', () => {
    useStatgenStore.setState({
      ...defaultStatgen(),
      method: 'manual',
      manual: { str: 16, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    });
    mount((props) => <AbilityScoresPanel {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'From the generator' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replace scores' }));
    expect(currentCharacter().abilities).toEqual({
      str: 16,
      dex: 14,
      con: 13,
      int: 12,
      wis: 10,
      cha: 8,
    });
    useStatgenStore.setState(defaultStatgen());
  });

  it('changes hit points with the Constitution score', () => {
    mount(AbilityScoresPanel, {
      ...createCharacter('Hero'),
      level: 7,
      hitDice: '7d10',
      hp: { current: 30, max: 50, temp: 0 },
    });
    commit('Constitution score', '14');
    expect(currentCharacter()).toMatchObject({
      abilities: { con: 14 },
      hp: { current: 44, max: 64 },
    });
    commit('Strength score', '18');
    expect(currentCharacter().hp).toMatchObject({ current: 44, max: 64 });
  });

  it('edits ability scores and rolls checks and saves through the shared dock', () => {
    mount((props) => (
      <>
        <AbilityScoresPanel {...props} />
        <SavingThrowsPanel {...props} />
      </>
    ));
    fireEvent.change(screen.getByRole('textbox', { name: 'Strength score' }), {
      target: { value: '16' },
    });
    expect(currentCharacter().abilities.str).toBe(16);
    act(() => useSheetRollMode.setState({ mode: 'advantage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll Strength check +3' }));
    const entry = useRollStore.getState().log[0]!;
    expect(entry.label).toBe('Hero: Strength check');
    expect(entry.outcome.mode).toBe('advantage');
    expect(entry.outcome.expression).toBe('1d20 + 3');

    fireEvent.click(screen.getByRole('checkbox', { name: /Dexterity/ }));
    expect(currentCharacter().savingThrowProficiencies).toEqual(['dex']);
    fireEvent.click(screen.getByRole('button', { name: 'Roll Dexterity save +2' }));
    expect(useRollStore.getState().log[0]!.label).toBe('Hero: Dexterity save');
    fireEvent.click(screen.getByRole('checkbox', { name: /Dexterity/ }));
    expect(currentCharacter().savingThrowProficiencies).toEqual([]);
  });

  it('marks synchronized saving throws as manual and restores them', () => {
    const computed = { savingThrowProficiencies: ['str', 'con'] } as Partial<Character>;
    mount(SavingThrowsPanel, createCharacter('Hero'), computed);
    fireEvent.click(screen.getByRole('checkbox', { name: /Wisdom/ }));
    expect(currentCharacter().manualFields).toEqual(['savingThrows']);
    fireEvent.click(
      screen.getByRole('button', { name: 'Restore saving throws from class' }),
    );
    expect(currentCharacter()).toMatchObject({
      manualFields: [],
      savingThrowProficiencies: ['str', 'con'],
    });
  });

  it('cycles skill proficiency and rolls skills', () => {
    const character = createCharacter('');
    mount(SkillsPanel, character);
    const button = screen.getByRole('button', {
      name: 'Arcana proficiency: Not proficient',
    });
    fireEvent.click(button);
    expect(currentCharacter().skillProficiencies).toEqual(['arcana']);
    fireEvent.click(
      screen.getByRole('button', { name: 'Arcana proficiency: Proficient' }),
    );
    expect(currentCharacter().skillExpertise).toEqual(['arcana']);
    expect(
      screen.getByRole('button', { name: 'Arcana proficiency: Expertise' }),
    ).toHaveTextContent('E');
    fireEvent.click(
      screen.getByRole('button', { name: 'Arcana proficiency: Expertise' }),
    );
    expect(currentCharacter()).toMatchObject({
      skillProficiencies: [],
      skillExpertise: [],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Roll Stealth +0' }));
    expect(useRollStore.getState().log[0]!.label).toBe('Unnamed: Stealth');
    expect(useRollStore.getState().log[0]!.outcome.expression).toBe('1d20');
  });

  it('groups skills under their abilities in sheet order', () => {
    mount(SkillsPanel, createCharacter(''));
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Strength', 'Dexterity', 'Intelligence', 'Wisdom', 'Charisma']);
    const dexterity = screen.getByRole('heading', { name: 'Dexterity' }).parentElement!;
    expect(
      within(dexterity)
        .getAllByRole('listitem')
        .map((item) => item.lastElementChild!.textContent),
    ).toEqual(['Acrobatics', 'Sleight of Hand', 'Stealth']);
  });

  it('edits combat values, speeds and armor class overrides', () => {
    const computed = {
      speed: { walk: 25, swim: 0, climb: 0, fly: 0 },
    } as Partial<Character>;
    const fighter = createCharacter('Hero');
    fighter.abilities.dex = 14;
    mount(CombatPanel, fighter, computed);
    fireEvent.change(screen.getByRole('textbox', { name: 'Walk' }), {
      target: { value: '35' },
    });
    expect(currentCharacter()).toMatchObject({
      speed: { walk: 35 },
      manualFields: ['speed'],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Restore speed from species' }));
    expect(currentCharacter().speed.walk).toBe(25);
    fireEvent.change(screen.getByRole('textbox', { name: 'Swim' }), {
      target: { value: '10' },
    });
    expect(currentCharacter().speed.swim).toBe(10);

    const ac = screen.getByRole('textbox', { name: 'Armor Class' });
    expect(ac).toHaveAccessibleDescription('Base: 10, DEX: +2');
    fireEvent.change(ac, { target: { value: '17' } });
    expect(currentCharacter().acOverride).toBe(17);
    expect(ac).toHaveAccessibleDescription('Set manually');
    fireEvent.click(screen.getByRole('button', { name: 'Use calculated value' }));
    expect(currentCharacter().acOverride).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Roll Initiative +2' }));
    expect(useRollStore.getState().log[0]!.label).toBe('Hero: Initiative');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Heroic Inspiration' }));
    expect(currentCharacter().inspiration).toBe(true);
  });

  it('shows passives, proficiencies, tracking and spellcasting summaries', () => {
    const character = createCharacter('Hero');
    character.spellcastingAbility = 'int';
    character.abilities.int = 16;
    character.spellSlots = setSpellSlot([], 1, { longRestMax: 2, usedLongRest: 1 });
    const computed = { toolProficiencies: 'Smith' } as Partial<Character>;
    mount(
      (props) => (
        <>
          <PassivesPanel character={props.character} />
          <ProficienciesPanel {...props} />
          <TrackingPanel {...props} />
          <SpellcastingPanel character={props.character} />
        </>
      ),
      character,
      computed,
    );
    expect(screen.getByText('Investigation').nextSibling).toHaveTextContent('13');
    expect(screen.getByText('Save DC').nextSibling).toHaveTextContent('13');
    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Tools' }), {
      target: { value: 'Thieves tools' },
    });
    expect(currentCharacter().manualFields).toEqual(['toolProficiencies']);
    fireEvent.click(
      screen.getByRole('button', { name: 'Restore tools from class and background' }),
    );
    expect(currentCharacter().toolProficiencies).toBe('Smith');
    for (const [name, value] of [
      ['Armor', 'Light'],
      ['Weapons', 'Simple'],
      ['Languages', 'Common'],
      ['Other conditions and effects', 'Poisoned'],
      ['Resistances / Immunities', 'Fire'],
    ]) {
      fireEvent.change(screen.getByRole('textbox', { name: name! }), {
        target: { value },
      });
    }
    expect(currentCharacter()).toMatchObject({
      armorProficiencies: 'Light',
      weaponProficiencies: 'Simple',
      languages: 'Common',
      conditions: 'Poisoned',
      defenses: 'Fire',
    });
  });

  it('explains missing spellcasting and empty slots', () => {
    const { rerender } = render(
      <MemoryRouter>
        <SpellcastingPanel character={createCharacter('Hero')} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Not a spellcaster/)).toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <SpellcastingPanel
          character={{ ...createCharacter('Hero'), spellcastingAbility: 'wis' }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('No spell slots configured.')).toBeInTheDocument();
  });

  it('adds quick notes to the selected session or a new one', () => {
    useSessionStore.setState({ sessions: [], selectedSessionId: null });
    mount(() => <SessionLogQuickPanel />);
    const input = screen.getByRole('textbox', { name: 'Note for a new session' });
    const add = screen.getByRole('button', { name: 'Add note to session log' });
    expect(add).toBeDisabled();
    fireEvent.change(input, { target: { value: '  Found a key  ' } });
    fireEvent.click(add);
    expect(screen.getByText('Note added to a new session.')).toBeInTheDocument();
    const [session] = useSessionStore.getState().sessions;
    expect(session!.notes).toContain('Found a key');

    useSessionStore.getState().addSession('Second');
    useSessionStore.getState().selectSession(session!.id);
    fireEvent.change(screen.getByRole('textbox', { name: 'Note for Untitled session' }), {
      target: { value: 'More' },
    });
    fireEvent.submit(
      screen.getByRole('textbox', { name: 'Note for Untitled session' }).closest('form')!,
    );
    expect(screen.getByText('Note added to Untitled session.')).toBeInTheDocument();
    expect(
      useSessionStore.getState().sessions.find((s) => s.id === session!.id)!.notes,
    ).toContain('More');
    fireEvent.submit(
      screen.getByRole('textbox', { name: 'Note for Untitled session' }).closest('form')!,
    );
    expect(
      screen.getByRole('link', { name: 'Open full session log' }),
    ).toBeInTheDocument();
  });
});
