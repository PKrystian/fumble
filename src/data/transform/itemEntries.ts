import type { Entry } from '../compendium/entry';

export interface ItemEntryTemplate {
  name: string;
  source: string;
  entriesTemplate: Entry[];
}

const REFERENCE = /^\{#itemEntry ([^|}]+)(?:\|([^}]+))?\}$/;
const PLACEHOLDER = /(\ban )?\{\{(?:getFullImmRes )?item\.(\w+)\}\}/g;

function fieldText(item: Record<string, unknown>, field: string): string {
  const value = item[field];
  return Array.isArray(value) ? value.join(', ') : String(value ?? '');
}

function fillTemplate(value: unknown, item: Record<string, unknown>): unknown {
  if (typeof value === 'string')
    return value.replace(PLACEHOLDER, (_, article: string | undefined, field: string) => {
      const text = fieldText(item, field);
      if (!article) return text;
      return `${/^[aeiou]/i.test(text) ? 'an' : 'a'} ${text}`;
    });
  if (Array.isArray(value)) return value.map((child) => fillTemplate(child, item));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, fillTemplate(child, item)]),
  );
}

export function expandItemEntries(
  entries: Entry[] | undefined,
  item: Record<string, unknown>,
  templates: ItemEntryTemplate[],
): Entry[] {
  return (entries ?? []).flatMap((entry) => {
    const [, name, source = 'DMG'] =
      typeof entry === 'string' ? (REFERENCE.exec(entry) ?? []) : [];
    if (!name) return [entry];
    const template = templates.find(
      (candidate) => candidate.name === name && candidate.source === source,
    );
    if (!template) throw new Error(`Missing item entry template: ${name}|${source}`);
    return fillTemplate(template.entriesTemplate, item) as Entry[];
  });
}
