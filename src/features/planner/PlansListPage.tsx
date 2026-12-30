import { useState } from 'react';
import { Copy, Plus, Route, Trash2, Upload, Undo2 } from 'lucide-react';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import {
  useSpellbookCatalog,
  useVisibleSpellbookCatalog,
} from '@/features/spellbook/catalog';
import { copyName } from '@/features/ui/copyName';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, IconButton } from '@/features/ui/primitives';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { planClasses, planSummary } from './catalog';
import type { Plan, PlanSettings, PlanStart } from './model';
import { PlanDialog } from './PlanDialog';
import { PlansDataNotice } from './PlansDataNotice';
import { usePlansStore } from './store';

export function PlansListPage() {
  const { t, locale } = useT();
  useSeo(t('seo.pageTitles.planner'), t('seo.pageDescriptions.planner'));
  const navigate = useNavigate();
  const plans = usePlansStore((state) => state.data.plans);
  const deleted = usePlansStore((state) => state.deleted);
  const blocked = usePlansStore((state) => state.blocked);
  const { status, catalog, retry } = useSpellbookCatalog();
  const choices = useVisibleSpellbookCatalog(catalog);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<{ text: string; undo: boolean } | null>(null);
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });

  const displayName = (plan: Plan) => plan.name.trim() || t('planner.untitled');

  const focus = (id: string) =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-plan-open="${id}"]`)?.focus(),
    );

  const create = (settings: PlanSettings, classId: string, start?: PlanStart) => {
    const id = usePlansStore.getState().create(settings, classId, start);
    if (id) navigate(`/plans/${id}`);
  };

  const remove = async (plan: Plan) => {
    const ok = await confirmDialog(
      t('planner.list.deleteConfirm', { name: displayName(plan) }),
      {
        tone: 'danger',
        confirmLabel: t('common.delete'),
        initialFocus: 'cancel',
      },
    );
    if (!ok) return;
    usePlansStore.getState().remove(plan.id);
    setMessage({
      text: t('planner.list.deleted', { name: displayName(plan) }),
      undo: true,
    });
  };

  const undo = () => {
    const id = usePlansStore.getState().undoRemove();
    if (!id) return;
    setMessage({ text: t('planner.list.restored'), undo: false });
    focus(id);
  };

  const duplicate = (plan: Plan) => {
    const id = usePlansStore
      .getState()
      .duplicate(plan.id, copyName(displayName(plan), plans.map(displayName), t));
    if (!id) return;
    setMessage({
      text: t('planner.list.duplicated', { name: displayName(plan) }),
      undo: false,
    });
    focus(id);
  };

  return (
    <div className="page-shell">
      <header className="mb-6 flex flex-col gap-4 sm:mb-8 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{t('planner.title')}</h1>
          <p className="page-description">{t('planner.description')}</p>
        </div>
        <div className="header-actions md:shrink-0 md:justify-end">
          <Button
            variant="primary"
            disabled={blocked || !catalog}
            onClick={() => setCreating(true)}
          >
            <Plus size={16} aria-hidden="true" /> {t('planner.newPlan')}
          </Button>
          <Link to="/data" className={buttonClass()}>
            <Upload size={16} aria-hidden="true" /> {t('planner.list.transfer')}
          </Link>
        </div>
      </header>

      <PlansDataNotice />
      <DataStatusNotice status={status} retry={retry} />

      {message && (
        <div
          role="status"
          className="notice notice-success mb-6 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{message.text}</span>
          {message.undo && deleted && (
            <Button size="sm" onClick={undo}>
              <Undo2 size={16} aria-hidden="true" /> {t('planner.undo')}
            </Button>
          )}
        </div>
      )}

      {plans.length === 0 ? (
        <div className="empty-state">{t('planner.list.empty')}</div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => {
            const name = displayName(plan);
            return (
              <li key={plan.id} className="min-w-0">
                <article
                  className={panelClass(
                    'relative flex h-full min-w-0 flex-col gap-3 p-4 transition-colors duration-150 hover:border-arcane-500 hover:bg-ink-800',
                  )}
                >
                  <Link
                    to={`/plans/${plan.id}`}
                    data-plan-open={plan.id}
                    className="flex min-w-0 items-start gap-3 rounded-lg text-left after:absolute after:inset-0 after:rounded-xl"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-ink-700 bg-ink-950">
                      <Route className="text-arcane-300" size={22} aria-hidden="true" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="font-display text-lg font-semibold text-ink-50 [overflow-wrap:anywhere]">
                        {name}
                      </span>
                      <span className="text-sm text-ink-300 [overflow-wrap:anywhere]">
                        {status === 'loading'
                          ? '\u00a0'
                          : planSummary(plan, catalog) || t('planner.noLevels')}
                      </span>
                      <span className="text-xs text-ink-400">
                        {t(`spellbook.editions.${plan.edition}`)}
                        {' - '}
                        {t('planner.list.updated', {
                          date: new Date(plan.updatedAt).toLocaleDateString(locale),
                        })}
                      </span>
                    </span>
                  </Link>
                  <div className="relative z-10 mt-auto flex flex-wrap justify-end gap-1">
                    <IconButton
                      label={t('planner.list.duplicateLabel', { name })}
                      variant="ghost"
                      size="sm"
                      disabled={blocked}
                      onClick={() => duplicate(plan)}
                    >
                      <Copy size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton
                      variant="remove"
                      label={t('planner.list.deleteLabel', { name })}
                      size="sm"
                      disabled={blocked}
                      onClick={() => void remove(plan)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </IconButton>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}

      {creating && choices && (
        <PlanDialog
          title={t('planner.form.createTitle')}
          submitLabel={t('planner.form.create')}
          initial={{ name: '', edition: '2024', characterId: '', con: 2 }}
          classOptions={(edition) => planClasses(choices, edition, collator)}
          onSubmit={create}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}
