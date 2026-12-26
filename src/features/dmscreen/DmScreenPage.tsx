import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpenCheck,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { Panel } from '@/features/character/fields';
import { TextField } from '@/features/dpr/Fields';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, IconButton, Select } from '@/features/ui/primitives';
import { LoadErrorNotice } from '@/features/generators/DataStatus';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { loadScreenRules } from './data';
import {
  COLUMNS,
  NAME_LIMIT,
  rulesTab,
  TAB_LIMIT,
  WIDGET_LIMIT,
  WIDGET_TYPES,
  type Columns,
  type ScreenWidget,
  type WidgetType,
} from './model';
import { MASONRY_ROW, MasonryItem } from './MasonryItem';
import { RulesWidget } from './RulesWidget';
import { activeTab, useScreenStore } from './store';
import {
  ConditionsWidget,
  DiceWidget,
  InitiativeWidget,
  NotesWidget,
  PartyWidget,
  ReferenceWidget,
  TableWidget,
} from './widgets';

const GRID: Record<Columns, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 lg:grid-cols-2',
  3: 'grid-cols-1 lg:grid-cols-2 xl:grid-cols-3',
};

function WidgetBody({ widget }: { widget: ScreenWidget }): ReactNode {
  switch (widget.type) {
    case 'initiative':
      return <InitiativeWidget />;
    case 'party':
      return <PartyWidget />;
    case 'dice':
      return <DiceWidget />;
    case 'conditions':
      return <ConditionsWidget />;
    case 'rules':
      return <RulesWidget widget={widget} />;
    case 'reference':
      return <ReferenceWidget widget={widget} />;
    case 'table':
      return <TableWidget widget={widget} />;
    case 'notes':
      return <NotesWidget widget={widget} />;
  }
}

export function DmScreenPage() {
  const { t, locale } = useT();
  useSeo(t('seo.pageTitles.dmScreen'), t('seo.pageDescriptions.dmScreen'));
  const tabs = useScreenStore((state) => state.tabs);
  const tab = useScreenStore(activeTab);
  const { columns, widgets } = tab;
  const baseId = useId();
  const columnsId = useId();
  const addId = useId();
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const [type, setType] = useState<WidgetType>('rules');
  const [failed, setFailed] = useState(false);
  const store = useScreenStore.getState();
  const index = tabs.indexOf(tab);
  const tabName = (item: typeof tab, number: number) =>
    item.name.trim() || t('dmScreen.tabs.untitled', { number });
  const name = tabName(tab, index + 1);

  const select = (id: string, focus = false) => {
    store.selectTab(id);
    if (focus) tabRefs.current.get(id)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, position: number) => {
    const keys: Record<string, number> = {
      ArrowRight: (position + 1) % tabs.length,
      ArrowLeft: (position - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = keys[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(tabs[next]!.id, true);
  };

  const addRulesTab = async () => {
    const rulesName = t('dmScreen.tabs.rulesName');
    const existing = tabs.find(
      (item) =>
        item.name === rulesName &&
        item.widgets.length > 0 &&
        item.widgets.every((widget) => widget.type === 'rules'),
    );
    if (existing) {
      select(existing.id, true);
      return;
    }
    try {
      const rules = await loadScreenRules(locale);
      store.addTab(rulesTab(rulesName, rules));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  const removeTab = async () => {
    const ok = await confirmDialog(t('dmScreen.tabs.removeConfirm', { name }), {
      confirmLabel: t('dmScreen.tabs.remove'),
      initialFocus: 'cancel',
    });
    if (ok) store.removeTab(tab.id);
  };

  const reset = async () => {
    const ok = await confirmDialog(t('dmScreen.resetConfirm'), {
      confirmLabel: t('dmScreen.reset'),
      initialFocus: 'cancel',
    });
    if (ok) store.reset();
  };

  return (
    <div className="page-shell page-shell-wide">
      <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{t('dmScreen.title')}</h1>
          <p className="page-description">{t('dmScreen.description')}</p>
        </div>
        <Button onClick={() => void reset()}>
          <RotateCcw size={16} aria-hidden="true" /> {t('dmScreen.reset')}
        </Button>
      </header>

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label={t('dmScreen.tabs.label')}
            className="ui-tabs min-w-0 flex-[1_1_18rem] border-b-0 pb-0"
          >
            {tabs.map((item, position) => (
              <button
                key={item.id}
                ref={(element) => {
                  if (element) tabRefs.current.set(item.id, element);
                  else tabRefs.current.delete(item.id);
                }}
                id={`${baseId}-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={item.id === tab.id}
                aria-controls={`${baseId}-panel`}
                tabIndex={item.id === tab.id ? 0 : -1}
                onClick={() => select(item.id)}
                onKeyDown={(event) => onKeyDown(event, position)}
                className="ui-tab max-w-full break-words"
              >
                {tabName(item, position + 1)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={tabs.length >= TAB_LIMIT}
              onClick={() => store.addTab()}
            >
              <Plus size={16} aria-hidden="true" /> {t('dmScreen.tabs.add')}
            </Button>
            <Button
              size="sm"
              disabled={tabs.length >= TAB_LIMIT}
              onClick={() => void addRulesTab()}
            >
              <BookOpenCheck size={16} aria-hidden="true" /> {t('dmScreen.tabs.addRules')}
            </Button>
          </div>
        </div>
        {failed && <LoadErrorNotice text={t('generators.loadError')} />}
        <div className="flex flex-wrap items-end gap-2 border-b border-ink-700 pb-3">
          <div className="w-full max-w-xs">
            <TextField
              label={t('dmScreen.tabs.name')}
              value={tab.name}
              maxLength={NAME_LIMIT}
              placeholder={name}
              onChange={(value) => store.renameTab(tab.id, value)}
            />
          </div>
          <IconButton
            label={t('dmScreen.tabs.moveLeft', { name })}
            disabled={index === 0}
            onClick={() => store.moveTab(tab.id, -1)}
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </IconButton>
          <IconButton
            label={t('dmScreen.tabs.moveRight', { name })}
            disabled={index === tabs.length - 1}
            onClick={() => store.moveTab(tab.id, 1)}
          >
            <ArrowRight size={16} aria-hidden="true" />
          </IconButton>
          <IconButton
            variant="danger"
            label={t('dmScreen.tabs.removeNamed', { name })}
            disabled={tabs.length === 1}
            onClick={() => void removeTab()}
          >
            <Trash2 size={16} aria-hidden="true" />
          </IconButton>
          <div className="flex flex-wrap items-end gap-2 xl:ml-auto">
            <div className="flex min-w-0 flex-col gap-1 text-sm">
              <label htmlFor={addId} className="field-label">
                {t('dmScreen.addLabel')}
              </label>
              <Select
                id={addId}
                value={type}
                onChange={(event) => setType(event.target.value as WidgetType)}
              >
                {WIDGET_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {t(`dmScreen.widgets.${item}`)}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              variant="primary"
              disabled={widgets.length >= WIDGET_LIMIT}
              onClick={() => store.add(type)}
            >
              <Plus size={16} aria-hidden="true" /> {t('dmScreen.add')}
            </Button>
            <div className="hidden min-w-0 flex-col gap-1 text-sm lg:flex">
              <label htmlFor={columnsId} className="field-label">
                {t('dmScreen.columns')}
              </label>
              <Select
                id={columnsId}
                value={String(columns)}
                onChange={(event) =>
                  store.setColumns(Number(event.target.value) as Columns)
                }
              >
                {COLUMNS.map((value) => (
                  <option key={value} value={String(value)}>
                    {value}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>
      </div>

      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${tab.id}`}
        className="min-w-0"
      >
        {widgets.length === 0 ? (
          <div className="empty-state">{t('dmScreen.empty')}</div>
        ) : (
          <div
            className={`grid items-start gap-x-4 ${GRID[columns]}`}
            style={{ gridAutoRows: MASONRY_ROW }}
          >
            {widgets.map((widget, position) => {
              const title = widget.title?.trim() || t(`dmScreen.widgets.${widget.type}`);
              return (
                <MasonryItem key={widget.id}>
                  <Panel
                    title={title}
                    action={
                      <span className="flex gap-1">
                        <IconButton
                          label={t('dmScreen.moveUp', { name: title })}
                          variant="ghost"
                          size="sm"
                          disabled={position === 0}
                          onClick={() => store.move(widget.id, -1)}
                        >
                          <ArrowUp size={16} aria-hidden="true" />
                        </IconButton>
                        <IconButton
                          label={t('dmScreen.moveDown', { name: title })}
                          variant="ghost"
                          size="sm"
                          disabled={position === widgets.length - 1}
                          onClick={() => store.move(widget.id, 1)}
                        >
                          <ArrowDown size={16} aria-hidden="true" />
                        </IconButton>
                        <IconButton
                          label={t('dmScreen.remove', { name: title })}
                          variant="remove"
                          size="sm"
                          onClick={() => store.remove(widget.id)}
                        >
                          <X size={16} aria-hidden="true" />
                        </IconButton>
                      </span>
                    }
                  >
                    <WidgetBody widget={widget} />
                  </Panel>
                </MasonryItem>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
