import { useId, useState, type FormEvent } from 'react';
import { sortedDamageTypes } from '@/features/dice/damageOrder';
import { NumberField } from '@/features/character/fields';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select, TextInput } from '@/features/ui/primitives';
import { diceText } from '@/features/dice/diceText';
import { useT } from '@/i18n/useT';
import {
  type AttackInput,
  attackNumbers,
  DAMAGE_TYPES,
  type DamageType,
  DICE,
} from './attack';
import { type MonsterDraft, signed } from './model';

export function AttackDialog({
  draft,
  onAdd,
  onClose,
}: {
  draft: MonsterDraft;
  onAdd: (name: string, text: string) => void;
  onClose: () => void;
}) {
  const { t, locale } = useT();
  const formId = useId();
  const nameId = useId();
  const kindId = useId();
  const abilityId = useId();
  const dieId = useId();
  const typeId = useId();
  const [input, setInput] = useState<AttackInput>({
    name: '',
    ranged: false,
    ability: 'str',
    distance: 5,
    count: 1,
    die: 6,
    type: 'slashing',
  });
  const set = (patch: Partial<AttackInput>) =>
    setInput((current) => ({ ...current, ...patch }));
  const { bonus, average, dice } = attackNumbers(draft, input);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = t(
      input.ranged
        ? 'monsterBuilder.attack.rangedText'
        : 'monsterBuilder.attack.meleeText',
      {
        bonus,
        distance: input.distance,
        average,
        dice,
        type: t(`monsterBuilder.damageTypes.${input.type}`),
      },
    );
    onAdd(input.name.trim() || t('monsterBuilder.attack.defaultName'), text);
  };

  return (
    <FormDialog
      draft={input}
      title={t('monsterBuilder.attack.title')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary">
            {t('monsterBuilder.attack.add')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={nameId} className="field-label">
            {t('monsterBuilder.attack.name')}
          </label>
          <TextInput
            id={nameId}
            value={input.name}
            maxLength={100}
            placeholder={t('monsterBuilder.attack.defaultName')}
            onChange={(event) => set({ name: event.target.value })}
          />
        </div>
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={kindId} className="field-label">
              {t('monsterBuilder.attack.kind')}
            </label>
            <Select
              id={kindId}
              value={input.ranged ? 'ranged' : 'melee'}
              onChange={(event) => {
                const ranged = event.target.value === 'ranged';
                set({
                  ranged,
                  distance: ranged ? 80 : 5,
                  ability: ranged ? 'dex' : 'str',
                });
              }}
            >
              <option value="melee">{t('monsterBuilder.attack.melee')}</option>
              <option value="ranged">{t('monsterBuilder.attack.ranged')}</option>
            </Select>
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={abilityId} className="field-label">
              {t('monsterBuilder.attack.ability')}
            </label>
            <Select
              id={abilityId}
              value={input.ability}
              onChange={(event) =>
                set({ ability: event.target.value === 'dex' ? 'dex' : 'str' })
              }
            >
              <option value="str">{t('compendium.detail.abbrStr')}</option>
              <option value="dex">{t('compendium.detail.abbrDex')}</option>
            </Select>
          </div>
          <NumberField
            label={t(
              input.ranged
                ? 'monsterBuilder.attack.range'
                : 'monsterBuilder.attack.reach',
            )}
            value={input.distance}
            min={5}
            max={1000}
            onChange={(distance) => set({ distance })}
          />
          <NumberField
            label={t('monsterBuilder.attack.count')}
            value={input.count}
            min={1}
            max={20}
            onChange={(count) => set({ count })}
          />
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={dieId} className="field-label">
              {t('monsterBuilder.attack.die')}
            </label>
            <Select
              id={dieId}
              value={String(input.die)}
              onChange={(event) => set({ die: Number(event.target.value) })}
            >
              {DICE.map((die) => (
                <option key={die} value={die}>
                  {diceText(`d${die}`, locale)}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={typeId} className="field-label">
              {t('monsterBuilder.attack.damageType')}
            </label>
            <Select
              id={typeId}
              value={input.type}
              onChange={(event) => set({ type: event.target.value as DamageType })}
            >
              {sortedDamageTypes(
                DAMAGE_TYPES,
                (type) => t(`dice.damageTypes.${type}`),
                locale,
              ).map((type) => (
                <option key={type} value={type}>
                  {t(`dice.damageTypes.${type}`)}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <p role="status" className="text-sm text-ink-300">
          {t('monsterBuilder.attack.preview', {
            bonus: signed(bonus),
            average,
            dice: diceText(dice, locale),
          })}
        </p>
      </form>
    </FormDialog>
  );
}
