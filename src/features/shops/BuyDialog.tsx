import { useId, useState, type FormEvent } from 'react';
import type { ItemEntry } from '@/data/compendium/types';
import { itemRow } from '@/features/character/compendiumRows';
import { NumberField } from '@/features/character/fields';
import { isDmCharacter, uid, type InventoryItem } from '@/features/character/model';
import { useCharacterList, useCharacterStore } from '@/features/character/store';
import { coinText } from '@/features/treasury/format';
import { noCoins, payCoins, receiveBundle } from '@/features/treasury/model';
import { useTreasuryStore } from '@/features/treasury/store';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { formatPrice, type StockLine } from './model';

const TREASURY = '';
const MAX_QUANTITY = 99;

function boughtItem(
  line: StockLine,
  name: string,
  quantity: number,
  entries: ReadonlyMap<string, ItemEntry> | undefined,
  scroll: string,
): InventoryItem {
  const id =
    line.kind === 'spell'
      ? line.level
        ? `spell-scroll-level-${line.level}`
        : 'spell-scroll-cantrip'
      : line.id;
  const entry = entries?.get(id);
  const row = entry
    ? itemRow(entry, quantity)
    : { id: uid(), name, quantity, notes: '', itemId: id };
  return line.kind === 'spell' ? { ...row, name: scroll } : row;
}

let lastBuyer: string = TREASURY;

export function BuyDialog({
  line,
  name,
  entries,
  onClose,
  onBought,
}: {
  line: StockLine;
  name: string;
  entries: ReadonlyMap<string, ItemEntry> | undefined;
  onClose: () => void;
  onBought: (message: string, quantity: number) => void;
}) {
  const { t, locale } = useT();
  const formId = useId();
  const buyerId = useId();
  const characters = useCharacterList().filter((row) => !isDmCharacter(row));
  const treasury = useTreasuryStore((state) => state.coins);
  const [picked, setPicked] = useState(() =>
    characters.some((row) => row.id === lastBuyer) ? lastBuyer : TREASURY,
  );
  const [quantity, setQuantity] = useState(1);
  const [pay, setPay] = useState(true);
  const [failed, setFailed] = useState(false);
  const character = characters.find((row) => row.id === picked);
  const coins = character?.currency ?? treasury;
  const total = line.price * quantity;
  const left = pay ? payCoins(coins, total) : coins;
  const price = formatPrice(
    total,
    {
      gp: t('shops.coins.gp'),
      sp: t('shops.coins.sp'),
      cp: t('shops.coins.cp'),
    },
    locale,
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const items =
      line.kind === 'service'
        ? []
        : [boughtItem(line, name, quantity, entries, t('shops.buy.scroll', { name }))];
    if (character) {
      const bundle = { name: character.name, coins: noCoins(), items };
      useCharacterStore.getState().updateCharacter(character.id, {
        ...receiveBundle(character, bundle),
        currency: left!,
      });
    } else {
      if (useTreasuryStore.getState().deposit(noCoins(), items) < items.length) {
        setFailed(true);
        return;
      }
      useTreasuryStore.getState().setCoins(left!);
    }
    lastBuyer = picked;
    onBought(
      t('shops.buy.done', {
        quantity,
        name,
        price,
        buyer: character
          ? character.name.trim() || t('character.unnamed')
          : t('shops.buy.treasury'),
      }),
      quantity,
    );
  };

  return (
    <FormDialog
      title={t('shops.buy.title', { name })}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary" disabled={!left}>
            {t('shops.buy.confirm')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-[minmax(0,1fr)_8rem]">
          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor={buyerId} className="field-label">
              {t('shops.buy.buyer')}
            </label>
            <Select
              id={buyerId}
              data-dialog-focus
              value={picked}
              onChange={(event) => {
                setPicked(event.target.value);
                setFailed(false);
              }}
            >
              <option value={TREASURY}>{t('shops.buy.treasury')}</option>
              {characters.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name.trim() || t('character.unnamed')}
                </option>
              ))}
            </Select>
          </div>
          <NumberField
            label={t('shops.buy.quantity')}
            value={quantity}
            min={1}
            max={line.kind === 'service' ? MAX_QUANTITY : line.quantity}
            onChange={setQuantity}
          />
        </div>
        <label className="flex min-h-10 items-center gap-2 text-sm text-ink-100">
          <input
            type="checkbox"
            className="accent-arcane-500"
            checked={pay}
            onChange={(event) => setPay(event.target.checked)}
          />
          {t('shops.buy.pay')}
        </label>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="min-w-0">
            <dt className="field-label">{t('shops.buy.total')}</dt>
            <dd className="font-semibold text-ink-50 tabular-nums">{price}</dd>
          </div>
          <div className="min-w-0">
            <dt className="field-label">{t('shops.buy.purse')}</dt>
            <dd className="text-ink-200 tabular-nums">
              {coinText(coins, t, locale) || t('shops.buy.empty')}
            </dd>
          </div>
        </dl>
        {!left && (
          <p role="status" className="notice notice-warning">
            {t('shops.buy.short')}
          </p>
        )}
        {failed && (
          <p role="alert" className="notice notice-error">
            {t('shops.buy.full')}
          </p>
        )}
      </form>
    </FormDialog>
  );
}
