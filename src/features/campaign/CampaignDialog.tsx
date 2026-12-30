import { useId, useMemo, useState } from 'react';
import { X, RotateCcw } from 'lucide-react';
import type { CompendiumCategoryId } from '@/data/compendium/types';
import { sourceEdition, sourceName } from '@/data/compendium/sources';
import {
  FUMBLE_CAMPAIGNS,
  type FumbleCampaignId,
} from '@/features/homebrew/fumbleCampaigns';
import { fumbleExtras } from '@/features/homebrew/fumbleExtras';
import { FormDialog } from '@/features/ui/FormDialog';
import {
  Button,
  IconButton,
  SearchField,
  Select,
  TextInput,
} from '@/features/ui/primitives';
import { inputClass } from '@/features/ui/styles';
import type { ContentMode } from '@/features/ui/contentModeStore';
import { normalizeSearchText } from '@/data/compendium/searchText';
import { useT } from '@/i18n/useT';
import {
  ALL_SOURCES,
  NAME_LIMIT,
  NOTES_LIMIT,
  SOURCE_GROUPS,
  extraCount,
  groupedSources,
  type ProfileFields,
} from './model';

const EDITIONS: ContentMode[] = ['all', '2024', '2014'];
const EXTRA_CATEGORIES = [
  ...new Set(fumbleExtras.map((item) => item.category)),
] as CompendiumCategoryId[];

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

const checkRow =
  'flex min-w-0 items-start gap-2 rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-ink-200';

export function CampaignDialog({
  initial,
  editing,
  onSave,
  onClose,
}: {
  initial: ProfileFields;
  editing: boolean;
  onSave: (fields: ProfileFields) => void;
  onClose: () => void;
}) {
  const { t, locale } = useT();
  const id = useId();
  const [fields, setFields] = useState(initial);
  const [query, setQuery] = useState('');
  const [attempted, setAttempted] = useState(false);
  const set = (patch: Partial<ProfileFields>) => setFields({ ...fields, ...patch });
  const groups = useMemo(() => groupedSources(locale), [locale]);
  const term = normalizeSearchText(query.trim());
  const chosen = fields.sources ?? [];
  const nothingLeft =
    fields.edition !== 'all' &&
    chosen.length > 0 &&
    chosen.every((code) => sourceEdition(code) !== fields.edition);
  const extraCategories = fields.extraCategories ?? EXTRA_CATEGORIES;
  const errors = {
    name: !fields.name.trim(),
    sources: fields.sources !== null && fields.sources.length === 0,
  };
  const categoryOptions = [...EXTRA_CATEGORIES].sort((a, b) =>
    t(`compendium.categories.${a}`).localeCompare(
      t(`compendium.categories.${b}`),
      locale,
    ),
  );

  const save = () => {
    setAttempted(true);
    if (errors.name) {
      document.getElementById(`${id}-name`)?.focus();
      return;
    }
    if (errors.sources) {
      document.getElementById(`${id}-sources`)?.focus();
      return;
    }
    onSave({
      ...fields,
      name: fields.name.trim(),
      notes: fields.notes.trim(),
      extraCategories:
        fields.extraCategories !== null &&
        fields.extraCategories.length === EXTRA_CATEGORIES.length
          ? null
          : fields.extraCategories,
    });
  };

  const setGroup = (codes: string[], on: boolean) =>
    set({
      sources: on
        ? [...new Set([...chosen, ...codes])]
        : chosen.filter((code) => !codes.includes(code)),
    });

  return (
    <FormDialog
      draft={fields}
      title={t(editing ? 'campaigns.dialog.edit' : 'campaigns.dialog.create')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" onClick={save}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
          <div className="min-w-0 space-y-1 sm:col-span-2">
            <label className="field-label block" htmlFor={`${id}-name`}>
              {t('campaigns.dialog.name')}
            </label>
            <TextInput
              id={`${id}-name`}
              data-dialog-focus
              value={fields.name}
              maxLength={NAME_LIMIT}
              aria-invalid={(attempted && errors.name) || undefined}
              aria-describedby={attempted && errors.name ? `${id}-name-error` : undefined}
              onChange={(event) => set({ name: event.target.value })}
            />
            {attempted && errors.name && (
              <p id={`${id}-name-error`} className="text-sm text-red-300">
                {t('campaigns.dialog.nameRequired')}
              </p>
            )}
          </div>
          <label className="block min-w-0 space-y-1">
            <span className="field-label">{t('campaigns.dialog.edition')}</span>
            <Select
              value={fields.edition}
              onChange={(event) => set({ edition: event.target.value as ContentMode })}
              className="w-full"
            >
              {EDITIONS.map((mode) => (
                <option key={mode} value={mode}>
                  {t(`content.${mode === 'all' ? 'all' : `e${mode}`}`)}
                </option>
              ))}
            </Select>
          </label>
          <div className="min-w-0 space-y-1 sm:col-span-3">
            <label className="field-label block" htmlFor={`${id}-notes`}>
              {t('campaigns.dialog.notes')}
            </label>
            <textarea
              id={`${id}-notes`}
              rows={3}
              value={fields.notes}
              maxLength={NOTES_LIMIT}
              aria-describedby={`${id}-notes-hint`}
              className={inputClass('resize-y')}
              onChange={(event) => set({ notes: event.target.value })}
            />
            <p id={`${id}-notes-hint`} className="text-xs text-ink-400">
              {t('campaigns.dialog.notesHint')}
            </p>
          </div>
        </div>

        <fieldset className="flex flex-col gap-3">
          <legend className="section-title mb-2">{t('campaigns.dialog.sources')}</legend>
          <div className="flex flex-col gap-2 text-sm text-ink-200 sm:flex-row sm:gap-4">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name={`${id}-scope`}
                checked={fields.sources === null}
                onChange={() => set({ sources: null })}
                className="accent-arcane-500"
              />
              {t('campaigns.dialog.allSources')}
            </label>
            <label className="flex items-center gap-2">
              <input
                id={`${id}-sources`}
                type="radio"
                name={`${id}-scope`}
                checked={fields.sources !== null}
                aria-invalid={(attempted && errors.sources) || undefined}
                onChange={() => set({ sources: ['XPHB', 'XDMG', 'XMM'] })}
                className="accent-arcane-500"
              />
              {t('campaigns.dialog.someSources')}
            </label>
          </div>
          {fields.sources !== null && (
            <>
              <SearchField
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onClear={() => setQuery('')}
                label={t('campaigns.dialog.sourceSearch')}
                placeholder={t('campaigns.dialog.sourceSearch')}
                clearLabel={t('common.clearSearch')}
              />
              <p role="status" className="text-xs text-ink-400">
                {t('campaigns.dialog.selected', {
                  count: chosen.length,
                  total: ALL_SOURCES.length,
                })}
              </p>
              {attempted && errors.sources && (
                <p className="text-sm text-red-300">{t('campaigns.dialog.noSources')}</p>
              )}
              {nothingLeft && (
                <p role="status" className="notice notice-warning text-sm">
                  {t(
                    `campaigns.dialog.nothingLeft${fields.edition === '2014' ? '2014' : '2024'}`,
                  )}
                </p>
              )}
              {SOURCE_GROUPS.map((group) => {
                const codes = groups[group];
                const shown = term
                  ? codes.filter((code) =>
                      normalizeSearchText(`${sourceName(code, locale)} ${code}`).includes(
                        term,
                      ),
                    )
                  : codes;
                if (shown.length === 0) return null;
                const picked = codes.filter((code) => chosen.includes(code)).length;
                return (
                  <details
                    key={group}
                    open={term ? true : undefined}
                    className="rounded-lg border border-ink-700 bg-ink-900"
                  >
                    <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-ink-100">
                      {t(`campaigns.dialog.groups.${group}`)} ({picked}/{codes.length})
                    </summary>
                    <div className="flex flex-col gap-2 border-t border-ink-700 p-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setGroup(shown, true)}
                        >
                          {t('campaigns.dialog.selectGroup')}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setGroup(shown, false)}
                        >
                          <RotateCcw size={16} aria-hidden="true" />{' '}
                          {t('campaigns.dialog.clearGroup')}
                        </Button>
                      </div>
                      <div className="grid gap-2 grid-cols-1 sm:grid-cols-2">
                        {shown.map((code) => (
                          <label key={code} className={checkRow}>
                            <input
                              type="checkbox"
                              checked={chosen.includes(code)}
                              onChange={() => set({ sources: toggle(chosen, code) })}
                              className="mt-0.5 accent-arcane-500"
                            />
                            <span className="min-w-0 [overflow-wrap:anywhere]">
                              {sourceName(code, locale)}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </details>
                );
              })}
            </>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="section-title mb-2">{t('campaigns.dialog.extras')}</legend>
          <p className="text-sm text-ink-300">{t('campaigns.dialog.extrasHint')}</p>
          <div className="grid gap-2 grid-cols-1 sm:grid-cols-2">
            {[...FUMBLE_CAMPAIGNS]
              .sort((a, b) => t(a.labelKey).localeCompare(t(b.labelKey), locale))
              .map((campaign) => (
                <label key={campaign.id} className={checkRow}>
                  <input
                    type="checkbox"
                    checked={fields.extras.includes(campaign.id)}
                    onChange={() =>
                      set({
                        extras: toggle<FumbleCampaignId>(fields.extras, campaign.id),
                      })
                    }
                    className="mt-0.5 accent-arcane-500"
                  />
                  <span>{t(campaign.labelKey)}</span>
                </label>
              ))}
          </div>
          {fields.extras.length > 0 && (
            <fieldset className="flex flex-col gap-2">
              <legend className="field-label mb-1">
                {t('campaigns.dialog.extraTypes')}
              </legend>
              <div className="grid gap-2 grid-cols-1 sm:grid-cols-2">
                {categoryOptions.map((category) => (
                  <label key={category} className={checkRow}>
                    <input
                      type="checkbox"
                      checked={extraCategories.includes(category)}
                      onChange={() =>
                        set({ extraCategories: toggle(extraCategories, category) })
                      }
                      className="mt-0.5 accent-arcane-500"
                    />
                    <span>{t(`compendium.categories.${category}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <p role="status" className="text-xs text-ink-400">
            {t('campaigns.summary.extras', { count: extraCount(fields) })}
          </p>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="section-title mb-2">{t('campaigns.dialog.rules')}</legend>
          <label className={checkRow}>
            <input
              type="checkbox"
              checked={fields.multiclass}
              onChange={(event) => set({ multiclass: event.target.checked })}
              className="mt-0.5 accent-arcane-500"
            />
            <span>{t('campaigns.dialog.multiclass')}</span>
          </label>
        </fieldset>

        <section className="flex flex-col gap-2" aria-labelledby={`${id}-blocked`}>
          <h3 id={`${id}-blocked`} className="section-title">
            {t('campaigns.dialog.blocked')}
          </h3>
          <p className="text-sm text-ink-300">{t('campaigns.dialog.blockedHint')}</p>
          {fields.blocked.length === 0 ? (
            <p className="text-sm text-ink-400">{t('campaigns.dialog.blockedEmpty')}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {fields.blocked.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-ink-700 bg-ink-950 px-3 py-1 text-sm"
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {entry.name}
                    <span className="ml-2 text-xs text-ink-400">
                      {t(`compendium.categories.${entry.category}`)}
                    </span>
                  </span>
                  <IconButton
                    label={t('campaigns.dialog.unblockEntry', { name: entry.name })}
                    size="sm"
                    variant="remove"
                    onClick={() =>
                      set({
                        blocked: fields.blocked.filter((item) => item.id !== entry.id),
                      })
                    }
                  >
                    <X size={16} aria-hidden="true" />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </FormDialog>
  );
}
