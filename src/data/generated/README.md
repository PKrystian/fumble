# Generated compendium data

**Do not edit these files by hand.** They are produced by the data-prep pipeline:

```bash
npm run data:build -- --input <path-to-5etools-src-checkout>
# or set FIVE_E_TOOLS_SRC, or use the default .cache/5etools-src clone
```

These JSON files **must be committed**. CI and the GitHub Pages build do not run
`data:build` (they have no 5etools-src checkout), so the app relies on the committed
output here. Regenerate and re-commit whenever the upstream data is updated or new
categories are added in `scripts/data/build.ts`. The build keeps the wording of unchanged
texts, turns typographic punctuation into plain characters, and reports source fields that
nothing reads (`scripts/data/skippedFields.json` lists the ones left out on purpose).

`builder.json` holds the character creator choices (class skills, starting equipment,
background ability options and feats, species choices). `data:build` writes it at the end;
`npm run data:builder -- --input <path>` rebuilds only this file from the generated files.

Source: https://github.com/5etools-mirror-3/5etools-src (pinned commit recorded in each
file's `meta.sourceCommit`).
