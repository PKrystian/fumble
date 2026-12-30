# Fumble UI guidelines

This document defines the visual and interaction rules for new features. Use the shared
components in `src/features/ui/primitives.tsx` and the helpers in
`src/features/ui/styles.ts` before adding local Tailwind class sets.

## Core principles

- Familiar actions must look and behave the same on every page.
- Controls must have visible hover, keyboard focus, disabled, and selected states.
- Primary actions are rare. A page or panel normally has one primary action.
- Destructive actions must use the danger variant and require confirmation when data can
  be lost.
- Do not encode meaning with color alone. Use text, an icon, `aria-pressed`, or another
  semantic state as well.
- Keep controls usable at 200 percent zoom and on a 320 px wide viewport.
- All user-facing text belongs in both translation dictionaries.

## Shared components

Import controls from `@/features/ui/primitives`.
Import `inputClass`, `panelClass`, and link-compatible style helpers from
`@/features/ui/styles`.

### Button

Use `Button` for actions.

| Variant     | Use                                               |
| ----------- | ------------------------------------------------- |
| `primary`   | The main action, such as save, create, or roll    |
| `secondary` | Normal actions, such as import, edit, or apply    |
| `danger`    | Delete, replace, clear all, or another risky step |
| `success`   | A positive state change, such as healing          |
| `ghost`     | Icon tools of a list row, resets, and show more   |
| `remove`    | The delete icon among the icon tools of a row     |

Sizes are `sm`, `md`, and `lg`. The default is `md`. Use `IconButton` for an action that
contains only an icon. Always provide its `label` prop.

```tsx
<Button variant="primary" onClick={save}>
  <Save size={16} aria-hidden="true" />
  {t('common.save')}
</Button>

<IconButton label={t('common.close')} variant="ghost" onClick={close}>
  <X size={16} aria-hidden="true" />
</IconButton>
```

Do not create a new set of border, background, hover, focus, padding, and disabled classes
for a normal button. Add a shared variant only when the action has a recurring semantic
role that the existing variants cannot express.

#### Actions in a row

The same action looks the same on every page.

- Buttons with text have a border. `ghost` with text is only for resetting filters, Select
  all and Clear in a list of choices, Show more or Show less, and rows as wide as their list
  that open a group or pick an item.
- All buttons in one row have the same size and the same border. An icon button next to
  buttons with text or next to fields is `secondary`, and its delete button is `danger`.
- Icon tools repeated in every row or card of a list are `ghost` and `sm`, and the delete
  one is `remove`. The X that takes an item off a list is `remove` too. The X that closes a
  dialog or a message is `ghost`.
- Use `md` in page headers, dialogs, and empty states, and `sm` inside a panel, an entry, or
  a card.
- The primary action comes first, at most one per row. Next to Cancel or Back it comes last,
  in dialogs, inline forms, and step navigation. The actions that close a dialog stand on the
  right.
- Page headers use `header-actions`, other rows `action-row`. Related actions share one row
  that wraps. Do not stack each of them on its own line and do not mix them with text links.
- Icons in buttons are 16 px. Actions that add, delete, edit, copy, share, print, download,
  import, undo, or reset always carry their icon: Plus, Trash2, Pencil, Copy, Share2,
  Printer, Download, Upload, Undo2, RotateCcw. Submit and Cancel in a form have only text.
- `npm run ui:check` fails on other icon sizes, a delete icon without its variant, the same
  icon twice in one button, and Cancel after the main action.

### Fields

Use `TextInput` for text and number fields, `Select` for native select controls, and
`inputClass()` for a textarea or a specialized native control.

Every field needs a visible label. A visually hidden label is acceptable for search when
the surrounding context and placeholder are clear. Place help text below the control and
associate validation errors with `aria-describedby`.

A label that wraps its field (`label.field-label`) stacks the text above the field with a
4 px gap, the same as a label next to the field, so fields in one row line up.

`NumberField` keeps a rejected value only while the field has focus. After leaving it the
last valid value comes back, and a message under the field gives the range and says that the
previous value is back, until the next edit.

Fields use a 40 px default height, an `ink-950` background, an `ink-600` border, and an
`arcane-500` focus border. Do not use a different field height on the same toolbar. The
focus ring of a field lies on its border, so it never covers the label above it.

Single-choice dropdowns use the shared chevron, inset 12 px from the right border,
with 40 px of reserved end padding so text never touches the icon. Apply this to all
native dropdowns, including compact controls. Preserve native list boxes and the
browser indicator in forced-colors mode.

### Search

Use `SearchField` for every standard search box. It provides the same search icon, border,
focus treatment, spacing, and optional clear action.

```tsx
<SearchField
  value={query}
  onChange={(event) => setQuery(event.target.value)}
  onClear={() => setQuery('')}
  label={t('search.title')}
  clearLabel={t('common.clearSearch')}
  placeholder={t('search.placeholder')}
/>
```

Search behavior:

- Update results as the user types.
- Ignore leading and trailing whitespace when matching.
- Make matching case-insensitive unless the feature has a documented reason not to.
- Show a clear action only when the query is not empty.
- Preserve the query in the URL on browsable collections such as books and compendium
  categories.
- Keep keyboard navigation in command palettes. Standard list searches do not capture
  arrow keys.
- The search palette also finds the user's own characters, NPCs, spellbooks, and session
  log entries. They have their own kind label and open the entry, not the tool.
- Two results or list rows with the same name from different books show the short source
  code next to the name (`sharedNames` in `data/compendium/sources.ts`).
- Show an explicit empty state when there are no matches.

### Filters and selection

Use `ToggleChip` for compact filters and mode selection. Use `toggleChipClass()` when the
interactive element must be a `Link`.

Every toggle must expose its state with `aria-pressed` or `aria-selected`. Selected chips
use the arcane color. Unselected chips use the neutral ink color. Do not invent a second
selected color for a normal filter.

Filter behavior:

- Multiple values within one facet use OR logic.
- Different facets use AND logic.
- A filter toolbar shows the active count when filters are hidden in a dialog.
- A reset action appears only when there is something to reset.
- Resetting filters does not clear the search query unless the action explicitly says it
  clears all search options.
- Sorting is independent from filtering and remains stable when filters change.
- Filter and sort state belongs in the URL for browsable collections.

### Campaign extras

- The Fumble library at `/fumble-homebrew` is named Campaign extras (Dodatki kampanii) and
  explains under its title that the entries come from the campaigns of the Fumble group,
  are not official content, and are hidden by default. It links to Homebrew for the
  player's own entries.
- Entries marked `_fumble` are hidden everywhere until the visibility switch is on and the
  entry matches the chosen campaigns and content types: the Compendium, search, spellbook
  and plan pickers, the character creator, and DM tools. Use `useFumbleVisible` or
  `useVisibleSpellbookCatalog` instead of reading the switch directly. Entries marked
  `alwaysVisible` and entries already used by the open book, plan, creator draft, or link
  stay available. Classes keep their own spell lists for books that already use them.
- Keep search, result count, sorting, and active facet labels visible. Collapse facet
  controls on mobile behind a named button with `aria-expanded` and an active count.
- Keep library filters separate from the collapsible visibility settings.
  Show whether visibility is enabled and, when enabled, the number of entries before opening.
- Use 50 entries per page. Keep the page in the URL, reset it on search or facet changes,
  and preserve sorting. Announce the result count and page range with a polite status.
- Card excerpts are plain text. Distinguish classes from subclasses and show the parent
  class when available. Keep whole-card navigation and the original entry routes.
- Wrap dialog action rows on narrow screens; keep the save action visible.
- Start the personal library with the list and a named New entry action. Open editors
  in a dialog with a scrollable form and fixed Save and Cancel actions. Warn before
  discarding edits. Confirm named deletions with initial Cancel focus and offer undo.
- Search personal names in both languages, subtitles, and parent classes with Polish
  normalization. Wrap long labels and omit blank metadata. Sort by localized name or
  creation date and announce the result count and visible range.
- Preview imported content before adding it. Report duplicates and skipped records by
  reason. Keep invalid pasted text available for correction. Replacing restores live on
  Data backup and preserve identifiers, dates, translations, and local artwork.
- Report failed writes, unreadable storage, and conflicts between tabs persistently.
  Offer retry, current-data export, original export, and explicit recovery actions.
- A new persisted store with user data uses `protectedStorage(VERSION)` and `mergeStored`
  from `src/features/storage/keptData.ts`, never `fumbleStorage` directly, and gets a label
  in `keptLabels.ts`. Data that cannot be read is copied to `fumble.unreadable.<key>` before
  the first write, data saved by a newer version is never overwritten, and one shared notice
  leads to Kept originals on Data backup. Only plain preferences, such as the theme or the
  sidebar, stay on `fumbleStorage`.
- Keep local artwork visible. Require an explicit action per detail view to load remote
  Homebrew artwork. Provide keyboard panning and visible image errors in the crop dialog.

### Compendium browsing

- The spell catalog sorts by level by default, from cantrips to 9th level, then by name.
- Browse all entries within the application, with URL pagination and the current search,
  content edition, source visibility, filters, and sort order preserved.
- Filter using canonical source values. Translations provide labels, never identifiers.
  Keep unavailable selections visible and removable. Count selections from URL state.
- Group facet options in collapsible sections. Use searchable checkbox lists for large
  groups, show matching record counts, and keep selected options available at zero matches.
- Keep the dialog close action visible at 320 px. Show the live result count and a named
  action to return to the results. Reset facets without clearing the search query.
- Sort semantic scales by rank and numeric quantities by normalized units. Missing values
  stay last in both directions. Small catalogs need no filters with only one value.
- Omit empty metadata containers. Preserve the exact source when inheriting species fields.
- Long details use a collapsible table of contents. Subclass search and view mode belong
  in the URL. Keep printing sources alongside subclass names without duplicating them.
- A class feature shows its options (invocations, Metamagic, maneuvers, infusions, fighting
  styles) as full entries with the requirements and the rules text, not as a list of names.
  Each name links to the entry of the option. A list in alphabetical order is sorted again by
  the names of the current language. A feature that only points to a list on another page
  gets the same list below its text (`classOptions.ts`, `OptionRecords.tsx`).
- Sections inside a class feature use headings below the name of the feature, so the table of
  contents lists features only.
- A catalog filter must not use the name of another URL parameter: `q`, `sort`, `order`,
  `includeAny`, `view`, `page`, or `searchIn`.
- The list and the entry stand side by side from the `lg` breakpoint. Below it a page shows
  the list or the entry, never both, so an entry keeps a readable width on tablets.
- From the `lg` breakpoint a selected entry shows a Hide list / Show list button above its
  detail. Hiding the list gives the detail the full width; the choice lives under
  `fumble-sidebar` and the list always shows when no entry is selected.
- From the `lg` breakpoint the entry list sticks to the top of the window at full window
  height and scrolls on its own, while the detail scrolls with the page, so there is only
  one scroll bar for the entry. The list keeps its scroll position per category, also when
  the route changes, brings the selected entry into view, and returns to the top only when
  the browse page changes. The page returns to the top for every new entry.
- Every element with its own scroll area that sits inside a sticky or other positioned
  box must be `relative` itself. Otherwise absolutely positioned descendants, such as
  `sr-only` labels, escape its clipping and stretch the page with empty space.
- The catalog toolbar is one row at every width: Filters, the sort field filling the free
  space, the sort direction, and random entry. Active filters stand in the row below as
  chips, six at first, with Show all and Reset filters.
- An entry has one action row above its name, which starts with Hide list, and one row at
  its end for sending it to other tools.
- A class progression adds the columns of every selected subclass that has its own table
  (spellcasting, slots, psionic dice), under a column group named after the subclass. When
  the progression does not fit, each level becomes a row with its features, the extra
  columns as label and value pairs, and spell slots joined on one line.
- Tables have one named roll action, an announced result, and a highlighted matching row.
  Percentile ranges treat 00 as 100. Article illustrations retain their natural proportions.
- From the `md` breakpoint the category chips show the main categories and the open one; More
  categories shows the rest. Firearms appears only when a campaign extra or personal
  homebrew adds an entry to it.
- An empty result offers up to three similar names when the search looks misspelled, and one
  action that clears the search and the filters.
- Polish pages write dice with k (2k6) through `diceText`. Fields that take dice accept both
  letters and store d.

### Books and adventures

- Keep search, a live count, edition, sort, and active facet labels above the catalog.
  Open facets in a named dialog with an active count. Inherit the shared content edition
  unless the catalog URL selects another edition. Reset facets without clearing search or
  sort. Keep the catalog state when returning from the reader.
- Keep default edition and category groups. Alternate sorts order the whole result set.
  Cards use the localized and original title, wrapping metadata, and a neutral placeholder
  when artwork is unavailable. Omit missing metadata.
- Use a bounded desktop contents pane and a mobile contents dialog. Keep the reading
  controls reachable while scrolling. Mark the selected chapter, focus the target after
  navigation, and leave room above anchors for the controls. Preserve published chapter
  URLs and legacy anchors. Distinguish exact from approximate source jumps. Chapter titles
  carry no extra number in front, because books number their chapters themselves.
- Localize and render only the chapters being shown. In whole-book view start with the
  selected chapter and allow loading adjacent chapters in batches. Keep chapter jumps,
  readable static HTML, and a visible retry for unavailable translations.
- Keep the last opened chapter and section, reading mode, and width locally. Resume is
  explicit. Confirm clearing reading history and include it in Data backup. Report failed
  writes, preserve unreadable data, and offer recovery without touching other tools.

### Panels and cards

Use `panelClass()` for standard panels and cards. The default is an `ink-900` surface with
an `ink-700` border and a 12 px radius. Add padding and layout classes at the call site.

Clickable cards should change the border and background on hover. The entire intended card
area should activate the action. If a card contains secondary actions, those actions must
remain keyboard-visible and must not trigger the card action.

Do not add decorative colored strips, rounded bars, or capsule accents along one edge
of cards, panels, buttons, or list rows. Mark a selected row with its background, font
weight, and semantic state. When a colored border is needed, use the whole outline
with equal thickness on every side.
A card that opens a page is a link stretched over the card, so it opens in a new tab and
with the middle button; its secondary actions sit above it.

## Layout rules

- Standard content pages use `page-shell` with the documented width variant.
- Page titles use `page-title`; detail titles use `detail-title`.
- Place a short subtitle below the title with `page-description`.
- Major page sections use 24 to 32 px vertical separation.
- Toolbars wrap on narrow screens. Do not allow actions to overflow horizontally.
- No horizontal scrolling on mobile for anything people read: text, details, and tables.
  Horizontal scrolling is allowed only for short rows of choices people scan to find one
  item, such as the Compendium category chips.
- Data tables use `FitTable` (or `useStackedTable` / `useStackedTables` for custom or
  rendered HTML). A table that does not fit its container switches to stacked rows: each
  row becomes a block of header label and value pairs, and returns to a table once the
  container is wide enough again.
- Two-column grids start with `grid-cols-1`, so long options or words cannot widen the page
  below the breakpoint.
- Breakpoints in `src/index.css` (`xs` 380 px, then `sm` to `2xl`) grow with the text size
  from 125% up: at 150% `lg` starts at 1536 px. A breakpoint that
  Tailwind does not have, such as `xs`, also needs its `--breakpoint-` value in `@theme`;
  without it its classes override larger breakpoints. `short` means a narrow window that is
  also low for the chosen text size, such as a phone at 125% text: use it to drop extras from
  sticky bars and keep them reachable elsewhere on the page. Do not write `min-[...]` widths by hand. In
  code read the width with `useMinWidth` from `src/features/ui/viewport.ts`, which follows
  the same rule.
- Count the 256 px sidebar and any second column before you choose a breakpoint. Two dense
  panels stand side by side from `xl`, a list next to a panel from `lg`. When the width of
  the container varies, use an auto-fit grid with a minimum column width.
- Fields and text next to actions in a wrapping row get a minimum width
  (`flex-[1_1_9rem]`), so the actions wrap before a name breaks inside a word.
- Dialogs use a dark overlay, an `ink-900` panel, an `ink-700` border, and a maximum height
  with internal scrolling.
- On mobile, keep the primary action visible and move secondary actions below it when
  horizontal space is limited.
- Buttons in a page header use `header-actions`: full width and equal on phones, a wrapping row
  from `sm`. Fields without a visible label on wide screens get a `phoneLabel`.
- Messages pinned to the bottom of the window go into the `notice-stack` container, so they
  stand one above another instead of covering each other.

## Interaction rules

- Buttons perform actions. Links navigate.
- Native button type defaults to `button` through the shared component. Set `type="submit"`
  only in a form submission flow.
- Icon-only controls need an accessible label and normally a tooltip through `title`.
- Action rows above an entry show icons only below the `sm` breakpoint: wrap the visible text in `hidden sm:inline` and keep `aria-label` and `title` on the control, so the row stays on one line on a phone.
- Disabled controls remain readable and use the shared disabled treatment.
- Do not hide an essential action until hover. If a secondary card action is visually
  hidden on desktop, reveal it on `group-focus-within` and keep it visible on touch layouts.
- Enter submits a single-purpose text action, such as rolling a dice expression. Escape
  closes the topmost dialog or menu.
- A dialog opened from a sticky or otherwise positioned container renders through
  `createPortal` into `document.body`. Inside the container later page content, such as
  artwork, paints over it.
- Opening a dialog moves focus inside it. Closing it should return focus to the control
  that opened it when practical.
- Status changes use an `aria-live` region. Errors that need immediate attention use
  `role="alert"`.

- `FormDialog` with `draft={state}` compares the draft with its first value and asks before
  closing when anything differs, including values set by buttons and pickers. Pass the
  whole form state in every dialog with fields. Its `notice` slot keeps a list of problems visible
  above the actions of a long form, and each problem moves focus to its field.
- Fields in a component inside a dialog report changes with `useDialogDraft(state)`. The
  dialog that owns the close action uses `useDiscardGuard`, as `FormDialog`,
  `InitiativeDialog`, and the soundboard dialogs do, and asks once for all of them.
- `aria-label` on a control with visible text contains that text, for example Change theme:
  Dark.
- Progress bars use `.progress-bar` on the native `progress` element.
- The Back button closes the topmost dialog and stays on the page. `DialogBackGuard` in the
  layout handles it for every dialog. On a page opened directly from a link there is no
  earlier entry to block, so `backEntry.ts` adds one with the first dialog. `watchBack`
  runs in `main.tsx` before the router starts, because listeners on the window run in the
  order they were added. A page that guards unsaved work uses `usePageLeaveBlocker`,
  because only one router blocker can work at a time.
- Name copies with `copyName`, which numbers them instead of stacking the copy mark.
- In Polish show dice with k: `diceText` for a value or expression, `proseDice` for prose,
  and `typedDice` for what the user types. This also covers text for screen readers and PDFs.

### Backup imports

- Choosing a backup only validates it and opens a preview; it never writes stored data.
- Show the filename, creation date, format version, and collection counts before restore.
- Offer a current-data download before replacement and explain that entries are not merged.
- Empty backups need an explicit acknowledgement as well as destructive confirmation.
- Hidden file inputs stay out of the tab order; a named shared button opens the chooser.
- Routine backups of a single tool live only on Data backup, in one list with a named
  Download and Restore from file action per tool and the current item count. All tools
  share one preview with the filename, date, format, counts, the scope warning, a
  current-data download, and the empty acknowledgement. A scoped restore replaces only
  that tool and never reloads the page. Characters are the first row: Download exports all
  characters with the panel layout, and Import from file opens the character import
  dialog, which adds copies or replaces after confirmation. The Characters page keeps the
  single-character export on each card and links to Data backup. Import from D&D Beyond
  follows the backup list: it explains the three steps (public character, character data
  link built from a pasted character URL, copy the JSON), accepts pasted text or a file up
  to 5 MB, adds a new character, links to its sheet, and lists what could not be matched
  (unknown class, species, or background stay as text). The starting class becomes the
  main class and every other class becomes a multiclass row with its level and subclass;
  spell slots follow the multiclass table. Import from Foundry VTT or Roll20 follows it
  with the same text box, file button, result, and warnings: it recognizes a Foundry VTT
  dnd5e actor export or a Roll20 character JSON (5e sheet attributes, as Fumble exports
  them) and matches class, subclass, species, background, feats, spells, and items
  against the Compendium in the current language. Matched items get their Compendium
  stats; the rest stay as text.
  Tools stored as one browser entry (NPCs, factions, treasury, shops, calendar, schedule,
  and campaigns) use `storedTool()`. Download is disabled when there is nothing to save.
  Personal Homebrew keeps
  its own import and export for exchanging content.
- The Homebrew editor offers rules forms for spells, items, feats, species,
  backgrounds, and classes next to the plain compendium entry and the subclass. A rules form shows the language buttons first. In the
  base language it lists the rules fields (selects, checkboxes in bordered groups, number
  fields with a hint below the field) and then the texts; in another language it shows only
  the name and texts, with the base text as the placeholder. Saving writes the entry in
  every language, and an entry made with a form opens in the same form, not as JSON. An own
  creature opens in the monster builder, the same as from the Compendium.
- Deleting an own class, subclass, species, or background names the characters that use it in
  the confirmation. Their sheets keep its name (`Character.ownNames`), stop following its
  rules, and show a notice. A raw `hb-` identifier never reaches the screen.
- Repeating parts of a rules form, such as species traits, are bordered groups with a
  numbered legend and a danger icon button to remove them, plus an Add button below the
  last group. Lists with a required count (three ability scores, two skills) are checkbox
  groups; the count is named in the legend and checked when saving.
- The character creator lists personal Homebrew species and backgrounds with the core
  options, without the More options toggle.
- Tool pages show the saved status as text. Recovery actions (retry, current-memory
  download, original download, reload, explicit replacement) appear only while saving
  failed, the stored data is unreadable, or another tab changed it, with a link to Data
  backup. A tool that needs recovery is marked unavailable in the Data backup list.
- Data backup shows the date of the last full backup and the share of browser storage in
  use, with a warning from 80 percent.
- Stores reload silently when another tab changes their key and nothing is unsaved here.
  With unsaved or conflicting data they stop writing and ask the user which version to keep.
- Full backups, Google Drive copies, and character files may have up to 200 MB, because they
  carry images. Files of a single tool stay under 10 MB. The preview of a chosen backup
  opens right below the file buttons.

### Google Drive sync

- Data backup shows a Google Drive section only when the build has a Google client id
  (`VITE_GOOGLE_CLIENT_ID`). It follows the export and import panels.
- Connecting asks Google for the app folder scope only. Fumble keeps one file there and
  never sees other Drive files. The access token lives in memory for the open tab and is
  never stored.
- After connecting, the section shows the date of the copy on Drive, the last sync from
  this browser, and one plan notice: no copy yet, local changes, newer copy on Drive, the
  same data, or a conflict when both sides changed since the last sync.
- Send to Drive is the primary action unless Drive has the newer copy. When the copy on
  Drive has changes this browser lacks, the action becomes Replace copy on Drive with the
  danger variant and asks for confirmation.
- Download from Drive never writes data directly. It opens the shared backup preview with
  Google Drive as the file name, so restore follows the backup import rules above.
- Automatic sending is an opt-in checkbox. While the tab is connected it sends changes every
  minute and pauses with a warning when the copy on Drive changed on another device.
- Delete copy from Drive uses a confirmation and leaves local data unchanged. Disconnect
  revokes the token.

### Live session

- Live session (`/live`) has a host panel and a join panel. A link with `?join=CODE`
  puts the join panel first and fills in the code.
- The host opens a room with one primary action. The open room shows the six-character
  code in large monospace type, Copy player link, and Close room with the danger variant.
  Closing asks for confirmation only while players are connected.
- Connected players appear in a `FitTable` with HP, AC, conditions, and a named Disconnect
  action. A player who has not sent a character yet reads as joining. Player rolls appear
  newest first with the character name, the roll label, the result, and the time.
- When the signalling server is out of reach, an open room keeps its players and code, says
  that new players cannot join, and reconnects by itself.
- Players pick one of their party characters and type the code. Connecting, connected, and
  error states replace the form with a status notice and Cancel or Disconnect.
- Connected characters also appear in the Party panel of the DM Screen and in Add from
  roster in Initiative, marked with a "live" label. They are not added to the DM's roster.
- An Initiative row added from a character keeps its character id. While that character
  is connected, its HP, maximum HP, AC, conditions, and concentration follow the player's
  sheet; DM edits to those fields are replaced on the next update from the player.
- The character sheet header has a Join live session link (`/live?character=ID`, which
  selects the character). While the sheet's character is connected it reads Live in room
  CODE and links to the session page.
- In the Party Treasury, connected characters are recipients with a "live" label. Handing
  out loot sends their share through the session instead of changing the DM's roster, and
  the status names how many were sent and how many need the loot link instead.
- A player who receives loot gets it added to the sheet at once and sees a status toast in
  the place of the offline toast, with Open the sheet and Close.
- Each connected player row has Sheet, Message, and Disconnect actions with accessible
  names that include the character. Sheet opens a read-only `FormDialog` with the
  portrait, combat values, conditions, abilities, skills and passives, spells and slots,
  inventory with coins, features, and limited uses. It follows live changes and closes
  when the player leaves.
- Message opens a `FormDialog` with one labelled textarea (up to 1000 characters) and Send.
  The player sees it in a status toast titled Message from the DM and in a Messages from
  the DM list on the Live session page. Live toasts stack above each other.
- HP and condition changes the DM makes in Initiative on a linked connected row go to the
  player's sheet: damage uses temporary hit points first, and the player sees a status
  toast naming the damage or healing. Changes that came from the player are not sent back.
- Message all players appears under the player table once someone is connected and opens
  the same message dialog for everyone at once.
- A tab remembers its room for the session. After a reload the DM reopens the same code
  and the player rejoins automatically. A player who loses the connection retries up to
  six times with growing pauses, shown as a warning notice with the attempt number and
  Cancel; closing the room, a full room, or a version mismatch end it without retrying.
- Add to character in the Compendium also lists connected characters for items, with a
  "live" label and a notice that the item goes straight to the player. The status says
  whether it was sent; there is no sheet link for a connected character.

### Offline use

- A service worker (production builds only) keeps the navigation shell, serves visited
  pages network first with a cached fallback, and serves Fumble's own files listed in
  `offline-manifest.json` from the cache once fetched. Requests to other sites pass through.
- Data backup has an Offline use section (`#offline`) with one row per group (tools and
  interface, compendium, books and adventures, wiki and maps): the size, how much is
  downloaded, a short Download button, and Remove for optional groups. Accessible names
  include the group. Downloading any group also fetches missing interface files. Download
  everything shows the total size; progress uses a labelled progress bar with Cancel.
  Groups with no files are hidden. The section states what still needs a connection and
  shows browser storage use and whether it is persistent; downloading asks for
  persistent storage.
- Ten seconds after the service worker is ready, the tools and interface group is downloaded
  in the background, two files at a time, so every tool opens offline after the first visit.
  Data saver, 2G, 3G, and being offline skip it. The group includes the lists the tools read,
  such as classes, spells, items, and loot tables (`TOOL_DATA` in `offline/manifest.ts`). The
  rest of the Compendium, books, and wiki stay on demand.
- After the first visit the page tells the worker which files it has loaded, so the opened
  page works offline. When Fumble cannot start, a `role="alert"` notice appears above the
  prerendered text.
- Going offline shows a dismissible status toast linking to Offline use. A new version
  waits until the user chooses Reload in a status toast; Later dismisses it.
- A page that was not downloaded shows the application with a message that the browser is
  offline and a link to Offline use, not the message about an updated version.
- When data does not load, use `LoadErrorNotice` or `DataStatusNotice` from
  `generators/DataStatus.tsx`: the text, Try again, and, without a connection, a link to
  Offline use. A form that needs the data, such as Level up, stays blocked until it is there.

### Typed damage and dice results

- Damage accents identify the thirteen damage types using the shared `damage-badge` and
  `damage-panel` classes with `data-damage`. Keep names and Lucide icons alongside color.
- Damage panels use a uniform 1 px border in the damage type color on all sides, visible
  without hover. Do not add a thicker accent on one edge.
- Damage type selectors list bludgeoning, slashing, and piercing first, in that order.
  Sort the remaining types alphabetically by their labels in the current locale.
- Damage accents use dedicated pale colors on ink surfaces; they do not replace the
  arcane selection, danger actions, validation, or keyboard focus colors.
- Build mixed damage from named expression components. Target defenses belong to the
  current target, separately from saved weapon and spell recipes.
- Sum matching damage types before resistance and vulnerability. Show original and
  adjusted totals, including immunity and rounding.
- The dice page owns its inline latest result and history. Other pages use a collapsible
  result dock, initially compact, with the same detail presentation.
- The compact dock shows every die that counts and the modifiers as a sum
  (`4 + 3 + 4 + 2 = 13`), and discarded dice on a line below. Damage has one line per
  component with its type, then the value after defenses when they changed it. A single die
  without a modifier shows only the total.

### Session journal

- Keep session selection, search, campaign filtering, and sorting in the journal list.
  Remember the selected session locally; keep private search text out of public URLs.
- Use separate Notes, Transcript, and Summary views. Notes and summary save locally;
  transcript edits have explicit save and cancel. Load long transcripts in batches,
  with opt-in following of new entries.
- Recording belongs to the session and language selected at start, including queued
  audio. Show starting, listening, processing, retry, and error states. Audio is not archived.
- Reusable campaign context boards have a name and plain text. Sessions select boards by
  stable identifier. Make shared edits explicit and allow adding facts from the session.
  Export previews separate context from session events, notes, and summary.
- Keep recording controls and language labels readable at 320 px. Export and context
  management are secondary actions. Clipboard and file exports show their scope.
- Show local-save failures with an emergency export and a link to Data backup. Journal
  delete dialogs name the item, request initial focus on Cancel, and offer undo.
- Opening the journal never writes. Keep an unreadable journal and a journal changed in
  another tab untouched until the user loads the saved version or replaces it explicitly.
- The list and exports show dates in the page language, and a recording time only when
  something was recorded.

### Soundboard

- Keep private search text local. Categories, favorites, and independent sorting may
  use URL state. Search localized and original names with Polish normalization.
- Show category counts, a live result count, distinct empty states, and fifty cards
  per page. Reorder only in manual order, using a handle, keyboard, or named moves.
- Cards have wrapping names, a track or playlist label, and visible secondary actions.
  Use one column at 320 px. Card action toolbars use the shared compact size and
  retain the shared 44 px touch targets. Forms stack fields before desktop columns.
- Track and category edits have explicit save and cancel. Validate blank and duplicate
  category names. Confirm named deletions with initial Cancel focus and offer undo.
- Keep a small visible YouTube player and a sticky playback status with a stop action
  and a music volume slider. Music and effects use the same `VolumeSlider`.
  Loading, blocked autoplay, paused, playing, and error states must be accurate.
  Never hide a playing iframe. Read events only from the exact YouTube iframe and origin after a playback action.
  Do not load third-party scripts in the application origin.
- Report local save failures persistently, allow retry, and download current in-memory
  tracks, categories, favorites, and order. Preserve unreadable storage without overwriting
  it; offer its original contents for recovery and an explicit replacement flow.
- Backup validation checks identifiers and category references before replacement.
  Preserve old snapshots through migration without discarding user tracks. The page keeps
  only library cleanup (clear, restore examples); backups live on Data backup.
- Sound effects sit between the player and the library and contain only effects the
  user added. One-shot effects are compact buttons and may overlap; loops are toggle
  chips with a repeat icon, `aria-pressed`, and a name that says it is a loop. One
  action stops every effect, and effects have their own volume.
- Each effect plays a YouTube fragment in a small visible player, at most four at once,
  each with its own stop action. Loops seek back to their start; one-shots close when
  the fragment ends.
- Names of ready tracks are shown without the genre and length added by YouTube. A name typed
  by the user is shown as typed.

### Campaign wiki

- Keep the campaign title and introduction visible on mobile. Open the campaign page
  catalog in a named dialog with focus containment, Escape, and focus restoration.
  Desktop catalogs stay available while reading, with their own bounded scrolling.
- Search titles and plain article text with normalized Polish characters. Keep search,
  category, and catalog page in the URL, including when opening another article.
  Sort by localized category and title, and show at most 50 links per catalog page.
- Count meaningful articles, excluding empty starter placeholders. Campaigns with only
  a map show their campaign name, an empty article state, and the map link.
- Long articles have collapsible contents with stable section anchors. Show the source
  language when it differs from the interface language. Keep native link behavior.
- Wiki fact cards use wrapping labels and values; stack each pair on narrow article
  widths. Put artwork beside facts when the article has room and above them on narrow
  screens. Preserve the image proportions. Omit blank facts. Wide tables have named,
  focusable scroll containers.
- Map viewports allow page scrolling at base zoom, keyboard panning when enlarged,
  and visible instructions. Editor cells use one Tab stop and arrow-key navigation.
- Local map drafts show saved or unsaved state. Keep failed drafts in memory, offer
  retry and a current-draft download, and confirm deletion with initial Cancel focus.
  Do not discard the displayed draft when deleting its stored copy fails.
- Static wiki pages contain complete sanitized articles, headings, internal links,
  campaign navigation, and the map link. Visual map masks are not a security boundary.

### Loot generator

- Keep generator configuration and the selected result locally across modes, navigation,
  refresh, and language changes. Results own immutable generation parameters; rerolling
  items uses those parameters rather than the current form. Explain pending form changes.
- Use canonical item metadata for eligibility and the shared content edition filter.
  Skip incomplete entries with a named Homebrew link. Unknown rarities require opt-in. The
  campaign in use limits the pool, and the settings name it.
- Party selection searches names, classes, and subclasses locally with Polish normalization.
  Keep role filtering, stable sorting, counts, and actions for matching results together.
  Default to party characters. Bound the scrolling list and paginate fifty entries so
  generation actions remain reachable. Wrap character names and put metadata below them.
- Validate integer levels 1-20 and positive integer party counts beside their fields.
  Return focus to Add level group after removal. Announce loading, failures, empty pools,
  selection counts, and generated results without moving focus away from the action.
- Show source, meaningful metadata, and explicit attunement requirements in result rows.
  Proficiency matching is advisory; unknown requirements and unresolved variant bases
  need visible review text. Choose a concrete variant base from the original eligible pool.
- Show coins, valuables, and their combined known value without pricing magic items.
  Optional division uses copper precision and shows the remaining amount.
- Keep at most fifty named, dated results. Selecting history does not change the form.
  Copy and text download include the selected result and its parameters. Confirm named
  deletions with initial Cancel focus. The general backup includes configuration and history.
- Loot backups follow the Backup imports rules: Data backup holds the download and the
  scoped restore; the generator shows only its saved status and recovery actions.
- Keep failed writes in memory with retry and an emergency JSON backup. Preserve unreadable
  stored contents, offer their original download, and require explicit replacement before
  overwriting them. Use shared controls, notices, panels, and uniform selected outlines.
- Send to treasury adds the gold, gems or art (one row with the value in its name), and
  items to the party treasury once per result, says how many items fit, and links to the
  treasury.

### Party treasury

- The treasury (`fumble-treasury`) keeps coins, up to 500 items, and the last 50 loot
  links. Items come from the Compendium picker, manual rows, the Loot Generator, or the
  Encounter Builder and keep the sheet data from Add to character.
- Each item row has a named Goes to select listing party characters (characters without
  the DM role). Coins are shared by the checked characters, per denomination; coins that do
  not split evenly stay in the treasury or go to a chosen recipient. A live preview lists
  each share and what stays.
- Hand out the loot asks for confirmation with the shares, adds coins and items to the
  characters in this browser (stacking compendium items already carried), removes them from
  the treasury, and records a loot link per character. Without party characters the section
  explains how to add them.
- Loot links use the share link format. On the share page the player picks a character
  (the most recently edited is preselected) or is told to create one first; the coins and
  items are added to that character's sheet.
- Adding an item by hand is a separate, named action below the list.

### Encounter builder

- Keep the current draft and named encounters locally. Opening, duplicating, or deleting
  a named encounter requires an explicit action. Open a copy for editing and save updates
  explicitly. Confirm deletions and replacing a draft with initial focus on Cancel.
- Validate party counts and levels beside their inputs. Explain incomplete totals, separate
  zero XP from missing XP, and show the remaining budget for the selected difficulty.
- Keep the creature catalog in normal page flow, with localized and original name search,
  source, habitat, result counts, sorting, and pagination. Use the shared content edition
  and Homebrew visibility. Distinguish Any habitat from missing habitat.
- Keep totals above long rosters. Put wrapping creature names before metadata and count
  controls on mobile. Return focus to search after adding and to a nearby control after
  removal. Announce totals, empty results, and loading failures.
- Preview the selected combatants before appending them to Initiative. Explain missing
  stats and keep the current round, turn, and participants. Keep the encounter available.
- Preserve unreadable storage, allow retry and emergency export, and include the draft
  and library in full backups. Scoped backups and restores live on Data backup.
- Generate encounter builds a whole roster for the target difficulty from the monsters that
  match the search and habitat, in one of four styles (mixed group, one strong monster,
  leader with minions, horde). Without other settings it takes monsters of one habitat from
  the Monster Manual, and a checkbox adds the other books. Monsters from adventures are left out unless the DM includes
  them, later groups prefer the creature type of the first one, and the total never exceeds
  the budget. Replacing a roster asks first; a selection where nothing fits says so.
- Add combatants carries each monster's initiative modifier and advantage to the tracker
  and lists Advantage with its stats. Monsters also bring saving throw bonuses (from the
  English stat block, with ability modifiers for the rest), legendary actions, and Legendary
  Resistance. Monsters marked In lair use the lair counts, and a monster with lair actions
  adds one Lair actions entry at initiative 20, hidden from players.
- Loot for this encounter is a closed disclosure that loads items only when opened. It rolls
  individual treasure or a hoard for the tier of the average party level, saves the result
  in the Loot Generator history, lists gold, gems, and items, and offers Send to treasury.

### Initiative tracker

- Keep round, active participant, and turn actions together above the queue, visible
  while scrolling. Mark the active row with text, semantic state, and a uniform outline.
  Announce turn changes without moving focus. Start explicitly and stop at the first
  turn when moving backwards. Allow named moves within ties without changing scores.
- Wrap names and stack controls at 320 px. Participant search jumps to a named row
  without filtering or reordering the queue. Keep search text local and use shared
  fields, role filters, and accessible dialogs for finding and previewing characters.
- The character dialog adds the whole party at once. The Encounter Builder and the Loot
  Generator start with the saved party while nothing else is saved.
- On phones the name takes the first line of a row and hit points with the row actions the
  second, so a name breaks only between words. Rows of lair actions have no hit points,
  Armor Class, or legendary fields.
- Distinguish missing stats from zero. Use explicit save and cancel for detailed edits.
  Confirm named removals and clear actions with initial focus on Cancel, then offer
  undo and return focus to a nearby row or the add form.
- Keep save failures and competing tab changes visible. Offer retry, current-memory
  download, and original download as applicable. Require explicit confirmation before
  replacing unreadable or conflicting data. Scoped restores on Data backup preview the
  file, round, turn, and count before replacing initiative data only.
- Each row has a named hide and show toggle; hidden rows carry a Hidden from players badge.
- The Player screen panel opens the player view in one named window and sets what it
  shows: player hit points as numbers, a status, or nothing; monster and NPC health as a
  status or nothing; and conditions. The player view is read only and noindex. It follows
  stored changes from other tabs, leaves out hidden participants and armor class, shows
  the round, Now, and Up next in large type with a polite live region, scrolls the active
  row into view, and offers full screen when the browser allows it. Health statuses are
  Unhurt, Wounded, Bloodied (half or less), and Down, always as text.
- Each participant keeps an optional initiative modifier (-100 to 100) and an initiative
  roll mode: Normal, Advantage, or Disadvantage. The add, preview, and edit forms set
  both next to the score, and the roll button rolls 1d20, or two d20s keeping the higher
  or lower, plus the modifier. The status line names the dice, the kept die, and the
  modifier. A fixed stat block score moves by 5 when the mode changes until it is typed
  over or rolled.
- Stat block creatures bring their modifier and advantage when a trait grants it without
  a condition (English and Polish wording); their fixed score then includes the +5.
  Characters from the roster bring their initiative bonus and advantage from the
  Invisible condition or a feature that grants it. Rows show an Advantage or
  Disadvantage badge.
- Initiative rolls opens a dialog listing monsters and NPCs before player characters,
  each with a named modifier field, roll mode select, and roll button. Roll for NPCs and
  monsters and Roll for everyone save every result in one change and announce the count
  politely; each row shows its last roll. Modifiers save on Enter or blur and show an
  inline error when invalid. Blocked data disables rolling with an alert.
- Conditions are badges with a named remove button and an Add condition select that lists
  only the conditions not yet applied. The free text field is Notes. Effects list their
  name, rounds left or until removed, and the end of turn saving throw, each with a named
  remove button. Add effect opens a dialog with the name (required), duration in rounds (1
  to 10000, blank means until removed), and an optional saving throw text; errors move
  focus to the field. Durations count down at the start of that participant's turn.
- Concentration is a text field per participant. Lowering its hit points while it is set
  adds a reminder with the damage and the Constitution DC (10 or half the damage, up to 30) and Kept concentration or Lost concentration buttons.
- Reminders sit under the turn controls in a polite live region and only show when there
  is one: an effect that ended (dismiss), an end of turn saving throw (Saved, end the
  effect, or Failed, keep it), and concentration checks. Reminders for removed participants
  are hidden, and clearing or reloading the list removes them.
- Legendary actions and Legendary Resistance show uses left with a named Use button
  (disabled at zero) and a named restore button. Legendary actions return at the start of
  the creature's turn. The add, preview, and edit forms set both counts (0 to 20, blank
  for none) and keep uses already spent up to the new count. The Bestiary preview offers
  Fight in its lair when the lair changes the counts or adds lair actions. Lair entries
  show a Lair actions badge and the initiative 20 rule instead of hit points, armor class,
  conditions, and effects. They always come after other combatants on the same count, so
  they get no tie buttons next to them. An entry made from a Bestiary creature or an
  encounter keeps the creature id and has a Show lair actions button with the creature's
  lair actions from the Bestiary; the text opens on its own when the entry's turn comes.
  Add lair actions next to Add from roster adds a plain entry for homebrew or custom lairs.
  Rolling initiative never changes a lair entry; it stays at 20.
- Start combat asks for confirmation while a participant has no initiative and names them.
  Current HP above the maximum is an error in the form, and a cleared HP field gets its value
  back.
- Area effect opens a dialog with the effect name, damage (a number, or dice rolled into
  the shared roll dock), a saving throw select with No saving throw, the DC (required to
  roll saves), and Half damage on a successful save. Targets are unchecked checkboxes,
  leaving out lair entries; a checked target shows its save bonus (filled from the
  participant), the result select, damage taken (Normal, Resistance, Vulnerability,
  Immunity), and the damage with the hit points after it. Roll saving throws rolls a d20
  with the bonus for each checked target into the roll dock. Apply damage lowers hit points
  (never below 0) for targets with known hit points in one change, closes the dialog, and
  reports the count.
- The player screen lists condition names, effects with rounds left, and notes when
  conditions are shown.
- With more than three participants, rows that are not active are compact: name, badges, hit
  points, and actions, with the rest behind a named Details toggle.
- The hit points field also takes a change, such as -7 or +5. A monster or NPC at 0 hit
  points is marked Defeated and skipped by the turn controls.
- Add from the Bestiary searches monsters on the page and adds up to twenty copies with
  numbers. A name that came from the Bestiary links to its entry.
- During a fight the order stands above the add section, so the active turn is in view.
- Lair actions start hidden from players. The player screen has no sidebar.

### Battle map

- The Battle Map (`/dm/battle-map`, in the DM section after Initiative) keeps one grid in
  `fumble-battle-map`: squares, hexes (pointy top, odd rows shifted right), or none (maps
  saved before the option count as squares), 5 to 60 columns and rows, 1 to 100 feet per space,
  an optional
  background image (scaled to at most 2000 px and stretched over the grid), fog, revealed
  squares as ranges, and up to 200 tokens. Full backups validate it.
- The toolbar has pressed tool buttons (Move, Measure, Reveal, Cover), the Fog of war for
  players checkbox, Reveal all and Cover all (disabled without fog), the Grid select
  (Squares, Hexes, or None, announced in the status), and a Space size select. A status line under it shows the hint for the tool or the last result.
- The map is an SVG group in a scrollable, focusable region. Move drags tokens by the
  square; tokens are buttons named with their column and row, and arrow keys move a
  focused token one square. Measure drags a dashed line and shows the distance on the map
  and in the status (squares counted like the 2024 grid rules, hexes by hex distance,
  times the feet per space). Reveal and Cover paint the dragged rectangle of rows and
  columns. On hexes a token sits on its center hex and covers the hexes within half its
  size, rounded down; distances between tokens and Reveal around use those hexes. Fog dims hidden squares for the DM.
- Without a grid no lines are drawn, tokens keep fractional positions, arrow keys move them
  a quarter of a space (a whole space with Shift), and distances are straight lines in feet.
  The background image keeps its proportions from the top left corner, and the rows follow
  them. Columns and rows still set the scale and the invisible cells of the fog. With a
  background image the toolbar also has Set scale: the user picks a line length of 1, 5, or
  10 spaces and drags it along the grid drawn on the map. The map then changes its columns
  and rows, keeps tokens and fog on the same spot of the image, reports the new size in the
  status, and returns to Move. Going back to squares or hexes moves tokens to the nearest
  space.
- Tokens list their name, the distance from the selected token, and a named remove
  button. The selected token shows its size (Medium or smaller to Gargantuan), color, Hide
  from players (locked when the Initiative participant is hidden), and, with fog, a reveal
  radius and Reveal around. Add tokens from Initiative adds every participant without a
  token, except lair entries (player characters from the top left, others 14 columns away),
  gives creatures from the Bestiary their size, keeps large tokens from overlapping, and
  reports the count; Add token needs a name and moves focus to the field when it is empty. Tokens linked to Initiative use the participant's name, show the active
  turn with a gold ring, and fade at 0 hit points.
- Map settings is a closed disclosure with columns, rows, and feet per square (one inline
  error, applied with Apply size, keeping revealed squares and tokens inside the grid), the
  background image input with errors in an alert, Remove background, and Clear the map
  behind a confirmation.
- Open the player view opens `/dm/battle-map/players` in its own window. It follows the
  map and Initiative from storage, shows the round and the visible turn, hides tokens
  that are hidden or have no revealed square, draws fog as solid black, and offers full
  screen like the Initiative player screen. The board fits the window without scrolling.
- A board without a grid takes the proportions of its image, so no empty strip remains, and
  Full width fits the map to the panel.
- The empty board follows the theme through `--map-board`, `--map-grid`, and
  `--map-measure`. A background image keeps the light grid lines.

### Character sheets

- The character list keeps search text local. Role filter, sort order, and page may use
  URL state. Search localized class and species names with Polish normalization, show
  the result count and range, and use fifty cards per page. Card actions for duplicate,
  export, and delete stay visible. Deleting a character asks for confirmation with initial
  focus on Cancel and offers undo.
- Choosing a character file only validates it and opens a preview. Show the filename,
  date, names, and counts. Import duplicates as copies unless the user explicitly selects
  replacement. Apply a panel layout from a file only after opting in. Full Fumble backups
  can restore characters without touching other data.
- The portrait opens full size in the shared image viewer; a small Change portrait
  button at its lower right picks a new image (cropped square, 640 px) and the one at
  the upper right removes it. Without a portrait the frame adds one.
- Character Settings has Sheet appearance: an accent color radio group (Blue, the
  default, plus Green, Red, Violet, Gold, and Teal) and a header background image
  (cropped 4:1, 1200 px). The sheet page sets `data-accent`, which swaps the `arcane`
  color tokens for the whole page in both themes; each preset keeps the arcane contrast
  pairs. The header background sits behind the identity panel under an ink overlay
  (`.sheet-backdrop`) so the fields stay readable. Both live on the character and travel
  with its exports.
- A character can link one spellbook in the Spells tab, pick an existing book, or create
  one from its class, subclass, levels, and spellcasting modifier. While linked, the book
  is the source of the spells picked from the Compendium: adding, removing, and preparing
  on the sheet change the book, and the sheet mirrors the book. Spells typed in by hand
  stay on the character. Unlinking keeps every spell on the character, and a deleted
  book leaves a notice with Unlink. The spellbook page links back to linked characters.
- Synchronize class, species, and background data only after those choices or the level
  change. A manually edited synchronized value stays manual until its named restore
  action. Synchronized features and spells are read-only, collapsible, and can be copied
  as personal entries. Opening a sheet never writes unchanged data.
- Keep a sticky status bar with armor class, hit points, initiative, speed, inspiration,
  and the roll mode. Rolls from the bar, panels, and the Rolls tab use the shared roll
  dock and history with the character name in the label.
- Hit point changes accept positive whole amounts only. The amount field is a number input
  with step arrows so it can be changed with the mouse. Show current, maximum, and
  temporary values as text and a labelled meter. Show death saves at zero hit points.
- Skills are grouped under Strength, Dexterity, Intelligence, Wisdom, and Charisma in that
  order, as on the paper sheet, and sorted by their localized name inside each group.
- Class, subclass, and species features that set a base armor class (Unarmored Defense,
  Crimson Gift) or raise the hit point maximum per level (Draconic Resilience, Dwarven
  Toughness, Crimson Gift) are read from their text, also from list items, and stay
  current on every open while synchronization is on. The feature bonus is stored apart
  from Max bonus and named in a note under the hit point fields.
- A Max bonus field holds temporary maximum hit point increases such as Aid. Raising it
  raises current hit points by the same amount; lowering it caps current at the new
  maximum. Everything that shows or heals to a maximum uses the maximum plus the bonus. A
  long rest keeps the bonus, and a note under the fields offers a one-click clear.
  Rests summarize their effects before confirmation and announce the result.
- Number fields keep the typed draft, commit only valid whole numbers within their
  documented range, describe errors with the field, and restore the saved value on blur.
  A field whose value recalculates hit points (level, Constitution, Max, Max bonus) uses
  `commitOnBlur`, so it commits on blur or Enter and never counts half-typed numbers.
- Changing the class, a class level, or Constitution on the sheet moves the hit point
  maximum by the change in the average, so rolled hit points keep their difference. A
  sheet without a maximum takes the average, and dropping to level 1 resets it. The
  Level up dialog shows the whole new maximum with Max bonus and features.
- The note under Armor Class lists each source once as `name: value`, separated by commas.
  The magic bonus of armor or a shield is part of the value of that item.
- Sheet panels have a layout menu with named moves between positions and columns.
  Pointer dragging is an addition, not the only way to reorder. On narrow screens
  panels collapse individually, keep their own order, and start with hit points and combat.
- Sheet tabs use the tablist pattern with arrow, Home, and End keys. The selected tab
  belongs in the URL. Removing a row is immediate, names the item, and offers undo.
- Compendium pickers are comboboxes with arrow selection, Enter, Escape, source labels,
  a visible empty state, and an announced addition. Entry selection dialogs search both
  names with Polish normalization and offer clearing the selection.
- Report failed writes, unreadable storage, and changes from another tab persistently.
  Offer retry, current-data download, original download, reload, and explicit replacement.
  Character PDF export embeds a font that covers Polish characters.
- Concentration is a select of the sheet's concentration spells, with Something else for a
  free text effect. The status bar lists concentration, conditions, and exhaustion as
  links to their rules; concentration has its own end button. Damage while concentrating
  shows a Constitution save prompt (DC 10 or half the damage, at most 30) with roll,
  passed, and failed actions. Dropping to 0 hit points or gaining an incapacitating
  condition ends concentration and says so.
- Conditions are toggle chips; exhaustion has lower and raise buttons, a level of 6, and a
  short description of its effect. A long rest lowers exhaustion by one level. Free text
  covers other conditions and effects. Conditions, exhaustion, and worn armor change rolls
  made from the sheet and the current speed, never the stored values or shown bonuses; the
  Combat panel lists each active effect in one short line.
- A calculated value that differs from the typed one, such as an ability score raised by an
  item, is shown under the field with the name of its source. The field keeps the base value.
- With two or more spellcasting classes, the save DC and spell attack are listed once per
  class with the class name.
- Limited uses live in their own panel. Small pools show one checkbox per use, larger
  pools show spend and regain buttons. Editing name, uses, and recharge happens in an
  explicit edit mode. Rests restore the pools they recharge on. A pool can also regain one
  use on a short rest and all of them on a long rest.
- Items that need attunement, and manual items, show an Attuned checkbox. The inventory
  shows the attuned count and warns above three.
- The Actions tab starts with Attacks: every equipped weapon and an Unarmed Strike, with
  the attack ability and details as text, a to-hit roll button, a damage button whose
  visible text is the expression, and an icon button for critical damage that doubles
  the dice. Free-form actions follow under Other actions.
- Inventory rows show charges with the shared uses tracker and the recharge time, an
  Equipped checkbox for armor, weapons, and items with bonuses, and a named Details
  disclosure for weight, container, charges, bonuses, and weapon stats. Contents are
  indented under their container (at most three levels); a cycle or a missing container
  shows the item at the top level. The inventory states carried weight against Strength x
  15 and coin weight (50 coins per pound) and warns above capacity. Dawn restores dawn
  charges, rolling the regain dice when set, and announces what it restored; the DM
  screen party widget offers the same for every party character.
- Consumable items show a small Use button (named Use one and the item) that lowers the
  quantity by one and is disabled at zero. Items from the Compendium are consumable when
  they are potions, scrolls, ammunition, explosives, food, or single-use gear such as
  torches, oil, acid, and rations, unless they have charges; D&D Beyond imports keep their
  consumable flag. Details has a checkbox to turn it on or off for any item.
- Item bonuses apply only while the item is equipped and, if it needs attunement,
  attuned: Armor Class, saving throws, ability checks, proficiency bonus, spell attack,
  spell save DC, Unarmed Strikes, and ability scores for the character, attack and damage
  for that weapon. Adding an item from the Compendium takes weight, weapon stats, charges,
  regain dice, bonuses, armor limits, and containers from the item data as a starting point
  the user can edit. Only personal homebrew without such fields is read from its text.
- Spell, item, and feat entries in the Compendium show Add to character when characters
  exist. The dialog preselects the most recently edited character, blocks duplicate spells
  and feats, raises the quantity of an item already carried, and links to the sheet tab.
  Boons and character options (supernatural gifts) use the same dialog and become
  features with their type as the source; the Features tab also has a boon picker.
- Multiclassing sits under the identity fields. Without extra classes it shows a hint and
  an Add a class button, disabled without a main class or at character level 20. Each
  row has a class select labelled by its number (Class 2, Class 3), the subclass select,
  a level field limited by the room left to level 20, and a remove button named with the
  class number. Add a class opens the Level up dialog with a new class chosen, so a new
  class is always a gained level. The main level field becomes Class level, the total shows as Character
  level, and the character level always equals the sum of class levels. Missing multiclass
  minimums (13 in the primary abilities of the main and the new class) show as amber
  text under the row and never block the choice. Synchronization adds every class's
  features, the multiclass armor, weapon, and tool proficiencies, mixed hit dice (one
  shared counter with a Spend button per die size), and granted spells. The list and header
  show classes as Wizard 4 / Fighter 1.
- Level up is the primary header button, disabled at level 20. Its dialog shows the level
  plan notes for the next level, a Class to level up select (main class, each extra class
  with its level, and A new class when one is left) with a New class select and the
  multiclass minimum warnings, and preselects the planned class. Hit points
  by average or a d-die roll logged to the roll dock (roll required when chosen, Constitution
  increases add hit points for every level), a subclass select when the class reaches its
  first subclass level in its own edition (preselected from the plan), the Ability Score
  Improvement choice (+2, +1/+1 with distinct abilities, a feat of the class's edition, or
  later, abilities capped at 20), epic boon and fighting style selects, the new class and
  subclass features, all for the level of the chosen class, and for casters the cantrip,
  prepared spell, and slot changes (combined across classes by the multiclass table, with
  Pact Magic kept apart) with an Update spell slots option that keeps used slots. Feats already on the sheet are left out.
  Without a class it asks for the hit point increase. The sheet announces the new level.
- Level up asks for every choice a 2024 class gives at that level in a Choices at this level
  section of checkbox groups: skills and tools gained by multiclassing, Divine or Primal
  Order, Blessed Strikes or Elemental Fury, Weapon Mastery, Expertise, Eldritch Invocations,
  Metamagic, cantrips, spells, and Mystic Arcanum. They are optional and can be added on the
  sheet later. The first casting class also sets the spellcasting ability.
- A feat, a subclass, and later levels of feats already on the sheet add their own choices to
  the same section (ability increase, spells, skills, saving throws, languages, maneuvers,
  runes). The creator asks for the same groups under the feat or subclass that gives them.
- Proficiencies, speed, and Armor Class from subclasses, feats, and species traits are added
  by the sheet. An older sheet is updated only where the player did not change the value.
- Limited uses of class and subclass features (Rage, Bardic Inspiration, Channel Divinity,
  Focus Points, Superiority Dice, and similar) are added by the creator and by Level up. Update from class features in the
  resources panel appears only when the counts differ from the class table.
- Regular and Pact Magic slots of the same level are separate rows with their own spend and
  recover buttons.
- Subclass lists show each subclass once, prefer the edition of the class, and add the book
  in parentheses to a subclass from another edition.
- Content added from the Compendium changes its language with the page. Text typed by hand
  stays as it is.
- The three column sheet layout starts at 1280 px. Narrower screens use the single column.
- The Companions tab keeps familiars, companions, mounts, summons, and forms, each with a
  name, kind, AC, current and maximum HP, speed, and notes. Creatures come from a bestiary
  picker under an Add as kind select, or Add your own. Bestiary creatures show their stat
  block on demand (loaded only then) and link to the Bestiary. Add to Initiative adds the
  creature as a player participant named with its owner. A form has Take this form and
  Return to your own form; the active form is highlighted and appears in the status bar
  effects with an end button. Removing offers Undo. While a form is active the sheet uses its
  Armor Class, speed, Strength, Dexterity, and Constitution and lists its actions. In the 2024
  rules the character keeps its hit points and gets temporary ones; in the 2014 rules the
  status bar shows the form's hit points, damage lowers them first, and the rest carries over.
- The Downtime tab keeps projects with a name, kind (nonmagical item, magic item, spell
  scroll, Potion of Healing, other activity), days needed, cost in GP, notes, days spent
  as text and a labelled progress bar, and a named remove button with Undo. Spend days
  takes a number up to the days left and announces the result. The Also advance the
  campaign calendar option moves the calendar by those days and adds a calendar event
  when a project finishes. A finished project offers Add to inventory once; a project from
  the Compendium adds the full item, otherwise a plain item with its name. The tab links
  to the crafting calculator.

- Active effects open from an Effects button in the sheet status controls, in a
  `FormDialog` rendered into `document.body` with a portal, because the sticky status
  bar uses a backdrop filter that would otherwise trap the fixed overlay inside it. Ready-made effects come from one select with Add and turn on; New effect
  opens an inline editor form with a name, a concentration checkbox, and up to ten
  labelled change groups (applies to, ability, bonus, dice, roll). Ability, dice, and roll
  fields appear only for targets that use them. Each effect row has an active checkbox,
  a summary of its changes, and named Edit and Remove icon actions.
- An active effect is a badge in the status bar with a named Turn off action. A
  concentration effect works only while the character concentrates on its name; turning
  it on starts that concentration, and the dialog marks it as not working otherwise.
  Ready-made spells have a Cast by someone else checkbox, checked when the spell is not on
  the sheet; such an effect needs no concentration from this character.
- Mage Armor works only without armor. Putting on armor or a shield takes off the piece it
  replaces.
- Effects change AC (with the effect named in the breakdown), saving throws, ability
  checks, skills and passives, initiative, walking speed, and weapon and spell attacks.
  Effect dice and advantage or disadvantage are added only to rolls made from the sheet.
- Every spell row with a Compendium entry opens its description on the sheet and has Cast,
  which spends the lowest free slot or offers a higher one or a free use, and
  starts concentration. The result says what was spent and offers Undo. A linked spellbook and its characters share used spell slots.
- On phones the status bar has shortcuts to combat, spells, and equipment. In a `short` window
  the bar leaves out the shortcuts and experience, and experience shows in the row under it.
- Inventory rows are compact; the description, container, and weapon data are in Details. On
  phones a closed row shows the name, the quantity, Equipped, and Use; the name field,
  attunement, weight, and Remove appear with Details. A new row without a name stays open.
- War Caster, Eldritch Mind, and similar traits give Advantage on concentration saves.
- Classes of sidekicks and playtest material are a separate group at the end of the class
  list.

### Crafting and downtime

- The calculator (`/crafting`, in the Player section) has a kind select (nonmagical item,
  magic item, spell scroll, Potion of Healing), an optional Compendium item picker for
  items, the price in GP for nonmagical items (filled from the English item price, with an
  inline error), rarity, category, and Consumable for magic items (filled from the item),
  the spell level for scrolls, and the number of characters working (1 to 10).
- Results follow the 2024 rules: a nonmagical item takes a day per 10 GP, rounded up, and
  materials worth half the price; magic items use the rarity table, halved and rounded up
  for consumables other than spell scrolls; scrolls use the Spell Scroll Costs table; a
  Potion of Healing takes 1 day and 25 GP. Helpers divide the time, rounded up, and the
  time for one character stays visible. The requirements list names the tool for the item
  category.
- Add as a project picks a character and a project name (filled from the item or the
  kind) and links to the character's Downtime tab. Without characters it links to the
  character list. The magic item and spell scroll tables stay below the calculator in
  scrollable regions.

### Character creator

- `/character/new` builds a D&D 2024 character in eight steps shown as an ordered list of
  step buttons with `aria-current="step"`; each shows a check when its choices are done, and
  only the current step's label is visible on narrow screens. Steps can be visited in any
  order; Next and Back move one step and focus the step heading. Create character stays
  disabled until the review lists no missing choices, and each missing choice links to its
  step. New Character on the list opens the creator; Blank sheet instead keeps the old flow.
- Options are radio cards (name and one line of facts) with a search field for long lists.
  Backgrounds and species show the Player's Handbook ones first; a checkbox adds the rest,
  with the book shown in the card. Multi-choice lists are checkbox groups that say how many
  are chosen and disable the rest at the limit; skills the character already has are checked,
  disabled, and marked.
- Class steps say "choose a class first" and show no check until a class is chosen.
- Feats and origin feats follow the same Show other books checkbox as backgrounds and
  species.
- The draft lives under `fumble-creator` until the character is created. Class skill choices,
  spellcasting, starting equipment with item ids, background ability options and feats, and
  species skill, origin feat, and lineage choices come from `src/data/generated/builder.json`,
  generated by `npm run data:builder` (also part of `data:build`). Spell counts, slots, and
  save DC come from the class table through the spellbook casting profile. Choices inside
  subclass features stay on the sheet.
- Every other choice is asked in the step it belongs to, with the shared select and checkbox
  group controls: lineage or ancestry, species cantrip, spellcasting ability, species tool,
  and origin feat proficiencies in Species; tool, second feat, and feat proficiencies in
  Background; open equipment items (a tool, instrument, focus, or weapon) below the chosen
  option in Skills and equipment; and the Divine or Primal Order in Class. The Class
  features step lists one fieldset per Ability Score Improvement level (a feat select with
  Ability Score Improvement first, then one ability select per increase), then Fighting
  Style, Weapon Mastery, Expertise, Eldritch Invocations, and Metamagic, and says when the
  class has nothing to choose. Feat lists show only feats whose level and ability
  prerequisites the character meets. Spells from species, feats, Fighting Styles, and Pact
  of the Tome are picked in Spells and become extra spells on the character with their
  source and spellcasting ability.
- Custom background is the first background card. It follows the 2024 rules: a name, an
  optional description, three abilities for the increases (kept in ability order), an origin
  feat, two skills, one tool with suggestions from mundane Compendium tools, and equipment
  option A written one item per line (a leading or trailing count sets the quantity, and
  Compendium names link their items) plus 0 to 50 GP; option B is always 50 GP. The
  increase choice appears once three abilities are chosen. The created character keeps the
  background name as text, the tool, a feature with the description, and the feat with its
  id. Switching to another background keeps the custom draft.
- Lists of spells show the core books and a switch for other books, also in Level up. With D&D
  2014 content a notice says that the creator uses the 2024 rules.
- Below the missing choices, the review shows a "Worth checking" notice for choices that are
  allowed but likely mistakes: the same skill twice, the background Origin feat taken again
  when it is not repeatable, a main class ability below 13, a spellcasting ability below 13,
  and Constitution below 10. Each item has a button to its step; it never blocks Create.
- Random character in the creator header fills every step from the visible content: class
  (and subclass from level 3), background with increases for the class's main abilities,
  species without repeated skills, the suggested standard array, equipment, languages,
  spells, and a name from the species name table. It keeps the level and opens the review.
  When the draft already has a class, background, species, or name, it asks first.
- Feats, spells, invocations, and metamagic from other books follow the same More options
  rule, also in the random character. Spells are grouped by level in collapsible groups, and
  every option can show its description in place.
- The spellcasting ability field names the feat or species it applies to.
- Spells that the class or subclass always has prepared are left out of the picks, also in
  the random character and in Level up. A Wizard of a 2024 school picks its free spells in a
  separate group.

### Reading settings

- The sidebar controls above the navigation (search and language) are full width and left
  aligned: icon and label on the left, a chevron or shortcut on the right.
- In the collapsed sidebar, the language list opens beside its button, to the right of the
  sidebar and above the page, so it is never clipped.
- Between the `md` and `lg` breakpoints the sidebar is always the narrow rail. Its Expand
  button opens the full menu over the page and does not change the stored choice.
- With `(pointer: coarse)` the narrow rail shows only Home, Compendium, and one button per
  section, each at least 44 px high with its name under the icon. A section button opens the
  full menu. Every section in `navigation.ts` has an `icon` for this. Rows of the full menu
  are also at least 44 px high on touch screens.
- The Reading panel on Settings has radio groups for the font (default,
  Atkinson Hyperlegible, OpenDyslexic), text size (100 to 150%), and spacing. Settings live
  under `fumble-reading` and set `data-font`, `data-spacing`, `data-size` (from 125%), and
  the root font size on `<html>`, so every rem-based size scales. Print views keep their own fonts and spacing.
  Fonts are served from `public/fonts/reading` with their OFL license files.

### Spellbooks

- A spellbook holds only the spellcasting part of a character: name, edition (2024 or
  2014), class, subclass, level, and the spellcasting ability modifier. It is stored
  separately from character sheets under `fumble-spellbooks` and restored from the Data
  backup page.
- Multiclassing adds more classes in the spellbook dialog, each in a named fieldset with
  its own class, subclass, level, modifier, and a named remove action. The character level
  is the sum of all class levels, may not exceed 20, and sets the proficiency bonus.
  Spellcasting classes each get their own heading and stat tiles; slots of two or more
  spellcasting classes come from the Multiclass Spellcaster table of the book's edition
  (half casters round up in 2024 and down in 2014), Pact Magic stays separate.
- Every book spell belongs to one class or is an extra spell. Extra spells are always
  prepared and do not count toward limits; an extra spell from a linked character shows its
  source in the badge. Multiclass books show the class of each spell as a badge, and the
  class spell list tab has a class select.
- Each class in the spellbook dialog has an Extra cantrips field (0 to 5) for class features
  such as Magician or Thaumaturge. It raises that class's cantrip limit and is filled from
  the character when a book is created or linked.
- Campaign extras classes with spellcasting tables are available in both editions and use
  their own spell lists. Their subclasses of official classes join those classes. Pickers
  offer them only when campaign extras are visible or the book already uses them.
- Derive the proficiency bonus, save DC, attack bonus, cantrip limit, prepared or known
  spell limit, wizard spellbook size, spell slots, and Pact Magic from the class table of
  the selected edition. Limits are shown as counters with a warning when exceeded, never
  as blocks.
- Spells granted by class or subclass features are listed as always prepared, do not
  count toward limits, and can be hidden individually with a named restore action.
- Spell slots use the same spend and recover controls as character sheets. Short rests
  restore Pact Magic, long rests restore every slot. Adjust slots opens a dialog with a
  number field per slot level (and Pact Magic) that adds to or removes from the table
  value; adjusted rows show the change next to their label.
- The book page uses the tablist pattern for the book and the class spell list, with the
  selected tab in the URL. Removing a spell is immediate, names the spell, and offers undo.
- Spells are added and removed from the class spell list of the book. The Compendium
  spell detail shows one Add to a spellbook action above the source line, only when
  spellbooks exist. It opens a dialog to choose the book and the class or extra spell,
  adds the version of the book's edition, and confirms with a link to the book.

### Ability score generator

- The generator uses the tablist pattern for its four methods (roll dice, standard array,
  point buy, manual), with the selected method in the URL and remembered under
  `fumble-statgen`.
- Rolling shows each score as a stat tile with its dice; dropped dice are struck through
  and named. Rolled values and the standard array are assigned with one select per
  ability; choosing a value that another ability holds swaps the two.
- Point buy uses the shared spend and recover icon buttons, shows the cost of each score
  and the points left, and disables raises the budget cannot pay for.
- Abilities are a list of rows: on small screens each row shows the total and modifier
  next to the name and the controls below; from `sm` the rows align into columns under a
  visual header.
- Background bonuses follow D&D 2024 (+2 and +1, or +1 to all three). Other bonuses cover
  2014 species, feats, and rewards. Totals above 20 get a warning badge, never a block.
- Using the scores on a character opens a dialog that previews the current and new
  scores. The character sheet ability panel has a From the generator action below the
  scores, with the same dialog and an undo.

### NPCs

- NPCs are kept under `fumble-npcs`, up to 500, with a searchable list filtered by faction
  and status on the left and the selected NPC on the right. The list dot uses the color of
  the NPC's faction.
- Portrayal fields (appearance, voice and mannerisms, personality, motivation) and the
  secret each have a roll button that picks from `src/data/npcs/traits.json`, with Polish
  text in `src/data/npcs/pl/traits.json`. Fill empty fields rolls only the empty ones.
- A stat block is a link to a bestiary entry chosen from a search that loads the bestiary
  only when opened. Relationships point to other NPCs by id and are removed when that NPC
  is deleted. Meetings take the Campaign Calendar date when the calendar is in use.
- The Faction Tracker lists the NPCs of each faction and can add a new one, and the Name
  Generator can save any generated name as an NPC. Shared NPCs leave out the secret, the
  faction, and the relationships.

### Session zero

- Session zero answers are kept under `fumble-session-zero`: your own answers, up to 12 player
  answers received by share link, and the campaign expectations.
- Each topic is a radio group of four chips (Fine, Ask first, Veil, Line) named by the topic.
  The selected chip uses a colored border and fill, and the rating names stay visible, so the
  meaning never depends on color.
- Group answers combine every sheet and show the strictest rating for each topic, with the
  count of players who gave it. Custom topics with the same name in different sheets are
  merged.
- Answers from a player who already sent some ask whether to replace them or keep both. Player
  notes are part of the copied summary.
- Table cards open as a full screen dialog with X-Card, Rewind, Pause, and Fast forward. Each
  card fills the screen with a short message for the table and returns to the card grid.
  On phones the four cards form a 2 by 2 grid that fills the screen below the title, so all
  of them are visible without scrolling; the dialog still scrolls vertically on very short
  screens.
- A topic without an answer stays unanswered. It is never counted as Fine; the page and the
  summary say how many answers are missing.

### Faction tracker

- Factions are kept under `fumble-factions`, up to 100, with a list of faction buttons on the
  left (color dot, attitude, finished clocks) and the selected faction on the right. The
  faction color is decoration only; names and attitudes carry the meaning.
- Party standing runs from -10 to +10 and reads as Hostile, Unfriendly, Neutral, Friendly, or
  Allied. Renown runs from 0 to 999 with optional named ranks. Standing and renown changes
  write a history entry with the optional reason and, once the Campaign Calendar is in use,
  its current date.
- Goal clocks have 4, 6, 8, or 12 segments drawn as a pie with a text label for screen
  readers. A faction turn rolls a d6 for each unfinished clock: 1 to 3 no progress, 4 or 5
  one segment, 6 two segments, and records the results in each faction's history.
- A new faction opens with the name field focused; Details is the first panel.

### Share links

- Characters, spellbooks, level plans, saved encounters, random tables, shops, Damage
  Calculator setups, Monster Builder drafts, factions, NPCs, session zero answers,
  treasury loot links, and the session schedule have a Share button. It opens a dialog with the link in a read-only field and a Copy link button;
  the link is built after the dialog opens, so the field reads as preparing until then.
- The data travels in the link fragment after `/share/#`, compressed with `deflate-raw` and
  encoded as base64url, so it never reaches the server. Portraits and backdrops stored as data
  URLs and table roll history are left out. Links over 8000 characters show a warning.
- Links use format 2: field names have short codes (`packing.ts`), and default values, ids,
  and dates that the receiver gets anew are left out. Rows linked to the Compendium (items,
  spells, feats, shop stock) carry the entry id and only what differs from it. Character
  links (`compactCharacter.ts`) also leave out the class features and spells that the sheet
  adds by itself. Every other kind has its fields in `SHAPES` in `compactEntry.ts`.
- Links that people already have must keep opening, in format 1 and 2. Never reorder or
  remove `PACKED_KEYS`, only add new fields at the end, and never change the defaults in
  `SHAPES`. A new shared kind needs its shape there and a case in `compactEntry.test.ts`.
  When the Compendium data does not load, the share page says so and offers Try again.
- When an entry has private notes, the dialog leaves them out unless Include notes and
  downtime is checked.
- The share page validates the data with the same checks as backups, shows the kind, name,
  and a one-line summary, and adds a copy with new ids only when the user chooses Add to my
  Fumble. A shared monster shows its stat block; Add saves it to My
  Homebrew, and Open in the Monster Builder asks before it replaces a draft. Shared
  encounters warn that they replace the current draft. The page is not indexed.
- A shared schedule says that its dates go to the Session Schedule, where dates added from
  the same schedule before are updated by id and keep the receiver's plans and session log
  links, and the receiver's own dates stay.

### Session schedule

- The schedule (`fumble-schedule`, up to 500 dates) keeps real dates with an optional
  start time, length in quarter hours, title, campaign, place or link, a private plan for
  the DM, and a recap for players. The add dialog can repeat a date every 1, 2, or 4 weeks,
  2 to 26 times, and reports how many dates fit. Errors sit under their fields, and focus
  moves to the first invalid one.
- The Next session panel names the nearest date with Today, Tomorrow, or the days to go.
  The campaign filter applies to the panel, calendar, lists, share link, and calendar file.
- The month calendar uses the real Gregorian calendar with weeks from Monday in Polish
  and Sunday in English. Day buttons have full names with counts of planned dates and
  session log entries, a pressed state for the chosen day, and the current date for today.
  Dots mark planned dates and session log entries, with a text legend. The chosen day lists
  its dates and its session log entries with their summary or notes.
- Upcoming dates run from the nearest; past dates run from the latest. Past or linked
  dates offer a session log entry select (entries from the same day first), Create a
  session log entry with the date's title, date, and campaign, Open in Session Log, and Use
  as player recap. A deleted entry is reported as missing. Removing a date offers Undo.
- Share and Download dates (.ics) leave out plans and session log links. The .ics file
  holds upcoming dates as UTC events (4 hours when no length is set), so every calendar shows
  the right local hour, or all-day events without a start time.
- Repeated dates continue the session number in the title (Session 1: The Mine, Session 2:
  The Mine) and leave out the private plan and recap of the first date.

### Campaign calendar

- The campaign calendar keeps the date as a count of days and minutes under
  `fumble-calendar`, so changing the calendar keeps the year and the day of the year of
  every date, event, and weather roll.
- Presets are the Calendar of Harptos, the Galifar Calendar, and the Gregorian calendar,
  whose month and weekday names come from `Intl` in the current language. A custom
  calendar is edited in a draft form and saved only when every month has a name and 1 to
  100 days.
- Changing the calendar asks first when there are events or weather, and the notice after it
  has Undo, which brings back the exact dates.
- The month grid uses one button per day, named with the full date, today, and the number
  of events. Festival days of Harptos show as a single cell. Weekday headers use three
  letters, or numbers when the short names would repeat.
- Weather follows the d20 temperature, wind, and precipitation tables with a base
  temperature for the climate and season. Temperatures show in degrees Fahrenheit in
  English and Celsius in Polish. Travel uses the travel pace and vehicle speeds in miles.

### Damage calculator

- The damage calculator keeps up to four setups under `fumble-dpr`. Setup chips choose the
  setup being edited; the comparison table and chart always show all of them.
- Each attack is a bordered group named by its heading, with fields that change with the
  type: attack rolls, saving throws, or automatic hits. Damage fields take dice expressions
  such as `2d6 + 4` (Polish `2k6` also works) and show an inline error when the expression
  cannot be read.
- Results show averages to one decimal place and chances as whole percentages. The chart
  draws one line per setup against AC 10 to 25 with a different dash pattern for each line,
  a legend, and a table of the same values in a details element.
- Monster attacks and weapon attacks are added from the Compendium only after the user opens
  that tab, so the bestiary and item lists load on demand.

### Shops and taverns

- The shop generator has settings on the left (type, settlement, party level, surroundings,
  prices), the saved shops below them, and the generated shop on the right. Shops are kept
  under `fumble-shops`, up to 50.
- Stock is grouped under section titles in data tables with a price column; item and scroll
  names link to the compendium. Stock counts change with minus and plus buttons, and a count
  of zero reads as sold out. Taverns list offers without stock counts.
- Buy opens a dialog with the buyer (a party character or the party treasury), the number
  of items, and the total. It takes coins from the buyer, adds the item, and lowers the
  stock.
- Magic item prices use the 2024 values by rarity, halved for consumables. Spell scrolls
  cost twice the 2024 scribing cost, and the scriptorium shows the wizard copying cost with
  filters for class, spell level, and name.
- Shop names, owners, descriptions, menus, patrons, and rumors come from
  `src/data/shops/shops.json` with Polish text in `src/data/shops/pl/shops.json`.

### Monster builder

- The monster builder keeps one draft under `fumble-monster-builder`. Form panels sit in the
  left column; a stat block preview in the print style and the challenge rating calculator
  below it sit in a sticky right column on wide screens.
- Hit points come from hit dice, size, Constitution, and an extra value; Armor Class is a
  number with an optional note. Saving throw bonuses are calculated. Initiative bonus and
  proficiency bonus show the calculated value until the user types their own.
- The calculator follows the Dungeon Master's Guide (2014) table: defensive and offensive
  ratings adjusted by 1 for every 2 points of AC, attack bonus, or save DC difference, then
  their average. A button applies the suggested rating when it differs from the chosen one.
- Saving creates or updates an imported bestiary entry in homebrew, so the monster shows in
  the compendium, the encounter builder, and the print view. Copying a creature from the
  bestiary fills the draft and estimates the calculator inputs from its actions.
- Make an NPC stat block in a character sheet's export menu fills the draft from the
  character after confirming when the builder already holds a named draft, then opens the
  builder. It copies abilities, saving throw proficiencies, skills with their bonuses,
  speeds, passive Perception, languages, defenses as resistances, Armor Class with worn
  armor, and maximum hit points (level as hit dice). Weapons become attacks with the
  sheet's bonuses (reach 10 ft. for Reach weapons), Extra Attack becomes Multiattack, spells
  become a Spellcasting trait by level with slot counts, features become traits, and an
  unarmed strike stands in when there are no weapons. The rating and calculator inputs are
  estimated from these numbers.
- Text with markers such as `{@hit 7}` shows how it reads in the stat block below the field.

### Party overview

- `/dm/party` (not indexed) lists player characters (not the DM character) in roster
  order, followed by characters of live session players that are not saved locally, marked
  live and without a sheet link. A Folder select appears when characters have folders.
- Each card shows the portrait, name, level and class, hit points with a labelled bar and
  temporary hit points, a `Down` line with death saves at 0 hit points, AC, speed, spell save
  DC (`-` without spellcasting), passive Perception, Insight, and Investigation, a labelled
  status list (concentration, conditions, exhaustion, Heroic Inspiration), and languages.
- The summary shows the number of characters, the average level, and the best passive
  Perception. Add party to initiative adds the shown characters through the same builder as
  the tracker's character picker (`characterCombatant`), skips ones already linked by
  character id, and reports counts with a link to the tracker. Use in encounter calculator
  replaces the encounter party with one group per level and opens the calculator.

### Animated dice

- Animated dice are off by default and switched on in Settings (`fumble-dice-animation`,
  part of backups). Settings also has Try the animation, which plays a sample without
  adding to the roll history. With `prefers-reduced-motion: reduce` nothing animates and
  Settings says why.
- `DiceAnimation` lives in the app layout and reacts only to rolls made after the page
  loaded. It draws up to 12 dice as outlined shapes by die size (triangle d4, square d6,
  diamond d8, kite d10, pentagon d12, hexagon d20, circle for others) with `+N` for the
  rest. Faces change for 0.7 s while the dice tumble in, then show the real values and the
  total; the overlay fades after about 2 s.
- The overlay is `aria-hidden` and `pointer-events: none`: it never takes focus or clicks,
  and the result is still announced by the roll dock or page as before. Dropped dice are
  dimmed, a kept natural 20 uses the arcane color, and a kept natural 1 uses red.

### 2014 vs 2024 comparisons

- `src/features/compare/compare.ts` pairs a visible SRD entry from the 2024 Player's
  Handbook (`XPHB`) with its hidden 2014 printing (`PHB`) through `otherVersions`, for
  spells, classes, feats, species, and backgrounds. Only these pairs get a page, which keeps
  the comparisons inside the same indexing rules as the compendium entries.
- `/compare/:category/:id` (the 2024 id) shows the title `Name: D&D 2014 vs 2024`, a What
  changed panel that lists each changed detail as a sentence and notes rewritten rules text,
  a three column table (detail, 2014, 2024) with a Changed badge and the 2024 value in bold
  for changed rows, which stacks on phones, both texts side by side (not for classes), and buttons to open each
  version. Classes add one row per level with the feature names.
- `/compare` lists the comparisons by category with a search field. Compendium entries in
  a pair show Compare 2014 and 2024 in their action row. Comparison pages are prerendered
  with the summary as text and are indexable only where both entries are translated.
- Below the summary a comparison states how many rule details changed, lists what stayed
  the same, adds a short note on how the category changed in 2024 (`compare.about.<category>`),
  and ends with up to six related comparisons, preferring the same spell level and school.
  The prerendered page also carries the side by side table and the 2024 rules text.

### Favorites and notes

- Bookmarks live under `fumble-bookmarks`, keyed by `category/id`, with the entry name at
  the time of saving, a favorite flag, a note of up to 5,000 characters, and the time of the
  last change. A bookmark with no favorite and an empty note is removed. At most 2,000 are
  kept; past that, adding shows an alert and existing ones stay editable.
- An entry's action row has Add to favorites (a pressed toggle that reads In favorites) and
  Add note while the entry has no note. The note panel sits under the action row: the note as
  plain text with Edit note and Delete note, or a labelled text area with a character count,
  Save, and Cancel. The note is saved while you type; Cancel brings back the earlier text.
  Notes are plain text; nothing is rendered as markup.
- Favorite entries show a star with an accessible name in the compendium list.
- The Favorites and notes page (`/favorites`, not indexed) groups bookmarks by category with
  headings, sorted by name in the current language, with search over names and notes and All,
  Favorites, and With
  notes chips. Remove asks for confirmation only when it would delete a note; Remove from
  favorites keeps the note.

### Character folders and tags

- Characters keep one `folder` (up to 40 characters, empty for none) and `tags` (up to 12,
  each up to 24 characters, unique without regard to case). Spaces are collapsed and commas
  never appear inside a tag. Older characters read with an empty folder and no tags.
- Each card on the character list has a Folder and tags button that opens a dialog: a folder
  field that suggests existing folders, the tags as removable chips, and a tag field that
  suggests existing tags and adds on Enter, comma separated. Save confirms with a status
  message and returns focus to the card.
- When any character has a folder and no folder filter is set, the list groups cards under
  folder headings, sorted by name, with No folder last; the chosen sort applies inside each
  group. A Folder select (All folders, each folder, No folder) and tag chips filter the list
  and are kept in the address as `folder`, `unfiled`, and `tag`; unknown values are ignored.
  Tags on a card are buttons that toggle the same tag filter. Reset filters clears them.

### Experience points

- Characters keep `xp`, a whole number from 0 to 99,999,999. Characters saved before XP
  existed start at the threshold of their level, so the bar does not read as far behind.
  Thresholds follow the 2024 Player's Handbook table in `XP_THRESHOLDS`.
- The status bar shows XP as `current / next` with a small labelled progress bar for the
  current level; at level 20 it shows the total alone. The DM character has no XP. The
  value is a button that opens a dialog with one amount field and Add, Subtract, and Set as
  total; Enter adds. Totals never go below 0.
- When the XP reaches the next threshold, a primary Level up button with the reached level
  appears with the status controls and opens the level up dialog. Leveling never changes
  XP, and XP never changes the level on its own.
- The encounter calculator's Award XP to characters button is enabled once the encounter
  has known XP. Its dialog lists player characters, all checked, with their current XP,
  and splits the total evenly, rounding down. A status line confirms the award.

### Virtual tabletop export

- Export to Foundry VTT or Roll20 sits in a character sheet's export menu and as a button
  in the monster builder. It opens a dialog with one panel per tabletop: numbered import
  steps and a download button. Files are named `<name>-foundry.json` and
  `<name>-roll20.json` with the name reduced to ASCII letters, digits, and dashes.
- The Foundry file is an actor for the D&D Fifth Edition system (`character` or `npc`).
  Classes, subclasses, species, background, features, spells, and items become embedded
  items; Armor Class is flat; text the system keeps as lists (languages, proficiencies,
  defenses) goes into the custom fields. Monster speeds and senses are read from the
  builder text in English or Polish.
- The Roll20 file is the VTT Enhancement Suite format (`schema_version` 2) for the
  D&D 5E by Roll20 sheet: plain attributes plus repeating rows for traits, spells,
  inventory, and NPC sections. The dialog says that the extension and the 2014 sheet are
  needed, since Roll20 has no built-in import.
- Both files carry a `fumble_values` marker with values that the tabletop formats cannot
  hold, such as an own class. Import from Foundry VTT or Roll20 reads it back, so a character
  exported from Fumble returns with the same Armor Class, hit points, and bonuses.
- The character download waits for the spell list so spell schools and descriptions come
  along. Nothing is sent anywhere; the files only download.

### Print views

- Print views use the Homebrewery look on a white page: the fonts in
  `public/fonts/homebrewery`, red Mr Eaves headings, gold rules under level 3 headings,
  striped tables, framed notes, and the framed stat block. Styles live in
  `src/features/print/homebrewery.css` and only apply inside `.hb`.
- The toolbar above a print view is hidden when printing (`print:hidden`). It holds the
  paper size, the column count for documents, and a button that waits for fonts and then
  opens the browser print dialog. Pages and page numbers come from `@page` rules.
- Any compendium entry links to `/print/:category/:id`. Long categories such as classes,
  species, and rules print as documents with a large title and a drop cap; other entries
  print as blocks with a small title; creatures print as stat blocks.
- Spell cards are 63.5 by 88.9 mm in a grid of three columns. Text shrinks step by step to
  fit; when the smallest size is not enough, the card ends and a card marked as continued
  takes the rest. The font is fitted in one layout pass per card, so a long entry needs one
  update per card.
- Monster cards at `/dm/monster-cards` use the same card size and splitting. The first
  card holds the type, the AC, initiative, HP, speed, and CR grid, and a row of six ability
  scores; the body lists the other properties, traits, and actions, with lair actions but
  without regional effects. A section heading never ends a card; it moves to the next one
  with its first entry. The selection lives in `?monsters=`, which the bestiary entry
  and the Encounter Calculator link to, and a saved encounter can add all its creatures.

### Level planner

- A level plan lists one card per character level. Each card has a class select, a line
  with the class level, average hit point gain and total, proficiency bonus, and spell
  slots, the class and subclass features of that level in collapsed details elements,
  extra class table columns, and a notes field. Plans live under `fumble-plans`.
- The summary panel above the cards shows each class with its level and a subclass
  select, the average hit point total, and a button that creates a spellbook from the
  plan. Adding a level uses a class select that defaults to the last class; only the
  last level can be removed.
- Taking a new class shows a notice that links to the multiclassing rules of the plan's
  edition. A rise in proficiency bonus is called out on the level where it happens.

### DM screen

- The DM screen is a wide page of panels the DM adds from a select, moves up or down,
  and removes with icon buttons in each panel header. A columns select (1 to 3) sets
  the grid; Restore default layout asks for confirmation. The layout, notes, pinned
  entries, and chosen table live under `fumble-dm-screen`.
- Panels reuse the existing tools instead of copying them: initiative reads and advances
  the tracker, party reads the characters (passive scores and spell DC), dice use the
  shared roller and its result dock, random table rolls a saved table. Each panel links
  to the full tool, and empty panels say how to fill them.
- Pinned entries search the compendium and show each pinned entry with its normal
  detail renderer inside a collapsed details element, with an unpin icon button.
- The screen has up to 12 tabs in a tablist with arrow, Home, and End keys. The row
  under the tabs renames, moves, and removes the selected tab (with confirmation, never
  the last one) and holds the panel and column controls, which act on that tab. Version 2
  of `fumble-dm-screen` keeps `{ tabs, activeId }`; version 1 layouts migrate into one tab.
- Rule cheat sheet panels hold ready summaries from `src/data/dmscreen/rules.json`, with
  Polish text in `src/data/dmscreen/pl/rules.json`, and the DM's own snippets. Each one is
  a details element whose open state is saved, with move, remove, and for own snippets
  edit icon buttons at the top right so the text uses the full width. Rules tab adds a tab
  with one panel per topic. Summaries are short rewordings of the 2024 rules, not quotes.
- Panels sit in a masonry grid: `MasonryItem` spans as many rows as its content needs, so a
  short panel leaves no gap below it.
- The party panel is a compact list: name, Armor Class, hit points, and spell DC on one line,
  passive scores on the next.

### Random tables

- Random tables follow the spellbook pattern: a list of cards with roll, duplicate, and
  delete icon buttons (delete with confirmation and Undo), and a detail page per table.
  The empty list offers example tables. Data lives under `fumble-random-tables` with the
  same unreadable-data protection and its own tool backup.
- Rows have text and a weight; ranges are computed from the weights, starting at the
  lowest roll of the table dice (automatic dice cover all rows). A notice explains when
  the rows do not cover the dice. Rows are edited inline with icon buttons to move or
  remove them; pasted text accepts an optional range at the start of each line.
- Row text may contain `[[2d6]]` and `[[@Table name]]`; rolling resolves them up to five
  levels deep. Results are announced in a status region, the rolled row is highlighted
  for a single roll, and the last twenty results stay in the history.
- The table page lists parts in double brackets that cannot be rolled or found. Sharing a table
  sends the tables it refers to, and importing adds only the missing ones.
- Rollable tables in the compendium and books show Save to my tables next to the roll
  result; after saving, the button becomes a link to the new table.
- When typed ranges overlap or leave gaps, the dialog says that the rows will be put one after
  another.

### Bastions

- Bastions follow the spellbook pattern: a list page of cards (open, delete with
  confirmation and Undo) and a detail page per bastion. Data lives under
  `fumble-bastions`, is validated on read, blocks writes when unreadable, and has its own
  tool backup on the data page.
- The detail page shows stat tiles (bastion turn, special facilities used of the level
  limit, Bastion Defenders with minus and plus icon buttons, a checkbox for fully
  enclosing walls), then the current turn, special facilities, basic facilities,
  history, and notes, each in a panel.
- The turn panel has a Maintain checkbox for the whole bastion and one select per
  special facility with the facility's named order options. Shut-down facilities and
  the Maintain order disable the selects. The Recruit order shows a New defenders field with
  the facility's limit. End bastion turn records the turn, adds the recruits, rolls the
  event for Maintain, and applies its effects (lost or gained defenders, shut-down
  facilities).
- Events in the history show the d100 roll, the rolled details in plain lines, inline
  decisions for events that ask the player (pay and roll again, send defenders), and the
  rule text in a collapsed details element.
- Adding a special facility uses a dialog with search and selection rows limited to the
  bastion level; built facilities are disabled. Basic facilities show the cost and time
  from the rules before adding or enlarging.
- Ending a turn offers Undo turn until something else changes.

### Generators from data tables

- Name, deck, and backstory generators read the localized compendium data on demand
  through one cached loader per locale; a failed load shows an error notice with Try
  again. Selects use the localized table names, so a language change keeps the result.
- The name generator offers a name list, a table, an optional surname table (Clan or
  Family by default), and a count. Each name has an icon copy button and the result
  panel has Copy all; copying is announced in a status region.
- The deck tool keeps the selected deck in the URL (`?deck=`) and the drawn cards under
  `fumble-decks`. A drawn card leaves the deck unless it returns to the deck, which a
  badge says. The card shows its art (opening the lightbox) and text; the history lists
  the last thirty draws as selection rows. Shuffle all cards back clears both.
  Compendium deck details list the cards with a Draw cards link.
- The backstory generator rolls the This Is Your Life tables. Race, background, class,
  and age are selects with a Random option; the Charisma modifier is a number field.
  Options and the last result are kept under `fumble-backstory` as table references, so
  the text follows the language. Dice inside a row are rolled at once and kept with the
  result. Results are panels of labeled lines with indented
  follow-up rolls. Copy as text and Add to character notes (appended after a blank line)
  share the same plain text.

### Light theme

- Themes are Dark (default), Light, and Like the system, kept under `fumble-theme`.
  `public/theme.js` sets `data-theme` on `<html>` before the first paint, and the theme
  store keeps it in sync and follows the system setting when that option is chosen.
- The light theme only overrides color tokens on `:root[data-theme='light']`: the ink scale
  is inverted (950 is the page background, 50 the strongest text), and arcane, ember, and
  the status colors used for text move to darker shades. Components keep using the same
  token names and never check the theme.
- Text on tinted backgrounds uses `text-ink-50`, not `text-white`; `text-white` is only for
  text on solid arcane buttons and highlights, which stay the same in both themes.
- Damage badges mix their accent with black in the light theme so the label stays readable.

### Sidebar and settings

- The sidebar holds only the brand and three controls above the navigation: search, the
  language switcher, and the theme switcher. Nothing else is added there; other global
  choices live on Settings.
- Settings (`/settings`, Utilities) is a reading page of panels: content edition (radio
  group), campaign in use (campaign switcher and a Manage campaigns link), reading (font,
  size, spacing, preview, and reset inline), and Install Fumble.
- Install Fumble always explains the benefit and shows the matching state: installed, the
  install button for browsers with a one-click prompt, the Safari steps on iPhone and iPad,
  or the browser menu instructions elsewhere.
- Compendium pages show one muted line with the edition and campaign in use and a Change
  link to Settings, because both decide what the lists show.

### Guides and premade characters

- Guide articles live in `src/features/guides/articles.ts` (slug, section keys, links, and
  call to action buttons) with their text under `guides.articles.<slug>` in both
  dictionaries. `/guides/:slug` renders the title, intro, an In short summary panel, a
  numbered table of contents with anchors, the sections, an optional link under each
  section, a call to action panel, and More guides. A block of lines starting with `- ` in a
  guide text renders as a list. Every article is prerendered and listed in the sitemap as an
  article with `/guides` as its parent. To add a guide, add its entry to `GUIDE_ARTICLES`
  and its texts in both languages; the tests check that every key exists.
- Guides are reading pages (`page-shell-reading`): title, intro, a panel with the numbered
  step list as anchor links, then one section per step with paragraphs and an optional
  link to the related tool, a list of common mistakes, and a closing panel with primary
  and secondary links. Guide text lives in the dictionaries with paragraphs separated by
  a blank line.
- Premade characters (`/premade-characters`) has a quiz panel with one `ToggleChip` group
  per question (clicking the active chip clears it) and a polite live region with the top
  three matches, then the full grid of `catalog-card` links.
- A premade page shows badges for style and complexity, the concept, a panel with the
  primary Use this character button and its hint, ability tiles, skills, spell badges that
  link to the Compendium, and the tips as a list. Using it fills the character creator
  draft and opens the last step; a draft in progress is replaced only after a confirm.
- Guides, the premade list, and every premade page are prerendered in both languages.
- A premade page also lists Armor Class, hit points, the origin feat, and the starting
  equipment, worked out by the character creator.

### Tool guides

- Every indexable tool page ends with a How to use panel rendered by `ToolGuide` in
  `AppLayout` as an `aside` after `main`, so it never adds lists or headings to the tool
  itself; `main` stops stretching to full height when a guide follows it. `src/features/toolGuides/guides.ts` maps the route to a guide
  id, and the texts live under `toolGuides.items.<id>` in both dictionaries: `name` (used
  in the heading, in the grammatical form the heading needs), `intro`, `step1` to `step4`,
  and `q1`/`a1` to `q3`/`a3`.
- The panel is a reading-width section with the numbered steps as an ordered list and the
  questions as a description list. It is hidden when printing. The same markup is
  prerendered into the static HTML of the page, so search engines read it without
  JavaScript.
- Guide text describes only what the tool really does. When a tool changes, update its
  guide in both languages; the tests check that every key exists and that no typographic
  symbols slip in.

### Campaigns

- Campaigns (`/campaigns`, Campaign section) shows the campaign in use in a panel with New
  campaign, then Your campaigns and Example campaigns as card grids. A card has the name,
  a one-line summary (edition, sources, Fumble extras, blocked entries, multiclassing), the
  notes, and actions: Use or Stop using, then Edit, Share, and Delete for your own, or
  Browse its content and Copy as my own for examples. Deleting offers Undo.
- The editor is a form dialog: name and rules edition, notes, then fieldsets for sources
  (Every source or Only the sources I choose, with a search field and one collapsible group
  per 2024 books, 2014 books, adventures, and Unearthed Arcana, each with Select all and
  Clear), Fumble extras (campaign checkboxes, then content types), rules, and the blocked
  entries list with an icon button to unblock.
- The campaign switcher on Settings is a listbox of No campaign, your campaigns, and the
  examples, with a Manage campaigns link at the end.
- The campaign in use filters every catalog through `applyContentMode` with
  `useContentFilter()`. Entries already chosen (in a sheet, the creator draft, a spellbook,
  or the open Compendium entry) stay available. Own homebrew is never filtered by source.
- Using a campaign with one edition switches the content edition, and Stop using brings back
  the edition from before (`priorMode`). A choice made in between stays.
- A Compendium entry shows Block in the campaign in use (ghost button, `aria-pressed`) only
  for your own campaign, never for examples, homebrew, or Fumble extras.

### Discord webhooks

- Discord (`/discord`, Utilities) explains the setup in numbered steps, then has a
  password-type field for the webhook URL, a name field, Save, Send test, and a danger
  Disconnect that asks first. Only Discord webhook addresses are accepted; feedback
  appears in one status line, errors as alerts.
- Event toggles are checkbox rows with a title and one sentence, inside a fieldset that
  is disabled until a webhook is saved. Automatic posts are sent only while the tab is
  in front and never mention anyone.
- `DiscordShareButton` adds Send to Discord next to Copy or Share where content is worth
  posting. It renders nothing without a webhook and reports the result next to the
  button.
- The webhook is kept under `fumble.discord`, so it stays out of backups and Drive sync.

### Action menus

- Use `ActionMenu` for a short list of related commands behind one named button. It
  exposes `aria-expanded`, moves focus to the first item, supports arrow, Home, End, and
  Escape keys, closes on outside clicks and after a choice, and returns focus to its
  button. Items use the shared button styles and never hide the only way to an action.

### Home page

- The home page is a dashboard: title, a named search button that opens the shared search
  palette, Continue, then the navigation sections. Opening it never writes stored data.
- Continue lists at most six links read from local data: up to three recently edited
  characters, the latest reading position, the session the journal will open, an
  initiative queue with participants, and an encounter draft with creatures. Omit a
  kind whose data is missing or unreadable; its own page reports storage problems.
  Without any data show Start here with three link actions. Keep private names out
  of URLs and static HTML.
- Navigation cards use `nav-card`, an extension of `catalog-card`: icon, wrapping name,
  and from the large breakpoint the description from the dictionaries. Below 380 px
  use one column of 56 px rows; from 380 px use two columns, then three.
  Cards share the arcane hover outline on every side.
- Navigation section accents (arcane, cyan, violet, ember, and neutral ink) color only
  section headings and card or menu icons, through `navAccentText`. They never carry
  state. The selected menu row uses the arcane surface, weight, and `aria-current`.
- The sidebar menu shows only pinned tools (`pinned: true` in `src/app/navigation.ts`),
  three or four per section and about fifteen in total. Each section ends with a ghost
  `More (N)` button (`aria-expanded`, name `More (N): <section>`) that shows the rest
  of the section in place; its state is kept per section in `fumble-sidebar`. The
  current tool always shows, even in a closed section. The home page, the site map,
  and search still list every tool. Pin a new tool only when it replaces another one.
- The search palette lists tools and pages first, matched by localized name, English
  name, and description with Polish normalization. It is a combobox: focus stays in the
  field, arrow keys move the highlighted option, Enter opens it, and a polite status
  announces the result count.
- Common names, abbreviations, and old terms that point to one page (KP, dexterity, race,
  warlock in older Polish books) live in `src/features/search/searchAliases.ts`. An alias
  counts as an exact match, and exact matches stand above everything else.
- The mobile header holds the menu button, the logo as a home link, and a search button.
  The menu lists Home and Compendium before the sections; Compendium is current on its hub
  and on categories that have no menu entry of their own.
- After navigation announce the page title politely. Move focus to the main content when
  the section changes or when focus was lost, and leave it alone when the page manages it.
- A page that fails to load or render shows the route error page inside the application
  shell: one title, a short message, Reload, Home, and Download data backup. Reload once
  automatically after a failed lazy chunk. The application error screen offers the same
  reload and backup actions.
- The skip link uses `skip-link`: fixed above the layout, moved into view on focus,
  and never part of the page flow.

### Reminder dock

- A reminder is a small non-modal dock in the place and style of the roll result dock:
  a named region with a heading, one sentence, one link action, and a compact dismiss
  action. It never takes focus, blocks controls, or opens a dialog, and it yields to
  the roll result dock when both would show.
- The backup reminder appears only on the home page, when local user data exists and
  no full backup was downloaded in this browser during the last 30 days. Without a
  recorded backup it waits until the oldest character or session is 30 days old.
  Dismissing postpones it for 30 days. A full export on Data backup records the date. The reminder
  state is included in backups and failures to store it are ignored.

## Color roles

| Token         | Role                                      |
| ------------- | ----------------------------------------- |
| `ink-950`     | Page and field background                 |
| `ink-900`     | Panels and cards                          |
| `ink-800`     | Hover surfaces and separators             |
| `ink-700`     | Panel borders                             |
| `ink-600`     | Default field and control borders         |
| `ink-50`      | Primary text                              |
| `ink-300/400` | Secondary text                            |
| `arcane-*`    | Primary actions, selection, links, focus  |
| `ember-*`     | D&D accent and exceptional content labels |
| `cyan-300`    | Rules section accent in navigation only   |
| `violet-300`  | DM section accent in navigation only      |
| `red-*`       | Destructive actions and errors only       |

Do not use ember as an alternative primary action color. Do not use red for a decorative
accent.

## Adding a new feature

Before opening a pull request:

1. Start with the page layout, shared panels, and shared controls.
2. Add every UI string to English and Polish dictionaries.
3. Test normal, hover, keyboard focus, disabled, loading, error, empty, and populated
   states.
4. Test at desktop width, 320 px width, and 200 percent browser zoom.
5. Confirm that search, filters, sorting, and reset follow the rules above.
6. Confirm that icon-only actions have accessible names.
7. Run all repository quality gates and Chromium Playwright tests after behavior or layout
   changes.

If a design requires a new visual pattern, first check whether an existing shared
component can support it with a small reusable extension. Document any new recurring
pattern in this file.

## Design tokens and page anatomy

Read this document before every frontend change. The values in `src/index.css`, the
helpers in `src/features/ui/styles.ts`, and the components in
`src/features/ui/primitives.tsx` implement these rules. Change those shared definitions
before changing a recurring pattern at individual call sites.

- Use the system sans-serif stack for both body and display text. Do not name a font
  that the application does not deliver. Reserve monospace for expressions and code.
- Use `page-shell` for normal pages, `page-shell page-shell-wide` for editors, and
  `page-shell page-shell-reading` for documents. They share 16 px mobile gutters,
  24 px desktop gutters, and 32 px vertical padding. Their maximum widths are 72,
  80, and 48 rem. A split browser is a distinct layout with the same inner gutters.
- Use `page-title` for the one visible h1: 30 px, weight 700, line height 1.2.
  Detail titles use `detail-title`: 24 px. Keep the title present on mobile.
- Use `section-title` for article sections and dialogs: 20 px, weight 700. Use `panel-title`
  for the fixed title of every tool panel: 14 px, weight 700, uppercase, ember. Nested article headings
  descend through 20, 18, and 16 px without skipping semantic levels.
- Body text is 16 px with 1.75 line height when reading. Interface text is 14 px.
  Supporting labels and badges are at least 12 px. Do not shrink long labels to fit.
- Use `page-description`, `field-label`, `badge`, `back-link`, `catalog-toolbar`,
  `catalog-card`, `empty-state`, and `notice` for their named recurring roles.
- Neutral text shades are ink-50/100 for titles, ink-200/300 for body text, and
  ink-400/500 for supporting text. Every referenced token must exist in the theme.
- Fields have ink-600 borders so the input boundary remains visible on dark surfaces.
  Panel boundaries use ink-700; decorative separators use ink-800.
- Selected rows use an arcane-950 surface and semibold text, without an edge accent,
  so supporting text and badges keep their contrast. Active chips use arcane-700 with white text.
- Standard fields and buttons are 40 px high. Compact toolbar controls are 32 px.
  Primary large controls are 48 px. Use the component's size prop; do not append
  conflicting height, padding, font-size, or radius classes.
- Pointer-coarse controls have a 44 px minimum target. Dense spatial map cells and
  links inside sentences are exceptions; provide equivalent named toolbar controls.
- Checkbox labels supply the target area. Skill proficiency cycles remain round and
  use an explicit symbol as well as color. Numeric values use tabular numerals.
- Clickable cards share a border/background hover without translation or decorative
  shadow. Raised shadows are reserved for dialogs, popovers, and drag previews.

- Tab strips use `ui-tabs` with `ui-tab` buttons everywhere.

## Content, navigation, and states

- The footer has project links, discovery links, and legal/help links. Use one short
  project description and retain the version from package.json and the current year.
  Standalone footer and document action links have 44 px touch targets and visible focus.
- Lists of choices are sorted by the visible label (`sortedByLabel`), not by the English name or id.
- Keep the footer outside the main landmark, with both inside the application scroll
  container. Preserve full-height tools and reset that container on page navigation.
  Back and Forward restore the last position of the page (`useScrollMemory`).
- Public legal documents, the site map, and release history render complete HTML before
  JavaScript, using the same components, labels, and links as the application.
- Legal documents use explicit named references rather than raw HTML from translations.
  Each document owns its revision date, rendered with time and dateTime. Only content
  changes advance the date. Distinguish public GitHub reports from private security reports
  and state when signing in is required.
- The human-readable site map links every Compendium category to its complete catalog.
  Static reading links use the published HTML catalogs; interactive links open catalog view.
- Release history is generated from CHANGELOG.md. Version links open the matching release
  within Fumble. Keep the repository history available as a secondary external link.

- Put page identity before tools. Use a stable title row when a browser selects an
  entry. On narrow screens collapse category navigation instead of stacking all facets.
- The Compendium list toolbar keeps Filters, the sort field, direction, and random entry
  on one row at every width; the sort field shrinks before anything wraps.
- Keep search, facets, result count, and reset together in `catalog-toolbar`.
  Show selected facets without requiring another toggle. Put category-specific facets
  before publication sources. Reset facets without deleting the search query.
- Original names always use `OriginalName`. Place content badges in the detail header.
- Tables use `data-table`: 14 px text, 8 px cell padding, ink-700 header boundary,
  ink-800 row boundaries, subtle alternating backgrounds, and top-aligned cells.
  Set header scope and render tables with `FitTable` so wide tables stack on narrow screens.
- Quotations use `quote-block`: an ink-900 surface with a uniform ink-700 border on every
  side, 8 px radius, and italic text. Do not mark quotations with an edge strip.
- Use the same `reading-content` typography for legal text, wiki, books, and rendered
  entries. Statblocks may keep their six-column ability layout and compact metadata.
- Illustrations follow the detail title. Failed artwork must not reserve an empty
  block. Images need dimensions or aspect ratio when known and descriptive alt text
  unless decorative. Image zoom must also be available from a keyboard.
- Dialogs use `dialog-overlay` and `dialog-panel`, a named heading, an accessible
  close action, focus containment, Escape, and focus restoration. Keep only the panel
  body scrollable. All standard close icons use the same shared compact icon button.
- Empty, loading, success, and error states need visible text. Use `empty-state` for
  empty collections and `notice` with its tone variant for status feedback. Reserve
  layout space for status when changes would otherwise move the form.
- Prefer one latest-roll presentation and one history-row presentation across the
  sheet, roller, and dock. Keep the full expression and accessible outcome available.
- Published static catalogs share page typography, primary navigation, legal navigation,
  and attribution. Reading fallbacks use the shared document typography while the
  application initializes. Keep real href links, canonical and hreflang metadata,
  private-route noindex, and meaningful content without JavaScript.
- Search engines may index tools, public pages, Fumble's own content, the campaign wiki,
  and Compendium entries flagged as SRD 5.2, including the twelve SRD subclasses. Books,
  their chapters, and every entry outside the SRD stay readable but are `noindex` and
  absent from the sitemap, in the static HTML and after the application starts.
- Every route without parameters gets a static page in `scripts/seo/sitemap.ts`, also
  pages opened in a new tab such as player screens and shared links (as `noindex`). The
  release check fails when one is missing, because GitHub Pages answers unknown paths with
  the static not found page.

## Motion and accessibility verification

- Use 150 ms for color and opacity transitions, 200 ms for transforms and drag previews,
  and 200 ms for a short popover entrance. Do not add page entrance animations.
- Disable transitions, entrance animations, and smooth scrolling for reduced motion.
- Use a single 2 px arcane-300 keyboard outline with a 2 px offset. Search fields may
  put this on their container, but the focused input must never become unidentifiable.
- Check normal text contrast at 4.5:1 and large text at 3:1. Check meaningful control
  boundaries at 3:1. Selected rows need a shape, weight, icon, or semantic state beyond color.
- Verify 320 px reflow, a representative phone, desktop, 200 percent zoom, keyboard
  navigation, focus restoration, and reduced motion. Automated checks do not by
  themselves establish complete WCAG compliance.
- Add a regression check for a new interaction or a repaired failure path. Run the
  complete repository CI equivalent before shipping, including merged coverage.
- Maintain the audit-to-change mapping in `docs/UI_AUDIT_2026-11-07.md` while applying
  the November 2026 audit. Do not mark an item complete without implementation evidence.

References: [WCAG 2.2 target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html),
[text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), and
[Google JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics).
