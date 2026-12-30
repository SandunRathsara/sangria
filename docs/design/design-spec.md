# Sangria design specification

Version 1.0 (2026-12-29). Companion to [requirements.md](../requirements.md) and [api-contract.md](../api-contract.md). Object and field names (`Download`, `Probe`, `eta_seconds`, …) are those of the API contract.

Contents: 1 Principles · 2 Tokens · 3 Components · 4 Icons · 5 Motion · 6 Screens · 7 Flows · 8 Microcopy · 9 Formatting · 10 Implementation warnings

How to read this file: a component entry in section 3 names a CSS section (for example "CSS §8") in [mockups/mockup.css](mockups/mockup.css) and a mockup to copy the markup from. Sizes, colours and states not repeated here are exactly what that CSS section says. If this text and the CSS disagree, the CSS wins; report the difference.

---

## 1. Design principles

1. **The progress bar is the brand.** It is the only element with a multi-colour gradient, a glow or continuous motion. Everything around it stays flat and quiet.
2. **Colour means something.** Wine (`accent`) is for the primary action and the current selection. Amber is the tip of a running bar and the focus ring. Green, yellow, red and violet are statuses. No other decoration is coloured.
3. **Status is never colour alone.** Every status has an icon and a word.
4. **One tap to the common action.** Pause, resume, retry and remove are on the card. Locations are chips. Nothing depends on hover, swipe or long press.
5. **Numbers hold still.** Live figures use tabular digits, reserved widths and fixed positions. They are replaced, never counted up.
6. **Say what happened and what to do.** Messages are one or two plain sentences next to the thing they are about. Raw codes appear only in the detail view.
7. **Last known data beats a blank screen.** When the connection drops, the list stays, dimmed, with a banner that explains why.

---

## 2. Tokens

[tokens.css](tokens.css) is the only source of values. Copy it unchanged. Component CSS may use only these tokens. Exceptions, all present in `mockup.css`: 1px and 2px borders, percentages, `ch` widths, and the geometry inside the progress bar, checkbox and switch.

### 2.1 Colour

| Token | Dark | Light | Use |
|---|---|---|---|
| `--color-bg` | `#140b0f` | `#fbf5f3` | Page |
| `--color-surface` | `#1f1318` | `#ffffff` | Cards, dialogs, panel, search field |
| `--color-surface-2` | `#2a1a21` | `#f7eeed` | Inputs, menus, toasts, previews, secondary buttons |
| `--color-surface-3` | `#38232c` | `#efe1e1` | Hover, icon tiles, nested boxes |
| `--color-border` | `#402a34` | `#e6d4d6` | Decorative dividers and card edges |
| `--color-border-strong` | `#8f6b79` | `#94747f` | Outline of inputs, chips, checkbox, switch, toast |
| `--color-text` | `#f8eef1` | `#2b1119` | Primary text |
| `--color-text-2` | `#d3bfc7` | `#573c46` | Secondary text, icons in buttons |
| `--color-text-3` | `#ad95a0` | `#715660` | Metadata, hints, placeholders |
| `--color-accent` | `#9e2145` | `#8e1f3f` | Primary action, selected tab |
| `--color-accent-hover` | `#b32a52` | `#a5264c` | Hover |
| `--color-accent-active` | `#861a39` | `#741632` | Pressed |
| `--color-on-accent` | `#ffffff` | `#ffffff` | Text on accent |
| `--color-accent-text` | `#f591ab` | `#8e1f3f` | Accent-coloured text, icons and selected outlines |
| `--color-accent-soft` | `#451524` | `#fbe3e8` | Selected chip, badge, active tile |
| `--color-focus` | `#ffb454` | `#b34700` | Focus ring |
| `--color-success` | `#63d199` | `#17693f` | Completed |
| `--color-success-soft` | `#14301f` | `#e0f3e7` | Success tile background |
| `--color-warning` | `#f3b95f` | `#7f4b00` | Paused, warnings |
| `--color-warning-soft` | `#38260c` | `#fdeed2` | Banner, warning notice |
| `--color-danger` | `#ff9a87` | `#ab2a14` | Failed, errors, quiet remove |
| `--color-danger-soft` | `#431a12` | `#fde6e1` | Error notice, invalid line |
| `--color-danger-fill` | `#c2341b` | `#b8301a` | Destructive button |
| `--color-danger-fill-hover` | `#a92b15` | `#9a2612` | Destructive button, hover |
| `--color-on-danger` | `#ffffff` | `#ffffff` | Text on destructive button |
| `--color-preparing` | `#c9acf7` | `#6a3cab` | Preparing |
| `--color-backdrop` | `rgb(8 3 5 / 0.72)` | `rgb(43 17 25 / 0.45)` | Behind dialogs |
| `--color-skeleton` | `#38232c` | `#efe1e1` | Skeleton |
| `--color-skeleton-shine` | `#4a303b` | `#f9f0f0` | Skeleton, brightest point |

Bar and surface gradients (`--progress-*`, `--gradient-page`) and shadows are listed in `tokens.css`.

**Origin of the palette.** Wine red is the accent required by UX-1. The logo uses wine, ruby, pink and white only, with no amber. Amber stays as the leading edge of the progress bar and the focus ring.

**Logo.** A glass drop, part filled with wine, falling into a tray: the download symbol with the drop as its arrow.

- `assets/icon.svg` is the detailed icon, for the README and the installed app.
- `web/public/icon.svg` is a simplified drawing for the favicon and header (16 to 32px).
- After editing `assets/icon.svg`, run `scripts/render-icons.sh` to update `assets/icons/`.

### 2.2 Measured contrast

Calculated with the WCAG 2.1 relative-luminance formula from the values in `tokens.css`. Text needs 4.5:1; outlines and other non-text need 3:1. Every pairing used passes.

| Foreground | Background | Use | Needs | Dark | Light |
|---|---|---|---|---|---|
| `text` | `bg` | Headings, names, body | 4.5:1 | 17.05 | 16.26 |
| `text` | `surface` | Headings, names, body | 4.5:1 | 15.88 | 17.54 |
| `text` | `surface-2` | Headings, names, body | 4.5:1 | 14.58 | 15.38 |
| `text` | `surface-3` | Headings, names, body | 4.5:1 | 12.80 | 13.81 |
| `text-2` | `bg` | Secondary text | 4.5:1 | 11.11 | 9.09 |
| `text-2` | `surface` | Secondary text | 4.5:1 | 10.34 | 9.81 |
| `text-2` | `surface-2` | Secondary text | 4.5:1 | 9.50 | 8.60 |
| `text-2` | `surface-3` | Secondary text | 4.5:1 | 8.34 | 7.72 |
| `text-3` | `bg` | Metadata, hints, placeholders | 4.5:1 | 6.99 | 6.08 |
| `text-3` | `surface` | Metadata, hints, placeholders | 4.5:1 | 6.51 | 6.56 |
| `text-3` | `surface-2` | Metadata, hints, placeholders | 4.5:1 | 5.98 | 5.75 |
| `on-accent` | `accent` | Primary button, FAB, active filter count | 4.5:1 | 7.62 | 8.69 |
| `on-accent` | `accent-hover` | Primary button, hover | 4.5:1 | 6.23 | 7.04 |
| `on-accent` | `accent-active` | Primary button, pressed | 4.5:1 | 9.46 | 11.03 |
| `on-danger` | `danger-fill` | Destructive button | 4.5:1 | 5.53 | 6.04 |
| `on-danger` | `danger-fill-hover` | Destructive button, hover and pressed | 4.5:1 | 6.90 | 7.89 |
| `accent-text` | `bg` | Links, ghost accent, downloading status | 4.5:1 | 8.78 | 8.05 |
| `accent-text` | `surface` | Links, ghost accent, downloading status | 4.5:1 | 8.18 | 8.69 |
| `accent-text` | `surface-2` | Links, ghost accent, downloading status | 4.5:1 | 7.51 | 7.61 |
| `accent-text` | `surface-3` | Links, ghost accent, downloading status | 4.5:1 | 6.59 | 6.84 |
| `accent-text` | `accent-soft` | Selected chip / tab / badge | 4.5:1 | 6.87 | 7.14 |
| `text` | `accent-soft` | Text on selected chip | 4.5:1 | 13.34 | 14.42 |
| `success` | `surface` | Completed status, success icon and text | 4.5:1 | 9.54 | 6.71 |
| `success` | `surface-2` | Completed status, success icon and text | 4.5:1 | 8.76 | 5.88 |
| `success` | `success-soft` | Completed status, success icon and text | 4.5:1 | 7.55 | 5.80 |
| `warning` | `surface` | Paused status, warnings, banner icon | 4.5:1 | 10.23 | 7.22 |
| `warning` | `surface-2` | Paused status, warnings, banner icon | 4.5:1 | 9.40 | 6.33 |
| `warning` | `warning-soft` | Paused status, warnings, banner icon | 4.5:1 | 8.21 | 6.30 |
| `warning` | `accent-soft` | Icon of a selected, unavailable location (non-text) | 3:1 | 8.60 | 5.93 |
| `text` | `warning-soft` | Banner and warning text | 4.5:1 | 12.75 | 15.32 |
| `text-2` | `warning-soft` | Banner second line | 4.5:1 | 8.30 | 8.57 |
| `danger` | `bg` | Failed status, errors | 4.5:1 | 9.43 | 6.33 |
| `danger` | `surface` | Failed status, errors | 4.5:1 | 8.78 | 6.83 |
| `danger` | `surface-2` | Failed status, errors | 4.5:1 | 8.06 | 5.99 |
| `danger` | `surface-3` | Quiet remove button and Delete item, hover | 4.5:1 | 7.08 | 5.38 |
| `danger` | `danger-soft` | Failed status, errors | 4.5:1 | 7.33 | 5.72 |
| `text` | `danger-soft` | Error panel text | 4.5:1 | 13.25 | 14.69 |
| `text-2` | `danger-soft` | Error panel detail | 4.5:1 | 8.63 | 8.22 |
| `preparing` | `surface` | Preparing status | 4.5:1 | 9.21 | 7.38 |
| `preparing` | `surface-2` | Preparing status | 4.5:1 | 8.46 | 6.47 |
| `border-strong` | `surface` | Input and checkbox outline (non-text) | 3:1 | 3.90 | 4.15 |
| `border-strong` | `surface-2` | Input and checkbox outline (non-text) | 3:1 | 3.59 | 3.64 |
| `focus` | `bg` | Focus ring (non-text) | 3:1 | 10.98 | 5.10 |
| `focus` | `surface` | Focus ring (non-text) | 3:1 | 10.23 | 5.50 |
| `focus` | `surface-2` | Focus ring (non-text) | 3:1 | 9.39 | 4.82 |
| `focus` | `surface-3` | Focus ring (non-text) | 3:1 | 8.24 | 4.33 |
| `focus` | `accent-soft` | Focus ring (non-text) | 3:1 | 8.59 | 4.52 |

Text at the brightest point of the page gradient (`--gradient-page`, first stop):

| Text | Dark, on `#3a1220` | Light, on `#f8d9df` |
|---|---|---|
| `text` | 14.36 | 13.35 |
| `text-2` | 9.36 | 7.47 |
| `text-3` | 5.89 | 4.99 |
| `accent-text` | 7.40 | 6.61 |

Dimmed list while disconnected (`.stale`: opacity 0.78, `text-3` replaced by `text-2`), measured without the saturation filter:

| Text | Dark | Light |
|---|---|---|
| `text` | 9.92 | 8.88 |
| `text-2` | 6.67 | 5.28 |

Progress bar parts against `--progress-track`:

| Part | Point | Dark | Light |
|---|---|---|---|
| `--progress-fill` | tip (last stop) | 7.71 | 3.44 |
| `--progress-fill` | start (first stop) | 1.67 | 8.18 |
| `--progress-paused` | fill | 3.60 | 3.23 |
| `--progress-completed` | start | 4.09 | 5.22 |
| `--progress-completed` | end | 7.69 | 3.39 |
| `--progress-failed` | fill | 4.11 | 3.85 |
| `--progress-preparing` | bright end | 7.42 | 5.74 |

The wine-red start of the dark downloading bar is below 3:1 on purpose. The information in the bar is the position of its leading edge, which is the amber stop, and the percentage is always written as text. Disabled controls (opacity 0.45) are exempt from contrast rules.

Combinations that are **not** allowed because they were not measured: `text-3` on `surface-3`, any status colour on another status's soft background, any text on a progress bar.

### 2.3 Type

System font stack, no web font: 0 bytes of the 300 KiB budget. Mono is for links and paths only.

| Token pair | Size / line | Weight | Use |
|---|---|---|---|
| `--text-display` / `--leading-display` | 44 / 48 | 700 | Percentage in the detail view |
| `--text-xl` / `--leading-xl` | 22 / 28 | 600 | Empty-state title |
| `--text-lg` / `--leading-lg` | 18 / 24 | 600–700 | Page and dialog titles, percentage on cards |
| `--text-md` / `--leading-md` | 16 / 24 | 400–600 | Body, inputs, download names (names use 16 / 20) |
| `--text-sm` / `--leading-sm` | 14 / 20 | 400–600 | Metadata, buttons, labels, hints |
| `--text-xs` / `--leading-xs` | 12 / 16 | 400–600 | Badges, tab counts, figure labels |

Inputs are never smaller than 16px: iOS zooms the page otherwise.

### 2.4 Spacing, radii, sizes

| Spacing token | px | | Radius token | px | Use |
|---|---|---|---|---|---|
| `--space-1` | 4 | | `--radius-sm` | 8 | Badges, checkbox |
| `--space-2` | 8 | | `--radius-md` | 12 | Buttons, inputs, tiles |
| `--space-3` | 12 | | `--radius-lg` | 16 | Cards, toasts, menus |
| `--space-4` | 16 | | `--radius-xl` | 24 | Dialogs |
| `--space-5` | 20 | | `--radius-full` | 999 | Chips, bars, FAB |
| `--space-6` | 24 | | | | |
| `--space-8` | 32 | | | | |
| `--space-10` / `12` / `16` | 40 / 48 / 64 | | | | |

Sizes: touch target 44, FAB 56, header 60, icon tile 40 (32 below 360px), icons 20 (16 in text, 32 in empty states), bars 10 / 20 / 4, content column 880, settings and detail column 640, side panel 440, dialogs 600 / 440 / 760.

### 2.5 Elevation and layers

| Token | Use | | Layer | z-index | What |
|---|---|---|---|---|---|
| `--shadow-1` | Cards | | `--z-card-action` | 1 | Buttons above the card's stretched link |
| `--shadow-2` | Menus, toasts, side panel | | `--z-header` | 10 | Sticky header |
| `--shadow-3` | Dialogs | | `--z-fab` | 20 | Floating add button |
| `--shadow-accent` | FAB | | `--z-menu` | 30 | Menus |
| | | | `--z-dialog` | 40 | Dialog and backdrop |
| | | | `--z-toast` | 50 | Toasts, update prompt, skip link |

### 2.6 Motion tokens

| Token | Value | Use |
|---|---|---|
| `--duration-fast` | 120 ms | Hover, press |
| `--duration-base` | 200 ms | Menus, chips, switch, toast out |
| `--duration-slow` | 320 ms | Dialogs, toast in, completion |
| `--duration-progress` | 1000 ms | Bar movement between two updates |
| `--duration-sheen` | 2200 ms | One sheen pass |
| `--duration-pulse` | 1600 ms | Tip glow, skeleton (one direction) |
| `--duration-slide` | 1800 ms | Indeterminate segment |
| `--duration-spin` | 900 ms | Spinner |
| `--ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Things that enter or respond |
| `--ease-in` | `cubic-bezier(0.5, 0, 0.8, 0.3)` | Things that leave |
| `--ease-in-out` | `cubic-bezier(0.6, 0, 0.3, 1)` | Sheen, indeterminate |
| `--ease-pop` | `cubic-bezier(0.3, 1.6, 0.5, 1)` | Status icon on change |

### 2.7 Breakpoints

| Range | Name | Layout |
|---|---|---|
| 320–639 px | narrow | One column, 16px side padding, floating add button, dialogs are bottom sheets |
| 640–1099 px | wide | Column of at most 880px, add button in the header, dialogs are centred modals |
| 1100 px and up | panel | As wide; an open download is a 440px side panel beside the list |

Write `640px` and `1100px` (or `639.98px` and `1099.98px` for max-width) literally in media queries. There is one extra adjustment below 360px: smaller icon tile and smaller tab labels.

---

## 3. Components

### 3.0 Rules for all components

- File name = component name, in `web/src/components/`. Class names stay as in the mockups. Put each CSS section into its component's `<style>` block; classes used by several components (`.icon`, `.button`, `.icon-button`, `.tile`, `.dot-line`, `.num`, `.mono`, `.card`, `.badge`, `.visually-hidden`) go into `app.css` together with CSS §1.
- **Shared interactive states**, unless an entry says otherwise:

| State | Look |
|---|---|
| hover | Only inside `@media (hover: hover)`. Background one step up (`surface-2` → `surface-3`; `accent` → `accent-hover`) |
| focus-visible | `outline: 2px solid var(--color-focus)`, offset 2px (inside for list rows and cards) |
| active | Background as hover (`accent-active` for primary), and `scale(0.98)` on `Button` only |
| disabled | Opacity 0.45, `cursor: not-allowed`, native `disabled` attribute |
| loading | `aria-busy="true"`, spinner icon replaces the leading icon, label unchanged, further clicks ignored |

- Every icon-only button has an `aria-label` from section 8. Icons are `aria-hidden="true"`.
- Radio groups (chips, theme, icon picker) use roving `tabindex`: one Tab stop, arrow keys move and select, Home and End jump.
- All states are rendered in [mockups/components.html](mockups/components.html).

### 3.1 Icon — CSS §2
Props `name`, `size: 'sm' | 'md' | 'lg'` (16 / 20 / 32), `spin`. Renders `<svg class="icon" aria-hidden="true"><use href="#i-{name}">`. The sprite is [icons.svg](icons.svg), inlined once at the end of `index.html`. Colour is `currentColor`.

### 3.2 Button — CSS §3
Props `variant`, `icon?`, `block?`, `disabled?`, `busy?`, `type`. Height 44, padding 8 × 16, radius `md`, label 14/600.

| Variant | Background / text | Use |
|---|---|---|
| `primary` | `accent` / `on-accent` | One per view: start, save, add, retry |
| `secondary` | `surface-2` + `border` / `text` | Cancel, pause, paste, browse |
| `ghost` | none / `accent-text` | Inline actions: Change, Clear, View, New folder |
| `danger` | `danger-fill` / `on-danger` | Confirm button of a destructive dialog only |
| `danger-quiet` | `surface-2` + `border` / `danger` | Remove in the detail view (opens a confirmation) |

### 3.3 IconButton — CSS §3
44 × 44, radius `md`, icon 20 in `text-2`; hover and expanded: `surface-3` and `text`. Props `icon`, `label` (required), `disabled?`, `expanded?`, `haspopup?`.

### 3.4 AppHeader — CSS §4 — `downloads-populated.html`
- **Purpose:** identity, total speed, number of running downloads, the way to add and to settings (DL-10).
- **Anatomy:** logo (28) + wordmark link to `/` · spacer · `header-stats` · `Button primary` "Add download" (from 640px) · settings `IconButton`. Height 60 plus the top safe area. Sticky, `bg`, bottom border.
- **Page variant** (`app-header__inner--page`): back arrow + `h1`. Used by Settings, Locations and the detail page below 1100px. The back arrow is a real link to the parent route, not `history.back()`: detail → `/`, Settings → `/`, Locations → `/settings`.

| State | `header-stats` shows |
|---|---|
| running | Arrow icon + `server.speed_bps`; second line `header.active` |
| nothing downloading | `header.idle` |
| disconnected | `header.offline`; add button disabled |
| engine starting, restarting, unavailable | `header.engineDown`; add button disabled |

- The count is the number of downloads with status `downloading`, counted in the client's list (all unfinished downloads are in the snapshot). It is worded "3 downloading" because the Active tab also counts queued, preparing and paused.
- **ARIA:** `<header>`. The figures are not a live region: they change every second.

### 3.5 ListToolbar — CSS §6
Grid. Narrow: row 1 SearchField + menu button, row 2 FilterTabs. Wide: FilterTabs, SearchField, menu button in one row. Hidden when there are no downloads at all.

### 3.6 FilterTabs — CSS §6
- Four buttons: All, Active (`queued`, `preparing`, `downloading`, `paused`), Completed, Failed, each with a count. Height 44, equal gaps, selected = `accent` fill.
- `<div role="group" aria-label>` with `<button aria-pressed>`. Not `role="tab"`: the buttons filter one list, they do not switch panels. Each is a normal Tab stop.
- The filter is kept in the URL as `?filter=active|completed|failed` with `replaceState`. Counts ignore the search text. While loading, counts are empty strings.

### 3.7 SearchField — CSS §6
`<input type="search">` with a leading icon and a clear button that appears when there is text. Filters while typing, case-insensitive substring of `name`, combined with the active tab. Escape clears; if already empty, it blurs. 300 ms after typing stops, a visually hidden `aria-live="polite"` region announces `search.results`.

### 3.8 DownloadGroup — CSS §7
`<section>` with an `<h2>` and `<ul class="download-list">`. Order: "In progress" (unfinished, newest `added_at_ms` first), then one group per local calendar day of `finished_at_ms` (Today, Yesterday, date), newest first. Empty groups are not rendered. The heading "In progress" is also shown when it is the only group.

### 3.9 DownloadCard — CSS §8, §9 — `downloads-populated.html`
- **Props:** `download: Download`, `selected`, `disabled`, `justChanged`.
- **Anatomy:** kind tile (40; `accent` tone while downloading or preparing) · name link (2 lines, then ellipsis) · meta line · failure reason · actions · progress block (bar + figures).
- **The whole card is the link.** `.download-card__link::after` covers it; the buttons sit above at `--z-card-action`. Do not add a click handler to the `<li>`.

| Status | Meta line (dot-separated) | Bar | Figures, left → right | Buttons |
|---|---|---|---|---|
| `queued` | status · location | empty, or `paused` colour if bytes exist | `progress.queued` … size (with bytes: percent, bytes) | Pause, Remove |
| `preparing` | status · location | violet indeterminate | `progress.preparing` … `progress.preparingPeers` | Pause, Remove |
| `downloading` | status · location | gradient, sheen, tip | percent, bytes … speed, time left | Pause, Remove |
| `downloading`, size unknown | status · location | wine indeterminate | `progress.bytesUnknown` … speed, `size.unknown` | Pause, Remove |
| `paused` | status · location | flat muted | percent, bytes | Resume, Remove |
| `completed` | status · size · location · finish time | none; full green bar for 2.4 s after completing live | none | Remove |
| `failed` | status · location · finish time, then the reason in `danger` | flat red at the point of failure; no progress block if no bytes were received | percent, bytes | Retry, Remove |

- Time left is `progress.stalled` when `speed_bps` is 0, and `progress.etaUnknown` when speed is above 0 but `eta_seconds` is null.
- Narrow: figures are two rows (percent / speed, then bytes / time left). Wide: one row.
- **Selected** (its detail panel is open): `accent-text` border, `surface-2`, `aria-current="true"` on the link.
- **Disabled** (no connection or engine): buttons disabled, link still works.
- Pressing Pause, Resume or Retry shows the button busy until the `download` event arrives. If the call fails: toast `toast.actionFailed`, button back to normal.
- **ARIA:** `<li>`; tile has `role="img"` with the kind name; button labels contain the download's name.

### 3.10 DownloadCardSkeleton — CSS §8, §17 — `downloads-loading.html`
Four cards with a tile and two lines, shown from app start until the first `state`. After 3 s without a connection, replace with `downloads-never-connected`.

### 3.11 StatusLabel — CSS §9
Icon 16 + word, weight 500.

| Status | Icon | Colour |
|---|---|---|
| queued | `queued` | `text-2` |
| preparing | `spinner`, turning | `preparing` |
| downloading | `loc-download` | `accent-text` |
| paused | `pause` | `warning` |
| completed | `completed` | `success` |
| failed | `error` | `danger` |

### 3.12 ProgressBar — CSS §10 — `components.html`
- **Props:** `value: number | null` (0–100, null = indeterminate), `state: 'queued' | 'preparing' | 'downloading' | 'unknown' | 'paused' | 'completed' | 'failed'`, `size: 'md' | 'lg'`, `label`, `valueText`, `justChanged`, `instant`.
- **Markup:** copy it exactly. `.progress > .progress__track > .progress__fill > (.progress__fizz, lg only) + .progress__sheen`, and `.progress__tip` as a sibling of the track so its glow is not clipped.
- Set the value only through `style:--progress={value}` (see section 10, warning 1).
- Sizes: `md` 10px in lists, `lg` 20px in the detail view, 4px inside the torrent file list (no sheen, no tip).
- **ARIA:** `role="progressbar"`, `aria-label` = `progress.label`, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow` = floor of the value (omit when indeterminate), `aria-valuetext` such as "64%, 264.9 MiB of 412.6 MiB". Not a live region.
- Behaviour and keyframes: section 5.

### 3.13 DownloadDetail — CSS §5 (split view), §11 — `detail-*.html`
- **Placement:** route `/downloads/:id`. Below 1100px a full page with the page header. From 1100px a sticky side panel (440) beside the list with a title row and a close button; the list stays usable and selecting another card swaps the content.
- **Data:** the live `Download` from the store plus `GET /api/downloads/{id}` for `average_speed_bps` and `files`. Refetch every 2 s while the status is `downloading` and the view is visible, and on every status change.

| Block | Content |
|---|---|
| Head | Kind tile, full name (wraps), StatusLabel |
| Hero | Percent with one decimal, bytes, ProgressBar `lg`. Preparing: `progress.preparing` instead of the percent. Unknown size: `progress.bytesUnknown` instead of the percent. Completed: 100 and the size |
| Figures | Downloading: speed, time left, connections (HTTP, FTP) or peers and seeders (magnet). Preparing: peers. Other statuses: block absent |
| Failure | `Notice danger`: `dlError.*` text, then `detail.errorCode` with `aria2_code` (or `code` when null) and the daemon's message |
| Actions | Pause, Resume or Retry, and Remove; two equal columns. Completed: Remove alone, full width |
| Files | Only when `file_count` > 1. See 3.15 |
| Source link, Saved to | CopyRow each. Saved to shows `path`, or `dir` while `path` is null |
| History | Added, Started, Finished (`detail.notYet` when null), Average speed (row absent when 0), Type, Location |

- **Keyboard:** opening from a card moves focus to the detail heading (`tabindex="-1"`). In the panel, Escape closes it. Closing returns focus to the card's link.
- **Not found:** 404 or removed while open → `detail-not-found.html`.

### 3.14 CopyRow — CSS §11
Mono value that wraps (about 5 lines, then scrolls) with a copy `IconButton`. The value has `user-select: all` and `tabindex="0"`, so it can be scrolled and copied by keyboard. Success: toast `toast.linkCopied` or `toast.pathCopied`. Failure: `toast.copyFailed`.

### 3.15 FileList — CSS §11
One `<li>` per file: directory part in `text-3`, file name in `text`, size at the right, 4px bar and percent below. Finished file: green bar and `detail.fileDone`. If every path starts with the same folder, leave that folder out. Render 200 rows, then more as the user scrolls.

### 3.16 DetailRows — CSS §11
`<dl class="rows">`: label in `text-2` left, value right-aligned. Also used for About.

### 3.17 Notice — CSS §12
Inline message box: icon, optional title, optional detail. Tones `info` (`surface-2`), `warning`, `danger`. `danger` has `role="alert"`; the others have no role. Never closable: it goes away when its cause does.

### 3.18 AddButton — CSS §13 (FAB), §3 (header)
One component, two looks: a floating pill (56 high, icon and label, right 16, bottom 16 plus safe area) below 640px; a primary Button in the header from 640px. Both open AddDialog and carry `aria-keyshortcuts="N"`. The key `N` works when no input has focus, no dialog is open and no modifier is held. The FAB is shown only on `/`.

### 3.19 Dialog — CSS §14
- **Purpose:** the frame for AddDialog, FolderBrowser, LocationForm. Props `title`, `onback?`, `onclose`, `size`.
- **Narrow:** bottom sheet, full width, top corners 24, height fits content up to the screen minus 24px and the top safe area. **Wide:** centred, 600 (add, location form) or 760 (folder browser), at most 760 high.
- Header, scrolling body, footer. Header and footer never scroll.
- **One dialog at a time.** The folder browser replaces the content of the dialog that opened it, with a back arrow, and does not stack a second dialog.
- **Behaviour:** render into `<body>` beside `.app`; set `inert` on `.app`; lock body scroll. Focus goes to the first field, or to the dialog element itself on touch devices so the keyboard does not cover the sheet. Escape and the X close. A click on the backdrop closes only if nothing would be lost (no text, no previews, no edits). On close, focus returns to the opener.
- **ARIA:** `role="dialog"`, `aria-modal="true"`, `aria-labelledby`.
- **Android back gesture:** opening pushes one history entry; `popstate` closes the dialog.

### 3.20 AddDialog — CSS §14, §16, §17 — `add-*.html`
Two steps in one dialog.

| Step | Title | Body | Footer |
|---|---|---|---|
| 1 Links | `add.title` | LinkInput | Cancel, Show preview (disabled until there is a valid line, and above 50 lines) |
| 2 Preview, one probe | `add.previewTitle` + back arrow | One PreviewCard with its own LocationChips | none |
| 2 Preview, two or more | same | "Save all to" LocationChips, PreviewCards, then "Not added" with rejected lines | `add.readyCount`, Start all |

- Show preview sends the text (`POST /api/probes`), busy until answered. If the answer has only rejected lines, stay in step 1 and list them.
- The back arrow cancels all probes and returns to step 1 with the text intact.
- **Start all** starts the `ready` previews, in order. Previews still probing or failed stay open. Disabled when none is ready.
- Each started or cancelled preview leaves the list; when none is left the dialog closes. If the count drops from two to one, keep the batch layout.
- Closing the dialog cancels every remaining probe with `DELETE /api/probes/{id}`.

### 3.21 LinkInput — CSS §15, §16
Mono textarea, 4 rows, grows to 8, then scrolls. 16px text.

| State | Look |
|---|---|
| clipboard being read | Empty field, no button, no message |
| empty | Placeholder `add.linkPlaceholder`, hint |
| clipboard unavailable | Same, plus the Paste button above the field (`add-empty-paste.html`) |
| from clipboard | Text filled, badge `add.fromClipboard`, Clear button. The badge goes away at the first edit |
| from share target | Same with badge `add.fromShare` |
| typed, valid | No decoration; `add.countValid` when there are two or more links |
| with invalid lines | `add.counts`, then one InvalidLineList row per bad line. Checked 400 ms after typing stops, and never for the line that contains the cursor |
| more than 50 lines | `invalid.tooMany` in `danger` under the field, `aria-invalid="true"` |

Enter inserts a new line; Ctrl+Enter or Cmd+Enter submits. The Paste button inserts whatever text the clipboard holds; if reading fails again, it only focuses the field.

### 3.22 InvalidLineList — CSS §16
`<ul>` of rows on `danger-soft`: icon, "Line 3: Not a link", and the text of the line in mono, one line with ellipsis.

### 3.23 PreviewCard — CSS §17 — `add-probing.html`, `add-previews-ready.html`, `add-preview-*.html`
`<article aria-label={name}>`: tile, name, facts line, close button; below it a part that depends on the state.

| State | Tile | Facts | Below |
|---|---|---|---|
| probing HTTP/FTP | kind | provisional name from the probe; kind · host; one skeleton line; spinner + `preview.probing` | nothing |
| probing magnet | magnet | `dn` name; size from `xl` or `size.unknown` · Magnet; spinner + peers · elapsed | skeleton file list |
| probing magnet over 60 s | magnet | same | Info notice `preview.slowMagnet`, location, Start anyway |
| ready HTTP/FTP | kind, `accent` tone | **size** · kind · host; pencil button | location, Start download |
| ready magnet | magnet, `accent` tone | **size** · Magnet · n files | first 3 files + "and n more files", location, Start download |
| renaming | kind | as ready, no pencil | field `preview.nameLabel` + Done; Start disabled while the name is invalid |
| failed | `error`, `danger` tone | name, link in mono on one line | Notice with `probeError.*`, location, Start anyway + Retry |
| duplicate | as ready | as ready | Warning notice `preview.duplicate` first; Start stays enabled |
| start failed | as ready | as ready | Danger notice `startError.*` directly above Start |

- `aria-busy="true"` while probing; the spinner line is `role="status"` but the elapsed time inside it is `aria-hidden`, so it is not read every second.
- Elapsed time counts from `started_at_ms`, format `m:ss`.
- The X cancels this probe only.
- Rename: the pencil shows the field with the text before the last dot selected. Enter or Done applies, Escape restores. The daemon receives `name` only if it was changed.
- **Location inside a batch:** a compact row "Save to · icon · name · Change". Change replaces the row by LocationChips. Once the user picks there, this preview ignores "Save all to". Until then it follows it.

### 3.24 LocationChips — CSS §18
Radio chips in saved order, wrapping, 44 high; the last item is the dashed button "Other…". The default location is preselected. Selected: `accent-soft` fill, `accent-text` outline.
- **One-off folder:** an extra selected chip with the path in mono appears before "Other…". It disappears when the dialog closes.
- **Unavailable location** (`available: false`): warning icon, still selectable, because the drive may be back. Starting shows `startError.dir_unavailable`.
- **ARIA:** `role="radiogroup"` labelled by "Save to"; chips `role="radio"`. "Other…" is outside the arrow-key order and has `aria-haspopup="dialog"`.

### 3.25 FolderBrowser — CSS §19 — `folder-browser*.html`
- **Props:** `startPath`, `mode: 'pick' | 'one-off'`, `onpick(path, saveAsName?)`.
- **Anatomy:** path field + Go · shortcuts (a scrolling row on narrow, a left column on wide) · pane with up button, breadcrumbs, New folder, Show hidden, list (240 high) · footer with the selected folder and the primary button.
- **The open folder is the selected folder.** Tapping a row opens it.
- Shortcuts come from the API: `home` → icon `home`, `location` → that location's icon, `volume` → `loc-drive`.
- Breadcrumbs: inside `home_dir` the first item is "Home"; elsewhere it is "Computer" (`/`). They scroll to the right end after each move. The up button is disabled at `/`.

| State | Look |
|---|---|
| loading | List area shows a centred spinner after 200 ms; the old list stays until then |
| empty folder | `folder.empty` in the list area |
| path not found, relative, not readable | Error under the path field; the last folder stays open (`folder-browser-not-found.html`) |
| not writable (`writable: false`) | Error in the footer; Use this folder and New folder disabled (`folder-browser-not-writable.html`) |
| new folder | Inline field above the list. Create makes the folder and opens it. Escape closes the field |
| request failed | `folder.errLoad` and Retry in the list area |
| one-off mode | Footer adds the checkbox `folder.saveAs`; when checked, a name field prefilled with the folder's name |

- **Keyboard:** Enter in the path field = Go. Arrow Up and Down move between rows; Enter opens; Backspace on the list goes up.
- **ARIA:** breadcrumbs `<nav aria-label>` with `<ol>`; rows are buttons in a `<ul aria-label="Folders in …">`. After opening a folder, focus moves to the first row, or to the up button if there is none.

### 3.26 LocationsManager, LocationRow — CSS §20 — `locations-*.html`
Route `/locations`. Rows: tile (`accent` tone for the default), name + Default badge, path in mono, move up / move down buttons (from 640px), More button. Add location button below the list.
- More menu: Make default (absent on the default), Edit location, Move up, Move down, separator, Delete. The first row's Move up and the last row's Move down are disabled. With one location Delete is `aria-disabled` and `loc.deleteLast` is shown under it.
- Reordering sends `PUT /api/locations/order` at once; focus stays on the pressed button. There is no drag and drop.
- `available: false`: third line with a warning icon and `loc.unavailable`.
- Only one location: info Notice `loc.onlyTitle` below the list.

### 3.27 LocationForm, IconPicker — CSS §15, §20
Dialog with name (1–40 characters), read-only folder + Browse…, icon grid (12 options, 44 × 44 at least), default switch, Cancel / Save. Errors appear under their field after Save or on blur. When editing the default location the switch is on and disabled. Choosing a folder fills an empty name with the folder's name.

Location icon keys (the `icon` field of the API), in this order:

| Key | Sprite | Label | | Key | Sprite | Label |
|---|---|---|---|---|---|---|
| `folder` | `loc-folder` | Folder | | `book` | `loc-book` | Books |
| `download` | `loc-download` | Downloads | | `document` | `loc-document` | Documents |
| `film` | `loc-film` | Movies | | `package` | `loc-package` | Software |
| `tv` | `loc-tv` | TV | | `game` | `loc-game` | Games |
| `music` | `loc-music` | Music | | `archive` | `loc-archive` | Archive |
| `image` | `loc-image` | Pictures | | `drive` | `loc-drive` | Drive |

The first location uses `download`. A new location starts with `folder`. An unknown key is shown as `folder`.

### 3.28 ConfirmDialog — CSS §14 — `remove-confirm-*.html`, `clear-finished-confirm.html`, `locations-delete-confirm.html`
Small Dialog (440), no X. Props `title`, `body`, `confirmLabel`, `checkbox?`. `role="alertdialog"`, `aria-describedby` = body. Initial focus on Cancel. Narrow: stacked full-width buttons, confirm on top.

| Use | Checkbox | Confirm label |
|---|---|---|
| Remove, unfinished or failed | `remove.deletePartial`, **checked** | `remove.confirmDelete`; `action.remove` when unchecked |
| Remove, completed | `remove.deleteFiles`, **not checked** | `action.remove`; `remove.confirmDelete` when checked |
| Clear finished | none | `bulk.clearFinished` |
| Delete location | none | `loc.deleteConfirm` |

The line under the checkbox changes with it: `remove.deleteHint` or `remove.keepHint`. If a failed download has 0 bytes, leave the checkbox out and send `delete_files=true`.

### 3.29 Menu, BulkActionsMenu — CSS §21 — `downloads-bulk-menu.html`
Popup under its button, right-aligned, at least 216 wide; opens upwards if there is less than its height below. Items 44 high. `role="menu"`, `role="menuitem"`. Opening focuses the first enabled item; arrows move and wrap; Home, End; typing a letter jumps; Escape or Tab closes and returns focus; a click outside closes.

BulkActionsMenu items: Pause all (disabled if nothing is queued, preparing or downloading), Resume all (disabled if nothing is paused), separator, Clear finished (disabled if nothing is finished; opens a confirmation).

### 3.30 Toast, ToastRegion — CSS §22 — `downloads-toasts.html`
Icon, title, optional detail (2 lines), optional action, dismiss. Tones `info`, `success`, `danger`. Position: above the FAB on narrow; bottom right, 384 wide, from 640px.
- Newest at the bottom, at most 3; a fourth removes the oldest. Visible 5 s, `danger` 10 s; the timer stops while hovered or focused and while the page is hidden.
- Several downloads finishing within 1 s: one toast each, up to the limit.
- No completion toast for the download whose detail view is open.
- `role="status"`, `danger` uses `role="alert"`. The region is always in the DOM.

### 3.31 ConnectionBanner — CSS §23 — `downloads-disconnected.html`, `downloads-engine-*.html`
Full-width strip under the header on every route, in normal flow. `role="status"`.

| Condition | Icon | Strings | List |
|---|---|---|---|
| no server for 2 s | `offline` | `conn.disconnected` | dimmed, actions disabled |
| `engine.state` `starting` or `restarting` for 2 s | `spinner` | `conn.engine` | dimmed, actions disabled |
| `engine.state` `unavailable` | `warning` | `conn.engineUnavailable` | dimmed, actions disabled |

Disconnected wins over the engine states. The 2 s delay prevents flashing on short drops. Dimming = wrap toolbar and list in `<div class="stale" data-stale="true">`, which also freezes the bars. Search, filters and opening a detail still work. In open dialogs, submit buttons are disabled. Settings and Locations: controls that call the API are disabled, theme choice still works.

### 3.32 EmptyState — CSS §24 — `downloads-empty.html`, `downloads-no-results.html`, `downloads-filter-empty.html`
Round icon (80), title, one sentence, at most one button.

| Variant | Icon | Strings | Button |
|---|---|---|---|
| no downloads | `loc-download` | `empty.title`, `empty.body` | Add download, from 640px only (the FAB covers narrow) |
| search | `no-results` | `empty.searchTitle`, `empty.searchBody` | `empty.searchAction` |
| Active | `loc-download` | `empty.activeTitle`, `empty.activeBody` | `empty.showAll` |
| Completed | `completed` | `empty.completedTitle`, `empty.completedBody` | `empty.showAll` |
| Failed | `completed` | `empty.failedTitle`, `empty.failedBody` | `empty.showAll` |
| never connected | `offline` | `conn.neverTitle`, `conn.neverBody` | none |
| unknown download | `missing` | `detail.goneTitle`, `detail.goneBody` | `detail.goneAction` |

### 3.33 SettingsPage — CSS §25 — `settings-*.html`
Route `/settings`, column 640. Sections in order: NotificationSettings, InstallSection, ThemeChoice, Storage (link to `/locations` with the count), AboutSection.

**NotificationSettings.** First matching row wins:

| Condition | Look |
|---|---|
| `server.push.enabled` is false | Section not rendered (NTF-7) |
| iOS or iPadOS and not standalone | Switch off, disabled; notice `settings.notifyIos` |
| no `PushManager` or no `Notification` | Switch off, disabled; notice `settings.notifyUnsupported` |
| `Notification.permission` is `denied` | Switch off, disabled; warning `settings.notifyBlocked` |
| permission prompt open, or registering | Switch on, disabled; hint `settings.notifyWaiting` |
| subscribed | Switch on; button `settings.notifyTest` |
| otherwise | Switch off, enabled |

If registration fails: switch off, danger notice `settings.notifyError`. Turning off unsubscribes in the browser and at the daemon.

**ThemeChoice.** Segmented radio group System / Dark / Light. Saved in `localStorage` under `sangria.theme`. System removes `data-theme`.

**InstallSection.** Not rendered in standalone mode. If `beforeinstallprompt` was captured: `settings.installBody` and the Install app button. Otherwise the steps for the current browser ([install-instructions.html](mockups/install-instructions.html)):

| Browser | Steps |
|---|---|
| iOS, iPadOS | `install.ios*` |
| Android | `install.android*` |
| Chrome or Edge on a computer | `install.chrome*` |
| Safari on macOS | `install.mac*` |
| anything else | `install.other*` |

**AboutSection.** DetailRows: app version, daemon version, download engine ("aria2 1.37.0 · Running"), host.

### 3.34 Switch, Checkbox, Segmented, Field, Input — CSS §15
Switch: `<button role="switch" aria-checked>`, 52 × 44 hit area. Checkbox: native input, 24, whole label clickable, 44 high. Field: label above, error or hint below, linked with `aria-describedby`; invalid = `danger` border + `aria-invalid="true"` + icon + text.

### 3.35 UpdatePrompt — CSS §26 — `downloads-update-available.html`
In the toast region, below the toasts, on every route. Appears when a new service worker is waiting. Reload activates it and reloads once. Later hides it until the next launch. Stays until answered. `role="status"`.

---

## 4. Icons

Lucide 1.96.0, ISC licence. Path data for every icon is in [icons.svg](icons.svg); add nothing else and do not install an icon package. The ISC notice goes into `THIRD-PARTY-NOTICES.md`.

| Sprite name | Lucide icon | | Sprite name | Lucide icon |
|---|---|---|---|---|
| `add-to-home` | square-plus | | `loc-package` | package |
| `back` | arrow-left | | `loc-tv` | tv |
| `bell` | bell | | `magnet` | magnet |
| `chevron-right` | chevron-right | | `missing` | link-2-off |
| `clear` | list-x | | `more` | ellipsis-vertical |
| `close` | x | | `no-results` | search-x |
| `completed` | circle-check | | `offline` | wifi-off |
| `copy` | copy | | `paste` | clipboard-paste |
| `down` | arrow-down | | `pause` | pause |
| `edit` | pencil | | `play` | play |
| `error` | circle-alert | | `plus` | plus |
| `folder-new` | folder-plus | | `queued` | clock |
| `ftp` | server | | `retry` | rotate-cw |
| `home` | house | | `search` | search |
| `http` | globe | | `settings` | settings |
| `info` | info | | `share` | share |
| `install` | monitor-down | | `spinner` | loader-circle |
| `loc-archive` | archive | | `star` | star |
| `loc-book` | book-open | | `theme-dark` | moon |
| `loc-document` | file-text | | `theme-light` | sun |
| `loc-download` | download | | `theme-system` | monitor |
| `loc-drive` | hard-drive | | `trash` | trash-2 |
| `loc-film` | film | | `up` | arrow-up |
| `loc-folder` | folder | | `up-level` | corner-left-up |
| `loc-game` | gamepad-2 | | `update` | refresh-cw |
| `loc-image` | image | | `warning` | triangle-alert |
| `loc-music` | music | |  |  |

---

## 5. Motion

Only `transform` and `opacity` are animated, plus background and border colours of controls, and the skeleton's background. Never animate width, height, or anything that moves neighbours.

### 5.1 Progress bar while downloading

1. **Value.** `.progress__fill` is as wide as the track and shifted: `transform: translateX(calc(var(--progress) * 1% - 100%))`. Each server update sets a new `--progress`; `transition: transform 1000ms linear` spreads it over the second until the next update.
2. **Never backwards.** While the status stays `downloading`, display `max(previous, new)`. Reset only when the status changes or on Retry.
3. **Jump instead of sweep.** Set `data-instant="true"` for one frame when the value comes from a `state` event or when the page becomes visible again.
4. **Colour.** The gradient belongs to the fill, not the track: the bright amber end is always the leading edge.
5. **Sheen.** `progress-sheen`: a band 30% of the bar wide moves from `translateX(-100%)` to `translateX(334%)` in 2200 ms, `--ease-in-out`, forever.
6. **Tip.** `progress-pulse`: glow at the leading edge, opacity 0.45 ↔ 1 in 1600 ms, alternating. It lies outside the track and moves with the same transform as the fill.
7. **Fizz** (only `lg`): small bubbles drift right by one 64px tile in 3200 ms, linear.

### 5.2 Other bar states

| State | Motion |
|---|---|
| `preparing`, `unknown` | `progress-slide`: a segment 40% wide moves from `translateX(-100%)` to `translateX(250%)` in 1800 ms, `--ease-in-out`, forever |
| `paused`, `queued`, `failed` | None. Sheen and tip are gone at once |
| stale (disconnected) | Animations paused in place, sheen and tip hidden |

### 5.3 Completion

Triggered when a `download` event changes a known download from an unfinished status to `completed`. Set `justChanged` for 2400 ms.

| Time | What happens |
|---|---|
| 0 ms | `data-state="completed"`: fill runs to 100% in 320 ms, `--ease-out`; tip disappears; figures show 100% and the full size |
| 0 ms | Status icon and word change; the icon pops from scale 0.4 to 1 in 320 ms, `--ease-pop` |
| 200 ms | Green layer fades in over the gradient in 320 ms; one last sheen pass, 700 ms, once |
| 200 ms | Toast enters |
| 2400 ms | Card changes to its finished form and moves to "Today" with `animate:flip` (320 ms, `--ease-out`) |

If the page is hidden, or the change arrives in a `state` event, skip the sequence and show the final form.

### 5.4 Status changes, dialogs, toasts

| Change | Motion |
|---|---|
| Any status change | Icon pop as above; colours change at once |
| New card | Fades in and rises 8px, 200 ms, `--ease-out`; others move with `animate:flip` 200 ms |
| Card removed | Fades out 120 ms, then the others flip 200 ms |
| Sheet (narrow) | In: `translateY(100%)` → 0, 320 ms, `--ease-out`. Out: 200 ms, `--ease-in`. Backdrop fades alongside |
| Modal (wide) | In: opacity 0 → 1 and `translateY(12px)` → 0, 200 ms. Out: opacity, 120 ms |
| Step 1 ↔ step 2, folder browser | Content swap without animation; the sheet's height changes at once |
| Menu | Opacity and `translateY(-4px)` → 0, 120 ms |
| Toast | In: opacity and `translateY(16px)` → 0, 320 ms. Out: opacity, 200 ms |
| Side panel | In: opacity and `translateX(16px)` → 0, 200 ms. Swapping content: none |

Use Svelte transitions with the token values as numbers, exported once from `lib/motion.ts`, all 0 when reduced motion is on.

### 5.5 Numbers

- Numbers are replaced at each update, at most once per second. No count-up, no fade, no rolling digits.
- `font-variant-numeric: tabular-nums` on every live figure.
- Reserved widths: percent `4ch`, speed `10ch`, time left `15ch` (wide layout only), right-aligned where they sit on the right.
- Time left changes at most every 2 s, except when it falls below 10 s.

### 5.6 Reduced motion

With `prefers-reduced-motion: reduce`:
- Sheen, tip, fizz, spinner turning, skeleton pulse and status pop are off.
- The bar jumps to each new value.
- `preparing` and `unknown` show the whole track filled at 55% opacity, not moving. The text says what is happening.
- Dialogs, toasts, menus and list changes appear and disappear without movement.
- The completion sequence is only the change to green; the card still moves to "Today" after 2400 ms, without animation.

`tokens.css` and CSS §10 already do the CSS part. The Svelte transitions need the check in `lib/motion.ts`.

---

## 6. Screens

| Route | Screen | Narrow (< 640) | Wide (640–1099) | Panel (≥ 1100) |
|---|---|---|---|---|
| `/` | Downloads | Header; search + menu; tabs; groups; FAB | Header with add button; tabs, search, menu in one row; column 880 | Same as wide, centred |
| `/?add=1` | Downloads + AddDialog | Bottom sheet | Modal 600 | Modal 600 |
| `/share?title=&text=&url=` | Downloads + AddDialog, filled from the share | Bottom sheet | Modal 600 | Modal 600 |
| `/downloads/:id` | Download detail | Page with back arrow, no FAB | Page, column 640 | List (up to 880) + panel 440, gap 24, both centred as a pair |
| `/locations` | Locations | Page with back arrow | Column 640; move buttons visible | Same |
| `/settings` | Settings and About | Page with back arrow | Column 640 | Same |
| anything else | Redirect to `/` | | | |

- Side padding is 16px plus the safe-area insets; 24px in the split view.
- The page bottom keeps 104px free on narrow so the FAB never covers the last card.
- `document.title`: `header.settings`, `loc.title`, the download's name, or `app.name`; with running downloads `app.titleActive` on `/`.
- **History beyond the snapshot.** `state` holds the 200 newest finished downloads. After the first render, load the rest with `GET /api/downloads?before_id=` in pages of 200 while idle, so that search covers everything. The Completed and Failed counts do not wait for this: they come from `server.completed_total` and `server.failed_total` (api-contract §2.5), and the All count is those two plus the unfinished downloads in the list.
- **Long lists.** Render the first 60 finished cards, then 60 more whenever a sentinel comes within 600px of the viewport. `content-visibility: auto` on the card does the rest (DL-13).

---

## 7. Flows

### 7.1 Add one link
1. Press Add download (FAB, header button or `N`). The dialog opens at once; reading the clipboard starts in the same click.
2. The field is empty or prefilled (7.2). The user types or pastes a link; Show preview becomes active.
3. Show preview → step 2 with a PreviewCard in `probing`.
4. `probe` event with `ready` → size, name and host appear; the default location is selected.
5. The user may rename the file or pick another chip.
6. Start download → button busy → on success the dialog closes and the new card fades in at the top of "In progress". Focus goes to that card's link.
7. On failure the notice appears above the button and the card stays.

### 7.2 Clipboard
1. If `navigator.clipboard?.readText` is missing: show the Paste button. Stop.
2. Call it inside the click or key handler. While it is pending, show an empty field and nothing else. (Safari and Firefox show their own small Paste bubble.)
3. Resolved and **every** non-blank line is a valid link (1 to 50): fill the field and show the badge, unless the user has typed already.
4. Resolved with anything else, or empty: nothing happens. No Paste button, no message, no log.
5. Rejected: show the Paste button. No message.

### 7.3 Batch with an invalid line
1. The field holds 4 lines, line 3 is not a link. Under the field: "3 valid, 1 not valid" and "Line 3: Not a link". Show preview is active.
2. Step 2 shows three previews and, at the end, "Not added" with line 3.
3. "Save all to" applies to every preview whose own location was not changed.
4. Start all starts what is ready. The footer counts again. Previews still probing or failed stay.

### 7.4 Magnet
1. The preview shows the `dn` name and `xl` size at once if present, "Finding peers…", and the elapsed time.
2. Peers found → "12 peers found · 0:34 elapsed".
3. After 60 s without a result: the note `preview.slowMagnet`, a location row, and Start anyway. Start anyway creates the download in status Preparing.
4. Ready: size, number of files, first three files, location, Start download.
5. The X or closing the dialog cancels at any time.

### 7.5 One-off location and "Save as location"
1. "Other…" → the dialog content becomes the folder browser in `one-off` mode, starting at the home directory.
2. The user opens the folder. Optional: check "Save as location"; the name is prefilled with the folder name and can be edited.
3. Use this folder:
   - unchecked: back to the preview; a chip with the path is selected; start sends `dir`.
   - checked: `POST /api/locations` first. On success the new location's chip is selected and the toast `toast.locationSaved` appears. On error (`loc.errNameTaken`) the message is under the name field and the browser stays open.
4. The back arrow returns to the preview without a change.

### 7.6 Remove
1. Trash button on the card or Remove in the detail view → ConfirmDialog.
2. The checkbox is on for unfinished and failed downloads, off for completed ones. The button text follows it.
3. Confirm → busy → on `download_removed` the card leaves, toast `toast.removed` or `toast.removedFiles`. If the detail view was open, go to `/`.
4. Focus goes to the next card's link, else the previous, else the search field.

### 7.7 Turn on notifications
1. The switch turns on and is disabled, hint `settings.notifyWaiting`; the browser asks.
2. Allowed → subscribe → `POST /api/push/subscribe` → switch enabled, test button appears.
3. Denied → blocked state. Dismissed → switch off, no message.
4. Send test notification → `POST /api/push/test` → toast `toast.testSent`.

### 7.8 Share target (Android)
1. The system opens `/share?title=…&text=…&url=…`.
2. Take the first of `url`, `text`, `title` that passes the clipboard rule (every line a valid link). Fill the field and show the badge `add.fromShare`.
3. If none passes, open the dialog with an empty field. The clipboard is not read in this flow.
4. Replace the address with `/?add=1`, so a reload does not repeat the share.

### 7.9 Disconnected and recovery
1. The stream breaks. For 2 s nothing changes. Then: banner, "Offline", dimmed list, frozen bars, disabled actions.
2. The client retries by itself. There is no retry button.
3. A new `state` arrives: everything is replaced, bars jump (`data-instant`), the banner goes away, toast `conn.restored` if the banner had been visible.
4. Dialogs that were open stay open with their content. Previews missing from the new `state` show `startError.probe_not_found`.
5. If the app starts without a connection there is no known list: `downloads-never-connected.html`.

---

## 8. Microcopy

`web/src/lib/strings.ts` is generated from these tables. Keys are stable. `{name}` marks a value to insert. Quotation marks, dashes and the ellipsis (…) are part of the text.

### 8.1 General and navigation

| Key | Text | Where |
|---|---|---|
| `app.name` | Sangria | Wordmark, manifest name, document title |
| `app.titleActive` | ({count}) Sangria | document.title while {count} downloads are active |
| `common.cancel` | Cancel | Dialog footers, preview cards |
| `common.close` | Close | aria-label of every close (X) button |
| `common.back` | Back | aria-label of every back arrow |
| `common.save` | Save | Location form |
| `common.retry` | Retry | Preview card, download card, detail |
| `common.more` | More actions | aria-label of the per-location menu button |
| `common.loading` | Loading… | Visually hidden text beside spinners and skeletons |
| `common.skipToContent` | Skip to downloads | Skip link, first focusable element on the list |
| `common.unknown` | Unknown | Any missing value in the detail view and About |

### 8.2 Header and list

| Key | Text | Where |
|---|---|---|
| `header.add` | Add download | Header button and floating button |
| `header.addShortcut` | Add download (N) | title attribute of the header button |
| `header.settings` | Settings | aria-label of the gear button; settings page title |
| `header.speedLabel` | Total download speed | aria-label of the speed figure |
| `header.active` | {count} downloading | Header; counts status downloading only, so it can differ from the Active tab (same form for 1) |
| `header.idle` | Idle | Header, replaces speed and count when nothing is active |
| `header.offline` | Offline | Header, replaces speed and count while disconnected |
| `header.engineDown` | Engine down | Header, replaces speed and count while the engine restarts |
| `filter.label` | Filter downloads | aria-label of the filter group |
| `filter.all` | All | Filter tab |
| `filter.active` | Active | Filter tab |
| `filter.completed` | Completed | Filter tab |
| `filter.failed` | Failed | Filter tab |
| `search.label` | Search downloads | aria-label of the search field |
| `search.placeholder` | Search by name | Placeholder |
| `search.clear` | Clear search | aria-label of the X inside the field |
| `search.results` | {count} results | Live region after typing stops (300 ms) |
| `search.resultsOne` | 1 result | Same, for exactly one |
| `list.unfinished` | In progress | Heading above unfinished downloads |
| `list.today` | Today | Day heading |
| `list.yesterday` | Yesterday | Day heading |

### 8.3 Bulk actions

| Key | Text | Where |
|---|---|---|
| `bulk.open` | List actions | aria-label of the bulk menu button |
| `bulk.pauseAll` | Pause all | Menu item |
| `bulk.resumeAll` | Resume all | Menu item |
| `bulk.clearFinished` | Clear finished | Menu item; confirm button |
| `bulk.clearTitle` | Clear finished downloads? | Confirmation title |
| `bulk.clearBody` | This removes {count} completed and failed downloads from the list. Files on {host} are not deleted. | Confirmation body |
| `bulk.clearBodyOne` | This removes 1 finished download from the list. Files on {host} are not deleted. | Confirmation body for exactly one |

### 8.4 Statuses and progress

| Key | Text | Where |
|---|---|---|
| `status.queued` | Queued | Status label |
| `status.preparing` | Preparing | Status label |
| `status.downloading` | Downloading | Status label |
| `status.paused` | Paused | Status label |
| `status.completed` | Completed | Status label |
| `status.failed` | Failed | Status label |
| `kind.http` | HTTP | Kind label (http and https links) |
| `kind.ftp` | FTP | Kind label (ftp and sftp links) |
| `kind.magnet` | Magnet | Kind label |
| `progress.label` | Progress of {name} | aria-label of the progress bar |
| `progress.bytes` | {done} of {total} | Bytes line, size known |
| `progress.bytesUnknown` | {done} downloaded | Bytes line, size unknown |
| `progress.queued` | Waiting for a free slot | Second line of a queued download |
| `progress.preparing` | Fetching file list from peers | Second line of a preparing download |
| `progress.preparingPeers` | {count} peers | Right side of a preparing download |
| `progress.etaUnknown` | Time unknown | Replaces the time left when it cannot be calculated |
| `progress.stalled` | Waiting for data | Replaces the time left when speed is 0 while downloading |
| `progress.pausedAt` | Paused at {percent} | aria-valuetext when paused |
| `size.unknown` | Unknown size | Anywhere a total size is missing |

### 8.5 Units and durations

| Key | Text | Where |
|---|---|---|
| `unit.size` | {value} {unit} | {unit} is B, KiB, MiB, GiB or TiB |
| `unit.speed` | {size}/s | Speeds |
| `unit.percent` | {value}% | Percentages |
| `duration.seconds` | {s} s | Under 1 minute |
| `duration.minutes` | {m} min | 1 to 59 minutes |
| `duration.hours` | {h} h {m} min | 1 to 23 hours; omit the minutes part when 0 |
| `duration.hoursOnly` | {h} h | Whole hours |
| `duration.days` | {d} d {h} h | 1 to 6 days; omit the hours part when 0 |
| `duration.daysOnly` | {d} d | Whole days |
| `duration.long` | More than a week | 7 days or more (never followed by “left”) |
| `duration.left` | {duration} left | Time left on cards |

### 8.6 Download actions

| Key | Text | Where |
|---|---|---|
| `action.pause` | Pause | Button; aria-label on cards is "Pause {name}" |
| `action.pauseNamed` | Pause {name} | aria-label on cards |
| `action.resume` | Resume | Button in detail |
| `action.resumeNamed` | Resume {name} | aria-label on cards |
| `action.retryNamed` | Retry {name} | aria-label on cards |
| `action.remove` | Remove | Button in detail; confirm button when files are kept |
| `action.removeNamed` | Remove {name} | aria-label on cards |

### 8.7 Remove confirmation

| Key | Text | Where |
|---|---|---|
| `remove.title` | Remove download? | Title |
| `remove.bodyUnfinished` | “{name}” is not finished. Removing it stops the download. | Body, unfinished or failed |
| `remove.bodyCompleted` | “{name}” will be removed from the list. | Body, completed |
| `remove.deletePartial` | Also delete partial files | Checkbox, unfinished or failed; checked by default |
| `remove.deleteFiles` | Also delete downloaded files | Checkbox, completed; not checked by default |
| `remove.deleteHint` | Deletes {size} from {path}. This cannot be undone. | Under the checkbox, when checked |
| `remove.keepHint` | Files stay in {path}. | Under the checkbox, when not checked |
| `remove.confirmDelete` | Remove and delete files | Confirm button while the checkbox is checked |

### 8.8 Download detail

| Key | Text | Where |
|---|---|---|
| `detail.title` | Download details | Page title; aria-label of the side panel |
| `detail.speed` | Speed | Figure label |
| `detail.timeLeft` | Time left | Figure label |
| `detail.connections` | Connections | Figure label, HTTP and FTP |
| `detail.peers` | Peers | Figure label, magnets |
| `detail.seeders` | Seeders | Figure label, magnets |
| `detail.averageSpeed` | Average speed | Row label |
| `detail.type` | Type | Row label |
| `detail.location` | Location | Row label |
| `detail.link` | Source link | Section label |
| `detail.path` | Saved to | Section label |
| `detail.copyLink` | Copy source link | aria-label |
| `detail.copyPath` | Copy path | aria-label |
| `detail.history` | History | Section heading |
| `detail.added` | Added | Row label |
| `detail.started` | Started | Row label |
| `detail.finished` | Finished | Row label |
| `detail.notYet` | Not yet | Value of Started or Finished when it has not happened |
| `detail.files` | Files | Section heading, followed by the count |
| `detail.fileDone` | Done | Replaces the percentage of a finished file |
| `detail.errorCode` | Error code {code}: {message} | Raw engine text; detail view only |
| `detail.goneTitle` | This download is no longer in the list | Unknown id, for example from an old notification |
| `detail.goneBody` | It was removed or cleared from the history. | Body |
| `detail.goneAction` | Show all downloads | Button |

### 8.9 Add download

| Key | Text | Where |
|---|---|---|
| `add.title` | Add download | Dialog title, step 1 |
| `add.previewTitle` | Preview | Dialog title, step 2 |
| `add.linkLabel` | Links | Label of the text area |
| `add.linkHint` | One link per line, up to 50. HTTP, HTTPS, FTP, SFTP and magnet links. | Under the field |
| `add.linkPlaceholder` | https://example.com/file.zip | Placeholder |
| `add.paste` | Paste | Button, only when the clipboard could not be read automatically |
| `add.fromClipboard` | From clipboard | Badge while the prefilled text is unchanged |
| `add.fromShare` | Shared | Same badge, when the text came from the share target |
| `add.clear` | Clear | Button beside the badge |
| `add.counts` | {valid} valid, {invalid} not valid | Under the field when at least one line is invalid |
| `add.countValid` | {valid} links | Under the field when all lines are valid and there are 2 or more |
| `add.submit` | Show preview | Primary button |
| `add.saveAllTo` | Save all to | Label of the shared location chips, 2 or more previews |
| `add.saveTo` | Save to | Label of the location chips on one preview |
| `add.changeLocation` | Change | Button on a batch preview; opens its own chips |
| `add.start` | Start download | Button on each preview |
| `add.startAll` | Start all | Footer button, 2 or more previews |
| `add.readyCount` | {ready} of {total} ready | Footer text, 2 or more previews |
| `add.other` | Other… | Last chip; opens the folder browser |
| `add.skipped` | Not added | Heading above rejected lines in step 2 |

### 8.10 Link validation (reason for one line)

| Key | Text | Where |
|---|---|---|
| `invalid.notALink` | Not a link | reason not_a_link |
| `invalid.scheme` | This link type is not supported | reason unsupported_scheme |
| `invalid.magnet` | This magnet link has no valid torrent hash | reason bad_magnet |
| `invalid.tooMany` | Only 50 links can be added at once | More than 50 lines; also API code too_many_links; disables Show preview |
| `invalid.line` | Line {line} | Prefix of each rejected line |

### 8.11 Preview

| Key | Text | Where |
|---|---|---|
| `preview.probing` | Looking up file details… | HTTP and FTP while probing |
| `preview.probingMagnet` | Finding peers… | Magnet while probing, 0 peers |
| `preview.probingPeers` | {count} peers found | Magnet while probing, 1 or more peers |
| `preview.elapsed` | {time} elapsed | Magnet while probing |
| `preview.slowMagnet` | Rare torrents can take several minutes. You can keep waiting or start anyway. | Magnet, after 60 s |
| `preview.files` | {count} files | Magnet, ready |
| `preview.filesOne` | 1 file | Magnet, ready, exactly one |
| `preview.moreFiles` | and {count} more files | Last row of the file list |
| `preview.rename` | Edit file name | aria-label of the pencil button |
| `preview.nameLabel` | File name | Label of the file name field |
| `preview.nameDone` | Done | Confirms the edited name |
| `preview.duplicate` | This link is already in your list and not finished. You can still start it again. | Duplicate hint |
| `preview.cancelNamed` | Cancel {name} | aria-label of the X on a preview |
| `preview.startAnyway` | Start anyway | Failed preview; magnet after 60 s |
| `nameError.empty` | Enter a file name | Name is empty |
| `nameError.separator` | A file name cannot contain / or \ | Path separator |
| `nameError.reserved` | This file name is not allowed | Name is . or .. |

### 8.12 Preview failures

| Key | Text | Where |
|---|---|---|
| `probeError.not_found` | File not found. The link may be old or mistyped. | error.code not_found |
| `probeError.access_denied` | Access denied. The server does not allow this download. | error.code access_denied |
| `probeError.network` | Could not reach {host}. | error.code network |
| `probeError.timed_out` | {host} stopped answering. | error.code timed_out |
| `probeError.probe_timeout` | {host} did not answer within 20 seconds. | error.code probe_timeout |
| `probeError.bad_link` | This is not a valid link. | error.code bad_link |
| `probeError.bad_response` | {host} sent an answer that Sangria could not use. | error.code bad_response |
| `probeError.interrupted` | The download engine stopped. Try again in a moment. | error.code interrupted |
| `probeError.unknown` | Could not get details for this link. | error.code unknown, no_space, file_error, or any new code |

### 8.13 Start failures

| Key | Text | Where |
|---|---|---|
| `startError.dir_unavailable` | Sangria cannot save to {path}. The folder is missing or not writable. Choose another location. | API code dir_unavailable (LOC-7) |
| `startError.probe_not_found` | This preview has expired. Add the link again. | API code probe_not_found (30 minutes, ADD-10) |
| `startError.location_not_found` | This location was deleted. Choose another one. | API code location_not_found |
| `startError.engine_unavailable` | The download engine is restarting. Try again in a moment. | API code engine_unavailable |
| `startError.unknown` | The download could not be started. Try again. | Everything else |

### 8.14 Download failures

| Key | Text | Where |
|---|---|---|
| `dlError.not_found` | File not found on the server. | error.code not_found |
| `dlError.timed_out` | The server stopped responding or was too slow. | error.code timed_out |
| `dlError.network` | Could not reach the server. | error.code network |
| `dlError.access_denied` | Access denied. The link needs a login or has expired. | error.code access_denied |
| `dlError.bad_response` | The server sent an answer that Sangria could not use. | error.code bad_response |
| `dlError.no_space` | Not enough free disk space on {host}. | error.code no_space; {host} is server.host_name |
| `dlError.file_error` | Sangria could not write the file. Check the folder and its permissions. | error.code file_error |
| `dlError.bad_link` | The link or torrent data is damaged. | error.code bad_link |
| `dlError.interrupted` | The download engine stopped before the file was finished. Retry to continue. | error.code interrupted |
| `dlError.unknown` | The download failed for an unknown reason. | error.code unknown, probe_timeout, or any new code |

### 8.15 Folder browser

| Key | Text | Where |
|---|---|---|
| `folder.title` | Choose a folder | Title |
| `folder.pathLabel` | Folder path on {host} | Label of the path field |
| `folder.go` | Go | Button beside the path field |
| `folder.shortcuts` | Shortcuts | Heading of the shortcut list |
| `folder.home` | Home | Shortcut; first breadcrumb inside the home directory |
| `folder.root` | Computer | First breadcrumb outside the home directory (stands for /) |
| `folder.up` | Up one level | aria-label of the up button |
| `folder.new` | New folder | Button |
| `folder.newLabel` | New folder name | Label of the inline field |
| `folder.create` | Create | Button beside the inline field |
| `folder.showHidden` | Show hidden | Switch |
| `folder.breadcrumbs` | Current folder | aria-label of the breadcrumb nav |
| `folder.list` | Folders in {name} | aria-label of the list |
| `folder.empty` | No folders in here. You can use this folder or create a new one. | Empty directory |
| `folder.selected` | Selected folder | Label above the path in the footer |
| `folder.use` | Use this folder | Primary button |
| `folder.saveAs` | Save as location | Checkbox, only when opened from “Other…” |
| `folder.saveAsName` | Location name | Field shown while the checkbox is checked |
| `folder.errNotFound` | This folder does not exist. | Path field error; API code dir_not_found |
| `folder.errRelative` | Enter a full path that starts with /. | Path field error; API code bad_path |
| `folder.errDenied` | Sangria is not allowed to open this folder. | Path field error; API code dir_not_readable |
| `folder.errNotWritable` | Sangria cannot write to this folder. Choose another one or change its permissions. | Footer when writable is false; disables Use this folder and New folder. Also API code dir_not_writable |
| `folder.errName` | A folder name cannot be empty or contain /. | New folder field error; API code bad_name |
| `folder.errExists` | A folder with this name already exists. | New folder field error; API code already_exists |
| `folder.errCreate` | The folder could not be created. | New folder field error |
| `folder.errLoad` | The folder could not be loaded. | List area, with Retry |

### 8.16 Locations

| Key | Text | Where |
|---|---|---|
| `loc.title` | Download locations | Page title |
| `loc.intro` | Folders on {host} that you can pick when you add a download. | Under the title |
| `loc.add` | Add location | Button; form title when adding |
| `loc.edit` | Edit location | Menu item; form title when editing |
| `loc.default` | Default | Badge |
| `loc.makeDefault` | Make default | Menu item |
| `loc.moveUp` | Move up | Menu item and aria-label |
| `loc.moveDown` | Move down | Menu item and aria-label |
| `loc.delete` | Delete | Menu item |
| `loc.onlyTitle` | Add more places to save to | Hint card while only one location exists |
| `loc.onlyBody` | Save folders such as Movies or an external drive, and pick them with one tap when you add a download. | Hint card body |
| `loc.name` | Name | Form field |
| `loc.folder` | Folder | Form field |
| `loc.browse` | Browse… | Button beside the folder path |
| `loc.icon` | Icon | Form field |
| `loc.useDefault` | Use as default location | Switch in the form |
| `loc.useDefaultHint` | New downloads are saved here unless you pick another location. | Under the switch |
| `loc.errNameEmpty` | Enter a name | Name error |
| `loc.errNameLong` | Use 40 characters or fewer | Name error |
| `loc.errNameTaken` | Another location already has this name | Name error; API code name_taken |
| `loc.errFolderEmpty` | Choose a folder | Folder error |
| `loc.errFolderUnavailable` | This folder is missing or Sangria cannot write to it | Folder error; API code dir_unavailable |
| `loc.unavailable` | Folder missing or not writable | Location row and disabled chip description, when available is false |
| `loc.deleteTitle` | Delete location “{name}”? | Confirmation title |
| `loc.deleteBody` | The folder {path} and its files stay on {host}. Existing downloads are not affected. | Confirmation body |
| `loc.deleteConfirm` | Delete location | Confirm button |
| `loc.deleteLast` | The last location cannot be deleted | Under the disabled Delete item |
| `loc.defaultMoved` | {name} is now the default location. | Toast after deleting the default (next in order becomes default) or Make default |

### 8.17 Location icon names (aria-label in the icon picker)

| Key | Text | Where |
|---|---|---|
| `locIcon.folder` | Folder | id: folder |
| `locIcon.download` | Downloads | id: download |
| `locIcon.film` | Movies | id: film |
| `locIcon.tv` | TV | id: tv |
| `locIcon.music` | Music | id: music |
| `locIcon.image` | Pictures | id: image |
| `locIcon.book` | Books | id: book |
| `locIcon.document` | Documents | id: document |
| `locIcon.package` | Software | id: package |
| `locIcon.game` | Games | id: game |
| `locIcon.archive` | Archive | id: archive |
| `locIcon.drive` | Drive | id: drive |

### 8.18 Connection states

| Key | Text | Where |
|---|---|---|
| `conn.disconnected` | Disconnected — retrying | Banner title |
| `conn.disconnectedBody` | Showing the last known list. Controls are off until Sangria is reachable again. | Banner body |
| `conn.engine` | Download engine restarting | Banner title |
| `conn.engineBody` | Downloads continue where they stopped as soon as the engine is back. | Banner body |
| `conn.engineUnavailable` | Download engine not available | Banner title, engine.state unavailable |
| `conn.engineUnavailableBody` | aria2 is missing or too old on {host}. Run “sangria doctor” there for details. | Banner body |
| `conn.neverTitle` | Cannot reach Sangria | Full-page state: opened offline with no known list |
| `conn.neverBody` | Check that this device is connected to Tailscale and that the host computer is on. Sangria keeps trying. | Body |
| `conn.restored` | Connected again | Toast after recovery |

### 8.19 Empty states

| Key | Text | Where |
|---|---|---|
| `empty.title` | No downloads yet | List has never had an entry, or was cleared |
| `empty.body` | Paste a link and Sangria downloads the file to {host}, even after you close this app. | Body |
| `empty.searchTitle` | No downloads match “{query}” | Search without results |
| `empty.searchBody` | Check the spelling or search in all downloads. | Body |
| `empty.searchAction` | Clear search | Button |
| `empty.activeTitle` | Nothing is downloading | Filter Active is empty |
| `empty.activeBody` | New downloads appear here while they run. | Body; button is header.add |
| `empty.completedTitle` | Nothing finished yet | Filter Completed is empty |
| `empty.completedBody` | Finished downloads stay here until you clear them. | Body |
| `empty.failedTitle` | No failed downloads | Filter Failed is empty |
| `empty.failedBody` | If a download fails, you can see why and retry it here. | Body |
| `empty.showAll` | Show all downloads | Button for the Active, Completed and Failed variants |

### 8.20 Toasts

| Key | Text | Where |
|---|---|---|
| `toast.completed` | Download complete | Title; second line is the name and size |
| `toast.failed` | Download failed | Title; second line is the name and reason |
| `toast.nameAndDetail` | {name} · {detail} | Second line of both |
| `toast.view` | View | Action; opens the detail view |
| `toast.linkCopied` | Link copied | After Copy source link |
| `toast.pathCopied` | Path copied | After Copy path |
| `toast.copyFailed` | Could not copy. Select the text and copy it yourself. | Clipboard write refused |
| `toast.removed` | Download removed | After Remove without files |
| `toast.removedFiles` | Download and files removed | After Remove with files |
| `toast.cleared` | {count} downloads cleared | After Clear finished |
| `toast.locationSaved` | Location “{name}” saved | After saving a location |
| `toast.locationDeleted` | Location “{name}” deleted | After deleting a location |
| `toast.testSent` | Test notification sent | After Send test notification |
| `toast.actionFailed` | That did not work. Try again. | Any other failed action |
| `toast.dismiss` | Dismiss | aria-label of the X |

### 8.21 Settings and About

| Key | Text | Where |
|---|---|---|
| `settings.notifications` | Notifications | Section heading |
| `settings.notifyToggle` | Notify this device | Switch label |
| `settings.notifyHint` | Get a message when a download completes or fails, even when the app is closed. | Under the switch |
| `settings.notifyWaiting` | Waiting for your permission… | While the browser prompt is open |
| `settings.notifyTest` | Send test notification | Button, only when on |
| `settings.notifyUnsupported` | This browser does not support notifications. | Switch disabled |
| `settings.notifyIos` | On iPhone and iPad, add Sangria to your Home Screen first. Then turn on notifications in the installed app. | Switch disabled: iOS, not installed |
| `settings.notifyBlocked` | Notifications are blocked for this site. Allow them in the browser settings, then come back. | Switch disabled: permission denied |
| `settings.notifyError` | Notifications could not be turned on. Try again. | Registration failed; switch returns to off |
| `settings.appearance` | Appearance | Section heading |
| `settings.theme` | Theme | aria-label of the group |
| `settings.themeSystem` | System | Choice |
| `settings.themeDark` | Dark | Choice |
| `settings.themeLight` | Light | Choice |
| `settings.storage` | Storage | Section heading |
| `settings.locationsCount` | {count} saved | Right side of the Download locations row |
| `settings.install` | Install app | Section heading; button |
| `settings.installBody` | Open Sangria from your home screen or dock, in its own window. | Section body |
| `settings.about` | About | Section heading |
| `settings.appVersion` | App version | Row label |
| `settings.daemonVersion` | Daemon version | Row label |
| `settings.engine` | Download engine | Row label |
| `settings.engineValue` | aria2 {version} | Row value |
| `settings.engineRunning` | Running | Engine state |
| `settings.engineStarting` | Starting | Engine state |
| `settings.engineRestarting` | Restarting | Engine state |
| `settings.engineUnavailable` | Not available | Engine state |
| `settings.host` | Host | Row label |

### 8.22 Install instructions

| Key | Text | Where |
|---|---|---|
| `install.iosTitle` | iPhone and iPad (Safari) | Heading |
| `install.ios1` | Tap the Share button in Safari. | Step 1 |
| `install.ios2` | Choose “Add to Home Screen”. | Step 2 |
| `install.ios3` | Tap “Add”, then open Sangria from your Home Screen. | Step 3 |
| `install.androidTitle` | Android (Chrome) | Heading |
| `install.android1` | Open the Chrome menu (three dots). | Step 1 |
| `install.android2` | Choose “Add to Home screen”, then “Install”. | Step 2 |
| `install.android3` | Open Sangria from your home screen. | Step 3 |
| `install.chromeTitle` | Chrome and Edge on a computer | Heading |
| `install.chrome1` | Click the install icon at the right end of the address bar. | Step 1 |
| `install.chrome2` | Click “Install”. | Step 2 |
| `install.macTitle` | Safari on Mac | Heading |
| `install.mac1` | Open the File menu. | Step 1 |
| `install.mac2` | Choose “Add to Dock”, then click “Add”. | Step 2 |
| `install.otherTitle` | This browser cannot install apps | Heading: Firefox desktop and unknown browsers |
| `install.otherBody` | Open this address in Chrome, Edge or Safari to install Sangria. Everything else works here too. | Body |

### 8.23 App update

| Key | Text | Where |
|---|---|---|
| `update.title` | Update available | Prompt title |
| `update.body` | Reload to use the new version. Downloads keep running. | Prompt body |
| `update.reload` | Reload | Button |
| `update.later` | Later | Button; hides the prompt until the next launch |

### 8.24 System notifications (built by the daemon, api-contract §7; listed for reference)

| Key | Text | Where |
|---|---|---|
| `push.completedTitle` | {name} | Title, type download_completed |
| `push.completedBody` | Download complete · {size} | Body, type download_completed |
| `push.failedTitle` | {name} | Title, type download_failed |
| `push.failedBody` | Download failed · {message} | Body, type download_failed; {message} is error.message from the daemon |
| `push.testTitle` | Sangria | Title, type test |
| `push.testBody` | Notifications are working. | Body, type test |

### Mapping API codes to strings

`error.code` of a failed probe → `probeError.<code>`; of a failed download → `dlError.<code>`; a code without its own key → `.unknown`. In `probeError.*`, `{host}` is `probe.host`; for magnets, which have none, use `probeError.unknown` wherever the text needs `{host}`.

| HTTP error code | Where | String |
|---|---|---|
| `dir_unavailable` | Start download | `startError.dir_unavailable` under the preview |
| `dir_unavailable` | Location form | `loc.errFolderUnavailable` |
| `probe_not_found`, `location_not_found`, `engine_unavailable` | Start download | `startError.<code>` |
| `bad_name` | Start download | `nameError.reserved` at the name field |
| `bad_name` | New folder | `folder.errName` |
| `bad_name` | Location form | `loc.errNameEmpty` or `loc.errNameLong`, by length |
| `name_taken` | Location form, Save as location | `loc.errNameTaken` |
| `last_location` | Delete location | toast `loc.deleteLast` |
| `bad_path`, `dir_not_found`, `dir_not_readable` | Path field | `folder.errRelative`, `folder.errNotFound`, `folder.errDenied` |
| `already_exists`, `dir_not_writable` | New folder | `folder.errExists`, `folder.errCreate` |
| `too_many_links` | Show preview | `invalid.tooMany` |
| `download_not_found` | Detail | "not found" view |
| `bad_status` | Pause, resume, retry | No message; the next event corrects the card |
| anything else | Any action | toast `toast.actionFailed` |

---

## 9. Formatting

All in `web/src/lib/format.ts`.

| What | Rule | Examples |
|---|---|---|
| Size | Base 1024. B without decimals, all others with one. Move to the next unit at 1024 | `512 B`, `4.2 KiB`, `412.6 MiB`, `1.4 GiB` |
| Speed | Size + `/s` | `18.4 MiB/s`, `0 B/s` |
| Percent on cards | Rounded down, no decimals. 100% only when completed | `64%` |
| Percent in the detail view | Rounded down to one decimal; `100%` when completed | `64.2%` |
| Time left, under 60 s | Seconds, rounded up | `9 s left` |
| Time left, under 60 min | Minutes, rounded up | `3 min left` |
| Time left, under 24 h | Hours and minutes; no minutes part when 0 | `1 h 12 min left`, `2 h left` |
| Time left, under 7 days | Days and hours | `2 d 4 h left` |
| Time left, 7 days or more | `duration.long` | `More than a week` |
| Time left as a figure | Same without "left" | `12 min` |
| Elapsed (preview) | `m:ss`, from 1 h `h:mm:ss` | `0:34`, `1:02:07` |
| Finish time on a card | Time only; the group gives the day | `14:32` or `2:32 PM` |
| Day heading | Today, Yesterday, then weekday, day, month; add the year if it is not the current one | `Sunday, 27 December` |
| Date and time in the detail view | "Today, 14:31", "Yesterday, 21:05", else day, month, time | `27 Dec, 16:12` |
| Host in previews | `host` as given by the API | `releases.ubuntu.com` |

Dates and times use `Intl.DateTimeFormat(undefined, …)`: the device decides 12 or 24 hours and the order of day and month. Decimal separator is always a point. Between number and unit is a no-break space (U+00A0).

---

## 10. Implementation warnings

1. **The Content-Security-Policy blocks inline styles and scripts** (SEC-9: own origin only). Never write a `style="…"` attribute in a template. Set `--progress` with `style:--progress={value}`, which goes through the CSSOM. The mockups do use `style="--progress: 64"`; that is for static HTML only.
2. **Theme before first paint.** An inline script is blocked too. Load a tiny same-origin file, `<script src="/theme.js"></script>`, in `<head>` before the stylesheet. It reads `sangria.theme` and sets `data-theme`. It must also set `<meta name="theme-color">`: `#140b0f` dark, `#fbf5f3` light.
3. **Safari 16.4** is the oldest browser. Not available there: CSS nesting, `light-dark()`, `popover`, `@starting-style`, `content-visibility` (harmless). Do not use them for anything the layout needs.
4. **`viewport` meta:** `width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content`. Without `viewport-fit=cover` the safe-area insets are 0.
5. **iOS keyboard** covers bottom sheets. While a field in a sheet has focus, set the bottom padding of `.dialog-layer` to `innerHeight - visualViewport.height - visualViewport.offsetTop`, through the CSSOM.
6. **`--color-text-3` is not for `surface-3`.** Use `text-2` there.
7. **Do not nest the card's buttons inside its link.** See 3.9.
8. **`mockup.css` §27 and `mockup.js` are for the mockups only.** So are `.is-hover`, `.is-focus` and `.is-active`.
9. **Links in the mockups** start with `#/` because they open from disk. The app uses real paths (section 6).
10. **Out of scope** (requirements §2.2), even if a similar app has it: speed limits, queue or schedule controls, login, torrent file upload, choosing files in a torrent, sending a file to the browsing device.
11. **Manifest:** `background_color` and `theme_color` are `#140b0f`.
