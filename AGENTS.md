# Fumble - working rules

Free, client-side D&D 2024 toolkit + Obsidian-powered campaign wiki. Static, hosted on
GitHub Pages. No backend, no login, no cost. All state in localStorage.

Stack: React 19, TypeScript 7 (strict), Tailwind v4, Vite 8, react-router 7, zustand 5.
Vitest + Testing Library (unit), Playwright (e2e). Node 22+.

`tsc` comes from `@typescript/native` (TypeScript 7). The `typescript` package is the
TypeScript 6.0 compatibility API that typescript-eslint still needs. Keep both until
typescript-eslint supports TypeScript 7.

## Non-negotiable house style

This repo is public and must not read as machine-written. These are hard rules for every
file that ships to GitHub (anything not gitignored):

1. **No emoji.** Not in code, docs, README, UI strings, or commit messages.
2. **No em-dash (`-`) or en-dash (`-`). Use a plain hyphen `-`.** Applies to UI strings in
   `src/i18n/dictionaries/*.ts` too.
3. **No other typographic symbols.** No middle dot (`·`), multiplication sign (`×`),
   curly or low quotes (`“ ” „ ’`), ellipsis character (`…`), or arrows (`→`). Use a comma
   to separate metadata (`d8, Intelligence`), `x` for counts (`2 x Rope`), straight quotes
   (`"` and `'`), three dots (`...`), and `=` for results (`2d6 = 7`). Where code must
   match such a character in data or user input, write it as an escape (`\u00d7`).
   Allowed: Polish letters, accented letters in proper names from the data (`Faerûn`),
   the degree sign in temperatures, and `©` in the footer.
4. **No comments, except functional ones.** Keep only: `eslint-disable*`, `@ts-ignore` /
   `@ts-expect-error` / `@ts-nocheck`, `/// <reference />`, `prettier-ignore`,
   `@vite-ignore`, `@preserve` / `@license`, and a short comment inside an intentionally
   empty `catch {}` (ESLint `no-empty` treats a commented block as non-empty).
   No explanatory comments, no JSDoc on trivial functions, no `// --- section ---`
   banners, no `{/* JSX markers */}`. Do not "helpfully" re-add them.
5. Avoid other AI tells: over-defensive `try/catch`, triple null guards, `=== true` where
   truthiness works, debug `console.log`, unused imports, catch blocks that only log.

**Exception:** `src/data/generated/**` and `public/data/**` are generated D&D data. Their
`-` cells are meaningful table content ("none"), and their text keeps the characters of
the source books. Never hand-edit, de-dash, or replace symbols in those files.

## Quality gates - all must pass before opening or updating a PR

GitHub Actions runs these checks before a PR can merge:

- Dependency audit: `npm run security:audit`
- Lint: `npm run lint`
- Formatting: `npm run format:check`
- Interface consistency: `npm run ui:check`
- SBOM generation: `npm sbom --sbom-format cyclonedx > fumble-sbom.cdx.json`
- Typecheck: `npm run typecheck`
- Unit tests with coverage: `npm run test:coverage`
- Production build and release validation: `npm run build`
- Chromium and mobile E2E tests with coverage: `npm run test:e2e:coverage`
- Coverage merge: `npm run test:coverage:merge`
- CodeQL analysis: the GitHub-only check from `.github/workflows/codeql.yml`

Run the complete local equivalent with:

```
npm ci
npx playwright install chromium
npm run verify:ci
```

`npm run verify:ci` includes every locally reproducible check above. CodeQL runs in
GitHub Actions and must also be green on the PR. Stop any local dev server before running
the command so Playwright starts the coverage-enabled server used by CI. The shorter
`npm run test` and `npm run test:e2e` commands are useful for fast feedback, but they do
not replace the coverage checks required by CI.

`npm run format` fixes formatting. Lint must be 0 errors (4 react-refresh warnings in
`src/i18n/path.tsx` are pre-existing and expected).

Coverage policy: every new feature and behavior branch must include tests for its success,
empty, and error paths as applicable. Keep the combined global coverage at 100% for
statements, branches, functions, and lines; the 95% value in the CI script is only the
minimum enforcement threshold.

## Release hygiene

Every pull request or completed change intended to ship to GitHub must include a new
Semantic Versioning release and a matching entry in `CHANGELOG.md`. Update the version in
`package.json` and the root package entry in `package-lock.json` together. Use a patch
version for bug fixes, asset changes, and other small changes; the legal footer reads the
version from `package.json`, so never hardcode it in a component.

## Git

Never run git. The user commits and publishes themselves. Leave work in the working tree.

## Interface changes

Before changing any frontend, read `docs/UI_GUIDELINES.md`. It is the source of truth
for layout, typography, colors, controls, tables, dialogs, motion, accessibility, and
static page rendering. Use the shared UI components and semantic classes defined there.
Extend the shared pattern and update that document before introducing a new recurring
pattern. Do not copy local control styles or override a control's size with conflicting
Tailwind classes. Check both locales, mobile reflow, keyboard focus, and static HTML.
On mobile, nothing people read may scroll horizontally: tables use `FitTable` and stack
when they do not fit. Horizontal scrolling is only for short rows of choices people scan
to find one item, such as the Compendium category chips.

## Layout

- `src/app/` - `router.tsx` (routes), `navigation.ts` (sidebar), `layout/`
- `src/features/<name>/` - one folder per feature; persisted state in `store.ts`
  (zustand + persist, localStorage keys are `fumble-*`)
- `src/data/compendium/` - types, `localize.ts`, `overlay.ts` (locale overlay loader)
- `src/data/generated/` - committed build output; `pl/` holds translation overlays
- `src/i18n/` - `dictionaries/en.ts` + `pl.ts`, `useT()`, `path.tsx` (`useLocale`, `Link`)
- `scripts/data/` - the 5etools data pipeline; `scripts/wiki/` - the vault pipeline

## How to add things

**A UI string:** add the key to `src/i18n/dictionaries/en.ts` (it types the `Dictionary`),
then the same key to `pl.ts`. Read it with `const { t } = useT()` and `t('some.key')`.
Interpolate with `t('k', { name })` against `{{name}}` in the string. Never hardcode
user-facing English in a component - `en.ts` is the only place it belongs.

**A compendium category:** add the generated JSON to `src/data/generated/`, a type to
`src/data/compendium/types.ts`, a `renderDetail` component in
`src/features/compendium/details.tsx`, then register it in the `CATEGORIES` array in
`src/features/compendium/categories.tsx` (`id`, `load: loader(() => import(...))`,
`subtitle`, `renderDetail`, optional filter `field(...)`s). Add the label under
`compendium.categories.<id>` in both dictionaries.

Large categories are split at build time by `scripts/vite/compendiumChunks.ts`: a list
index plus detail chunks, for English and each overlay. The detail fields per category live
in `CHUNKED_CATEGORIES` in `src/data/compendium/chunking.ts`. Never move a field used by a
filter, sort, or subtitle into the chunks. The Compendium page loads the index and fetches
chunks for the selected entry; `category.load()` still returns whole entries.

Images (portraits, battle maps, Homebrew artwork) live in IndexedDB, not localStorage.
`src/features/storage/imageStore.ts` swaps data URLs of 4 KB or more for `fumble-image:<id>`
references when saving and restores them when reading, so app state always holds data URLs.
Save through `fumbleStorage`, `writeLocalStorage`, or `saveWithImages`, read through
`readLocalStorage` or `expandStored`, and call `storeImage` before putting a new image into state.
Never save data that can hold images with a plain `localStorage.setItem`.

Full backups reject saved state with fields they do not know. When you add or change a
store that saves data (a zustand `persist` store or a hand-written `fumble-*` key), list it in
`src/features/data/storedStateBackup.test.ts` and update `schemaValidation.ts` or the tool's
backup validator in the same change.

**A route/page:** component under `src/features/<name>/`, route in `src/app/router.tsx`,
sidebar entry in `src/app/navigation.ts` (`labelKey` points at a dictionary key, not a
literal). Locale prefixing is automatic - use `Link` from `@/i18n/path`, not react-router's.

**A Polish translation:** never edit `src/data/generated/*.json`. Add a sparse overlay
entry in `src/data/generated/pl/<category>.json`, keyed by the entry `id`. At runtime it
is shallow-merged (`{...english, ...overlay[id]}`), so any field you provide replaces the
English one wholesale (arrays must be complete) and anything omitted falls back to English.

**5etools `{@tag}` markup:** rendered by `src/features/compendium/markup.tsx`. Only
segment 0 (link target) and segment 2 (display text) are read. The correct translated form
is `{@spell Fireball|XPHB|Kula Ognia}` - keep segments 0 and 1 in English so cross-links
resolve. Do not append a 4th segment. Reference links fall back to the target entry's
localized name automatically, so an untranslated tag still renders in Polish.

## Gotchas

- Regenerating data: `npm run data:build` needs a pinned 5etools checkout in `.cache/`
  (gitignored). CI does not rebuild; the committed JSON in `src/data/generated/` is what
  ships. Regenerating overwrites hand-fixes - prefer the `pl/` overlay. A build keeps the ids
  and the plain punctuation of the committed files, and fails when a source field is neither
  read in `src/data/transform/` nor listed in `scripts/data/skippedFields.json`.
- `@mlc-ai/web-llm` is lazy-loaded on purpose (huge chunk; `chunkSizeWarningLimit: 7000`).
- Never give two files in one folder names that differ only in letter case or extension
  (`levelUp.ts` and `LevelUp.tsx`). Windows treats them as one file and the import loads the
  wrong module, while Linux and CI stay green. `src/fileNames.test.ts` checks this.
- Vite `base` is `/` for `fumble.krystianpinczak.com` (`BASE_PATH` overrides).
- Strict TS: `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
  `verbatimModuleSyntax`. Match existing `?? []` / `!` / optional-spread patterns.
- Never bulk-remove comments with regex - `//` appears in strings, URLs and regex
  literals. Use the TypeScript compiler API (`ts.createSourceFile` +
  `getLeadingCommentRanges` / `getTrailingCommentRanges`) and drop empty `JsxExpression`
  nodes whole so `{/* c */}` does not collapse to a broken `{}`.
