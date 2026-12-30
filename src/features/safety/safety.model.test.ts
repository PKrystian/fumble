import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  combine,
  CUSTOM_LIMIT,
  defaultExpectations,
  defaultSafety,
  emptySheet,
  isExpectations,
  isSafetyBackup,
  isSafetyData,
  isSafetySheet,
  repeatedResponse,
  type ResponseSheet,
  RESPONSE_LIMIT,
  SAFETY_KEY,
  SAFETY_VERSION,
  type SafetySheet,
  TOPICS,
} from './model';
import { useSafetyStore } from './store';
import { summaryText, topicLabel } from './summary';

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}${values ? JSON.stringify(values) : ''}`;

const sheet = (patch: Partial<SafetySheet> = {}): SafetySheet => ({
  ...emptySheet(),
  ...patch,
});

describe('session zero model', () => {
  it('combines answers with the strictest rating', () => {
    const mine = sheet({
      ratings: { torture: 'veil', c1: 'discuss' },
      custom: [{ id: 'c1', label: ' Clowns ' }],
    });
    const theirs = sheet({
      ratings: { torture: 'line', romance: 'discuss', c9: 'line', c8: 'veil' },
      custom: [
        { id: 'c9', label: 'clowns' },
        { id: 'c8', label: 'Heights' },
        { id: 'c7', label: '  ' },
      ],
    });
    const rows = combine([mine, theirs]);
    expect(rows).toHaveLength(TOPICS.length + 2);
    const find = (topic: string) => rows.find((row) => row.topic === topic)!;
    expect(find('torture')).toMatchObject({
      rating: 'line',
      counts: { ok: 0, discuss: 0, veil: 1, line: 1 },
    });
    expect(find('romance').rating).toBe('discuss');
    expect(find('clowns')).toMatchObject({ label: 'Clowns', rating: 'line' });
    expect(find('heights')).toMatchObject({
      label: 'Heights',
      rating: 'veil',
      counts: { ok: 0, discuss: 0, veil: 1, line: 0 },
      missing: 1,
    });
    expect(find('drowning')).toMatchObject({ rating: null, missing: 2 });
    expect(combine([])[0]!.rating).toBe('ok');
  });

  it('validates sheets, expectations, and backups', () => {
    const valid = sheet({
      name: 'Ana',
      ratings: { torture: 'line', c1: 'veil' },
      custom: [{ id: 'c1', label: 'Clowns' }],
    });
    expect(isSafetySheet(valid)).toBe(true);
    for (const value of [
      null,
      { ...valid, name: 1 },
      { ...valid, notes: 'x'.repeat(4001) },
      { ...valid, custom: 'x' },
      {
        ...valid,
        custom: Array.from({ length: CUSTOM_LIMIT + 1 }, (_, i) => ({
          id: `c${i}`,
          label: 'a',
        })),
      },
      { ...valid, custom: [{ id: '', label: 'a' }] },
      { ...valid, custom: [null] },
      { ...valid, custom: [{ id: 'torture', label: 'a' }] },
      {
        ...valid,
        custom: [
          { id: 'c1', label: 'a' },
          { id: 'c1', label: 'b' },
        ],
      },
      { ...valid, ratings: null },
      { ...valid, ratings: { unknown: 'line' } },
      { ...valid, ratings: { torture: 'maybe' } },
    ])
      expect(isSafetySheet(value)).toBe(false);

    const expectations = defaultExpectations();
    expect(isExpectations(expectations)).toBe(true);
    for (const value of [
      null,
      { ...expectations, tone: 'x' },
      { ...expectations, death: 'x' },
      { ...expectations, pvp: 'x' },
      { ...expectations, pillars: null },
      { ...expectations, pillars: { combat: 6, social: 3, exploration: 3 } },
      { ...expectations, pillars: { combat: 2.5, social: 3, exploration: 3 } },
      { ...expectations, tools: 'x' },
      { ...expectations, tools: ['magic'] },
      { ...expectations, tools: ['xCard', 'xCard'] },
      { ...expectations, houseRules: 1 },
      { ...expectations, schedule: 1 },
      { ...expectations, notes: 1 },
    ])
      expect(isExpectations(value)).toBe(false);

    const data = {
      ...defaultSafety(),
      responses: [{ ...valid, id: 'r1', receivedAt: 1 }],
    };
    expect(isSafetyData(data)).toBe(true);
    expect(isSafetyBackup({ version: SAFETY_VERSION, state: data })).toBe(true);
    expect(isSafetyBackup({ version: 2, state: data })).toBe(false);
    expect(isSafetyBackup(null)).toBe(false);
    for (const value of [
      null,
      { ...data, sheet: null },
      { ...data, expectations: null },
      { ...data, responses: 'x' },
      { ...data, responses: [{ ...valid, id: '', receivedAt: 1 }] },
      { ...data, responses: [{ ...valid, id: 'r', receivedAt: 'x' }] },
      { ...data, responses: [{ ...valid, id: 1, receivedAt: 1 }] },
      { ...data, responses: [null] },
      {
        ...data,
        responses: Array.from({ length: RESPONSE_LIMIT + 1 }, (_, i) => ({
          ...valid,
          id: `r${i}`,
          receivedAt: 1,
        })),
      },
    ])
      expect(isSafetyData(value)).toBe(false);
  });

  it('builds a text summary', () => {
    const rows = combine([
      sheet({
        ratings: { torture: 'line', c1: 'veil' },
        custom: [{ id: 'c1', label: 'Clowns' }],
      }),
    ]);
    expect(topicLabel({ topic: 'x', label: 'Own' }, t)).toBe('Own');
    expect(topicLabel({ topic: 'torture', label: null }, t)).toBe(
      'sessionZero.topics.torture',
    );
    const full = summaryText(
      {
        ...defaultExpectations(),
        houseRules: ' Flanking ',
        schedule: 'Fridays',
        notes: 'Snacks',
      },
      rows,
      t,
    ).split('\n');
    expect(full.filter((line) => !line.startsWith('sessionZero.unanswered'))).toEqual([
      'sessionZero.title',
      'sessionZero.expectations.tone: sessionZero.tones.heroic',
      'sessionZero.expectations.death: sessionZero.deaths.possible',
      'sessionZero.expectations.pvp: sessionZero.pvp.consent',
      'sessionZero.expectations.pillars: sessionZero.pillars.combat 3/5, sessionZero.pillars.social 3/5, sessionZero.pillars.exploration 3/5',
      'sessionZero.summary.tools: sessionZero.tools.linesVeils.name, sessionZero.tools.xCard.name',
      'sessionZero.ratings.line: sessionZero.topics.torture',
      'sessionZero.ratings.veil: Clowns',
      'sessionZero.ratings.discuss: sessionZero.summary.none',
      'sessionZero.summary.houseRules: Flanking',
      'sessionZero.summary.schedule: Fridays',
      'sessionZero.summary.notes: Snacks',
    ]);
    const bare = summaryText({ ...defaultExpectations(), tools: [] }, combine([]), t);
    expect(bare).toContain('sessionZero.summary.tools: sessionZero.summary.none');
    expect(bare).not.toContain('houseRules');
    const noted = summaryText(defaultExpectations(), combine([]), t, [
      { ...sheet({ name: 'Ana', notes: ' No spiders ' }), id: 'a', receivedAt: 1 },
      { ...sheet({ notes: 'Slow pace' }), id: 'b', receivedAt: 1 },
      { ...sheet({ name: 'Bo' }), id: 'c', receivedAt: 1 },
    ]);
    expect(noted).toContain('sessionZero.summary.playerNotes{"name":"Ana"}: No spiders');
    expect(noted).toMatch(/sessionZero\.group\.player.*: Slow pace/);
    expect(noted).not.toContain('Bo');
  });
});

describe('session zero store', () => {
  const state = () => useSafetyStore.getState();

  beforeEach(() => {
    localStorage.clear();
    state().reset();
  });

  it('edits answers and expectations', () => {
    state().setRating('torture', 'line');
    state().setRating('torture', 'ok');
    state().setRating('romance', 'veil');
    expect(state().sheet.ratings).toEqual({ torture: 'ok', romance: 'veil' });
    state().updateSheet({ name: 'Ana', notes: 'Hi' });
    expect(state().sheet).toMatchObject({ name: 'Ana', notes: 'Hi' });
    expect(state().addCustom('Clowns')).toBe(true);
    const id = state().sheet.custom[0]!.id;
    state().setRating(id, 'line');
    state().removeCustom(id);
    expect(state().sheet.custom).toEqual([]);
    expect(state().sheet.ratings).toEqual({ torture: 'ok', romance: 'veil' });
    for (let index = 0; index < CUSTOM_LIMIT; index += 1) state().addCustom(`T${index}`);
    expect(state().addCustom('Too many')).toBe(false);
    state().setExpectations({ tone: 'horror' });
    state().toggleTool('xCard');
    state().toggleTool('openDoor');
    expect(state().expectations).toMatchObject({
      tone: 'horror',
      tools: ['linesVeils', 'openDoor'],
    });
  });

  it('collects player answers', () => {
    expect(
      state().addResponse({
        ...sheet({ name: 'Bo' }),
        id: 'x',
        receivedAt: 1,
      } as SafetySheet),
    ).toBe(true);
    const response = state().responses[0]!;
    expect(response).toMatchObject({ name: 'Bo' });
    expect(response.id).not.toBe('x');
    state().removeResponse(response.id);
    expect(state().responses).toEqual([]);
    for (let index = 0; index < RESPONSE_LIMIT; index += 1) state().addResponse(sheet());
    expect(state().addResponse(sheet())).toBe(false);
  });

  it('finds and replaces an earlier answer of the same player', () => {
    state().addResponse(sheet({ name: 'Ana', notes: 'Old' }));
    state().addResponse(sheet({ notes: 'Nameless' }));
    const [ana, nameless] = state().responses as [ResponseSheet, ResponseSheet];
    expect(repeatedResponse(state().responses, sheet({ name: ' ANA ' }))).toBe(ana);
    expect(repeatedResponse(state().responses, sheet({ name: 'Bo' }))).toBeUndefined();
    expect(repeatedResponse(state().responses, sheet({ notes: 'Nameless' }))).toBe(
      nameless,
    );
    expect(
      repeatedResponse(state().responses, sheet({ notes: 'Other' })),
    ).toBeUndefined();
    expect(state().addResponse(sheet({ name: 'Ana', notes: 'New' }), ana.id)).toBe(true);
    expect(state().responses).toHaveLength(2);
    expect(state().responses.map((item) => item.notes)).toEqual(
      expect.arrayContaining(['New', 'Nameless']),
    );
  });

  it('restores stored data and follows other tabs', async () => {
    const data = { ...defaultSafety(), sheet: sheet({ name: 'Stored' }) };
    localStorage.setItem(
      SAFETY_KEY,
      JSON.stringify({ state: data, version: SAFETY_VERSION }),
    );
    await useSafetyStore.persist.rehydrate();
    expect(state().sheet.name).toBe('Stored');
    localStorage.setItem(
      SAFETY_KEY,
      JSON.stringify({ state: { sheet: 'x' }, version: 1 }),
    );
    await useSafetyStore.persist.rehydrate();
    expect(state().sheet.name).toBe('Stored');
    const rehydrate = vi.spyOn(useSafetyStore.persist, 'rehydrate');
    window.dispatchEvent(new StorageEvent('storage', { key: SAFETY_KEY }));
    expect(rehydrate).toHaveBeenCalled();
  });
});
