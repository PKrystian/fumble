import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { MonsterEntry } from '@/data/compendium/types';
import { NumberField } from '@/features/character/fields';
import { getCategory } from '@/features/compendium/categories';
import { applyContentMode } from '@/features/compendium/contentFilter';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import { useLocalizedData } from '@/features/generators/useLocalizedData';
import { useContentModeStore } from '@/features/ui/contentModeStore';
import { Button, SearchField, ToggleChip } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { SelectField } from './Fields';
import { loadWeapons, monsterAttacks, weaponAttack } from './importers';
import { useDprStore } from './store';

const bestiary = getCategory('bestiary')!;

type Notify = (text: string, tone: 'success' | 'error') => void;

function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');
}

function MonsterImport({ notify }: { notify: Notify }) {
  const { t } = useT();
  const [retry, setRetry] = useState(0);
  const { status, items } = useCategoryItems(bestiary, true, undefined, undefined, retry);
  const [query, setQuery] = useState('');
  const monsters = useMemo(
    () =>
      (items as MonsterEntry[]).filter(
        (item) => !item.hidden && Array.isArray(item.actions),
      ),
    [items],
  );
  const needle = fold(query.trim());
  const results = needle
    ? monsters
        .filter(
          (item) =>
            fold(item.name).includes(needle) ||
            fold(item.englishName ?? '').includes(needle),
        )
        .slice(0, 8)
    : [];

  const add = async (monster: MonsterEntry) => {
    const english = await (bestiary.load() as Promise<MonsterEntry[]>).then(
      (list) => list.find((item) => item.id === monster.id),
      () => undefined,
    );
    const attacks = monsterAttacks(monster, english);
    if (!attacks.length) {
      notify(t('dpr.import.monsterEmpty', { name: monster.name }), 'error');
      return;
    }
    const added = useDprStore.getState().addAttacks(attacks);
    notify(
      added
        ? t('dpr.import.monsterAdded', { name: monster.name, count: added })
        : t('dpr.attacks.limit'),
      added ? 'success' : 'error',
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <DataStatusNotice status={status} retry={() => setRetry((value) => value + 1)} />
      {status === 'ready' && (
        <>
          <SearchField
            label={t('dpr.import.monsterSearch')}
            placeholder={t('dpr.import.monsterSearch')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onClear={() => setQuery('')}
            clearLabel={t('common.clearSearch')}
          />
          {needle && results.length === 0 && (
            <p className="text-sm text-ink-300">{t('dpr.import.monsterNone')}</p>
          )}
          {results.length > 0 && (
            <ul className="flex flex-col gap-1">
              {results.map((monster) => (
                <li key={monster.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 text-sm text-ink-200">
                    <span className="font-semibold text-ink-50">{monster.name}</span>{' '}
                    <span className="text-ink-400">
                      {t('dpr.import.monsterMeta', {
                        cr: monster.cr,
                        source: monster.source,
                      })}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    aria-label={t('dpr.import.monsterAdd', {
                      name: monster.name,
                      source: monster.source,
                    })}
                    onClick={() => void add(monster)}
                  >
                    {t('dpr.import.add')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function WeaponImport({ notify }: { notify: Notify }) {
  const { t, locale } = useT();
  const state = useLocalizedData(loadWeapons);
  const mode = useContentModeStore((value) => value.mode);
  const weapons = useMemo(
    () =>
      applyContentMode(state.data ?? [], mode).sort((a, b) =>
        a.name.localeCompare(b.name, locale),
      ),
    [state.data, mode, locale],
  );
  const [picked, setPicked] = useState('longsword');
  const [ability, setAbility] = useState(3);
  const [proficiency, setProficiency] = useState(2);
  const [magic, setMagic] = useState(0);
  const weapon = weapons.find((item) => item.id === picked) ?? weapons[0];

  const add = () => {
    const attack = weaponAttack(weapon!, ability, proficiency, magic);
    const added = useDprStore.getState().addAttacks([attack]);
    notify(
      added ? t('dpr.import.weaponAdded', { name: attack.name }) : t('dpr.attacks.limit'),
      added ? 'success' : 'error',
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <DataStatusNotice status={state.status} retry={state.retry} />
      {state.status === 'ready' && weapon && (
        <>
          <SelectField
            label={t('dpr.import.weapon')}
            value={weapon.id}
            onChange={setPicked}
          >
            {weapons.map((item) => (
              <option key={item.id} value={item.id}>
                {t('dpr.import.weaponOption', { name: item.name, dice: item.dice })}
              </option>
            ))}
          </SelectField>
          <div className="grid gap-3 sm:grid-cols-3">
            <NumberField
              label={t('dpr.import.ability')}
              value={ability}
              min={-5}
              max={10}
              onChange={setAbility}
            />
            <NumberField
              label={t('dpr.import.proficiency')}
              value={proficiency}
              min={0}
              max={10}
              onChange={setProficiency}
            />
            <NumberField
              label={t('dpr.import.magic')}
              value={magic}
              min={0}
              max={3}
              onChange={setMagic}
            />
          </div>
          <Button className="self-start" onClick={add}>
            <Plus size={16} aria-hidden="true" /> {t('dpr.import.weaponAdd')}
          </Button>
        </>
      )}
    </div>
  );
}

export function ImportPanel({ notify }: { notify: Notify }) {
  const { t } = useT();
  const [open, setOpen] = useState<'monster' | 'weapon' | null>(null);
  return (
    <section className={panelClass('flex flex-col gap-3 p-4')}>
      <h2 className="text-lg font-semibold text-ink-50">{t('dpr.import.title')}</h2>
      <p className="text-sm text-ink-300">{t('dpr.import.description')}</p>
      <div className="flex flex-wrap gap-2">
        {(['monster', 'weapon'] as const).map((key) => (
          <ToggleChip
            key={key}
            active={open === key}
            onClick={() => setOpen((current) => (current === key ? null : key))}
          >
            {t(`dpr.import.${key}Tab`)}
          </ToggleChip>
        ))}
      </div>
      {open === 'monster' && <MonsterImport notify={notify} />}
      {open === 'weapon' && <WeaponImport notify={notify} />}
    </section>
  );
}
