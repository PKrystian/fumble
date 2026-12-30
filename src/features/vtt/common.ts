import { SKILLS } from '@/features/character/model';
import { POLISH_SKILL_NAMES } from '@/data/compendium/localizeValue';
import { canonicalSpellSchool } from '@/features/compendium/filterValues';
import { markupToPlainText } from '@/features/compendium/plainText';
import { SECTION_KINDS, type MonsterDraft } from '@/features/monsters/model';
import type { Locale } from '@/i18n/locales';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function randomText(length: number, alphabet = LETTERS): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

export function foundryId(): string {
  return randomText(16);
}

export function roll20Id(): string {
  return `-${randomText(19, `${LETTERS}-_`)}`;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function paragraphs(text: string): string {
  return text
    .split(/\n{2,}|\r\n\r\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${escapeHtml(part).replaceAll('\n', '<br />')}</p>`)
    .join('');
}

export function plainDraft(draft: MonsterDraft, locale: Locale): MonsterDraft {
  const text = (value: string) =>
    markupToPlainText(value, locale)
      .replace(/[^\S\n]{2,}/g, ' ')
      .trim();
  return {
    ...draft,
    acNote: text(draft.acNote),
    skills: text(draft.skills),
    senses: text(draft.senses),
    languages: text(draft.languages),
    resistances: text(draft.resistances),
    immunities: text(draft.immunities),
    vulnerabilities: text(draft.vulnerabilities),
    conditionImmunities: text(draft.conditionImmunities),
    sections: Object.fromEntries(
      SECTION_KINDS.map((kind) => [
        kind,
        (draft.sections[kind] ?? []).map((section) => ({
          ...section,
          name: text(section.name),
          text: text(section.text),
        })),
      ]),
    ) as MonsterDraft['sections'],
  };
}

export function modifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export const SCHOOLS: Readonly<Record<string, string>> = {
  abjuration: 'abj',
  conjuration: 'con',
  divination: 'div',
  enchantment: 'enc',
  evocation: 'evo',
  illusion: 'ill',
  necromancy: 'nec',
  transmutation: 'trs',
};

export function schoolKey(school: string | undefined): string {
  return SCHOOLS[canonicalSpellSchool(school ?? '').toLowerCase()] ?? '';
}

export function skillIds(): ReadonlyMap<string, string> {
  const ids = new Map<string, string>();
  for (const skill of SKILLS) {
    ids.set(skill.name.toLowerCase(), skill.id);
    ids.set(String(POLISH_SKILL_NAMES[skill.name]).toLowerCase(), skill.id);
  }
  return ids;
}

export function diceFormula(text: string): string {
  return /\((.*)\)/.exec(text)?.[1] ?? text;
}

export function crNumber(cr: string): number {
  const [top, bottom] = cr.split('/');
  const value = bottom ? Number(top) / Number(bottom) : Number(cr);
  return Number.isFinite(value) ? value : 0;
}

export interface Speeds {
  walk: number | null;
  fly: number | null;
  swim: number | null;
  climb: number | null;
  burrow: number | null;
}

const SPEED_WORDS: Record<string, keyof Speeds> = {
  fly: 'fly',
  lot: 'fly',
  swim: 'swim',
  pływanie: 'swim',
  climb: 'climb',
  wspinaczka: 'climb',
  burrow: 'burrow',
  kopanie: 'burrow',
};

export function parseSpeeds(text: string): Speeds {
  const speeds: Speeds = { walk: null, fly: null, swim: null, climb: null, burrow: null };
  for (const part of text.split(/[,;]/)) {
    const value = /(\d+)/.exec(part)?.[1];
    if (!value) continue;
    const word = /^\s*([^\d\s]+)/.exec(part.toLowerCase())?.[1];
    const key = (word && SPEED_WORDS[word]) || 'walk';
    if (speeds[key] === null) speeds[key] = Number(value);
  }
  return speeds;
}

export const SENSES: Readonly<Record<string, string>> = {
  darkvision: 'darkvision',
  'widzenie w ciemności': 'darkvision',
  blindsight: 'blindsight',
  ślepowidzenie: 'blindsight',
  tremorsense: 'tremorsense',
  'wyczuwanie drgań': 'tremorsense',
  truesight: 'truesight',
  'prawdziwe widzenie': 'truesight',
};

export function parseSenses(text: string): {
  ranges: Record<string, number | null>;
  special: string;
} {
  const ranges: Record<string, number | null> = {
    darkvision: null,
    blindsight: null,
    tremorsense: null,
    truesight: null,
  };
  const rest: string[] = [];
  for (const part of text
    .split(/[,;]/)
    .map((item) => item.trim())
    .filter(Boolean)) {
    const lower = part.toLowerCase();
    const sense = Object.keys(SENSES).find((name) => lower.startsWith(name));
    const value = /(\d+)/.exec(part)?.[1];
    if (sense && value) ranges[SENSES[sense]!] = Number(value);
    else rest.push(part);
  }
  return { ranges, special: rest.join(', ') };
}

export function fileSlug(name: string, fallback: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return slug || fallback;
}
