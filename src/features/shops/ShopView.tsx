import { Minus, Plus, ShoppingBag, SquareStack } from 'lucide-react';
import { useMemo, useState } from 'react';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import { spellSchoolLabel } from '@/features/compendium/filterValues';
import { Button, IconButton, SearchField, Select } from '@/features/ui/primitives';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import type { ShopCatalog } from './catalog';
import { formatPrice, type Shop, type StockLine } from './model';
import { FitTable } from '@/features/ui/FitTable';

const GROUP_ORDER = [
  'magic',
  'potions',
  'supplies',
  'weapons',
  'armor',
  'gear',
  'tools',
  'food',
  'lodging',
  'meals',
  'specials',
  'drinks',
];

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').toLowerCase();
}

export function ShopView({
  shop,
  catalog,
  onQuantity,
  onBuy,
}: {
  shop: Shop;
  catalog: ShopCatalog | null;
  onQuantity: (line: number, quantity: number) => void;
  onBuy: (line: number, name: string) => void;
}) {
  const { t, locale } = useT();
  const [classFilter, setClassFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [query, setQuery] = useState('');
  const coins = {
    gp: t('shops.coins.gp'),
    sp: t('shops.coins.sp'),
    cp: t('shops.coins.cp'),
  };
  const price = (cp: number) => formatPrice(cp, coins, locale);
  const names = useMemo(
    () =>
      new Map<string, string>([
        ...(catalog?.items ?? []).map((item) => [`item:${item.id}`, item.name] as const),
        ...(catalog?.spells ?? []).map(
          (spell) => [`spell:${spell.id}`, spell.name] as const,
        ),
      ]),
    [catalog],
  );
  const classNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const spell of catalog?.spells ?? [])
      spell.classes.forEach((name, index) =>
        map.set(name, spell.localizedClasses[index]!),
      );
    return map;
  }, [catalog]);
  const nameOf = (line: StockLine) => names.get(`${line.kind}:${line.id}`) ?? line.name;
  const scrolls = shop.settings.kind === 'scrolls';
  const services = shop.settings.kind === 'tavern';

  const detail = (line: StockLine) => {
    if (line.kind === 'spell') {
      const school = spellSchoolLabel(line.school!, locale);
      return line.level === 0
        ? t('compendium.detail.cantrip', { school })
        : t('compendium.detail.levelSchool', { level: line.level!, school });
    }
    return line.rarity ? localizeCompendiumValue(line.rarity, locale, 'rarity')! : '';
  };

  const rows = shop.lines
    .map((line, index) => ({ line, index }))
    .filter(
      ({ line }) =>
        !scrolls ||
        ((!classFilter || line.classes?.includes(classFilter)) &&
          (!levelFilter || line.level === Number(levelFilter)) &&
          fold(nameOf(line)).includes(fold(query.trim()))),
    );
  const groups = scrolls
    ? rows.length
      ? [{ group: 'scrolls', rows }]
      : []
    : GROUP_ORDER.flatMap((group) => {
        const list = rows.filter((row) => row.line.group === group);
        return list.length ? [{ group, rows: list }] : [];
      });
  const scrollClasses = [
    ...new Set(shop.lines.flatMap((line) => line.classes ?? [])),
  ].sort((a, b) =>
    (classNames.get(a) ?? a).localeCompare(classNames.get(b) ?? b, locale),
  );
  const scrollLevels = [...new Set(shop.lines.map((line) => line.level ?? 0))].sort(
    (a, b) => a - b,
  );

  return (
    <article className={panelClass('flex flex-col gap-5 p-4 sm:p-6')}>
      <header className="flex flex-col gap-2">
        <h2 className="font-display text-2xl font-bold text-ink-50">{shop.name}</h2>
        <p className="text-sm text-ink-400">
          {t('shops.view.meta', {
            kind: t(`shops.kinds.${shop.settings.kind}`),
            settlement: t(`shops.settlements.${shop.settings.settlement}`),
            level: shop.settings.level,
          })}
        </p>
        <p className="text-ink-200">{shop.description}</p>
        <p className="text-sm text-ink-300">
          {t('shops.view.keeper', { name: shop.keeper, trait: shop.trait })}
        </p>
      </header>

      {scrolls && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink-300">{t('shops.scrolls.note')}</p>
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
            <SearchField
              label={t('shops.scrolls.search')}
              placeholder={t('shops.scrolls.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onClear={() => setQuery('')}
              clearLabel={t('common.clearSearch')}
            />
            <Select
              aria-label={t('shops.scrolls.class')}
              value={classFilter}
              onChange={(event) => setClassFilter(event.target.value)}
            >
              <option value="">{t('shops.scrolls.anyClass')}</option>
              {scrollClasses.map((name) => (
                <option key={name} value={name}>
                  {classNames.get(name) ?? name}
                </option>
              ))}
            </Select>
            <Select
              aria-label={t('shops.scrolls.level')}
              value={levelFilter}
              onChange={(event) => setLevelFilter(event.target.value)}
            >
              <option value="">{t('shops.scrolls.anyLevel')}</option>
              {scrollLevels.map((level) => (
                <option key={level} value={level}>
                  {level === 0
                    ? t('shops.scrolls.cantrip')
                    : t('shops.scrolls.levelOption', { level })}
                </option>
              ))}
            </Select>
          </div>
          {rows.length > 0 && (
            <Link
              to={{
                pathname: '/spell-cards',
                search: `spells=${rows.map(({ line }) => line.id).join(',')}`,
              }}
              className={buttonClass({ size: 'sm', className: 'self-start' })}
            >
              <SquareStack size={16} aria-hidden="true" /> {t('shops.scrolls.cards')}
            </Link>
          )}
        </div>
      )}

      {shop.settings.kind === 'magic' && (
        <p className="text-sm text-ink-300">{t('shops.view.magicNote')}</p>
      )}

      {groups.length === 0 && (
        <p className="text-sm text-ink-300">{t('shops.view.empty')}</p>
      )}

      {groups.map(({ group, rows: list }) => (
        <section key={group} className="flex flex-col gap-2">
          <h3 className="section-title">{t(`shops.groups.${group}`)}</h3>
          <FitTable tableClassName="w-full text-sm">
            <thead>
              <tr>
                <th scope="col">
                  {t(services ? 'shops.view.offer' : 'shops.view.item')}
                </th>
                {!services && <th scope="col">{t('shops.view.details')}</th>}
                <th scope="col">{t('shops.view.price')}</th>
                {scrolls && <th scope="col">{t('shops.scrolls.copy')}</th>}
                {!services && <th scope="col">{t('shops.view.stock')}</th>}
                <th scope="col">
                  <span className="sr-only">{t('shops.view.buy')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map(({ line, index }) => {
                const name = nameOf(line);
                return (
                  <tr key={`${line.id}-${index}`}>
                    <td>
                      {line.kind === 'service' ? (
                        name
                      ) : (
                        <Link
                          to={`/compendium/${line.kind === 'spell' ? 'spells' : 'items'}/${line.id}`}
                          className="text-arcane-300 underline"
                        >
                          {name}
                        </Link>
                      )}
                    </td>
                    {!services && <td className="text-ink-300">{detail(line)}</td>}
                    <td className="whitespace-nowrap tabular-nums">
                      {price(line.price)}
                    </td>
                    {scrolls && (
                      <td className="whitespace-nowrap tabular-nums text-ink-300">
                        {line.level
                          ? t('shops.scrolls.copyCost', {
                              hours: line.level * 2,
                              price: price(line.level * 5000),
                            })
                          : '-'}
                      </td>
                    )}
                    {!services && (
                      <td>
                        <div className="flex items-center gap-1">
                          <IconButton
                            label={t('shops.view.fewer', { name })}
                            variant="ghost"
                            size="sm"
                            disabled={line.quantity === 0}
                            onClick={() => onQuantity(index, line.quantity - 1)}
                          >
                            <Minus size={16} aria-hidden="true" />
                          </IconButton>
                          <span className="min-w-8 text-center tabular-nums">
                            {line.quantity || t('shops.view.soldOut')}
                          </span>
                          <IconButton
                            label={t('shops.view.more', { name })}
                            variant="ghost"
                            size="sm"
                            onClick={() => onQuantity(index, line.quantity + 1)}
                          >
                            <Plus size={16} aria-hidden="true" />
                          </IconButton>
                        </div>
                      </td>
                    )}
                    <td>
                      <Button
                        size="sm"
                        aria-label={t('shops.view.buyNamed', { name })}
                        disabled={!services && line.quantity === 0}
                        onClick={() => onBuy(index, name)}
                      >
                        <ShoppingBag size={16} aria-hidden="true" />
                        {t('shops.view.buy')}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </FitTable>
        </section>
      ))}

      {shop.tavern && (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-3">
          <section className="flex flex-col gap-2">
            <h3 className="section-title">{t('shops.tavern.entertainment')}</h3>
            <p className="text-sm text-ink-200">{shop.tavern.entertainment}</p>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="section-title">{t('shops.tavern.patrons')}</h3>
            <ul className="list-disc pl-5 text-sm text-ink-200">
              {shop.tavern.patrons.map((patron) => (
                <li key={patron}>{patron}</li>
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="section-title">{t('shops.tavern.rumors')}</h3>
            <ul className="list-disc pl-5 text-sm text-ink-200">
              {shop.tavern.rumors.map((rumor) => (
                <li key={rumor}>{rumor}</li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </article>
  );
}
