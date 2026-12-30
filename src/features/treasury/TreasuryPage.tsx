import { agreeRarity } from '@/features/compendium/creatureMeta';
import { useState } from 'react';
import { Coins, Trash2, Undo2 } from 'lucide-react';
import type { ItemEntry } from '@/data/compendium/types';
import { CompendiumPicker } from '@/features/character/CompendiumPicker';
import { itemRow } from '@/features/character/compendiumRows';
import { NumberField, TextField } from '@/features/character/fields';
import {
  CURRENCY_KEYS,
  LIMITS,
  isDmCharacter,
  uid,
  type Character,
} from '@/features/character/model';
import { AddButton, RemoveButton } from '@/features/character/rows';
import { useCharacterList, useCharacterStore } from '@/features/character/store';
import { sendLiveLoot, useLiveCharacters } from '@/features/live/hostStore';
import { lootMessage } from '@/features/discord/messages';
import { discordEnabled } from '@/features/discord/settings';
import { sendToDiscord } from '@/features/discord/webhook';
import { ShareButton } from '@/features/share/ShareButton';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, IconButton, Select } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { bundleText, coinText } from './format';
import {
  TREASURY_ITEM_LIMIT,
  distribute,
  hasCoins,
  noCoins,
  splitCoins,
  type TreasuryItem,
} from './model';
import { useTreasuryStore } from './store';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

function nameOf(character: Character, t: Translate) {
  return character.name.trim() || t('character.unnamed');
}

export function TreasuryPage() {
  const { t, locale } = useT();
  useSeo(t('seo.pageTitles.treasury'), t('seo.pageDescriptions.treasury'));
  const treasury = useTreasuryStore();
  const characters = useCharacterList();
  const live = useLiveCharacters().filter(
    (character) => !characters.some((row) => row.id === character.id),
  );
  const party = [...characters.filter((character) => !isDmCharacter(character)), ...live];
  const labelOf = (character: Character) =>
    live.includes(character)
      ? `${nameOf(character, t)} (${t('live.badge')})`
      : nameOf(character, t);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [remainderTo, setRemainderTo] = useState('');
  const [removed, setRemoved] = useState<{ entry: TreasuryItem; index: number } | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const recipients = (chosen ?? party.map((character) => character.id)).filter((id) =>
    party.some((character) => character.id === id),
  );
  const remainder = recipients.includes(remainderTo) ? remainderTo : '';
  const { shares, remaining } = splitCoins(treasury.coins, recipients, remainder || null);
  const plan = party.flatMap((character) => {
    const coins = recipients.includes(character.id) ? shares[character.id]! : noCoins();
    const items = treasury.items
      .filter((entry) => entry.assignee === character.id)
      .map((entry) => entry.item);
    return hasCoins(coins) || items.length
      ? [{ character, bundle: { coins, items } }]
      : [];
  });
  const updateItem = treasury.updateItem;

  const share = async () => {
    const lines = plan.map(
      ({ character, bundle }) =>
        `${nameOf(character, t)}: ${bundleText(bundle, t, locale)}`,
    );
    const summary = plan
      .map(
        ({ character, bundle }) =>
          `${labelOf(character)}: ${bundleText(bundle, t, locale)}`,
      )
      .join('\n');
    const ok = await confirmDialog(t('treasury.confirm', { summary }), {
      title: t('treasury.confirmTitle'),
      confirmLabel: t('treasury.distribute'),
    });
    if (!ok) return;
    const result = distribute(
      treasury,
      party,
      recipients,
      remainder || null,
      (character) => nameOf(character, t),
    );
    const liveIds = new Set(live.map((character) => character.id));
    for (const { id, patch } of result.updates)
      if (!liveIds.has(id)) useCharacterStore.getState().updateCharacter(id, patch);
    const remote = result.packages.filter((entry) => liveIds.has(entry.characterId));
    const sent = remote.filter(({ characterId, name, coins, items }) =>
      sendLiveLoot(characterId, { name, coins, items }),
    ).length;
    treasury.replace(result.treasury);
    if (discordEnabled('loot')) void sendToDiscord(lootMessage(lines, t));
    setRemoved(null);
    setMessage(
      [
        t('treasury.distributed', { count: result.packages.length }),
        sent > 0 && t('treasury.sentLive', { count: sent }),
        remote.length > sent && t('treasury.liveFailed', { count: remote.length - sent }),
      ]
        .filter(Boolean)
        .join(' '),
    );
  };

  return (
    <div className="page-shell space-y-6">
      <header>
        <h1 className="page-title">{t('treasury.title')}</h1>
        <p className="page-description">{t('treasury.description')}</p>
      </header>

      <section className={panelClass('space-y-3 p-4')} aria-labelledby="treasury-coins">
        <h2 id="treasury-coins" className="panel-title">
          {t('treasury.coins')}
        </h2>
        <div className="grid grid-cols-2 gap-2 xs:grid-cols-3 sm:grid-cols-5">
          {CURRENCY_KEYS.map((key) => (
            <NumberField
              key={key}
              label={t(`character.sheet.inventoryTab.coins.${key}`)}
              value={treasury.coins[key]}
              min={LIMITS.currency.min}
              max={LIMITS.currency.max}
              onChange={(value) => treasury.setCoins({ ...treasury.coins, [key]: value })}
            />
          ))}
        </div>
      </section>

      <section className={panelClass('space-y-3 p-4')} aria-labelledby="treasury-items">
        <h2 id="treasury-items" className="panel-title">
          {t('treasury.items', { count: treasury.items.length })}
        </h2>
        <CompendiumPicker
          categoryId="items"
          label={t('treasury.addFromCompendium')}
          placeholder={t('treasury.addFromCompendium')}
          describe={(item) => {
            const entry = item as ItemEntry;
            return [entry.type, agreeRarity(entry.rarity, entry.type)]
              .filter(Boolean)
              .join(', ');
          }}
          onPick={(item) => treasury.deposit(noCoins(), [itemRow(item as ItemEntry)])}
        />
        {removed && (
          <div className="notice flex flex-wrap items-center gap-2">
            <span role="status">
              {t('treasury.removed', {
                name: removed.entry.item.name.trim() || t('character.sheet.rows.unnamed'),
              })}
            </span>
            <Button
              size="sm"
              onClick={() => {
                treasury.restoreItem(removed.entry, removed.index);
                setRemoved(null);
              }}
            >
              <Undo2 size={16} aria-hidden="true" />
              {t('character.sheet.rows.undo')}
            </Button>
          </div>
        )}
        {treasury.items.length === 0 && (
          <p className="empty-state">{t('treasury.empty')}</p>
        )}
        <ul className="flex flex-col gap-2">
          {treasury.items.map((entry, index) => {
            const name = entry.item.name.trim() || t('character.sheet.rows.unnamed');
            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-start gap-2 rounded-lg border border-ink-700 p-3"
              >
                <NumberField
                  label={t('character.sheet.inventoryTab.quantityOf', { name })}
                  hideLabel
                  phoneLabel={t('treasury.quantity')}
                  value={entry.item.quantity}
                  min={1}
                  max={LIMITS.quantity.max}
                  className="w-16 shrink-0"
                  inputClassName="text-center"
                  onChange={(quantity) =>
                    updateItem(entry.id, { item: { ...entry.item, quantity } })
                  }
                />
                <div className="order-first flex min-w-0 flex-1 basis-full flex-col gap-2 sm:order-none sm:basis-48">
                  <TextField
                    label={t('character.sheet.inventoryTab.nameLabel')}
                    hideLabel
                    value={entry.item.name}
                    placeholder={t('character.sheet.inventoryTab.namePlaceholder')}
                    onChange={(value) =>
                      updateItem(entry.id, { item: { ...entry.item, name: value } })
                    }
                  />
                  <TextField
                    label={t('character.sheet.inventoryTab.descLabel')}
                    hideLabel
                    value={entry.item.notes}
                    placeholder={t('character.sheet.inventoryTab.descPlaceholder')}
                    onChange={(notes) =>
                      updateItem(entry.id, { item: { ...entry.item, notes } })
                    }
                  />
                </div>
                <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1 self-end text-sm sm:flex-none sm:basis-56 sm:self-auto">
                  <label htmlFor={`assignee-${entry.id}`} className="field-label">
                    {t('treasury.assignee')}
                  </label>
                  <Select
                    id={`assignee-${entry.id}`}
                    aria-label={t('treasury.assigneeFor', { name })}
                    value={
                      party.some((character) => character.id === entry.assignee)
                        ? entry.assignee!
                        : ''
                    }
                    onChange={(event) =>
                      updateItem(entry.id, { assignee: event.target.value || null })
                    }
                  >
                    <option value="">{t('treasury.keep')}</option>
                    {party.map((character) => (
                      <option key={character.id} value={character.id}>
                        {labelOf(character)}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="self-end sm:self-start">
                  <RemoveButton
                    name={entry.item.name}
                    onClick={() => {
                      const removedEntry = treasury.removeItem(entry.id)!;
                      setRemoved({ entry: removedEntry, index });
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        {treasury.items.length < TREASURY_ITEM_LIMIT && (
          <AddButton
            label={t('treasury.add')}
            onClick={() =>
              treasury.deposit(noCoins(), [
                { id: uid(), name: '', quantity: 1, notes: '' },
              ])
            }
          />
        )}
      </section>

      <section className={panelClass('space-y-3 p-4')} aria-labelledby="treasury-split">
        <h2 id="treasury-split" className="panel-title">
          {t('treasury.split')}
        </h2>
        {party.length === 0 ? (
          <p className="notice">
            {t('treasury.noParty')}{' '}
            <Link to="/character" className="document-link">
              {t('nav.characterSheet')}
            </Link>
          </p>
        ) : (
          <>
            <fieldset className="flex flex-col gap-1">
              <legend className="field-label mb-1">{t('treasury.recipients')}</legend>
              <div className="grid gap-x-4 gap-y-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                {party.map((character) => (
                  <label
                    key={character.id}
                    className="flex min-h-8 min-w-0 items-center gap-2 text-sm text-ink-200 [overflow-wrap:anywhere]"
                  >
                    <input
                      type="checkbox"
                      className="accent-arcane-500"
                      checked={recipients.includes(character.id)}
                      onChange={(event) =>
                        setChosen(
                          event.target.checked
                            ? [...recipients, character.id]
                            : recipients.filter((id) => id !== character.id),
                        )
                      }
                    />
                    {labelOf(character)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex max-w-xs flex-col gap-1 text-sm">
              <label htmlFor="treasury-remainder" className="field-label">
                {t('treasury.remainder')}
              </label>
              <Select
                id="treasury-remainder"
                value={remainder}
                onChange={(event) => setRemainderTo(event.target.value)}
              >
                <option value="">{t('treasury.remainderKeep')}</option>
                {party
                  .filter((character) => recipients.includes(character.id))
                  .map((character) => (
                    <option key={character.id} value={character.id}>
                      {labelOf(character)}
                    </option>
                  ))}
              </Select>
            </div>
            {plan.length === 0 ? (
              <p className="text-sm text-ink-400">{t('treasury.nothing')}</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm text-ink-200 [overflow-wrap:anywhere]">
                {plan.map(({ character, bundle }) => (
                  <li key={character.id}>
                    <span className="font-semibold text-ink-50">
                      {labelOf(character)}:
                    </span>{' '}
                    {bundleText(bundle, t, locale)}
                  </li>
                ))}
              </ul>
            )}
            {hasCoins(remaining) && (
              <p className="text-sm text-ink-400">
                {t('treasury.stays', { coins: coinText(remaining, t, locale) })}
              </p>
            )}
            <Button
              variant="primary"
              disabled={plan.length === 0}
              onClick={() => void share()}
            >
              <Coins size={16} aria-hidden="true" />
              {t('treasury.distribute')}
            </Button>
          </>
        )}
        <p role="status" className="text-sm text-ink-300 empty:hidden">
          {message}
        </p>
      </section>

      {treasury.packages.length > 0 && (
        <section
          className={panelClass('space-y-3 p-4')}
          aria-labelledby="treasury-packages"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="treasury-packages" className="panel-title">
              {t('treasury.packages')}
            </h2>
            <Button variant="danger" size="sm" onClick={treasury.clearPackages}>
              <Trash2 size={16} aria-hidden="true" /> {t('treasury.clearPackages')}
            </Button>
          </div>
          <p className="text-sm text-ink-300">{t('treasury.packagesHint')}</p>
          <ul className="flex flex-col gap-2">
            {treasury.packages.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-ink-700 p-3 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink-50 [overflow-wrap:anywhere]">
                    {entry.name}
                  </p>
                  <p className="text-ink-300 [overflow-wrap:anywhere]">
                    {bundleText(entry, t, locale)}
                  </p>
                </div>
                <ShareButton
                  size="sm"
                  label={t('treasury.sharePackage', { name: entry.name })}
                  entry={{
                    kind: 'loot',
                    data: { name: entry.name, coins: entry.coins, items: entry.items },
                  }}
                />
                <IconButton
                  variant="danger"
                  size="sm"
                  label={t('treasury.removePackage', { name: entry.name })}
                  onClick={() => treasury.removePackage(entry.id)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </IconButton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
