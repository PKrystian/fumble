import { useMemo, useState } from 'react';
import { Dices, ExternalLink } from 'lucide-react';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { SendToTreasury } from '@/features/treasury/SendToTreasury';
import { useContentModeStore } from '@/features/ui/contentModeStore';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { tierForLevel } from './loot';
import type { LootReward, LootResult } from './lootData';
import { displayLootItem } from './lootFiles';
import { generateLoot, lootCatalog } from './lootGenerator';
import { useLootStore } from './lootStore';

export interface LootParty {
  size: number;
  level: number;
}

function LootRoller({ party, name }: { party: LootParty | null; name: string }) {
  const { t, locale } = useT();
  const [retryKey, setRetryKey] = useState(0);
  const { status, items } = useCategoryItems(
    getCategory('items'),
    false,
    undefined,
    undefined,
    retryKey,
  );
  const catalog = useMemo(() => lootCatalog(items), [items]);
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const edition = useContentModeStore((state) => state.mode);
  const blocked = useLootStore((state) => state.blocked);
  const [result, setResult] = useState<LootResult | null>(null);
  const [failed, setFailed] = useState(false);

  const roll = (reward: LootReward) => {
    try {
      const generated = generateLoot(catalog.valid, {
        mode: 'party',
        reward,
        tierId: tierForLevel(party!.level).id,
        partySize: party!.size,
        partyLevel: party!.level,
        party: [],
        edition,
        includeUnknown: false,
      });
      const named = { ...generated, name: name.trim() };
      useLootStore.getState().addResult(named);
      setResult(named);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  const disabled = status !== 'ready' || !party || blocked;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-300">
        {party
          ? t('encounter.loot.hint', {
              tier: tierForLevel(party.level).id,
              level: party.level,
            })
          : t('encounter.loot.needsParty')}
      </p>
      {status === 'loading' && (
        <p role="status" className="text-sm text-ink-300">
          {t('common.loading')}
        </p>
      )}
      {status === 'error' && (
        <div
          role="alert"
          className="notice notice-error flex flex-wrap items-center gap-2"
        >
          <span>{t('encounter.loot.loadError')}</span>
          <Button size="sm" onClick={() => setRetryKey((value) => value + 1)}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={disabled} onClick={() => roll('minor')}>
          <Dices size={16} aria-hidden="true" />
          {t('encounter.loot.individual')}
        </Button>
        <Button disabled={disabled} onClick={() => roll('major')}>
          <Dices size={16} aria-hidden="true" />
          {t('encounter.loot.hoard')}
        </Button>
      </div>
      {failed && (
        <p role="alert" className="notice notice-error">
          {t('dm.loot.rollError')}
        </p>
      )}
      {result && (
        <div aria-live="polite" className="flex flex-col gap-2 text-sm">
          <p className="font-semibold text-ink-50">
            {t('encounter.loot.coins', {
              gold: result.gold.toLocaleString(locale),
              unit: t('dm.loot.goldUnit'),
            })}
            {result.gemCount > 0 &&
              ` ${t('encounter.loot.gems', {
                count: result.gemCount,
                value: result.gemValue.toLocaleString(locale),
                unit: t('dm.loot.goldUnit'),
              })}`}
          </p>
          {result.items.length > 0 ? (
            <ul className="list-disc pl-5 text-ink-200">
              {result.items.map((row, index) => (
                <li key={`${row.item.id}-${index}`}>
                  {displayLootItem(row.item, byId, locale).name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-400">{t('dm.loot.noItems')}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <SendToTreasury key={result.id} result={result} catalog={byId} />
            <Link to="/dm/loot" className="back-link mb-0">
              <ExternalLink size={14} aria-hidden="true" />
              {t('encounter.loot.openGenerator')}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export function EncounterLoot({
  party,
  name,
}: {
  party: LootParty | null;
  name: string;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <details
      className={panelClass('p-4 sm:p-5')}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold text-ink-50">
        {t('encounter.loot.title')}
      </summary>
      {open && (
        <div className="mt-3">
          <LootRoller party={party} name={name} />
        </div>
      )}
    </details>
  );
}
