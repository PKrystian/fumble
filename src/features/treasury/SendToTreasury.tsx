import { useState } from 'react';
import { HandCoins } from 'lucide-react';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import type { LootResult } from '@/features/dm/lootData';
import { Button } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { lootBundle } from './lootTransfer';
import { useTreasuryStore } from './store';

export function SendToTreasury({
  result,
  catalog,
}: {
  result: LootResult;
  catalog: Map<string, CompendiumEntryBase>;
}) {
  const { t, locale } = useT();
  const [sent, setSent] = useState<string | null>(null);
  const send = () => {
    const { coins, items } = lootBundle(result, catalog, (value) =>
      t('treasury.gems', { value: value.toLocaleString(locale) }),
    );
    const added = useTreasuryStore.getState().deposit(coins, items);
    setSent(
      added < items.length
        ? t('treasury.sentPartly', { count: added, total: items.length })
        : t('treasury.sent'),
    );
  };
  return (
    <>
      <Button disabled={sent !== null} onClick={send}>
        <HandCoins size={16} aria-hidden="true" />
        {t('treasury.send')}
      </Button>
      <p role="status" className="basis-full text-sm text-ink-300 empty:hidden">
        {sent && (
          <>
            {sent}{' '}
            <Link to="/dm/treasury" className="document-link">
              {t('treasury.open')}
            </Link>
          </>
        )}
      </p>
    </>
  );
}
