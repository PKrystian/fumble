export const DM_SCREEN_KEY = 'fumble-dm-screen';
export const DM_SCREEN_VERSION = 2;
export const WIDGET_LIMIT = 20;
export const PIN_LIMIT = 20;
export const NOTES_LIMIT = 20000;
export const TAB_LIMIT = 12;
export const NAME_LIMIT = 60;
export const SNIPPET_LIMIT = 40;
export const SNIPPET_TITLE_LIMIT = 120;
export const SNIPPET_TEXT_LIMIT = 4000;
export const COLUMNS = [1, 2, 3] as const;

export const WIDGET_TYPES = [
  'initiative',
  'party',
  'dice',
  'conditions',
  'rules',
  'reference',
  'table',
  'notes',
] as const;

export type WidgetType = (typeof WIDGET_TYPES)[number];
export type Columns = (typeof COLUMNS)[number];

export interface Pin {
  category: string;
  id: string;
}

export interface Snippet {
  id: string;
  rule?: string;
  title?: string;
  text?: string;
  open?: boolean;
}

export interface ScreenWidget {
  id: string;
  type: WidgetType;
  title?: string;
  tableId?: string;
  pins?: Pin[];
  notes?: string;
  snippets?: Snippet[];
}

export interface ScreenTab {
  id: string;
  name: string;
  columns: Columns;
  widgets: ScreenWidget[];
}

export interface ScreenData {
  tabs: ScreenTab[];
  activeId: string;
}

export interface LegacyScreen {
  columns: Columns;
  widgets: ScreenWidget[];
}

export interface RuleSnippet {
  id: string;
  topic: string;
  title: string;
  rows: [string, string][];
  text?: string[];
}

export interface ScreenRules {
  topics: { id: string; name: string }[];
  rules: RuleSnippet[];
}

export function defaultWidgets(): ScreenWidget[] {
  return (['initiative', 'party', 'dice', 'conditions', 'notes'] as const).map(
    (type) => ({ id: type, type }),
  );
}

export function defaultScreen(): ScreenData {
  return {
    tabs: [{ id: 'main', name: '', columns: 2, widgets: defaultWidgets() }],
    activeId: 'main',
  };
}

export function rulesTab(name: string, rules: ScreenRules): Omit<ScreenTab, 'id'> {
  return {
    name,
    columns: 3,
    widgets: rules.topics.map((topic) => ({
      id: crypto.randomUUID(),
      type: 'rules',
      title: topic.name,
      snippets: rules.rules
        .filter((rule) => rule.topic === topic.id)
        .map((rule) => ({ id: crypto.randomUUID(), rule: rule.id })),
    })),
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit;
}

function optional(value: unknown, limit: number): boolean {
  return value === undefined || text(value, limit);
}

function unique(items: { id: string }[]): boolean {
  return new Set(items.map((item) => item.id)).size === items.length;
}

function isPin(value: unknown): value is Pin {
  return record(value) && text(value.category, 60) && text(value.id, 200);
}

function isSnippet(value: unknown): value is Snippet {
  return (
    record(value) &&
    text(value.id, 100) &&
    optional(value.rule, 60) &&
    optional(value.title, SNIPPET_TITLE_LIMIT) &&
    optional(value.text, SNIPPET_TEXT_LIMIT) &&
    (value.open === undefined || typeof value.open === 'boolean')
  );
}

function isWidget(value: unknown): value is ScreenWidget {
  return (
    record(value) &&
    text(value.id, 100) &&
    WIDGET_TYPES.includes(value.type as WidgetType) &&
    optional(value.title, NAME_LIMIT) &&
    optional(value.tableId, 100) &&
    (value.pins === undefined ||
      (Array.isArray(value.pins) &&
        value.pins.length <= PIN_LIMIT &&
        value.pins.every(isPin))) &&
    optional(value.notes, NOTES_LIMIT) &&
    (value.snippets === undefined ||
      (Array.isArray(value.snippets) &&
        value.snippets.length <= SNIPPET_LIMIT &&
        value.snippets.every(isSnippet) &&
        unique(value.snippets)))
  );
}

function isLayout(value: Record<string, unknown>): boolean {
  return (
    COLUMNS.includes(value.columns as Columns) &&
    Array.isArray(value.widgets) &&
    value.widgets.length <= WIDGET_LIMIT &&
    value.widgets.every(isWidget) &&
    unique(value.widgets)
  );
}

function isTab(value: unknown): value is ScreenTab {
  return (
    record(value) &&
    text(value.id, 100) &&
    text(value.name, NAME_LIMIT) &&
    isLayout(value)
  );
}

export function isLegacyScreen(value: unknown): value is LegacyScreen {
  return record(value) && isLayout(value);
}

export function isScreenData(value: unknown): value is ScreenData {
  return (
    record(value) &&
    text(value.activeId, 100) &&
    Array.isArray(value.tabs) &&
    value.tabs.length >= 1 &&
    value.tabs.length <= TAB_LIMIT &&
    value.tabs.every(isTab) &&
    unique(value.tabs)
  );
}

export function migrateScreen(value: unknown, version: number): unknown {
  if (version === 1 && isLegacyScreen(value))
    return {
      tabs: [{ id: 'main', name: '', columns: value.columns, widgets: value.widgets }],
      activeId: 'main',
    };
  return value;
}

export function isScreenBackup(
  value: unknown,
): value is { state: ScreenData | LegacyScreen; version: number } {
  return (
    record(value) &&
    ((value.version === DM_SCREEN_VERSION && isScreenData(value.state)) ||
      (value.version === 1 && isLegacyScreen(value.state)))
  );
}
