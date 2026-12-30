import type { Character } from '@/features/character/model';
import type { Npc } from '@/features/npcs/model';
import type { Session } from '@/features/session-log/store';
import type { Spellbook } from '@/features/spellbook/model';
import type { Locale } from '@/i18n/locales';
import { translate } from '@/i18n/translate';
import type { SearchResult } from './searchIndex';

export interface OwnContent {
  characters: readonly Character[];
  npcs: readonly Npc[];
  books: readonly Spellbook[];
  sessions: readonly Session[];
}

export function buildOwnResults(
  { characters, npcs, books, sessions }: OwnContent,
  locale: Locale,
): SearchResult[] {
  const t = (key: string, vars?: Record<string, string | number>) =>
    translate(locale, key, vars);
  const row = (
    id: string,
    name: string,
    subtitle: string,
    label: string,
    to: string,
  ): SearchResult[] =>
    name.trim()
      ? [
          {
            kind: 'own',
            id,
            name: name.trim(),
            subtitle,
            categoryLabel: t(`search.own.${label}`),
            to,
          },
        ]
      : [];
  return [
    ...characters.flatMap((character) =>
      row(
        character.id,
        character.name,
        t('character.list.level', { level: character.level }),
        'character',
        `/character/${encodeURIComponent(character.id)}`,
      ),
    ),
    ...npcs.flatMap((npc) =>
      row(npc.id, npc.name, npc.role, 'npc', `/npcs?npc=${encodeURIComponent(npc.id)}`),
    ),
    ...books.flatMap((book) =>
      row(
        book.id,
        book.name,
        '',
        'spellbook',
        `/spellbooks/${encodeURIComponent(book.id)}`,
      ),
    ),
    ...sessions.flatMap((session) =>
      row(
        session.id,
        session.title,
        session.campaign ?? '',
        'session',
        `/session-log?session=${encodeURIComponent(session.id)}`,
      ),
    ),
  ];
}
