# Fumble Wiki - Obsidian Authoring Guide

Write your campaigns in any Obsidian vault, then build the **player-facing** wiki from it.
Your vault stays outside this repo and is never committed - only the sanitized output is.

```bash
npm run wiki:build -- --input "C:/path/to/your/Vault" [--input "C:/another/Vault"] [--watch] [--force]
```

The first-level folders inside the input become campaigns. For example:

```text
Fumble-Vault/
  Głód Smoka/
  Grobowiec Zagłady/
  .obsidian/
  .git/
```

The last two folders are ignored automatically. Every folder whose name starts with `_`
(for example `_dm` or `_templates`) is also ignored, including all of its subfolders. Use `--ignore folder-name` more than once or set
`WIKI_IGNORE_DIRECTORIES=folder-name,another-folder` to add private folders. If the input
folder contains Markdown files directly, the input itself is treated as one campaign.

Repeat `--input` to build several vaults into one wiki, for example your campaign vault and
a separate setting vault. Each vault adds its own campaigns; two campaigns with the same id
stop the build. `WIKI_VAULT` accepts several paths separated by `;`.

If you omit `--input`, Fumble checks the `WIKI_VAULT` env var, then - if you're running it
interactively - asks for the path. Non-interactive runs (CI) fall back to the bundled
`wiki-example/` demo vault.

- `--watch` rebuilds automatically whenever a file in the vault changes. Stop with Ctrl+C.
- `--force` ignores the incremental cache and rebuilds every page from scratch.
- Repeat `--campaign <campaign-id>` to publish only selected campaigns. The output
  contains exactly that selection; source vault files are never changed.

This regenerates `src/data/generated/wiki.json` and copies referenced images to
`public/wiki-assets/<campaign-id>/`. Commit both so they deploy. A full working example lives in
[`wiki-example/`](../wiki-example); ready-to-copy starter notes for every page type below live
in [`wiki-templates/`](../wiki-templates).

## Campaign maps

Campaign maps are separate read-only application views inside the selected campaign. The
Chult map uses `public/campaign-maps/chultmap.jpg` and the committed revealed-hex ranges in
`src/features/campaign-map/maps.ts`. Update those ranges in the repo and rebuild the site to
publish a new player-facing map state. Production does not contain an uncover control or a
map-state save in local storage.

The Chult map has 72 columns and 85 rows. Hex indexes start at zero in the top-left corner and
run left to right, then top to bottom. The index for a cell is `row * 72 + column`. The
`revealedRanges` list accepts one index such as `1762` or an inclusive range such as `1765-1828`.
Remove an index or range to hide those hexes again. Values outside `0-6119` are ignored. Keep the
list as revealed cells only, then run `npm run build` before publishing. Players can use the map
control to show or hide thin hex edges over revealed cells when they need to count travel distance.
The white parchment masks for hidden cells are not affected by this control.

When running the local Vite development server, open the Chult map and choose `Edit revealed
hexes`. Click any hex to toggle it, then use `Copy ranges` to copy the generated
`revealedRanges` block into `maps.ts`. The draft is saved under a campaign-specific local
storage key so the map can be refreshed while editing. `Reset local changes` returns to the
committed ranges. The editor is disabled from production builds.

Every build lists the pages that became visible to players and the pages that are no
longer published since the previous build, so an accidental reveal is easy to spot.

Every build prints a summary and any validation warnings - unknown frontmatter keys, `[[links]]`
that don't resolve to any page (typos, not intentionally DM-hidden links, which stay silent),
and image references with no matching file. A clean build prints "No issues found."

Builds are **incremental** - only changed pages are re-rendered (the rest come from a local
cache). Add `--force` to rebuild everything from scratch.

Unclosed or unmatched `:::secret` and `:::locked` blocks stop the build before changing
the published wiki. Invalid visibility, publish values, and unclosed frontmatter also
stop publication. Keep the documented lowercase visibility values and boolean publish
values. Generated metadata does not include your local vault path.

Only assets referenced by player-visible generated HTML are copied. Unused files are
removed from `public/wiki-assets`; keep source artwork in the vault, never in that generated
directory. Hidden page and secret-block images are not published unless a visible page
also references them. This does not change the separate Chult map or its visual masks.

## Page frontmatter

Every note may begin with a YAML-ish frontmatter block (a small documented subset, not full
YAML - see the field reference below for what each key does):

```markdown
---
title: Silverhaven
category: Locations
visibility: player
publish: true
type: location
image: silverhaven.svg
summary: A bustling port city on the Argent Coast.
tags: [city, coastal]
facts:
  Region: The Argent Coast
  Population: ~4,000
---
```

- **`visibility: dm`** or **`publish: false`** -> the page is **never built**. DM-only notes
  simply stay in your vault.
- `title` defaults to the file name. `category` groups pages in the catalog. Visibility
  defaults to `player`; use `dm` for private notes. Do not put inline comments after
  frontmatter values: this parser treats them as part of the value.
- `type`, `tags`, `image`, `summary`, and `facts` are all optional - a page with none of them
  renders exactly like before, with no infobox.

Obsidian property lists work too, so you can edit `tags`, `aliases`, `reveal`, and `facts`
in the Properties panel:

```markdown
---
aliases:
  - The Port
facts:
  - 'Region: [[The Argent Coast]]'
  - 'Population: ~4,000'
---
```

Each `facts` list item is a `Key: Value` pair. `aliases` make `[[The Port]]` resolve to the
page, just like in Obsidian. Links to a heading, such as `[[Silverhaven#History]]`, open the
page.

## Wiki settings note

Add one note per campaign with `wiki: settings` in its frontmatter. It is never published
and controls how the rest of the campaign is built:

```markdown
---
wiki: settings
default-visibility: dm
hidden-links: mask
revealed:
  - first-city
  - truth-of-the-gods
---
```

- `default-visibility: dm` hides every page that does not say `visibility: player` or use a
  `reveal` key. Use it for settings where most notes are private. The default is `player`.
- `hidden-links: mask` shows `???` instead of the name of a hidden page in links and facts,
  and drops map pins that point to hidden pages. An alias such as `[[Lair|a cave]]` is shown
  as written. The default `text` keeps the plain name.
- `revealed` lists the keys players have unlocked. Keys are case-insensitive.

A page with `reveal: truth-of-the-gods` is published only once every key it lists is in
`revealed`. `visibility: dm` and `publish: false` still always hide it.

## Infoboxes

Any page with an `image`, `summary`, and/or `facts` in its frontmatter gets a Wikipedia-style
infobox: a card floated at the top of the article with an avatar, a one-line summary, and a
table of facts. Fact values may themselves contain `[[wikilinks]]`, resolved exactly like links
in the body - a `facts` entry like `Home: "[[Silverhaven]]"` renders as a clickable link.

A page with none of `image`/`summary`/`facts` gets no infobox at all - it's opt-in per page.

> **Everything in the infobox is player-visible.** Keep `facts` to in-world details a
> character could observe or ask about (occupation, home, affiliation). Metagame info -
> alignment, exact class/level, whether an NPC is secretly a villain, whether they're alive -
> belongs in a `:::secret` block instead, so it never reaches players. See the
> [`Character.md` template](../wiki-templates/Character.md) for the pattern.

## Ad-hoc fact cards: `fumble-box`

Need a second card partway through a page (a stat block, a quick-reference table) instead of -
or in addition to - the page-level infobox? Drop a `fumble-box` fenced block anywhere in the
body. It renders with the same styling as the infobox:

````markdown
```fumble-box
title: Quick Stats
Str: 18 (+4)
Dex: 12 (+1)
Passive Perception: 15
```
````

`title` and `image` are optional special keys; every other `Key: Value` line becomes a row in
the facts table, and values may contain `[[wikilinks]]` too.

## Hiding parts of a page

Use fenced container blocks for content players shouldn't see yet. This is the key feature:
one page can hold both player lore and your private notes.

```markdown
:::secret
Removed entirely - players see nothing here. Use for pure DM notes.
:::

:::locked
Replaced with a "Not yet unlocked" placeholder, so players know there's more to learn.
:::
```

Give a locked block a key to reveal it later. Once the key is in the settings note's
`revealed` list, the block is shown in full; until then players see the placeholder:

```markdown
:::locked truth-of-the-gods
The gods are made of faith.
:::
```

The same blocks can be written as Obsidian callouts, which read better inside Obsidian.
`> [!dm]` is the same as `> [!secret]`:

```markdown
> [!secret] DM notes
> Removed entirely.

> [!locked|truth-of-the-gods] Hint
> Shown once the key is revealed.
```

Obsidian `%% comments %%` are removed from the published wiki, including an unclosed comment
that runs to the end of the note. Code blocks of Obsidian plugins (`statblock`, `encounter`,
`encounter-table`, `dice`, `dataview`, `dataviewjs`, `base`, `calendarium`, `tasks`,
`query`) are removed too, and inline rolls such as `` `dice: 2d6` `` become plain `2d6`.

## Links between pages

Standard Obsidian wikilinks work and become in-app navigation:

```markdown
[[Silverhaven]] -> links to the Silverhaven page
[[Silverhaven|the port city]] -> custom link text
```

Links to DM-only or non-existent pages automatically degrade to plain text, so hidden pages
never leak as broken links. The plain text is the page name; set `hidden-links: mask` in the
wiki settings note to hide the name as well.

## Images

Use Obsidian image embeds. The file is copied into the wiki automatically:

```markdown
![[silverhaven.svg]]
![[silverhaven.svg|Silverhaven harbor at dusk]] (with alt text)
```

Embedding a note, such as `![[Silverhaven]]`, publishes a link to that note instead of its
content.

## Maps with pins

Drop a `fumble-map` fenced block. Coordinates are **percentages** (0-100) of the image.
Add `dm` to any marker to hide it from players (your secret locations stay secret).

````markdown
```fumble-map
image: world.svg
marker: 28,38 | Silverhaven | [[Silverhaven]]
marker: 64,58 | Sunken Temple | [[The Sunken Temple]]
marker: 82,22 | The Black Citadel | dm
```
````

Each marker is `x,y | Label | target`. The target is optional and may be a `[[wikilink]]`
or an `https://` URL.

### Native Obsidian leaflet blocks

If you already use the **Obsidian leaflet plugin**, its blocks work directly - coordinates are
image pixels (leaflet's bottom-left origin) and are converted automatically using the image's
real dimensions. Tag a marker's **type** as `dm` to hide it from players:

````markdown
```leaflet
image: [[world.svg]]
marker: default, 310, 224, [[Silverhaven]]
marker: dm, 460, 640, [[Secret Lair]]
```
````

## Starter templates

The [`wiki-templates/`](../wiki-templates) folder has one ready-to-copy note per page type -
just drop the file into your vault and fill it in. Each comes with a practical `facts` set,
a `:::locked`/`:::secret` example, and (where it makes sense) a sample `fumble-box`:

| Template                                               | Suggested `facts` fields                         |
| ------------------------------------------------------ | ------------------------------------------------ |
| [`Character.md`](../wiki-templates/Character.md)       | Race, Occupation, Home, Affiliation              |
| [`Location.md`](../wiki-templates/Location.md)         | Region, Population, Government, Danger Level     |
| [`Item.md`](../wiki-templates/Item.md)                 | Rarity, Attunement, Type, Owner, Origin          |
| [`Quest.md`](../wiki-templates/Quest.md)               | Status, Giver, Reward, Location, Deadline        |
| [`Faction.md`](../wiki-templates/Faction.md)           | Leader, Headquarters, Alignment, Goals, Allies   |
| [`Event.md`](../wiki-templates/Event.md)               | Date, Era, Participants, Location, Consequences  |
| [`SessionRecap.md`](../wiki-templates/SessionRecap.md) | Session, Date, Party, Location                   |
| [`Deity.md`](../wiki-templates/Deity.md)               | Domain, Alignment, Symbol, Worshippers, Holy Day |
| [`Creature.md`](../wiki-templates/Creature.md)         | Type, Size, Habitat, Threat, First Sighted       |
| [`Species.md`](../wiki-templates/Species.md)           | Homeland, Lifespan, Language, Typical Build      |

These field names aren't enforced by the build - `facts` is a free-form map, so add, remove, or
rename rows however fits your campaign. The bundled [`wiki-example/`](../wiki-example) vault has
a fully cross-linked page of each type (Mira Voss, Silverhaven, the Tideglass Lantern, the Night
Ledger quest, the Harbor Guild, Ymara, the Harbor Drake, the Sundering Tide, and a session
recap), so you can see them all rendered together. A minimal page with no infobox still works:

```markdown
---
title:
category:
visibility: player
---

Intro paragraph visible to players.

## Section

Details...

:::locked
Hint that there's more to discover here.
:::

:::secret
Your private DM notes for this location.
:::
```
