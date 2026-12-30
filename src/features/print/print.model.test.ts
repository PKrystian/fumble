import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MonsterEntry, SpellEntry } from '@/data/compendium/types';
import { monsterBlocks, sortMonsters } from './monsterCards';
import {
  defaultPaper,
  documentPageCss,
  paperStyle,
  prepareDocument,
  printMode,
  printWhenReady,
} from './printLayout';
import {
  activePart,
  CARD_LIMIT,
  cardGridCss,
  FONT_MAX,
  FONT_MIN,
  joinTables,
  measure,
  nextParts,
  parseCardIds,
  smallestFont,
  sortSpells,
  spellBlocks,
} from './spellCards';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const long = 'A'.repeat(210);

describe('print layout', () => {
  it('picks modes, papers, and page rules', () => {
    expect(printMode('bestiary', true)).toBe('statblock');
    expect(printMode('classes', false)).toBe('document');
    expect(printMode('spells', false)).toBe('block');
    expect(defaultPaper('en')).toBe('letter');
    expect(defaultPaper('pl')).toBe('a4');
    expect(paperStyle('a4')).toEqual({
      '--hb-paper-width': '210mm',
      '--hb-paper-height': '297mm',
    });
    const css = documentPageCss('letter', 'Say "hi"\\\n now');
    expect(css).toContain('size: letter;');
    expect(css).toContain('"Say \\"hi\\"\\\\ now"');
    expect(cardGridCss('a4')).toBe('@page { size: A4; margin: 15mm 10mm; }');
    expect(cardGridCss('letter')).toBe('@page { size: letter; margin: 6mm 10mm; }');
  });

  it('opens details and places one drop cap', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <details><summary>x</summary></details>
      <header><p>${long}</p></header>
      <p class="metadata-row">${long}</p>
      <p>short</p>
      <p>1${long}</p>
      <p></p>
      <table><tbody><tr><td><p>${long}</p></td></tr></tbody></table>
      <p id="target">${long}</p>`;
    prepareDocument(root, true);
    expect(root.querySelector('details')!.open).toBe(true);
    expect(root.querySelector('.hb-drop-cap')!.id).toBe('target');
    prepareDocument(root, true);
    expect(root.querySelectorAll('.hb-drop-cap')).toHaveLength(1);
    prepareDocument(root, false);
    expect(root.querySelector('.hb-drop-cap')).toBeNull();
  });

  it('waits for fonts before printing', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    await printWhenReady();
    vi.stubGlobal(
      'document',
      Object.assign(document, { fonts: { ready: Promise.resolve() } }),
    );
    await printWhenReady();
    expect(print).toHaveBeenCalledTimes(2);
    Reflect.deleteProperty(document, 'fonts');
  });
});

describe('spell cards model', () => {
  it('reads ids and builds blocks', () => {
    expect(parseCardIds(null)).toEqual([]);
    expect(parseCardIds(' a, b,,a ')).toEqual(['a', 'b']);
    expect(parseCardIds(Array.from({ length: 250 }, (_, i) => i).join(','))).toHaveLength(
      CARD_LIMIT,
    );
    const spell = {
      entries: ['one', { type: 'list', items: ['x', 'y'] }, { type: 'list' }],
      entriesHigherLevel: ['up'],
    } as unknown as SpellEntry;
    expect(spellBlocks(spell)).toEqual([
      { entry: 'one', higher: false },
      { entry: { type: 'list', items: ['x'] }, higher: false },
      { entry: { type: 'list', items: ['y'] }, higher: false },
      { entry: { type: 'list' }, higher: false },
      { entry: 'up', higher: true },
    ]);
    expect(spellBlocks({ entries: [] } as unknown as SpellEntry)).toEqual([]);
    const spells = [
      { name: 'b', level: 1 },
      { name: 'a', level: 1 },
      { name: 'z', level: 0 },
    ] as SpellEntry[];
    expect(sortSpells(spells, new Intl.Collator('en')).map((item) => item.name)).toEqual([
      'z',
      'a',
      'b',
    ]);
  });

  it('splits a list or a table under a heading', () => {
    const blocks = spellBlocks({
      entries: [
        {
          type: 'entries',
          name: 'Extra Effect',
          entries: [
            'Pick one:',
            { type: 'list', items: ['Fear', 'Silence'] },
            'Then stop.',
          ],
        },
        { type: 'entries', name: 'Plain', entries: ['One.', 'Two.'] },
        { type: 'entries', name: 'Empty' },
      ],
    } as unknown as SpellEntry);
    expect(blocks.map((block) => block.entry)).toEqual([
      { type: 'entries', name: 'Extra Effect', entries: ['Pick one:'] },
      { type: 'list', items: ['Fear'] },
      { type: 'list', items: ['Silence'] },
      'Then stop.',
      { type: 'entries', name: 'Plain', entries: ['One.', 'Two.'] },
      { type: 'entries', name: 'Empty' },
    ]);
  });

  it('splits a table into rows and joins the rows of one card', () => {
    const table = {
      type: 'table',
      caption: 'Effects',
      colLabels: ['d4', 'Effect'],
      rows: [
        ['1', 'Fire'],
        ['2', 'Ice'],
        ['3', 'Wind'],
      ],
    };
    const second = { type: 'table', rows: [['x']] };
    const blocks = spellBlocks({
      entries: ['Roll.', table, second],
    } as unknown as SpellEntry);
    expect(blocks).toHaveLength(5);
    expect(joinTables(blocks)).toEqual([
      { entry: 'Roll.', higher: false },
      { entry: table, table, higher: false },
      { entry: second, table: second, higher: false },
    ]);
    const [rest] = joinTables(blocks.slice(2, 4));
    expect(rest!.entry).toEqual({
      type: 'table',
      colLabels: ['d4', 'Effect'],
      rows: [
        ['2', 'Ice'],
        ['3', 'Wind'],
      ],
    });
  });

  it('shrinks, splits, and settles cards', () => {
    expect(activePart([{ from: 0, size: FONT_MAX, done: true }])).toBe(-1);
    expect(nextParts([{ from: 0, size: FONT_MAX, done: true }], true, 0, 3)).toBeNull();
    expect(nextParts([{ from: 0, size: FONT_MAX }], false, 3, 3)).toEqual([
      { from: 0, size: FONT_MAX, done: true },
    ]);
    expect(nextParts([{ from: 0, size: FONT_MAX }], true, 1, 3)).toEqual([
      { from: 0, size: 2.7 },
    ]);
    expect(nextParts([{ from: 0, size: FONT_MIN }], true, 1, 3)).toEqual([
      { from: 0, to: 1, size: FONT_MAX },
      { from: 1, size: FONT_MAX },
    ]);
    expect(
      nextParts(
        [
          { from: 0, to: 1, size: FONT_MAX, done: true },
          { from: 1, to: 3, size: FONT_MIN },
          { from: 3, size: FONT_MAX },
        ],
        true,
        0,
        4,
      ),
    ).toEqual([
      { from: 0, to: 1, size: FONT_MAX, done: true },
      { from: 1, to: 2, size: FONT_MAX },
      { from: 2, to: 3, size: FONT_MAX },
      { from: 3, size: FONT_MAX },
    ]);
  });

  it('shrinks a lone paragraph further and leaves a full first card without text', () => {
    const lone = { from: 2, size: FONT_MIN };
    const smallest = smallestFont(lone, 1, 3);
    expect(smallest).toBeLessThan(FONT_MIN);
    expect(smallestFont({ from: 0, size: FONT_MAX }, 0, 1)).toBe(FONT_MIN);
    expect(smallestFont({ from: 0, to: 2, size: FONT_MAX }, 1, 3)).toBe(FONT_MIN);
    expect(nextParts([lone], true, 0, 3)).toEqual([{ from: 2, size: 1.9 }]);
    expect(nextParts([{ from: 2, size: smallest }], true, 0, 3)).toEqual([
      { from: 2, size: smallest, done: true },
    ]);
    expect(nextParts([{ from: 0, size: FONT_MIN }], true, 0, 1)).toEqual([
      { from: 0, to: 0, size: FONT_MAX },
      { from: 0, size: FONT_MAX },
    ]);
  });

  it('measures the rows of a table', () => {
    const body = document.createElement('div');
    body.innerHTML =
      '<p></p><div data-card-table><table><tbody><tr></tr><tr></tr><tr></tr></tbody></table></div>';
    const place = (
      element: Element,
      top: number,
      height: number,
      parent: Element | null = body,
    ) =>
      Object.defineProperties(element, {
        offsetTop: { value: top },
        offsetHeight: { value: height },
        offsetParent: { value: parent },
      });
    const table = body.querySelector('table')!;
    place(body.querySelector('p')!, 0, 20);
    place(table, 30, 60);
    body
      .querySelectorAll('tr')
      .forEach((row, index) => place(row, index * 20, 20, table));
    Object.defineProperty(body, 'clientHeight', { value: 75 });
    Object.defineProperty(body, 'scrollHeight', { value: 90 });
    expect(measure(body)).toEqual({ overflow: true, fitting: 3 });
  });

  it('measures overflowing bodies', () => {
    const body = document.createElement('div');
    const children = [10, 40, 80].map((height, index) => {
      const child = document.createElement('p');
      Object.defineProperty(child, 'offsetTop', { value: index * 30 });
      Object.defineProperty(child, 'offsetHeight', { value: height });
      body.append(child);
      return child;
    });
    Object.defineProperty(body, 'clientHeight', { value: 70, configurable: true });
    Object.defineProperty(body, 'scrollHeight', { value: 150, configurable: true });
    expect(children).toHaveLength(3);
    expect(measure(body)).toEqual({ overflow: true, fitting: 2 });
    Object.defineProperty(body, 'clientHeight', { value: 200 });
    Object.defineProperty(body, 'scrollHeight', { value: 150 });
    expect(measure(body)).toEqual({ overflow: false, fitting: 3 });
  });
});

describe('monster cards', () => {
  const empty = {
    saves: '',
    skills: '',
    vulnerabilities: '',
    resistances: '',
    immunities: '',
    conditionImmunities: '',
    senses: '',
    languages: '',
    traits: [],
    spellcasting: [],
    actions: [],
    bonusActions: [],
    reactions: [],
    legendaryActions: [],
    legendaryIntro: '',
    lairActions: [],
  } as unknown as MonsterEntry;

  it('turns a stat block into card blocks', () => {
    const list = { type: 'list', items: ['One', 'Two'] };
    const nested = { type: 'entries', entries: ['Deep.'] };
    expect(monsterBlocks(empty)).toEqual([]);
    expect(
      monsterBlocks({
        ...empty,
        saves: 'Dex +2',
        senses: 'Darkvision 60 ft.',
        traits: [{ name: 'Keen', entries: ['Smell.', 'More.'] }],
        spellcasting: [{ name: '', entries: [list] }],
        actions: [{ name: 'Bite', entries: ['Hit.'] }],
        reactions: [{ name: 'Parry', entries: [nested] }],
        legendaryActions: [{ name: '', entries: ['Moves.'] }],
        legendaryIntro: 'Uses: 3.',
        lairActions: ['Lair.', list],
      } as unknown as MonsterEntry),
    ).toEqual([
      { kind: 'property', field: 'saves', label: 'savingThrows', value: 'Dex +2' },
      { kind: 'property', field: 'senses', label: 'senses', value: 'Darkvision 60 ft.' },
      { kind: 'section', name: 'Keen', text: 'Smell.' },
      { kind: 'entry', entry: 'More.' },
      { kind: 'entry', entry: { type: 'list', items: ['One'] } },
      { kind: 'entry', entry: { type: 'list', items: ['Two'] } },
      { kind: 'heading', title: 'actions' },
      { kind: 'section', name: 'Bite', text: 'Hit.' },
      { kind: 'heading', title: 'reactions' },
      { kind: 'section', name: 'Parry', text: '' },
      { kind: 'entry', entry: nested },
      { kind: 'heading', title: 'legendaryActions' },
      { kind: 'entry', entry: 'Uses: 3.' },
      { kind: 'section', name: '', text: 'Moves.' },
      { kind: 'heading', title: 'lairActions' },
      { kind: 'entry', entry: 'Lair.' },
      { kind: 'entry', entry: { type: 'list', items: ['One'] } },
      { kind: 'entry', entry: { type: 'list', items: ['Two'] } },
    ]);
    expect(
      monsterBlocks({
        ...empty,
        bonusActions: [{ name: 'Dash', entries: ['Go.'] }],
      } as unknown as MonsterEntry),
    ).toEqual([
      { kind: 'heading', title: 'bonusActions' },
      { kind: 'section', name: 'Dash', text: 'Go.' },
    ]);
  });

  it('sorts monsters by challenge rating and name', () => {
    const monsters = [
      ['Ogre', '2'],
      ['Mystery', 'Unknown'],
      ['Bandit', '1/8'],
      ['Wolf', '1/4'],
      ['Commoner', '0'],
      ['Bear', '2'],
    ].map(([name, cr]) => ({ name, cr }) as MonsterEntry);
    expect(
      sortMonsters(monsters, new Intl.Collator('en')).map((monster) => monster.name),
    ).toEqual(['Commoner', 'Bandit', 'Wolf', 'Bear', 'Ogre', 'Mystery']);
  });
});
