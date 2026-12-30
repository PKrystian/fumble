import { useId, useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import type {
  BoonEntry,
  CharOptionEntry,
  FeatEntry,
  ItemEntry,
  SpellEntry,
} from '@/data/compendium/types';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select } from '@/features/ui/primitives';
import { sendLiveLoot, useLiveCharacters } from '@/features/live/hostStore';
import { noCoins } from '@/features/treasury/model';
import { Link } from '@/i18n/path';
import type { Locale } from '@/i18n/locales';
import { useT } from '@/i18n/useT';
import { LIMITS, type Character } from './model';
import { NumberField } from './fields';
import {
  boonRow,
  featRow,
  isVariantRow,
  itemRow,
  isRepeatable,
  ownedEntry,
  spellRow,
  type CompendiumKind,
} from './compendiumRows';
import { addedItem } from './situations';
import { useCharacterList, useCharacterStore } from './store';

type Entry = SpellEntry | ItemEntry | FeatEntry | BoonEntry | CharOptionEntry;

const SHEET_TAB: Record<CompendiumKind, string> = {
  spells: 'spells',
  items: 'inventory',
  feats: 'features',
  boons: 'features',
  charoptions: 'features',
};

function characterName(character: Character, fallback: string) {
  return character.name.trim() || fallback;
}

function addPatch(
  character: Character,
  kind: CompendiumKind,
  entry: Entry,
  quantity: number,
  source: string,
  locale: Locale,
): Partial<Character> {
  if (kind === 'spells')
    return { spells: [...character.spells, spellRow(entry as SpellEntry)] };
  if (kind === 'feats')
    return { features: [...character.features, featRow(entry as FeatEntry, source)] };
  if (kind === 'boons' || kind === 'charoptions')
    return { features: [...character.features, boonRow(kind, entry, source, locale)] };
  const existing = character.inventory.find(
    (item) => item.itemId === entry.id && !isVariantRow(item, entry as ItemEntry),
  );
  return {
    inventory: existing
      ? character.inventory.map((item) =>
          item === existing
            ? {
                ...item,
                quantity: Math.min(LIMITS.quantity.max, item.quantity + quantity),
              }
            : item,
        )
      : [
          ...character.inventory,
          addedItem(
            character,
            itemRow(entry as ItemEntry, quantity, character.weaponProficiencies),
          ),
        ],
  };
}

function sourceLabel(
  kind: CompendiumKind,
  entry: Entry,
  locale: Parameters<typeof localizeCompendiumValue>[1],
  t: (key: string) => string,
): string {
  if (kind === 'boons') {
    const type = (entry as BoonEntry).boonType;
    return localizeCompendiumValue(type, locale, 'boonType')!;
  }
  if (kind === 'charoptions') {
    const type = (entry as CharOptionEntry).optionType;
    return localizeCompendiumValue(type, locale, 'optionType')!;
  }
  return t('character.sheet.featuresTab.featSource');
}

function AddDialog({
  kind,
  entry,
  characters,
  live,
  onAdded,
  onClose,
}: {
  kind: CompendiumKind;
  entry: Entry;
  characters: Character[];
  live: Character[];
  onAdded: (character: Character, sent: boolean | null) => void;
  onClose: () => void;
}) {
  const { t, locale } = useT();
  const formId = useId();
  const fieldId = useId();
  const [characterId, setCharacterId] = useState(
    () => [...characters].sort((a, b) => b.updatedAt - a.updatedAt)[0]!.id,
  );
  const [quantity, setQuantity] = useState(1);
  const character = characters.find((item) => item.id === characterId)!;
  const name = characterName(character, t('character.unnamed'));
  const owned = ownedEntry(character, kind, entry.id);
  const repeatable = kind === 'feats' && isRepeatable(entry as FeatEntry);
  const blocked = Boolean(owned) && kind !== 'items' && !repeatable;

  const isLive = live.includes(character);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (blocked) return;
    if (isLive) {
      const sent = sendLiveLoot(character.id, {
        name,
        coins: noCoins(),
        items: [itemRow(entry as ItemEntry, quantity, character.weaponProficiencies)],
      });
      onAdded(character, sent);
      return;
    }
    useCharacterStore
      .getState()
      .updateCharacter(
        character.id,
        addPatch(
          character,
          kind,
          entry,
          quantity,
          sourceLabel(kind, entry, locale, t),
          locale,
        ),
      );
    onAdded(character, null);
  };

  return (
    <FormDialog
      title={t('character.add.title', { name: entry.name })}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary" disabled={blocked}>
            {t('character.add.submit')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={fieldId} className="field-label">
            {t('character.add.character')}
          </label>
          <Select
            id={fieldId}
            data-dialog-focus
            value={character.id}
            onChange={(event) => setCharacterId(event.target.value)}
          >
            {characters.map((item) => (
              <option key={item.id} value={item.id}>
                {live.includes(item)
                  ? `${characterName(item, t('character.unnamed'))} (${t('live.badge')})`
                  : characterName(item, t('character.unnamed'))}
              </option>
            ))}
          </Select>
        </div>
        {kind === 'items' && (
          <NumberField
            label={t('character.add.quantity')}
            value={quantity}
            min={1}
            max={LIMITS.quantity.max}
            className="w-32"
            onChange={setQuantity}
          />
        )}
        {isLive && (
          <p role="status" className="notice">
            {t('character.add.liveHint', { name })}
          </p>
        )}
        {owned && (
          <p role="status" className="notice">
            {kind === 'items'
              ? t('character.add.ownedItems', { name, count: owned.count })
              : t(repeatable ? 'character.add.ownedRepeat' : 'character.add.owned', {
                  name,
                })}
          </p>
        )}
      </form>
    </FormDialog>
  );
}

export function AddToCharacter({ kind, entry }: { kind: CompendiumKind; entry: Entry }) {
  const { t } = useT();
  const local = useCharacterList();
  const connected = useLiveCharacters();
  const status = useCharacterStore((state) => state.status);
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<{
    id: string | null;
    text: string;
    error?: boolean;
  } | null>(null);
  const live =
    kind === 'items'
      ? connected.filter((character) => !local.some((row) => row.id === character.id))
      : [];
  const characters = [...local, ...live];

  if (status === 'unreadable' || characters.length === 0) return null;
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <UserPlus size={16} aria-hidden="true" />
        {t('character.add.open')}
      </Button>
      <div role="status" className="order-last basis-full text-sm empty:hidden">
        {added && (
          <span className={added.error ? 'text-ember-300' : 'text-ink-300'}>
            {added.text}{' '}
            {added.id && (
              <Link
                to={`/character/${added.id}?tab=${SHEET_TAB[kind]}`}
                className="document-link"
              >
                {t('character.add.openSheet')}
              </Link>
            )}
          </span>
        )}
      </div>
      {open && (
        <AddDialog
          kind={kind}
          entry={entry}
          characters={characters}
          live={live}
          onAdded={(character, sent) => {
            setOpen(false);
            const values = {
              name: entry.name,
              character: characterName(character, t('character.unnamed')),
            };
            setAdded(
              sent === null
                ? { id: character.id, text: t('character.add.done', values) }
                : {
                    id: null,
                    text: t(
                      sent ? 'character.add.sentLive' : 'character.add.liveFailed',
                      values,
                    ),
                    error: !sent,
                  },
            );
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
