import { useState } from 'react';
import { Copy, Dices, Plus, Table2, Trash2, Upload } from 'lucide-react';
import { parseMarkup } from '@/features/compendium/markup';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, IconButton } from '@/features/ui/primitives';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { diceLabel, parseRows, tableDice, type RandomTable } from './model';
import { useTablesStore } from './store';
import { TableDialog, type TableSettings } from './TableDialog';
import { TablesDataNotice } from './TablesDataNotice';

export function TablesListPage() {
  const { t, locale } = useT();
  useSeo(t('seo.pageTitles.tables'), t('seo.pageDescriptions.tables'));
  const navigate = useNavigate();
  const tables = useTablesStore((state) => state.data.tables);
  const deleted = useTablesStore((state) => state.deleted);
  const blocked = useTablesStore((state) => state.blocked);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<{ text: string; undo: boolean } | null>(null);

  const displayName = (table: RandomTable) => table.name.trim() || t('tables.untitled');

  const create = (settings: TableSettings) => {
    const store = useTablesStore.getState();
    const id = store.create(
      settings.name,
      parseRows(settings.rows, () => '').map(({ text, weight }) => ({
        text,
        weight,
      })),
      settings.dice,
    );
    if (!id) return;
    if (settings.description) store.update(id, { description: settings.description });
    navigate(`/dm/tables/${id}`);
  };

  const addExamples = () => {
    const store = useTablesStore.getState();
    const lines = (key: string) =>
      t(key)
        .split('|')
        .map((text) => ({ text, weight: 1 }));
    store.create(t('tables.examples.adjectiveName'), lines('tables.examples.adjectives'));
    store.create(t('tables.examples.nounName'), lines('tables.examples.nouns'));
    store.create(t('tables.examples.tavernName'), lines('tables.examples.taverns'), 'd6');
  };

  const focus = (id: string) =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-table-open="${id}"]`)?.focus(),
    );

  const remove = async (table: RandomTable) => {
    const ok = await confirmDialog(
      t('tables.list.deleteConfirm', { name: displayName(table) }),
      { tone: 'danger', confirmLabel: t('common.delete'), initialFocus: 'cancel' },
    );
    if (!ok) return;
    useTablesStore.getState().remove(table.id);
    setMessage({
      text: t('tables.list.deleted', { name: displayName(table) }),
      undo: true,
    });
  };

  const undo = () => {
    const id = useTablesStore.getState().undoRemove();
    if (!id) return;
    setMessage({ text: t('tables.list.restored'), undo: false });
    focus(id);
  };

  const duplicate = (table: RandomTable) => {
    const id = useTablesStore
      .getState()
      .duplicate(table.id, t('tables.list.copyName', { name: displayName(table) }));
    if (!id) return;
    setMessage({
      text: t('tables.list.duplicated', { name: displayName(table) }),
      undo: false,
    });
    focus(id);
  };

  return (
    <div className="page-shell">
      <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{t('tables.title')}</h1>
          <p className="page-description">{t('tables.description')}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Link to="/data" className={buttonClass({ className: 'w-full sm:w-auto' })}>
            <Upload size={16} aria-hidden="true" /> {t('tables.list.transfer')}
          </Link>
          <Button
            className="order-first w-full sm:order-none sm:w-auto"
            variant="primary"
            disabled={blocked}
            onClick={() => setCreating(true)}
          >
            <Plus size={16} aria-hidden="true" /> {t('tables.newTable')}
          </Button>
        </div>
      </header>

      <TablesDataNotice />

      {message && (
        <div
          role="status"
          className="notice notice-success mb-6 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{message.text}</span>
          {message.undo && deleted && (
            <Button size="sm" onClick={undo}>
              {t('tables.undo')}
            </Button>
          )}
        </div>
      )}

      {tables.length === 0 ? (
        <div className="empty-state flex flex-col items-center gap-3">
          <p>{t('tables.list.empty')}</p>
          <Button size="sm" disabled={blocked} onClick={addExamples}>
            {t('tables.list.examples')}
          </Button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tables.map((table) => {
            const name = displayName(table);
            const last = table.history[0];
            return (
              <li key={table.id} className="min-w-0">
                <article
                  className={panelClass(
                    'flex h-full min-w-0 flex-col gap-3 p-4 transition-colors duration-150 hover:border-arcane-500 hover:bg-ink-800',
                  )}
                >
                  <button
                    type="button"
                    data-table-open={table.id}
                    onClick={() => navigate(`/dm/tables/${table.id}`)}
                    className="flex min-w-0 items-start gap-3 rounded-lg text-left"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-ink-700 bg-ink-950">
                      <Table2 className="text-arcane-300" size={22} aria-hidden="true" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="font-display text-lg font-semibold text-ink-50 [overflow-wrap:anywhere]">
                        {name}
                      </span>
                      <span className="text-xs text-ink-400">
                        {t('tables.list.summary', {
                          count: table.rows.length,
                          dice: diceLabel(tableDice(table), locale),
                        })}
                        {' - '}
                        {t('tables.list.updated', {
                          date: new Date(table.updatedAt).toLocaleDateString(locale),
                        })}
                      </span>
                    </span>
                  </button>
                  {last && (
                    <p className="text-sm text-ink-200 [overflow-wrap:anywhere]">
                      <span className="font-semibold text-ink-50">{last.roll}:</span>{' '}
                      {last.text ? parseMarkup(last.text, locale) : t('tables.noRow')}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap justify-end gap-1">
                    <IconButton
                      label={t('tables.list.rollLabel', { name })}
                      variant="ghost"
                      size="sm"
                      disabled={blocked || table.rows.length === 0}
                      onClick={() => useTablesStore.getState().roll(table.id, 1)}
                    >
                      <Dices size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton
                      label={t('tables.list.duplicateLabel', { name })}
                      variant="ghost"
                      size="sm"
                      disabled={blocked}
                      onClick={() => duplicate(table)}
                    >
                      <Copy size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton
                      label={t('tables.list.deleteLabel', { name })}
                      variant="ghost"
                      size="sm"
                      className="hover:text-red-300"
                      disabled={blocked}
                      onClick={() => void remove(table)}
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

      {creating && (
        <TableDialog
          title={t('tables.form.createTitle')}
          submitLabel={t('tables.form.create')}
          initial={{ name: '', dice: '', description: '', rows: '' }}
          withRows
          onSubmit={create}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}
