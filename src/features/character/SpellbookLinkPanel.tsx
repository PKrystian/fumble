import { useId, useState } from 'react';
import { BookOpen, Link2Off, Plus } from 'lucide-react';
import { Button, Select } from '@/features/ui/primitives';
import { useSpellbookStore } from '@/features/spellbook/store';
import { buttonClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { resolvePair, useClassLists } from './compendiumSync';
import {
  linkSpellbook,
  spellbookSettings,
  unlinkSpellbook,
  useLinkedBook,
} from './spellbookLink';
import type { SectionProps } from './sections';

export function SpellbookLinkPanel({ character, update }: SectionProps) {
  const { t, locale } = useT();
  const selectId = useId();
  const [status, setStatus] = useState<string | null>(null);
  const books = useSpellbookStore((state) => state.data.books);
  const book = useLinkedBook(character);
  const lists = useClassLists();
  const main = resolvePair(lists, character.className).english;

  const link = (id: string) => {
    const name =
      useSpellbookStore.getState().data.books.find((item) => item.id === id)?.name ?? '';
    update(linkSpellbook(character, id));
    setStatus(t('character.sheet.spellsTab.book.linkedStatus', { name }));
  };
  const unlink = () => {
    update(unlinkSpellbook(character));
    setStatus(t('character.sheet.spellsTab.book.unlinkedStatus'));
  };
  const create = () => {
    const extras = character.multiclass.flatMap((entry) => {
      const cls = resolvePair(lists, entry.className).english;
      return cls
        ? [
            {
              id: cls.id,
              source: cls.source,
              subclass: entry.subclass,
              level: entry.level,
            },
          ]
        : [];
    });
    const id = useSpellbookStore
      .getState()
      .create(spellbookSettings(character, main!, extras));
    if (id) link(id);
  };

  if (character.spellbookId) {
    return (
      <section className="flex flex-col gap-2 rounded-lg border border-ink-700 p-3">
        <h3 className="text-sm font-semibold text-ink-200">
          {t('character.sheet.spellsTab.book.title')}
        </h3>
        <p className="text-sm text-ink-300">
          {book
            ? t('character.sheet.spellsTab.book.linked', { name: book.name })
            : t('character.sheet.spellsTab.book.missing')}
        </p>
        <div className="flex flex-wrap gap-2">
          {book && (
            <Link to={`/spellbooks/${book.id}`} className={buttonClass({ size: 'sm' })}>
              <BookOpen size={14} aria-hidden="true" />
              {t('character.sheet.spellsTab.book.open')}
            </Link>
          )}
          <Button size="sm" variant="ghost" onClick={unlink}>
            <Link2Off size={14} aria-hidden="true" />
            {t('character.sheet.spellsTab.book.unlink')}
          </Button>
        </div>
        <p role="status" className="text-xs text-ink-400 empty:hidden">
          {status}
        </p>
      </section>
    );
  }

  const collator = new Intl.Collator(locale);
  const options = [...books].sort((a, b) => collator.compare(a.name, b.name));
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-ink-700 p-3">
      <h3 className="text-sm font-semibold text-ink-200">
        {t('character.sheet.spellsTab.book.title')}
      </h3>
      <p className="text-sm text-ink-300">{t('character.sheet.spellsTab.book.hint')}</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        {options.length > 0 && (
          <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
            <label htmlFor={selectId} className="field-label">
              {t('character.sheet.spellsTab.book.select')}
            </label>
            <Select
              id={selectId}
              value=""
              onChange={(event) => {
                if (event.target.value) link(event.target.value);
              }}
            >
              <option value="">{t('character.sheet.spellsTab.book.none')}</option>
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        <Button size="sm" onClick={create} disabled={!main}>
          <Plus size={14} aria-hidden="true" />
          {t('character.sheet.spellsTab.book.create')}
        </Button>
      </div>
      <p role="status" className="text-xs text-ink-400 empty:hidden">
        {status}
      </p>
    </section>
  );
}
