import { CURRENCY_KEYS, type Currency } from '@/features/character/model';
import type { LootBundle } from './model';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

export function coinText(coins: Currency, t: Translate, locale: string): string {
  return CURRENCY_KEYS.filter((key) => coins[key] > 0)
    .map((key) => `${coins[key].toLocaleString(locale)} ${t(`treasury.short.${key}`)}`)
    .join(', ');
}

export function bundleText(
  bundle: Omit<LootBundle, 'name'>,
  t: Translate,
  locale: string,
): string {
  return [
    coinText(bundle.coins, t, locale),
    ...bundle.items.map((item) =>
      item.quantity > 1 ? `${item.quantity} x ${item.name}` : item.name,
    ),
  ]
    .filter(Boolean)
    .join(', ');
}
