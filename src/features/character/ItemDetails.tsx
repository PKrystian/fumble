import { useId } from 'react';
import { Select } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import {
  ABILITY_KEYS,
  BONUS_CONDITIONS,
  BONUS_KEYS,
  CHARGE_RESETS,
  WEAPON_ABILITIES,
  type AbilityBonus,
  type AbilityKey,
  type BonusCondition,
  type ChargeReset,
  type InventoryItem,
  type ItemBonuses,
  type ItemCharges,
  type ItemPatch,
  type WeaponAbility,
  type WeaponStats,
} from './model';
import { NumberField, TextField } from './fields';

const EMPTY_WEAPON: WeaponStats = {
  damage: '1d6',
  damageType: '',
  ability: 'auto',
  ranged: false,
  finesse: false,
  proficient: true,
  range: '',
  properties: '',
  mastery: '',
};

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-8 items-center gap-2 text-sm text-ink-300">
      <input
        type="checkbox"
        className="accent-arcane-500"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1 text-sm">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <Select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

export function ItemDetails({
  item,
  containers,
  onPatch,
}: {
  item: InventoryItem;
  containers: InventoryItem[];
  onPatch: (patch: ItemPatch) => void;
}) {
  const { t } = useT();
  const key = (name: string) => `character.sheet.itemDetails.${name}`;
  const charges = item.charges;
  const weapon = item.weapon;
  const setBonus = (name: keyof ItemBonuses, value: number) => {
    const bonuses = { ...item.bonuses, [name]: value };
    if (!value) delete bonuses[name];
    onPatch({ bonuses: Object.keys(bonuses).length ? bonuses : undefined });
  };
  const raised = item.abilityBonuses?.[0];
  const setRaised = (bonus: AbilityBonus | undefined) => {
    const next = [...(bonus ? [bonus] : []), ...(item.abilityBonuses?.slice(1) ?? [])];
    onPatch({
      abilityBonuses: next.length ? next : undefined,
      ...(bonus && item.equipped === undefined ? { equipped: true } : {}),
    });
  };
  const setWeapon = (patch: Partial<WeaponStats>) =>
    onPatch({ weapon: { ...weapon!, ...patch } });

  return (
    <div className="flex flex-col gap-4 pt-2">
      <fieldset className="grid gap-2 grid-cols-1 sm:grid-cols-2">
        <legend className="field-label mb-1">{t(key('carrying'))}</legend>
        <NumberField
          label={t(key('weight'))}
          decimal
          value={item.weight ?? 0}
          min={0}
          max={9999}
          onChange={(weight) => onPatch({ weight: weight || undefined })}
        />
        <Choice
          label={t(key('inside'))}
          value={item.containerId ?? ''}
          options={[
            { value: '', label: t(key('notInside')) },
            ...containers.map((container) => ({
              value: container.id,
              label: container.name.trim() || t('character.sheet.rows.unnamed'),
            })),
          ]}
          onChange={(containerId) => onPatch({ containerId: containerId || undefined })}
        />
        <Check
          label={t(key('container'))}
          checked={Boolean(item.container)}
          onChange={(container) =>
            onPatch({ container: container || undefined, weightless: undefined })
          }
        />
        {item.container && (
          <Check
            label={t(key('weightless'))}
            checked={Boolean(item.weightless)}
            onChange={(weightless) => onPatch({ weightless: weightless || undefined })}
          />
        )}
        <Check
          label={t(key('consumable'))}
          checked={Boolean(item.consumable)}
          onChange={(consumable) => onPatch({ consumable: consumable || undefined })}
        />
      </fieldset>

      <fieldset className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(9.5rem,100%),1fr))]">
        <legend className="field-label mb-1">{t(key('charges'))}</legend>
        <NumberField
          label={t(key('maxCharges'))}
          value={charges?.max ?? 0}
          min={0}
          max={999}
          onChange={(max) =>
            onPatch({
              charges: max
                ? {
                    reset: 'dawn',
                    ...charges,
                    max,
                    used: Math.min(charges?.used ?? 0, max),
                  }
                : undefined,
            })
          }
        />
        {charges && (
          <>
            <Choice<ChargeReset>
              label={t(key('recharge'))}
              value={charges.reset}
              options={CHARGE_RESETS.map((value) => ({
                value,
                label: t(`character.sheet.itemDetails.resets.${value}`),
              }))}
              onChange={(reset) => onPatch({ charges: { ...charges, reset } })}
            />
            {charges.reset === 'dawn' && (
              <TextField
                label={t(key('regain'))}
                value={charges.regain ?? ''}
                placeholder={t(key('regainPlaceholder'))}
                onChange={(regain) => {
                  const next: ItemCharges = { ...charges };
                  if (regain.trim()) next.regain = regain;
                  else delete next.regain;
                  onPatch({ charges: next });
                }}
              />
            )}
          </>
        )}
      </fieldset>

      <fieldset className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(9.5rem,100%),1fr))]">
        <legend className="field-label mb-1">{t(key('bonuses'))}</legend>
        {BONUS_KEYS.map((name) => (
          <NumberField
            key={name}
            label={t(`character.sheet.itemDetails.bonus.${name}`)}
            value={item.bonuses?.[name] ?? 0}
            min={-10}
            max={10}
            onChange={(value) => setBonus(name, value)}
          />
        ))}
        {Boolean(item.bonuses?.ac) && (
          <Choice<BonusCondition | ''>
            label={t(key('bonusWhen'))}
            value={item.bonusWhen ?? ''}
            options={[
              { value: '', label: t(key('conditions.always')) },
              ...BONUS_CONDITIONS.map((value) => ({
                value,
                label: t(`character.sheet.itemDetails.conditions.${value}`),
              })),
            ]}
            onChange={(bonusWhen) => onPatch({ bonusWhen: bonusWhen || undefined })}
          />
        )}
        <p className="col-span-full text-xs text-ink-400">{t(key('bonusHint'))}</p>
      </fieldset>

      <fieldset className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(9.5rem,100%),1fr))]">
        <legend className="field-label mb-1">{t(key('abilityScore'))}</legend>
        <Choice<AbilityKey | ''>
          label={t(key('abilityChanged'))}
          value={raised?.ability ?? ''}
          options={[
            { value: '', label: t(key('abilityNone')) },
            ...ABILITY_KEYS.map((value) => ({
              value,
              label: t(`character.sheet.abilities.${value}`),
            })),
          ]}
          onChange={(ability) =>
            setRaised(ability ? { value: 2, ...raised, ability } : undefined)
          }
        />
        {raised && (
          <>
            <Choice<'add' | 'set'>
              label={t(key('abilityMode'))}
              value={raised.set ? 'set' : 'add'}
              options={(['add', 'set'] as const).map((value) => ({
                value,
                label: t(`character.sheet.itemDetails.abilityModes.${value}`),
              }))}
              onChange={(mode) =>
                setRaised({
                  ability: raised.ability,
                  value: mode === 'set' ? 19 : 2,
                  ...(mode === 'set' ? { set: true } : {}),
                })
              }
            />
            <NumberField
              label={t(key('abilityValue'))}
              value={raised.value}
              min={1}
              max={30}
              onChange={(value) => setRaised({ ...raised, value })}
            />
          </>
        )}
      </fieldset>

      {item.armorType && item.armorType !== 'shield' && (
        <fieldset className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(9.5rem,100%),1fr))]">
          <legend className="field-label mb-1">{t(key('armor'))}</legend>
          <NumberField
            label={t(key('strength'))}
            value={item.strength ?? 0}
            min={0}
            max={30}
            onChange={(strength) => onPatch({ strength: strength || undefined })}
          />
          <Check
            label={t(key('stealth'))}
            checked={Boolean(item.stealth)}
            onChange={(stealth) => onPatch({ stealth: stealth || undefined })}
          />
        </fieldset>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="field-label mb-1">{t(key('weapon'))}</legend>
        <Check
          label={t(key('isWeapon'))}
          checked={Boolean(weapon)}
          onChange={(on) =>
            onPatch(on ? { weapon: EMPTY_WEAPON, equipped: true } : { weapon: undefined })
          }
        />
        {weapon && (
          <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(9.5rem,100%),1fr))]">
            <TextField
              label={t(key('damage'))}
              value={weapon.damage}
              placeholder="1d8"
              onChange={(damage) => setWeapon({ damage })}
            />
            <TextField
              label={t(key('versatile'))}
              value={weapon.versatile ?? ''}
              placeholder="1d10"
              onChange={(versatile) => {
                const next: WeaponStats = { ...weapon, versatile };
                if (!versatile.trim()) delete next.versatile;
                onPatch({ weapon: next });
              }}
            />
            <TextField
              label={t(key('damageType'))}
              value={weapon.damageType}
              onChange={(damageType) => setWeapon({ damageType })}
            />
            <Choice<WeaponAbility>
              label={t(key('ability'))}
              value={weapon.ability}
              options={WEAPON_ABILITIES.map((value) => ({
                value,
                label:
                  value === 'auto'
                    ? t(key('abilityAuto'))
                    : t(`character.sheet.abilities.${value}`),
              }))}
              onChange={(ability) => setWeapon({ ability })}
            />
            <TextField
              label={t(key('range'))}
              value={weapon.range}
              onChange={(range) => setWeapon({ range })}
            />
            <TextField
              label={t(key('properties'))}
              value={weapon.properties}
              onChange={(properties) => setWeapon({ properties })}
            />
            <TextField
              label={t(key('mastery'))}
              value={weapon.mastery}
              onChange={(mastery) => setWeapon({ mastery })}
            />
            <div className="col-span-full flex flex-wrap gap-x-4">
              <Check
                label={t(key('proficient'))}
                checked={weapon.proficient}
                onChange={(proficient) => setWeapon({ proficient })}
              />
              <Check
                label={t(key('ranged'))}
                checked={weapon.ranged}
                onChange={(ranged) => setWeapon({ ranged })}
              />
              <Check
                label={t(key('finesse'))}
                checked={weapon.finesse}
                onChange={(finesse) => setWeapon({ finesse })}
              />
            </div>
          </div>
        )}
      </fieldset>
    </div>
  );
}
