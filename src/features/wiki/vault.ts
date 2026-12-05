import { keyList, type Frontmatter, type VisibilityOptions } from './transform';

export interface WikiSettings extends VisibilityOptions {
  maskHiddenLinks: boolean;
}

export const DEFAULT_WIKI_SETTINGS: WikiSettings = {
  defaultVisibility: 'player',
  revealed: new Set(),
  maskHiddenLinks: false,
};

const PLUGIN_BLOCKS = new Set([
  'statblock',
  'encounter',
  'encounter-table',
  'dice',
  'dataview',
  'dataviewjs',
  'base',
  'calendarium',
  'tasks',
  'query',
]);

const PRIVATE_CALLOUT = /^>\s*\[!(secret|locked|dm)(?:\|([^\]]*))?\][+-]?.*$/i;

export function isSettingsNote(data: Frontmatter): boolean {
  return data.wiki === 'settings';
}

export function wikiSettings(data: Frontmatter): WikiSettings {
  const defaultVisibility = data['default-visibility'] ?? 'player';
  if (defaultVisibility !== 'player' && defaultVisibility !== 'dm')
    throw new Error('Invalid default visibility');
  const hiddenLinks = data['hidden-links'] ?? 'text';
  if (hiddenLinks !== 'text' && hiddenLinks !== 'mask')
    throw new Error('Invalid hidden links value');
  return {
    defaultVisibility,
    revealed: new Set(keyList(data.revealed)),
    maskHiddenLinks: hiddenLinks === 'mask',
  };
}

export function stripComments(body: string): string {
  return body.replace(/%%[\s\S]*?(?:%%|$)/g, '');
}

export function stripPluginBlocks(body: string): string {
  return body
    .replace(
      /^([`~]{3,})[ \t]*([\w-]+)[^\n]*\n[\s\S]*?^\1[ \t]*$\n?/gm,
      (block: string, _fence: string, language: string) =>
        PLUGIN_BLOCKS.has(language.toLowerCase()) ? '' : block,
    )
    .replace(/`dice(?:-mod)?:\s*([^`]+)`/g, '$1');
}

export function convertPrivateCallouts(body: string): string {
  const lines = body.split('\n');
  const out: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const head = PRIVATE_CALLOUT.exec(lines[index]!);
    if (!head) {
      out.push(lines[index]!);
      continue;
    }
    const type = head[1]!.toLowerCase() === 'locked' ? 'locked' : 'secret';
    const key = head[2]?.trim() ?? '';
    const inner: string[] = [];
    while (index + 1 < lines.length && lines[index + 1]!.startsWith('>')) {
      index += 1;
      inner.push(lines[index]!.replace(/^>\s?/, ''));
    }
    if (!inner.join('').trim()) continue;
    out.push(key ? `:::${type} ${key}` : `:::${type}`);
    out.push(convertPrivateCallouts(inner.join('\n')));
    out.push(':::');
  }
  return out.join('\n');
}

export function prepareObsidianBody(body: string): string {
  return convertPrivateCallouts(
    stripPluginBlocks(stripComments(body.replace(/\r\n/g, '\n'))),
  );
}
