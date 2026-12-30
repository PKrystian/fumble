import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { useT } from '@/i18n/useT';
import type { Companion } from './model';
import type { useFormActions } from './useFormActions';

export function FormActions({
  form,
  actions,
}: {
  form: Companion;
  actions: ReturnType<typeof useFormActions>;
}) {
  const { t } = useT();
  return (
    <section className="flex flex-col gap-2" aria-labelledby="sheet-form-actions">
      <h3 id="sheet-form-actions" className="text-sm font-semibold text-ink-200">
        {t('character.companions.formActions', { name: form.name })}
      </h3>
      <ul className="flex flex-col gap-2">
        {actions.map((action, index) => (
          <li key={index} className="rounded-lg border border-ink-700 p-3 text-sm">
            <p className="font-semibold text-ink-50">{action.name}</p>
            <EntryRenderer entries={action.entries} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-400">{t('character.companions.formAttacksNote')}</p>
    </section>
  );
}
