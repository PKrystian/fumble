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
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { LIMITS, type Character } from './model';
import { NumberField } from './fields';
import {
  boonRow,
  featRow,
  itemRow,
  ownedEntry,
  spellRow,
  type CompendiumKind,
} from './compendiumRows';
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
): Partial<Character> {
  if (kind === 'spells')
    return { spells: [...character.spells, spellRow(entry as SpellEntry)] };
  if (kind === 'feats')
    return { features: [...character.features, featRow(entry as FeatEntry, source)] };
  if (kind === 'boons' || kind === 'charoptions')
    return { features: [...character.features, boonRow(kind, entry, source)] };
  const existing = character.inventory.find((item) => item.itemId === entry.id);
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
          itemRow(entry as ItemEntry, quantity, character.weaponProficiencies),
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
  onAdded,
  onClose,
}: {
  kind: CompendiumKind;
  entry: Entry;
  characters: Character[];
  onAdded: (character: Character) => void;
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
  const blocked = Boolean(owned) && kind !== 'items';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (blocked) return;
    useCharacterStore
      .getState()
      .updateCharacter(
        character.id,
        addPatch(character, kind, entry, quantity, sourceLabel(kind, entry, locale, t)),
      );
    onAdded(character);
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
                {characterName(item, t('character.unnamed'))}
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
        {owned && (
          <p role="status" className="notice">
            {kind === 'items'
              ? t('character.add.ownedItems', { name, count: owned.count })
              : t('character.add.owned', { name })}
          </p>
        )}
      </form>
    </FormDialog>
  );
}

export function AddToCharacter({ kind, entry }: { kind: CompendiumKind; entry: Entry }) {
  const { t } = useT();
  const characters = useCharacterList();
  const status = useCharacterStore((state) => state.status);
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<{ id: string; text: string } | null>(null);

  if (status === 'unreadable' || characters.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button onClick={() => setOpen(true)}>
          <UserPlus size={16} aria-hidden="true" />
          {t('character.add.open')}
        </Button>
      </div>
      <div role="status" className="min-h-0 text-sm">
        {added && (
          <span className="text-ink-300">
            {added.text}{' '}
            <Link
              to={`/character/${added.id}?tab=${SHEET_TAB[kind]}`}
              className="document-link"
            >
              {t('character.add.openSheet')}
            </Link>
          </span>
        )}
      </div>
      {open && (
        <AddDialog
          kind={kind}
          entry={entry}
          characters={characters}
          onAdded={(character) => {
            setOpen(false);
            setAdded({
              id: character.id,
              text: t('character.add.done', {
                name: entry.name,
                character: characterName(character, t('character.unnamed')),
              }),
            });
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
