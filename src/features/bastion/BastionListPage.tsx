import { useState } from 'react';
import { Castle, Plus, Trash2, Upload } from 'lucide-react';
import { useCharacterStore } from '@/features/character/store';
import { characterLabel } from '@/features/statgen/model';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, IconButton } from '@/features/ui/primitives';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { BastionDataNotice } from './BastionDataNotice';
import { BastionDialog } from './BastionDialog';
import {
  currentTurn,
  LEVEL_RANGE,
  specialSlots,
  type Bastion,
  type BastionSettings,
} from './model';
import { useBastionStore } from './store';

export function BastionListPage() {
  const { t, locale } = useT();
  useSeo(t('seo.pageTitles.bastions'), t('seo.pageDescriptions.bastions'));
  const navigate = useNavigate();
  const bastions = useBastionStore((state) => state.data.bastions);
  const deleted = useBastionStore((state) => state.deleted);
  const blocked = useBastionStore((state) => state.blocked);
  const characters = useCharacterStore((state) => state.characters);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<{ text: string; undo: boolean } | null>(null);

  const displayName = (bastion: Bastion) =>
    bastion.name.trim() || t('bastion.defaultName');

  const create = (settings: BastionSettings) => {
    const id = useBastionStore.getState().create(settings, [
      { facilityId: 'bedroom', kind: 'basic', space: 'cramped' },
      { facilityId: 'courtyard', kind: 'basic', space: 'roomy' },
    ]);
    if (id) navigate(`/bastions/${id}`);
  };

  const remove = async (bastion: Bastion) => {
    const ok = await confirmDialog(
      t('bastion.list.deleteConfirm', { name: displayName(bastion) }),
      { tone: 'danger', confirmLabel: t('common.delete'), initialFocus: 'cancel' },
    );
    if (!ok) return;
    useBastionStore.getState().remove(bastion.id);
    setMessage({
      text: t('bastion.list.deleted', { name: displayName(bastion) }),
      undo: true,
    });
  };

  const undo = () => {
    const id = useBastionStore.getState().undoRemove();
    if (!id) return;
    setMessage({ text: t('bastion.list.restored'), undo: false });
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-bastion-open="${id}"]`)?.focus(),
    );
  };

  return (
    <div className="page-shell">
      <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{t('bastion.title')}</h1>
          <p className="page-description">{t('bastion.description')}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Link to="/data" className={buttonClass({ className: 'w-full sm:w-auto' })}>
            <Upload size={16} aria-hidden="true" /> {t('bastion.list.transfer')}
          </Link>
          <Button
            className="order-first w-full sm:order-none sm:w-auto"
            variant="primary"
            disabled={blocked}
            onClick={() => setCreating(true)}
          >
            <Plus size={16} aria-hidden="true" /> {t('bastion.newBastion')}
          </Button>
        </div>
      </header>

      <BastionDataNotice />

      {message && (
        <div
          role="status"
          className="notice notice-success mb-6 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{message.text}</span>
          {message.undo && deleted && (
            <Button size="sm" onClick={undo}>
              {t('bastion.undo')}
            </Button>
          )}
        </div>
      )}

      {bastions.length === 0 ? (
        <div className="empty-state flex flex-col items-center gap-3">
          <p>{t('bastion.list.empty')}</p>
          <Link to="/books/xdmg/7" className="document-link">
            {t('bastion.rulesLink')}
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {bastions.map((bastion) => {
            const name = displayName(bastion);
            const owner = characters[bastion.characterId];
            const special = bastion.facilities.filter((item) => item.kind === 'special');
            return (
              <li key={bastion.id} className="min-w-0">
                <article
                  className={panelClass(
                    'flex h-full min-w-0 flex-col gap-3 p-4 transition-colors duration-150 hover:border-arcane-500 hover:bg-ink-800',
                  )}
                >
                  <button
                    type="button"
                    data-bastion-open={bastion.id}
                    onClick={() => navigate(`/bastions/${bastion.id}`)}
                    className="flex min-w-0 items-start gap-3 rounded-lg text-left"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-ink-700 bg-ink-950">
                      <Castle className="text-arcane-300" size={22} aria-hidden="true" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="font-display text-lg font-semibold text-ink-50 [overflow-wrap:anywhere]">
                        {name}
                      </span>
                      <span className="text-sm text-ink-300 [overflow-wrap:anywhere]">
                        {owner
                          ? t('bastion.list.owner', {
                              name: characterLabel(owner, t),
                              level: bastion.level,
                            })
                          : t('bastion.list.level', { level: bastion.level })}
                      </span>
                      <span className="text-xs text-ink-400">
                        {t('bastion.list.summary', {
                          special: special.length,
                          slots: specialSlots(bastion.level),
                          turn: currentTurn(bastion),
                        })}
                        {' - '}
                        {t('bastion.list.updated', {
                          date: new Date(bastion.updatedAt).toLocaleDateString(locale),
                        })}
                      </span>
                    </span>
                  </button>
                  <div className="mt-auto flex flex-wrap justify-end gap-1">
                    <IconButton
                      label={t('bastion.list.deleteLabel', { name })}
                      variant="ghost"
                      size="sm"
                      className="hover:text-red-300"
                      disabled={blocked}
                      onClick={() => void remove(bastion)}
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
        <BastionDialog
          title={t('bastion.form.createTitle')}
          submitLabel={t('bastion.form.create')}
          initial={{ name: '', characterId: '', level: LEVEL_RANGE.min }}
          onSubmit={create}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}
