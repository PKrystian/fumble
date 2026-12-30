import { Dices, Save, Trash2 } from 'lucide-react';
import { type ReactNode, useId, useMemo, useState } from 'react';
import { NumberField } from '@/features/character/fields';
import { applyContentMode } from '@/features/compendium/contentFilter';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import { useLocalizedData } from '@/features/generators/useLocalizedData';
import { useContentFilter } from '@/features/campaign/store';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, IconButton, Select } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { BuyDialog } from './BuyDialog';
import { loadFlavor, loadShopCatalog } from './catalog';
import { generateShop } from './generate';
import {
  PRICE_LEVELS,
  SETTLEMENTS,
  SHOP_KINDS,
  type Shop,
  type ShopSettings,
  THEMES,
} from './model';
import { ShopView } from './ShopView';
import { useShopsStore } from './store';
import { ShareButton } from '@/features/share/ShareButton';
import { useSearchParams } from 'react-router-dom';

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1 text-sm">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <Select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </Select>
    </div>
  );
}

export function ShopsPage() {
  const { t } = useT();
  useSeo(t('shops.title'), t('shops.seoDescription'));
  const catalogState = useLocalizedData(loadShopCatalog);
  const flavorState = useLocalizedData(loadFlavor);
  const mode = useContentFilter();
  const saved = useShopsStore((state) => state.shops);
  const [searchParams] = useSearchParams();
  const [settings, setSettings] = useState<ShopSettings>({
    kind: 'magic',
    settlement: 'town',
    level: 5,
    theme: 'none',
    prices: 'fair',
  });
  const [draft, setDraft] = useState<Shop | null>(null);
  const [openId, setOpenId] = useState<string | null>(searchParams.get('shop'));
  const [message, setMessage] = useState<{
    text: string;
    tone: 'success' | 'error';
  } | null>(null);
  const [buying, setBuying] = useState<{ line: number; name: string } | null>(null);
  const catalog = useMemo(
    () =>
      catalogState.data && {
        items: applyContentMode(catalogState.data.items, mode),
        spells: applyContentMode(catalogState.data.spells, mode),
        entries: catalogState.data.entries,
      },
    [catalogState.data, mode],
  );
  const status =
    catalogState.status === 'error' || flavorState.status === 'error'
      ? 'error'
      : catalogState.status === 'ready' && flavorState.status === 'ready'
        ? 'ready'
        : 'loading';
  const openSaved = saved.find((shop) => shop.id === openId);
  const shop = openSaved ?? draft;
  const set = (patch: Partial<ShopSettings>) =>
    setSettings((current) => ({ ...current, ...patch }));

  const generate = () => {
    const next = generateShop(
      settings,
      catalog!,
      flavorState.data!,
      {
        lodging: (tier) =>
          t('shops.tavern.lodging', { tier: t(`shops.tavern.tiers.${tier}`) }),
        meal: (tier) =>
          t('shops.tavern.meal', { tier: t(`shops.tavern.mealTiers.${tier}`) }),
        drink: (key) => t(`shops.tavern.drinks.${key}`),
      },
      { id: crypto.randomUUID(), now: Date.now(), classic: mode.mode === '2014' },
    );
    setDraft(next);
    setOpenId(null);
    setMessage(null);
  };

  const save = () => {
    const ok = useShopsStore.getState().save(shop!);
    setMessage(
      ok
        ? { text: t('shops.saved', { name: shop!.name }), tone: 'success' }
        : { text: t('shops.saveLimit'), tone: 'error' },
    );
    if (ok) {
      setOpenId(shop!.id);
      setDraft(null);
    }
  };

  const remove = async (target: Shop) => {
    if (
      !(await confirmDialog(t('shops.list.deleteConfirm', { name: target.name }), {
        tone: 'danger',
        confirmLabel: t('common.delete'),
        initialFocus: 'cancel',
      }))
    )
      return;
    useShopsStore.getState().remove(target.id);
    if (openId === target.id) setOpenId(null);
    setMessage({ text: t('shops.list.deleted', { name: target.name }), tone: 'success' });
  };

  const quantity = (line: number, value: number) => {
    if (openSaved) {
      useShopsStore.getState().setQuantity(openSaved.id, line, value);
      return;
    }
    setDraft(
      (current) =>
        current && {
          ...current,
          lines: current.lines.map((item, index) =>
            index === line
              ? { ...item, quantity: Math.max(0, Math.min(999, value)) }
              : item,
          ),
        },
    );
  };

  return (
    <div className="page-shell">
      <header className="mb-6 sm:mb-8">
        <h1 className="page-title">{t('shops.title')}</h1>
        <p className="page-description">{t('shops.description')}</p>
      </header>

      <div className="grid items-start gap-6 grid-cols-1 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <section className={panelClass('flex flex-col gap-4 p-4')}>
            <h2 className="panel-title">{t('shops.settings.title')}</h2>
            <SelectField
              label={t('shops.settings.kind')}
              value={settings.kind}
              onChange={(kind) => set({ kind: kind as ShopSettings['kind'] })}
            >
              {SHOP_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`shops.kinds.${kind}`)}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={t('shops.settings.settlement')}
              value={settings.settlement}
              onChange={(settlement) =>
                set({ settlement: settlement as ShopSettings['settlement'] })
              }
            >
              {SETTLEMENTS.map((settlement) => (
                <option key={settlement} value={settlement}>
                  {t(`shops.settlements.${settlement}`)}
                </option>
              ))}
            </SelectField>
            <NumberField
              label={t('shops.settings.level')}
              value={settings.level}
              min={1}
              max={20}
              onChange={(level) => set({ level })}
            />
            <SelectField
              label={t('shops.settings.theme')}
              value={settings.theme}
              onChange={(theme) => set({ theme: theme as ShopSettings['theme'] })}
            >
              {THEMES.map((theme) => (
                <option key={theme} value={theme}>
                  {t(`shops.themes.${theme}`)}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={t('shops.settings.prices')}
              value={settings.prices}
              onChange={(prices) => set({ prices: prices as ShopSettings['prices'] })}
            >
              {PRICE_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {t(`shops.prices.${level}`)}
                </option>
              ))}
            </SelectField>
            <DataStatusNotice
              status={status}
              retry={() => {
                catalogState.retry();
                flavorState.retry();
              }}
            />
            <Button variant="primary" disabled={status !== 'ready'} onClick={generate}>
              <Dices size={16} aria-hidden="true" /> {t('shops.settings.generate')}
            </Button>
          </section>

          <section className={panelClass('flex flex-col gap-3 p-4')}>
            <h2 className="panel-title">{t('shops.list.title')}</h2>
            {saved.length === 0 ? (
              <p className="text-sm text-ink-300">{t('shops.list.empty')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {saved.map((item) => (
                  <li key={item.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-pressed={item.id === openId}
                      className="selection-row min-w-0 flex-1"
                      onClick={() => {
                        setOpenId(item.id);
                        setMessage(null);
                      }}
                    >
                      <span className="block truncate font-semibold">{item.name}</span>
                      <span className="block text-xs font-normal text-ink-400">
                        {t(`shops.kinds.${item.settings.kind}`)}
                      </span>
                    </button>
                    <IconButton
                      variant="remove"
                      label={t('shops.list.delete', { name: item.name })}
                      size="sm"
                      onClick={() => void remove(item)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {message && (
            <div
              role={message.tone === 'error' ? 'alert' : 'status'}
              className={`notice ${message.tone === 'error' ? 'notice-error' : 'notice-success'}`}
            >
              {message.text}
            </div>
          )}
          {shop ? (
            <>
              <div className="flex flex-wrap gap-2">
                {!openSaved && (
                  <Button onClick={save}>
                    <Save size={16} aria-hidden="true" /> {t('shops.save')}
                  </Button>
                )}
                <ShareButton entry={{ kind: 'shop', data: shop }} />
              </div>
              <ShopView
                key={shop.id}
                shop={shop}
                catalog={catalog}
                onQuantity={quantity}
                onBuy={(line, name) => {
                  setMessage(null);
                  setBuying({ line, name });
                }}
              />
              {buying && shop.lines[buying.line] && (
                <BuyDialog
                  line={shop.lines[buying.line]!}
                  name={buying.name}
                  entries={catalogState.data?.entries}
                  onClose={() => setBuying(null)}
                  onBought={(text, count) => {
                    const { kind, quantity: stock } = shop.lines[buying.line]!;
                    if (kind !== 'service') quantity(buying.line, stock - count);
                    setBuying(null);
                    setMessage({ text, tone: 'success' });
                  }}
                />
              )}
            </>
          ) : (
            <p className={panelClass('p-6 text-sm text-ink-300')}>
              {t('shops.view.start')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
