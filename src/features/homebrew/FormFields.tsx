import { sortedDamageTypes } from '@/features/dice/damageOrder';
import { diceText, plainDice } from '@/features/dice/diceText';
import {
  createContext,
  useContext,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, IconButton, Select, TextInput } from '@/features/ui/primitives';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import { useLocalizedData } from '@/features/generators/useLocalizedData';
import { inputClass, panelClass } from '@/features/ui/styles';
import {
  itemPropertyLabel,
  itemRarityLabel,
  itemTypeLabel,
  spellSchoolLabel,
} from '@/features/compendium/filterValues';
import { classFilterLabel } from '@/features/compendium/classNames';
import { SUPPORTED_LOCALES, type Locale } from '@/i18n/locales';
import { sortedByLabel } from '@/i18n/sortedByLabel';
import { useT } from '@/i18n/useT';
import {
  ABILITIES,
  BACKGROUND_ABILITY_COUNT,
  BACKGROUND_OPTION_B_GOLD,
  BACKGROUND_SKILL_COUNT,
  blankForm,
  CREATURE_TYPES,
  formText,
  MAX_DARKVISION,
  MAX_EQUIPMENT,
  MAX_GOLD,
  MAX_SKILL_CHOICES,
  MAX_SPEED,
  MAX_TRAITS,
  SKILL_IDS,
  SPECIES_SIZES,
  ARMOR_TRAINING,
  CASTING_ABILITIES,
  CASTING_KINDS,
  HIT_DICE,
  MAX_CANTRIPS,
  MAX_CLASS_FEATURES,
  MAX_CLASS_SKILLS,
  WEAPON_TRAINING,
  type BackgroundForm,
  type ClassForm,
  type SpeciesForm,
  CASTING_TIMES,
  CHARGE_REGAIN,
  CHARGE_RESETS,
  COINS,
  CONCENTRATION_DURATIONS,
  DAMAGE_DICE,
  DAMAGE_TYPES,
  DURATIONS,
  FEAT_CATEGORIES,
  hasArmorClass,
  isWeapon,
  ITEM_RARITIES,
  ITEM_TYPES,
  MASTERIES,
  MAX_BONUS,
  MAX_CHARGES,
  MAX_FORM_NAME,
  MAX_FORM_TEXT,
  MAX_NUMBER,
  normalizeForm,
  RANGE_KINDS,
  SPELL_CLASSES,
  SPELL_SCHOOLS,
  WEAPON_CATEGORIES,
  WEAPON_PROPERTIES,
  type FeatForm,
  type HomebrewForm,
  type HomebrewFormKind,
  type ItemForm,
  type SpellForm,
  type Texts,
} from './forms';
import { useHomebrewStore, type HomebrewImportedEntry } from './store';
import { homebrewOriginFeats, loadOriginFeats } from './originFeats';

type Save = (
  write: () => string | boolean,
  name: string,
  subclass?: boolean,
) => Promise<void>;

type NumberField =
  | 'rangeFeet'
  | 'weight'
  | 'value'
  | 'normalRange'
  | 'longRange'
  | 'ac'
  | 'bonusAc'
  | 'bonusWeapon'
  | 'bonusSave'
  | 'charges'
  | 'walk'
  | 'fly'
  | 'swim'
  | 'climb'
  | 'darkvision'
  | 'gold'
  | 'goldB';

const NUMBER_LIMITS: Record<
  NumberField,
  { min: number; max: number; integer: boolean; optional: boolean; label: string }
> = {
  rangeFeet: {
    min: 5,
    max: MAX_NUMBER,
    integer: true,
    optional: false,
    label: 'rangeFeet',
  },
  weight: { min: 0, max: MAX_NUMBER, integer: false, optional: true, label: 'weight' },
  value: { min: 0, max: MAX_NUMBER, integer: false, optional: true, label: 'price' },
  normalRange: {
    min: 5,
    max: MAX_NUMBER,
    integer: true,
    optional: true,
    label: 'normalRange',
  },
  longRange: {
    min: 5,
    max: MAX_NUMBER,
    integer: true,
    optional: true,
    label: 'longRange',
  },
  ac: { min: 0, max: 30, integer: true, optional: true, label: 'armorClass' },
  bonusAc: { min: 0, max: MAX_BONUS, integer: true, optional: false, label: 'bonusAc' },
  bonusWeapon: {
    min: 0,
    max: MAX_BONUS,
    integer: true,
    optional: false,
    label: 'bonusWeapon',
  },
  bonusSave: {
    min: 0,
    max: MAX_BONUS,
    integer: true,
    optional: false,
    label: 'bonusSave',
  },
  charges: { min: 0, max: MAX_CHARGES, integer: true, optional: false, label: 'charges' },
  walk: { min: 0, max: MAX_SPEED, integer: true, optional: false, label: 'walk' },
  fly: { min: 0, max: MAX_SPEED, integer: true, optional: false, label: 'fly' },
  swim: { min: 0, max: MAX_SPEED, integer: true, optional: false, label: 'swim' },
  climb: { min: 0, max: MAX_SPEED, integer: true, optional: false, label: 'climb' },
  darkvision: {
    min: 0,
    max: MAX_DARKVISION,
    integer: true,
    optional: false,
    label: 'darkvision',
  },
  gold: { min: 0, max: MAX_GOLD, integer: true, optional: false, label: 'gold' },
  goldB: { min: 0, max: MAX_GOLD, integer: true, optional: false, label: 'goldB' },
};

function numberFields(form: HomebrewForm): Partial<Record<NumberField, string>> {
  const text = (value: number | null) => (value === null ? '' : String(value));
  if (form.kind === 'spell') return { rangeFeet: String(form.rangeFeet) };
  if (form.kind === 'item')
    return {
      weight: text(form.weight),
      value: text(form.value),
      normalRange: text(form.normalRange),
      longRange: text(form.longRange),
      ac: text(form.ac),
      bonusAc: String(form.bonusAc),
      bonusWeapon: String(form.bonusWeapon),
      bonusSave: String(form.bonusSave),
      charges: String(form.charges),
    };
  if (form.kind === 'species')
    return {
      walk: String(form.walk),
      fly: String(form.fly),
      swim: String(form.swim),
      climb: String(form.climb),
      darkvision: String(form.darkvision),
    };
  if (form.kind === 'background') return { gold: String(form.gold) };
  if (form.kind === 'class')
    return { gold: String(form.gold), goldB: String(form.goldB) };
  return {};
}

export function FormFields({
  kind,
  entry,
  id,
  fieldPrefix,
  errorId,
  onChange,
  onInvalid,
  save,
}: {
  kind: HomebrewFormKind;
  entry?: HomebrewImportedEntry | undefined;
  id: string;
  fieldPrefix: string;
  errorId: string | undefined;
  onChange: () => void;
  onInvalid: (problems: { message: string; field: string }[]) => void;
  save: Save;
}) {
  const { t, locale } = useT();
  const base = entry?.baseLocale ?? locale;
  const [form, setForm] = useState<HomebrewForm>(() => entry?.form ?? blankForm(kind));
  const [numbers, setNumbers] = useState(() => numberFields(form));
  const [lang, setLang] = useState<Locale>(base);
  const patch = (
    next:
      | Partial<SpellForm>
      | Partial<ItemForm>
      | Partial<FeatForm>
      | Partial<SpeciesForm>
      | Partial<BackgroundForm>
      | Partial<ClassForm>,
  ) => {
    setForm((current) => ({ ...current, ...next }) as HomebrewForm);
    onChange();
  };
  const setNumber = (field: NumberField, value: string) => {
    setNumbers((current) => ({ ...current, [field]: value }));
    onChange();
  };

  const parseNumbers = () => {
    const parsed: Partial<Record<NumberField, number | null>> = {};
    const problems: { message: string; field: string }[] = [];
    for (const [field, raw] of Object.entries(numbers) as [NumberField, string][]) {
      const limits = NUMBER_LIMITS[field];
      const trimmed = raw.trim().replace(',', '.');
      if (!trimmed) {
        if (limits.optional) {
          parsed[field] = null;
          continue;
        }
        parsed[field] = limits.min;
        continue;
      }
      const value = Number(trimmed);
      if (
        !Number.isFinite(value) ||
        value < limits.min ||
        value > limits.max ||
        (limits.integer && !Number.isInteger(value))
      ) {
        problems.push({
          field,
          message: t('homebrew.form.numberInvalid', {
            field: t(`homebrew.form.${limits.label}`),
            min: limits.min,
            max: limits.max,
          }),
        });
        continue;
      }
      parsed[field] = value;
    }
    return { parsed, problems };
  };

  const formProblems = () => {
    const problems: { message: string; field: string }[] = [];
    const add = (field: string, key: string) => problems.push({ field, message: t(key) });
    if (!form.name[base]?.trim()) add('name', 'homebrew.nameRequired');
    if (form.kind === 'item') {
      if (form.damageDice && !DAMAGE_DICE.test(plainDice(form.damageDice)))
        add('damageDice', 'homebrew.form.damageInvalid');
      if (form.chargeRegain && !CHARGE_REGAIN.test(plainDice(form.chargeRegain)))
        add('chargeRegain', 'homebrew.form.regainInvalid');
    }
    if (form.kind === 'background') {
      if (form.abilities.length !== BACKGROUND_ABILITY_COUNT)
        add('abilities', 'homebrew.form.abilitiesInvalid');
      if (form.skills.length !== BACKGROUND_SKILL_COUNT)
        add('skills', 'homebrew.form.skillsInvalid');
      if (!form.feat) add('feat', 'homebrew.form.featRequired');
    }
    if (form.kind === 'class') {
      if (form.primaryAbilities.length < 1 || form.primaryAbilities.length > 2)
        add('primaryAbilities', 'homebrew.form.primaryInvalid');
      if (form.savingThrows.length !== 2)
        add('savingThrows', 'homebrew.form.savesInvalid');
      if (form.skillOptions.length > 0 && form.skillOptions.length < form.skillCount)
        add('skillOptions', 'homebrew.form.skillOptionsInvalid');
    }
    return problems;
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const { parsed, problems: numberProblems } = parseNumbers();
    const problems = [...formProblems(), ...numberProblems];
    if (problems.length) {
      setLang(base);
      onInvalid(problems);
      return;
    }
    const name = form.name[base]!.trim();
    const candidate =
      form.kind === 'item'
        ? {
            ...form,
            damageDice: plainDice(form.damageDice),
            chargeRegain: plainDice(form.chargeRegain),
            ...parsed,
          }
        : { ...form, ...parsed };
    const final = normalizeForm(candidate)!;
    const store = useHomebrewStore.getState();
    void save(
      () =>
        entry ? store.updateForm(entry.id, final, base) : store.addForm(final, base),
      name,
    );
  };

  const text = (field: string, label: string, options: TextOptions = {}) => {
    const values = (form as unknown as Record<string, Texts>)[field]!;
    const value = values[lang] ?? '';
    const placeholder = (lang !== base && values[base]) || options.placeholder;
    const change = (next: string) =>
      patch({ [field]: { ...values, [lang]: next } } as Partial<HomebrewForm>);
    return options.multiline ? (
      <label className="field-label">
        {label}
        <textarea
          className={inputClass('resize-y')}
          rows={options.rows ?? 6}
          value={value}
          maxLength={MAX_FORM_TEXT}
          placeholder={placeholder}
          onChange={(event) => change(event.target.value)}
        />
      </label>
    ) : (
      <label className="field-label">
        {label}
        <TextInput
          {...(field === 'name'
            ? {
                'data-field': `${fieldPrefix}-name`,
                'data-dialog-focus': true,
                'aria-describedby': errorId,
              }
            : {})}
          value={value}
          maxLength={MAX_FORM_NAME}
          placeholder={placeholder}
          onChange={(event) => change(event.target.value)}
        />
      </label>
    );
  };

  const number = (field: NumberField, label: string, hint?: string) => {
    const hintId = `${id}-${field}-hint`;
    return (
      <div className="space-y-1" data-field={`${fieldPrefix}-${field}`}>
        <label className="field-label">
          {label}
          <TextInput
            type="number"
            inputMode="decimal"
            min={NUMBER_LIMITS[field].min}
            max={NUMBER_LIMITS[field].max}
            step={NUMBER_LIMITS[field].integer ? 1 : 'any'}
            value={numbers[field]!}
            {...(hint ? { 'aria-describedby': hintId } : {})}
            onChange={(event) => setNumber(field, event.target.value)}
          />
        </label>
        {hint && (
          <p id={hintId} className="text-xs text-ink-400">
            {hint}
          </p>
        )}
      </div>
    );
  };

  const rules = lang === base;

  return (
    <FieldPrefix.Provider value={fieldPrefix}>
      <form
        id={id}
        aria-describedby={errorId}
        noValidate
        onSubmit={submit}
        className="space-y-4"
      >
        <div
          role="group"
          aria-label={t('homebrew.contentLanguage')}
          className="flex flex-wrap gap-2"
        >
          {SUPPORTED_LOCALES.map(({ code, nativeLabel }) => (
            <Button
              key={code}
              size="sm"
              variant={lang === code ? 'primary' : 'secondary'}
              aria-pressed={lang === code}
              onClick={() => setLang(code)}
            >
              {code === base
                ? `${t('homebrew.baseLanguage')} (${code.toUpperCase()})`
                : nativeLabel}
            </Button>
          ))}
        </div>
        <p className="text-sm text-ink-300">
          {t(rules ? 'homebrew.form.rulesHint' : 'homebrew.form.translationHint')}
        </p>
        {text('name', t('homebrew.nameLabel'), {
          placeholder: t('homebrew.namePlaceholder'),
        })}
        {form.kind === 'spell' && (
          <SpellRules
            form={form}
            rules={rules}
            patch={patch}
            text={text}
            number={number}
          />
        )}
        {form.kind === 'item' && (
          <ItemRules
            form={form}
            rules={rules}
            patch={patch}
            text={text}
            number={number}
          />
        )}
        {form.kind === 'species' && (
          <SpeciesRules
            form={form}
            rules={rules}
            lang={lang}
            base={base}
            patch={patch}
            text={text}
            number={number}
          />
        )}
        {form.kind === 'background' && (
          <BackgroundRules
            form={form}
            rules={rules}
            patch={patch}
            text={text}
            number={number}
          />
        )}
        {form.kind === 'class' && (
          <ClassRules
            form={form}
            rules={rules}
            lang={lang}
            base={base}
            patch={patch}
            text={text}
            number={number}
          />
        )}
        {form.kind === 'feat' && (
          <>
            {rules && (
              <label className="field-label">
                {t('homebrew.form.featCategory')}
                <Select
                  value={form.category}
                  onChange={(event) =>
                    patch({ category: event.target.value as FeatForm['category'] })
                  }
                >
                  {FEAT_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {t(`homebrew.form.featCategories.${category}`)}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {text('prerequisite', t('homebrew.form.prerequisite'), {
              placeholder: t('homebrew.form.prerequisitePlaceholder'),
            })}
            {text('description', t('homebrew.form.description'), { multiline: true })}
            <p className="text-xs text-ink-400">{t('homebrew.form.descriptionHint')}</p>
          </>
        )}
      </form>
    </FieldPrefix.Provider>
  );
}

interface TextOptions {
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
}

type TextField = (field: string, label: string, options?: TextOptions) => ReactNode;
type NumberInput = (field: NumberField, label: string, hint?: string) => ReactNode;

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
    <label className="flex min-h-11 items-center gap-2 text-sm text-ink-200">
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

const FieldPrefix = createContext('');

function Group({
  legend,
  field,
  children,
}: {
  legend: string;
  field?: string;
  children: ReactNode;
}) {
  const prefix = useContext(FieldPrefix);
  return (
    <fieldset
      className={panelClass('min-w-0 space-y-3 p-3')}
      {...(field ? { 'data-field': `${prefix}-${field}` } : {})}
    >
      <legend className="px-1 text-sm text-ink-200">{legend}</legend>
      {children}
    </fieldset>
  );
}

function SpellRules({
  form,
  rules,
  patch,
  text,
  number,
}: {
  form: SpellForm;
  rules: boolean;
  patch: (next: Partial<SpellForm>) => void;
  text: TextField;
  number: NumberInput;
}) {
  const { t, locale } = useT();
  const durations = form.concentration ? CONCENTRATION_DURATIONS : DURATIONS;
  return (
    <>
      {rules && (
        <>
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            <label className="field-label">
              {t('homebrew.form.level')}
              <Select
                value={String(form.level)}
                onChange={(event) => patch({ level: Number(event.target.value) })}
              >
                {Array.from({ length: 10 }, (_, level) => (
                  <option key={level} value={level}>
                    {level === 0
                      ? t('homebrew.form.cantrip')
                      : t('homebrew.form.levelOption', { level })}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field-label">
              {t('homebrew.form.school')}
              <Select
                value={form.school}
                onChange={(event) =>
                  patch({ school: event.target.value as SpellForm['school'] })
                }
              >
                {sortedByLabel(
                  SPELL_SCHOOLS,
                  (school) => spellSchoolLabel(school, locale),
                  locale,
                ).map((school) => (
                  <option key={school} value={school}>
                    {spellSchoolLabel(school, locale)}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field-label">
              {t('homebrew.form.castingTime')}
              <Select
                value={form.castingTime}
                onChange={(event) =>
                  patch({
                    castingTime: event.target.value as SpellForm['castingTime'],
                  })
                }
              >
                {CASTING_TIMES.map((time) => (
                  <option key={time} value={time}>
                    {t(`homebrew.form.data.castingTimes.${time}`)}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field-label">
              {t('homebrew.form.range')}
              <Select
                value={form.range}
                onChange={(event) =>
                  patch({ range: event.target.value as SpellForm['range'] })
                }
              >
                {RANGE_KINDS.map((range) => (
                  <option key={range} value={range}>
                    {t(`homebrew.form.data.ranges.${range}`)}
                  </option>
                ))}
              </Select>
            </label>
            {form.range === 'feet' && number('rangeFeet', t('homebrew.form.rangeFeet'))}
            <label className="field-label">
              {t('homebrew.form.duration')}
              <Select
                value={form.duration}
                onChange={(event) =>
                  patch({ duration: event.target.value as SpellForm['duration'] })
                }
              >
                {durations.map((duration) => (
                  <option key={duration} value={duration}>
                    {t(
                      form.concentration
                        ? `homebrew.form.data.concentration.${duration}`
                        : `homebrew.form.data.durations.${duration}`,
                    )}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <div className="flex flex-wrap gap-x-6">
            <Check
              label={t('homebrew.form.concentration')}
              checked={form.concentration}
              onChange={(concentration) =>
                patch({
                  concentration,
                  ...(concentration &&
                  !(CONCENTRATION_DURATIONS as readonly string[]).includes(form.duration)
                    ? { duration: 'minute' as const }
                    : {}),
                })
              }
            />
            <Check
              label={t('homebrew.form.ritual')}
              checked={form.ritual}
              onChange={(ritual) => patch({ ritual })}
            />
          </div>
          <Group legend={t('homebrew.form.components')}>
            <div className="flex flex-wrap gap-x-6">
              <Check
                label={t('homebrew.form.verbal')}
                checked={form.verbal}
                onChange={(verbal) => patch({ verbal })}
              />
              <Check
                label={t('homebrew.form.somatic')}
                checked={form.somatic}
                onChange={(somatic) => patch({ somatic })}
              />
              <Check
                label={t('homebrew.form.material')}
                checked={form.material}
                onChange={(material) => patch({ material })}
              />
            </div>
          </Group>
          <Group legend={t('homebrew.form.classes')}>
            <div className="grid gap-x-4 grid-cols-1 sm:grid-cols-3">
              {sortedByLabel(
                SPELL_CLASSES,
                (cls) => classFilterLabel(cls, locale),
                locale,
              ).map((cls) => (
                <Check
                  key={cls}
                  label={classFilterLabel(cls, locale)}
                  checked={form.classes.includes(cls)}
                  onChange={(checked) =>
                    patch({
                      classes: checked
                        ? [...form.classes, cls]
                        : form.classes.filter((value) => value !== cls),
                    })
                  }
                />
              ))}
            </div>
          </Group>
        </>
      )}
      {text('castingNote', t('homebrew.form.castingNote'), {
        placeholder: t('homebrew.form.castingNotePlaceholder'),
      })}
      {form.material && text('materialText', t('homebrew.form.materialText'))}
      {text('description', t('homebrew.form.description'), { multiline: true })}
      {text('higherLevels', t('homebrew.form.higherLevels'), {
        multiline: true,
        rows: 3,
      })}
      <p className="text-xs text-ink-400">{t('homebrew.form.descriptionHint')}</p>
    </>
  );
}

function ItemRules({
  form,
  rules,
  patch,
  text,
  number,
}: {
  form: ItemForm;
  rules: boolean;
  patch: (next: Partial<ItemForm>) => void;
  text: TextField;
  number: NumberInput;
}) {
  const { t, locale } = useT();
  const prefix = useContext(FieldPrefix);
  return (
    <>
      {rules && (
        <>
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            <label className="field-label">
              {t('homebrew.form.type')}
              <Select
                value={form.type}
                onChange={(event) =>
                  patch({ type: event.target.value as ItemForm['type'] })
                }
              >
                {ITEM_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {itemTypeLabel(type, locale)}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field-label">
              {t('homebrew.form.rarity')}
              <Select
                value={form.rarity}
                onChange={(event) =>
                  patch({ rarity: event.target.value as ItemForm['rarity'] })
                }
              >
                {ITEM_RARITIES.map((rarity) => (
                  <option key={rarity} value={rarity}>
                    {rarity
                      ? itemRarityLabel(rarity, locale)
                      : t('homebrew.form.mundane')}
                  </option>
                ))}
              </Select>
            </label>
            {number('weight', t('homebrew.form.weight'))}
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              {number('value', t('homebrew.form.price'))}
              <label className="field-label">
                {t('homebrew.form.coin')}
                <Select
                  value={form.coin}
                  onChange={(event) =>
                    patch({ coin: event.target.value as ItemForm['coin'] })
                  }
                >
                  {COINS.map((coin) => (
                    <option key={coin} value={coin}>
                      {t(`homebrew.form.data.coins.${coin}`)}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
          </div>
          <Check
            label={t('homebrew.form.attunement')}
            checked={form.attunement}
            onChange={(attunement) => patch({ attunement })}
          />
          {isWeapon(form.type) && (
            <Group legend={t('homebrew.form.weapon')}>
              <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
                <label className="field-label">
                  {t('homebrew.form.damageDice')}
                  <TextInput
                    data-field={`${prefix}-damageDice`}
                    value={form.damageDice}
                    maxLength={8}
                    placeholder="1d8"
                    onChange={(event) => patch({ damageDice: event.target.value })}
                  />
                </label>
                <label className="field-label">
                  {t('homebrew.form.damageType')}
                  <Select
                    value={form.damageType}
                    onChange={(event) =>
                      patch({ damageType: event.target.value as ItemForm['damageType'] })
                    }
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
                </label>
                <label className="field-label">
                  {t('homebrew.form.weaponCategory')}
                  <Select
                    value={form.weaponCategory}
                    onChange={(event) =>
                      patch({
                        weaponCategory: event.target.value as ItemForm['weaponCategory'],
                      })
                    }
                  >
                    {WEAPON_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {t(`homebrew.form.${category}`)}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="field-label">
                  {t('homebrew.form.mastery')}
                  <Select
                    value={form.mastery}
                    onChange={(event) =>
                      patch({ mastery: event.target.value as ItemForm['mastery'] })
                    }
                  >
                    {MASTERIES.map((mastery) => (
                      <option key={mastery} value={mastery}>
                        {mastery
                          ? t(`homebrew.form.masteries.${mastery}`)
                          : t('homebrew.form.noMastery')}
                      </option>
                    ))}
                  </Select>
                </label>
                {number('normalRange', t('homebrew.form.normalRange'))}
                {number('longRange', t('homebrew.form.longRange'))}
              </div>
              <fieldset className="min-w-0">
                <legend className="field-label mb-1">
                  {t('homebrew.form.properties')}
                </legend>
                <div className="grid gap-x-4 grid-cols-1 sm:grid-cols-3">
                  {WEAPON_PROPERTIES.map(([property]) => (
                    <Check
                      key={property}
                      label={itemPropertyLabel(property, locale)}
                      checked={form.properties.includes(property)}
                      onChange={(checked) =>
                        patch({
                          properties: checked
                            ? [...form.properties, property]
                            : form.properties.filter((value) => value !== property),
                        })
                      }
                    />
                  ))}
                </div>
              </fieldset>
            </Group>
          )}
          {hasArmorClass(form.type) &&
            number(
              'ac',
              t('homebrew.form.armorClass'),
              t('homebrew.form.armorClassHint'),
            )}
          <Group legend={t('homebrew.form.sheet')}>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
              {number('bonusAc', t('homebrew.form.bonusAc'))}
              {number('bonusWeapon', t('homebrew.form.bonusWeapon'))}
              {number('bonusSave', t('homebrew.form.bonusSave'))}
            </div>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
              {number('charges', t('homebrew.form.charges'))}
              <label className="field-label">
                {t('homebrew.form.chargeReset')}
                <Select
                  value={form.chargeReset}
                  onChange={(event) =>
                    patch({ chargeReset: event.target.value as ItemForm['chargeReset'] })
                  }
                >
                  {CHARGE_RESETS.map((reset) => (
                    <option key={reset} value={reset}>
                      {t(`homebrew.form.resets.${reset}`)}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="field-label">
                {t('homebrew.form.chargeRegain')}
                <TextInput
                  data-field={`${prefix}-chargeRegain`}
                  value={form.chargeRegain}
                  maxLength={12}
                  placeholder={t('homebrew.form.chargeRegainPlaceholder')}
                  onChange={(event) => patch({ chargeRegain: event.target.value })}
                />
              </label>
            </div>
          </Group>
        </>
      )}
      {form.attunement &&
        text('attunedBy', t('homebrew.form.attunedBy'), {
          placeholder: t('homebrew.form.attunedByPlaceholder'),
        })}
      {text('description', t('homebrew.form.description'), { multiline: true })}
      <p className="text-xs text-ink-400">{t('homebrew.form.descriptionHint')}</p>
    </>
  );
}

function SpeciesRules({
  form,
  rules,
  lang,
  base,
  patch,
  text,
  number,
}: {
  form: SpeciesForm;
  rules: boolean;
  lang: Locale;
  base: Locale;
  patch: (next: Partial<SpeciesForm>) => void;
  text: TextField;
  number: NumberInput;
}) {
  const { t, locale } = useT();
  const label = (value: string, field: string) =>
    localizeCompendiumValue(value, locale, field)!;
  const changeTrait = (index: number, field: 'name' | 'description', value: string) =>
    patch({
      traits: form.traits.map((trait, position) =>
        position === index
          ? { ...trait, [field]: { ...trait[field], [lang]: value } }
          : trait,
      ),
    });
  return (
    <>
      {rules && (
        <>
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            <label className="field-label">
              {t('homebrew.form.size')}
              <Select
                value={form.size}
                onChange={(event) =>
                  patch({ size: event.target.value as SpeciesForm['size'] })
                }
              >
                {SPECIES_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {label(size, 'size')}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field-label">
              {t('homebrew.form.creatureType')}
              <Select
                value={form.creatureType}
                onChange={(event) =>
                  patch({
                    creatureType: event.target.value as SpeciesForm['creatureType'],
                  })
                }
              >
                {CREATURE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {label(type, 'creatureType')}
                  </option>
                ))}
              </Select>
            </label>
            {number('walk', t('homebrew.form.walk'))}
            {number('fly', t('homebrew.form.fly'))}
            {number('swim', t('homebrew.form.swim'))}
            {number('climb', t('homebrew.form.climb'))}
            {number('darkvision', t('homebrew.form.darkvision'))}
            <label className="field-label">
              {t('homebrew.form.skillChoices')}
              <Select
                value={String(form.skillChoices)}
                onChange={(event) => patch({ skillChoices: Number(event.target.value) })}
              >
                {Array.from({ length: MAX_SKILL_CHOICES + 1 }, (_, count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <Check
            label={t('homebrew.form.originFeat')}
            checked={form.originFeat}
            onChange={(originFeat) => patch({ originFeat })}
          />
        </>
      )}
      {text('description', t('homebrew.form.description'), { multiline: true, rows: 3 })}
      {form.traits.map((trait, index) => (
        <Group key={index} legend={t('homebrew.form.traitNumber', { number: index + 1 })}>
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-[1fr_auto] sm:items-end">
            <label className="field-label">
              {t('homebrew.form.traitName')}
              <TextInput
                value={trait.name[lang] ?? ''}
                maxLength={MAX_FORM_NAME}
                placeholder={lang !== base ? formText(trait.name, base, base) : undefined}
                onChange={(event) => changeTrait(index, 'name', event.target.value)}
              />
            </label>
            {rules && (
              <IconButton
                variant="remove"
                label={t('homebrew.form.removeTrait', { number: index + 1 })}
                onClick={() =>
                  patch({
                    traits: form.traits.filter((_, position) => position !== index),
                  })
                }
              >
                <Trash2 size={16} aria-hidden="true" />
              </IconButton>
            )}
          </div>
          <label className="field-label">
            {t('homebrew.form.traitDescription')}
            <textarea
              className={inputClass('resize-y')}
              rows={3}
              value={trait.description[lang] ?? ''}
              maxLength={MAX_FORM_TEXT}
              placeholder={
                lang !== base ? formText(trait.description, base, base) : undefined
              }
              onChange={(event) => changeTrait(index, 'description', event.target.value)}
            />
          </label>
        </Group>
      ))}
      {rules && form.traits.length < MAX_TRAITS && (
        <Button
          onClick={() =>
            patch({ traits: [...form.traits, { name: {}, description: {} }] })
          }
        >
          <Plus size={16} aria-hidden="true" />
          {t('homebrew.form.addTrait')}
        </Button>
      )}
      <p className="text-xs text-ink-400">{t('homebrew.form.descriptionHint')}</p>
    </>
  );
}

function BackgroundRules({
  form,
  rules,
  patch,
  text,
  number,
}: {
  form: BackgroundForm;
  rules: boolean;
  patch: (next: Partial<BackgroundForm>) => void;
  text: TextField;
  number: NumberInput;
}) {
  const { t, locale } = useT();
  const prefix = useContext(FieldPrefix);
  const { status, data, retry } = useLocalizedData(loadOriginFeats);
  const homebrew = useHomebrewStore((state) => state.entries);
  const feats = [...(data ?? []), ...homebrewOriginFeats(homebrew)].sort((a, b) =>
    a.names[locale]!.localeCompare(b.names[locale]!, locale),
  );
  const toggle = <T extends string>(list: T[], value: T, checked: boolean) =>
    checked ? [...list, value] : list.filter((item) => item !== value);
  return (
    <>
      {rules && (
        <>
          <Group legend={t('homebrew.form.abilities')} field="abilities">
            <div className="grid gap-x-4 grid-cols-1 sm:grid-cols-3">
              {ABILITIES.map((ability) => (
                <Check
                  key={ability}
                  label={t(`character.sheet.abilities.${ability}`)}
                  checked={form.abilities.includes(ability)}
                  onChange={(checked) =>
                    patch({ abilities: toggle(form.abilities, ability, checked) })
                  }
                />
              ))}
            </div>
          </Group>
          <Group legend={t('homebrew.form.skills')} field="skills">
            <div className="grid gap-x-4 grid-cols-1 sm:grid-cols-3">
              {sortedByLabel(
                SKILL_IDS,
                (skill) => t(`character.sheet.skillNames.${skill}`),
                locale,
              ).map((skill) => (
                <Check
                  key={skill}
                  label={t(`character.sheet.skillNames.${skill}`)}
                  checked={form.skills.includes(skill)}
                  onChange={(checked) =>
                    patch({ skills: toggle(form.skills, skill, checked) })
                  }
                />
              ))}
            </div>
          </Group>
          {status === 'error' ? (
            <div className="flex flex-wrap items-center gap-3">
              <p role="alert" className="text-sm text-ink-300">
                {t('homebrew.form.featsError')}
              </p>
              <Button size="sm" onClick={retry}>
                {t('homebrew.form.retryFeats')}
              </Button>
            </div>
          ) : (
            <label className="field-label">
              {t('homebrew.form.feat')}
              <Select
                data-field={`${prefix}-feat`}
                value={form.feat}
                disabled={status === 'loading'}
                onChange={(event) => {
                  const feat = feats.find((option) => option.id === event.target.value)!;
                  patch({ feat: feat.id, featName: feat.names });
                }}
              >
                <option value="" disabled>
                  {status === 'loading'
                    ? t('homebrew.form.featsLoading')
                    : t('homebrew.form.chooseFeat')}
                </option>
                {form.feat && !feats.some((option) => option.id === form.feat) && (
                  <option value={form.feat}>
                    {formText(form.featName, locale, 'en')}
                  </option>
                )}
                {feats.map((feat) => (
                  <option key={feat.id} value={feat.id}>
                    {feat.names[locale]}
                  </option>
                ))}
              </Select>
            </label>
          )}
        </>
      )}
      {text('tool', t('homebrew.form.tool'), {
        placeholder: t('homebrew.form.toolPlaceholder'),
      })}
      {rules && (
        <>
          <label className="field-label">
            {t('homebrew.form.equipment')}
            <textarea
              className={inputClass('resize-y')}
              rows={4}
              value={form.equipment}
              maxLength={MAX_EQUIPMENT}
              placeholder={t('homebrew.form.equipmentPlaceholder')}
              onChange={(event) => patch({ equipment: event.target.value })}
            />
          </label>
          {number(
            'gold',
            t('homebrew.form.gold'),
            t('homebrew.form.equipmentHint', { gold: BACKGROUND_OPTION_B_GOLD }),
          )}
        </>
      )}
      {text('description', t('homebrew.form.description'), { multiline: true })}
      <p className="text-xs text-ink-400">{t('homebrew.form.descriptionHint')}</p>
    </>
  );
}

function ClassRules({
  form,
  rules,
  lang,
  base,
  patch,
  text,
  number,
}: {
  form: ClassForm;
  rules: boolean;
  lang: Locale;
  base: Locale;
  patch: (next: Partial<ClassForm>) => void;
  text: TextField;
  number: NumberInput;
}) {
  const { t, locale } = useT();
  const toggle = <T extends string>(list: T[], value: T, checked: boolean) =>
    checked ? [...list, value] : list.filter((item) => item !== value);
  const changeFeature = (index: number, next: Partial<ClassForm['features'][number]>) =>
    patch({
      features: form.features.map((feature, position) =>
        position === index ? { ...feature, ...next } : feature,
      ),
    });
  const select = <T extends string | number>(
    label: string,
    value: T,
    options: readonly T[],
    optionLabel: (option: T) => string,
    change: (value: string) => void,
  ) => (
    <label className="field-label">
      {label}
      <Select value={String(value)} onChange={(event) => change(event.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {optionLabel(option)}
          </option>
        ))}
      </Select>
    </label>
  );
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, index) => from + index);
  return (
    <>
      {rules && (
        <>
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            {select(
              t('homebrew.form.hitDie'),
              form.hitDie,
              HIT_DICE,
              (die) => diceText(die, locale),
              (hitDie) => patch({ hitDie: hitDie as ClassForm['hitDie'] }),
            )}
            {select(
              t('homebrew.form.subclassLevel'),
              form.subclassLevel,
              range(1, 3),
              (die) => diceText(String(die), locale),
              (level) => patch({ subclassLevel: Number(level) }),
            )}
          </div>
          <Group legend={t('homebrew.form.primaryAbilities')} field="primaryAbilities">
            <div className="grid gap-x-4 grid-cols-1 sm:grid-cols-3">
              {ABILITIES.map((ability) => (
                <Check
                  key={ability}
                  label={t(`character.sheet.abilities.${ability}`)}
                  checked={form.primaryAbilities.includes(ability)}
                  onChange={(checked) =>
                    patch({
                      primaryAbilities: toggle(form.primaryAbilities, ability, checked),
                    })
                  }
                />
              ))}
            </div>
          </Group>
          <Group legend={t('homebrew.form.savingThrows')} field="savingThrows">
            <div className="grid gap-x-4 grid-cols-1 sm:grid-cols-3">
              {ABILITIES.map((ability) => (
                <Check
                  key={ability}
                  label={t(`character.sheet.abilities.${ability}`)}
                  checked={form.savingThrows.includes(ability)}
                  onChange={(checked) =>
                    patch({ savingThrows: toggle(form.savingThrows, ability, checked) })
                  }
                />
              ))}
            </div>
          </Group>
          <Group legend={t('homebrew.form.training')}>
            <div className="grid gap-x-4 grid-cols-1 sm:grid-cols-3">
              {ARMOR_TRAINING.map((armor) => (
                <Check
                  key={armor}
                  label={t(`homebrew.form.armorLabels.${armor}`)}
                  checked={form.armor.includes(armor)}
                  onChange={(checked) =>
                    patch({ armor: toggle(form.armor, armor, checked) })
                  }
                />
              ))}
              {WEAPON_TRAINING.map((weapon) => (
                <Check
                  key={weapon}
                  label={t(`homebrew.form.weaponLabels.${weapon}`)}
                  checked={form.weapons.includes(weapon)}
                  onChange={(checked) =>
                    patch({ weapons: toggle(form.weapons, weapon, checked) })
                  }
                />
              ))}
            </div>
          </Group>
          <Group legend={t('homebrew.form.skillsGroup')} field="skillOptions">
            {select(
              t('homebrew.form.skillCount'),
              form.skillCount,
              range(0, MAX_CLASS_SKILLS),
              String,
              (count) => patch({ skillCount: Number(count) }),
            )}
            <p className="text-xs text-ink-400">{t('homebrew.form.skillOptionsHint')}</p>
            <div className="grid gap-x-4 grid-cols-1 sm:grid-cols-3">
              {sortedByLabel(
                SKILL_IDS,
                (skill) => t(`character.sheet.skillNames.${skill}`),
                locale,
              ).map((skill) => (
                <Check
                  key={skill}
                  label={t(`character.sheet.skillNames.${skill}`)}
                  checked={form.skillOptions.includes(skill)}
                  onChange={(checked) =>
                    patch({ skillOptions: toggle(form.skillOptions, skill, checked) })
                  }
                />
              ))}
            </div>
          </Group>
          <Group legend={t('homebrew.form.casting')}>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
              {select(
                t('homebrew.form.castingKind'),
                form.casting,
                CASTING_KINDS,
                (kind) => t(`homebrew.form.castingKinds.${kind}`),
                (casting) => patch({ casting: casting as ClassForm['casting'] }),
              )}
              {form.casting !== 'none' && (
                <>
                  {select(
                    t('homebrew.form.castingAbility'),
                    form.castingAbility,
                    CASTING_ABILITIES,
                    (ability) => t(`character.sheet.abilities.${ability}`),
                    (ability) =>
                      patch({ castingAbility: ability as ClassForm['castingAbility'] }),
                  )}
                  {select(
                    t('homebrew.form.spellList'),
                    form.spellList,
                    sortedByLabel(
                      SPELL_CLASSES,
                      (cls) => classFilterLabel(cls, locale),
                      locale,
                    ),
                    (cls) => classFilterLabel(cls, locale),
                    (spellList) =>
                      patch({ spellList: spellList as ClassForm['spellList'] }),
                  )}
                  {select(
                    t('homebrew.form.cantrips'),
                    form.cantrips,
                    range(0, MAX_CANTRIPS),
                    String,
                    (cantrips) => patch({ cantrips: Number(cantrips) }),
                  )}
                </>
              )}
            </div>
            {form.casting !== 'none' && (
              <p className="text-xs text-ink-400">{t('homebrew.form.castingHint')}</p>
            )}
          </Group>
          <Check
            label={t('homebrew.form.standardFeats')}
            checked={form.standardFeats}
            onChange={(standardFeats) => patch({ standardFeats })}
          />
        </>
      )}
      {text('subclassTitle', t('homebrew.form.subclassTitle'), {
        placeholder: t('homebrew.form.data.subclassTitle', {
          name: formText(form.name, lang, base) || t('homebrew.form.types.class'),
        }),
      })}
      {text('otherWeapons', t('homebrew.form.otherWeapons'), {
        placeholder: t('homebrew.form.otherWeaponsPlaceholder'),
      })}
      {text('tools', t('homebrew.form.tools'), {
        placeholder: t('homebrew.form.toolPlaceholder'),
      })}
      {text('description', t('homebrew.form.description'), { multiline: true, rows: 3 })}
      {form.features.map((feature, index) => (
        <Group
          key={index}
          legend={t('homebrew.form.featureNumber', { number: index + 1 })}
        >
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-[6rem_1fr_auto] sm:items-end">
            {rules ? (
              select(
                t('homebrew.form.featureLevel'),
                feature.level,
                range(1, 20),
                String,
                (level) => changeFeature(index, { level: Number(level) }),
              )
            ) : (
              <p className="text-sm text-ink-300">
                {t('homebrew.form.featureLevelValue', { level: feature.level })}
              </p>
            )}
            <label className="field-label">
              {t('homebrew.form.featureName')}
              <TextInput
                value={feature.name[lang] ?? ''}
                maxLength={MAX_FORM_NAME}
                placeholder={
                  lang !== base ? formText(feature.name, base, base) : undefined
                }
                onChange={(event) =>
                  changeFeature(index, {
                    name: { ...feature.name, [lang]: event.target.value },
                  })
                }
              />
            </label>
            {rules && (
              <IconButton
                variant="remove"
                label={t('homebrew.form.removeFeature', { number: index + 1 })}
                onClick={() =>
                  patch({
                    features: form.features.filter((_, position) => position !== index),
                  })
                }
              >
                <Trash2 size={16} aria-hidden="true" />
              </IconButton>
            )}
          </div>
          <label className="field-label">
            {t('homebrew.form.featureDescription')}
            <textarea
              className={inputClass('resize-y')}
              rows={3}
              value={feature.description[lang] ?? ''}
              maxLength={MAX_FORM_TEXT}
              placeholder={
                lang !== base ? formText(feature.description, base, base) : undefined
              }
              onChange={(event) =>
                changeFeature(index, {
                  description: { ...feature.description, [lang]: event.target.value },
                })
              }
            />
          </label>
        </Group>
      ))}
      {rules && form.features.length < MAX_CLASS_FEATURES && (
        <Button
          onClick={() =>
            patch({
              features: [
                ...form.features,
                {
                  level: form.features.at(-1)?.level ?? 1,
                  name: {},
                  description: {},
                },
              ],
            })
          }
        >
          <Plus size={16} aria-hidden="true" />
          {t('homebrew.form.addFeature')}
        </Button>
      )}
      {rules && (
        <>
          <label className="field-label">
            {t('homebrew.form.classEquipment')}
            <textarea
              className={inputClass('resize-y')}
              rows={4}
              value={form.equipment}
              maxLength={MAX_EQUIPMENT}
              placeholder={t('homebrew.form.equipmentPlaceholder')}
              onChange={(event) => patch({ equipment: event.target.value })}
            />
          </label>
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            {number('gold', t('homebrew.form.gold'))}
            {number('goldB', t('homebrew.form.goldB'))}
          </div>
        </>
      )}
      <p className="text-xs text-ink-400">{t('homebrew.form.descriptionHint')}</p>
    </>
  );
}
