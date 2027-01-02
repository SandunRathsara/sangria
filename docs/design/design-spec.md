# Sangria design specification

Version 2.0 (2027-01-01). Companion to [requirements.md](../requirements.md) and [api-contract.md](../api-contract.md).
Object and field names (`Download`, `Probe`, `eta_seconds`, …) are those of the API contract.

Contents: 1 Principles · 2 Tokens · 3 Components · 4 Icons · 5 Motion · 6 Screens · 7 Flows · 8 Microcopy · 9 Formatting · 10 Implementation warnings

How to read this file: it describes the look and behaviour that the Svelte components in `web/src/components/` and
`web/src/routes/` implement. Values live in [tokens.css](tokens.css). The pictures in [screens/](screens/) are taken from
the running app with `npm run screens`. There are no separate mockups.

---

## 1. Design principles

1. **Clear, calm, legible progress.** A flat bar shows how far a download is, and the percentage says it in text. Nothing
   glows, shines or moves for decoration.
2. **Neutral by default, wine for one thing.** Surfaces, tabs, selections and focus rings are neutral. Wine fills at most
   one primary action per screen, and the bar of a running download.
3. **Status is never colour alone.** Every status has an icon and a word. Colour is on the icon only. Finished rows show
   the icon; the word stays in the markup for screen readers.
4. **Dense rows, not cards.** Lists are rows divided by hairlines in one container. Boxes are not nested in boxes.
5. **One tap to the common action.** Pause, resume, retry and remove are on the row. With a mouse they appear on hover and
   focus; on touch they are always visible. Nothing depends on swipe or long press.
6. **Numbers hold still.** Live figures use tabular digits and fixed columns. They are replaced, never counted up.
7. **Say what happened and what to do.** Messages are one or two plain sentences next to the thing they are about. Raw
   codes appear only in the detail view.
8. **Last known data beats a blank screen.** When the connection drops, the list stays, dimmed, with a banner that
   explains why.

---

## 2. Tokens

[tokens.css](tokens.css) is the only source of values. It and `web/src/tokens.css` are byte-for-byte identical; a unit
test checks it. Component CSS uses only these tokens. Exceptions: 1px and 2px borders, percentages, `ch` widths, grid
column widths, and the geometry inside the checkbox and switch.

### 2.1 Colour

| Token | Dark | Light | Use |
|---|---|---|---|
| `--color-bg` | `#111113` | `#ffffff` | Page, header, text inputs |
| `--color-surface` | `#18181b` | `#ffffff` | List containers, dialogs, side panel |
| `--color-surface-2` | `#202024` | `#f5f5f7` | Row hover, search field, menus, toasts, banner, secondary buttons |
| `--color-surface-3` | `#2a2a2f` | `#ebebee` | Control hover, selected chip and segment |
| `--color-border` | `#26262b` | `#e4e4e7` | Hairlines and container edges |
| `--color-border-strong` | `#74747e` | `#85858f` | Outline of text inputs, checkbox, switch |
| `--color-text` | `#ededf0` | `#18181b` | Primary text, selected tab and its underline |
| `--color-text-2` | `#a0a0a8` | `#55555e` | Secondary text, hints, placeholders, icons |
| `--color-text-3` | `#6c6c75` | `#8a8a94` | Separators and decorative glyphs only, never text |
| `--color-accent` | `#9e2145` | `#8e1f3f` | The one primary action of a screen |
| `--color-accent-hover` | `#b32a52` | `#a5264c` | Hover |
| `--color-accent-active` | `#861a39` | `#741632` | Pressed |
| `--color-on-accent` | `#ffffff` | `#ffffff` | Text on accent |
| `--color-focus` | `#c4c4cc` | `#3f3f46` | Focus ring |
| `--color-success` | `#4fbf87` | `#17693f` | Icon: completed |
| `--color-warning` | `#e0a84a` | `#8a5300` | Icon: paused, warnings |
| `--color-danger` | `#f2857a` | `#b3261e` | Icon: failed. Field errors, Delete in menus |
| `--color-danger-fill` | `#b3261e` | `#b3261e` | Destructive button in a confirmation |
| `--color-danger-fill-hover` | `#961e17` | `#961e17` | Destructive button, hover and pressed |
| `--color-on-danger` | `#ffffff` | `#ffffff` | Text on destructive button |
| `--color-backdrop` | `rgb(0 0 0 / 0.6)` | `rgb(24 24 27 / 0.4)` | Behind dialogs |
| `--color-skeleton` | `#202024` | `#ebebee` | Skeleton |
| `--color-skeleton-shine` | `#2a2a2f` | `#f5f5f7` | Skeleton, brightest point |
| `--progress-track` | `#2a2a2f` | `#e4e4e7` | Empty part of a bar |
| `--progress-fill` | `#d43d66` | `#9e2145` | Downloading |
| `--progress-muted` | `#7c7c86` | `#7c7c86` | Preparing, paused, failed |
| `--progress-completed` | `#3f9f6f` | `#1f8a55` | Completed |

There are no gradients, no glows and no tinted status backgrounds.

**Logo.** A drop falling into a tray: the download symbol with the drop as its arrow.

- `web/public/icon.svg` is the flat one-colour mark for the header (20px) and the favicon.
- `assets/icon.svg` is the detailed glass icon. It is used only for the README and the installed-app icons.
- After editing `assets/icon.svg`, run `scripts/render-icons.sh` to update `assets/icons/`.

### 2.2 Measured contrast

Calculated with the WCAG 2.1 relative-luminance formula from the values in `tokens.css`. Text needs 4.5:1; outlines,
icons and bars need 3:1. Each cell is the lowest value over the backgrounds the pairing is used on.

| Foreground | Backgrounds | Needs | Dark | Light |
|---|---|---|---|---|
| `text` | `bg` to `surface-3` | 4.5:1 | 12.22 | 14.89 |
| `text-2` | `bg` to `surface-3` | 4.5:1 | 5.50 | 6.20 |
| `on-accent` | `accent` | 4.5:1 | 7.62 | 8.69 |
| `on-accent` | `accent-hover` | 4.5:1 | 6.23 | 7.04 |
| `on-danger` | `danger-fill` | 4.5:1 | 6.54 | 6.54 |
| `danger` (text and icon) | `bg` to `surface-3` | 4.5:1 | 5.72 | 5.49 |
| `success`, `warning` (icons) | `bg` to `surface-3` | 3:1 | 6.21 | 5.32 |
| `border-strong` | `bg` to `surface-3` | 3:1 | 3.09 | 3.07 |
| `focus` | `bg` to `surface-3` | 3:1 | 8.24 | 8.78 |

Bar fills against `--progress-track`:

| Part | Dark | Light |
|---|---|---|
| `--progress-fill` | 3.17 | 6.00 |
| `--progress-muted` | 3.46 | 3.26 |
| `--progress-completed` | 4.35 | 3.43 |

Dimmed list while disconnected (`.stale`, opacity 0.82), measured without the saturation filter: `text` 10.46 dark and
10.09 light, `text-2` 4.98 dark and 4.66 light.

`text-3` is 3.41:1 on `surface` in the dark theme and is not allowed for text. Disabled controls (opacity 0.45) are
exempt from contrast rules. Text is never placed on a bar.

### 2.3 Type

Two bundled variable fonts, latin subset, `font-display: swap`: **Inter** for the interface and **JetBrains Mono** for
links and paths. Together they are about 89 KB of the 300 KiB budget. Other scripts fall back to system fonts.

| Token pair | Size / line | Weight | Use |
|---|---|---|---|
| `--text-xl` / `--leading-xl` | 22 / 28 | 600 | Percentage in the detail view |
| `--text-lg` / `--leading-lg` | 16 / 24 | 600 | Dialog, empty-state and detail titles |
| `--text-md` / `--leading-md` | 14 / 20 | 400–600 | Body, download names, page titles |
| `--text-sm` / `--leading-sm` | 13 / 18 | 400–500 | Metadata, figures, buttons, labels, hints |
| `--text-xs` / `--leading-xs` | 12 / 16 | 400–500 | Group headings, badges, file percent |

On `(pointer: coarse)` body text is 15px and inputs are 16px: iOS zooms the page for smaller inputs.

### 2.4 Spacing, radii, sizes

Spacing is a 4px base: `--space-1` 4, `-2` 8, `-3` 12, `-4` 16, `-5` 20, `-6` 24, `-8` 32, `-10` 40, `-12` 48, `-16` 64.

| Radius token | px | Use |
|---|---|---|
| `--radius-sm` | 4 | Badges, checkbox, menu items, segments |
| `--radius-md` | 6 | Buttons, inputs, chips |
| `--radius-lg` | 8 | List containers, menus, toasts |
| `--radius-xl` | 10 | Dialogs |

Only the switch is round.

| Size token | px | On touch |
|---|---|---|
| `--size-control` (buttons, inputs, menu items, chips) | 32 | 44 |
| `--size-control-sm` (icon buttons, header button) | 28 | 44 |
| `--size-header` | 44 | 48 |
| `--size-row` (row with two lines) | 56 | grows with its content |
| `--size-row-sm` (finished row) | 40 | grows with its content |

Icons are 16 (14 inside a text line, 20 in empty states). Bars are 2 in lists and 4 in the detail view and torrent files.
Widths: downloads list 1120, settings, locations and detail page 720, side panel 416, dialogs 560 / 416 / 720.

### 2.5 Elevation and layers

Only things that float have a shadow: `--shadow-2` for menus and toasts, `--shadow-3` for dialogs.

| Layer | z-index | What |
|---|---|---|
| `--z-card-action` | 1 | Buttons above the row's stretched link |
| `--z-header` | 10 | Sticky header |
| `--z-menu` | 30 | Menus |
| `--z-dialog` | 40 | Dialog and backdrop |
| `--z-toast` | 50 | Toasts, update prompt, skip link |

### 2.6 Motion tokens

| Token | Value | Use |
|---|---|---|
| `--duration-fast` | 120 ms | Hover, press |
| `--duration-base` | 200 ms | Switch, colour change at completion |
| `--duration-slow` | 320 ms | Completion fill |
| `--duration-progress` | 1000 ms | Bar movement between two updates |
| `--duration-pulse` | 1600 ms | Skeleton (one direction) |
| `--duration-slide` | 1800 ms | Indeterminate segment |
| `--duration-spin` | 900 ms | Spinner |
| `--ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Things that respond |
| `--ease-in` | `cubic-bezier(0.5, 0, 0.8, 0.3)` | Things that leave |
| `--ease-in-out` | `cubic-bezier(0.6, 0, 0.3, 1)` | Indeterminate segment |

### 2.7 Breakpoints

| Range | Name | Layout |
|---|---|---|
| 320–639 px | narrow | One column, 16px side padding, dialogs are bottom sheets |
| 640–1099 px | wide | Column of at most 1120px, dialogs are centred modals |
| 1100 px and up | panel | As wide; an open download is a 416px side panel beside the list |

Write `640px` and `1100px` (or `639.98px` and `1099.98px` for max-width) literally in media queries. Rows do not follow
the viewport but the width of the list: `.download-groups` is a container named `downloads`, and rows become one aligned
line from 680px. So the list also fits when the side panel is open.

---

## 3. Components

### 3.0 Rules for all components

- File name = component name, in `web/src/components/`. Component styles are in the component. Classes used by several
  components (`.icon`, `.button`, `.icon-button`, `.glyph`, `.dot-line`, `.num`, `.mono`, `.badge`, `.skeleton`,
  `.visually-hidden`) are in `app.css`.
- **Shared interactive states**, unless an entry says otherwise:

| State | Look |
|---|---|
| hover | Only inside `@media (hover: hover)`. Background one step up (`surface-2` → `surface-3`; `accent` → `accent-hover`) |
| focus-visible | `outline: 2px solid var(--color-focus)`, offset 2px (inside for rows and menu items) |
| active | Background as hover (`accent-active` for primary). Nothing changes size |
| disabled | Opacity 0.45, `cursor: not-allowed`, native `disabled` attribute |
| loading | `aria-busy="true"`, spinner icon replaces the leading icon, label unchanged, further clicks ignored |

- Every icon-only button has an `aria-label` from section 8. Icons are `aria-hidden="true"`.
- Radio groups (chips, theme, icon picker) use roving `tabindex`: one Tab stop, arrow keys move and select, Home and End
  jump.
- On `(pointer: coarse)` every control is at least 44 × 44. This comes from the size tokens, not from each component.
- `/dev/components` in the development build shows component states that are hard to reach.

### 3.1 Icon
Props `name`, `size: 'sm' | 'md' | 'lg'` (14 / 16 / 20), `spin`. Renders
`<svg class="icon" aria-hidden="true"><use href="#i-{name}">`. The sprite is [icons.svg](icons.svg), inlined once at the
end of `index.html`. Colour is `currentColor`.

### 3.2 Button
Props `variant`, `icon?`, `block?`, `disabled?`, `busy?`, `type`. Height 32, padding 4 × 12, radius `md`, label 13/500.

| Variant | Background / text | Use |
|---|---|---|
| `primary` | `accent` / `on-accent` | At most one per screen: add, start, save, use this folder |
| `secondary` | `surface-2` + `border` / `text` | Everything else that needs a button shape |
| `ghost` | none / `text-2` | Inline actions: Change, Clear, View, New folder |
| `danger` | `danger-fill` / `on-danger` | Confirm button of a destructive dialog only |
| `danger-quiet` | none / `text-2`; `danger` text on hover | Remove in the detail view (opens a confirmation) |

A dialog has its own primary action; the page behind it does not count.

### 3.3 IconButton
28 × 28, radius `md`, icon 16 in `text-2`; hover and expanded: `surface-3` and `text`. Props `icon`, `label` (required),
`disabled?`, `expanded?`, `haspopup?`.

### 3.4 AppHeader
- **Purpose:** identity, total speed, number of running downloads, the way to add and to settings (DL-10).
- **Anatomy:** logo (20) + wordmark link to `/` · spacer · `header-stats` · `Button primary` "Add download" ·
  settings `IconButton`. Height 44 plus the top safe area. Sticky, `bg`, bottom border.
- **Narrow:** the figures are two lines of 12px text, and the add button shows only its icon (the label stays for screen
  readers). On touch it is a 44px target that looks 32px. Everything fits from 320px.
- **Page variant** (`app-header__inner--page`): back arrow + `h1`. Used by Settings, Locations and the detail page below
  1100px. The back arrow is a real link to the parent route, not `history.back()`: detail → `/`, Settings → `/`,
  Locations → `/settings`.

| State | `header-stats` shows |
|---|---|
| running | `server.speed_bps` · `header.active` |
| nothing downloading | `header.idle` |
| disconnected | `header.offline`; add button disabled |
| engine starting, restarting, unavailable | `header.engineDown`; add button disabled |

- The count is the number of downloads with status `downloading`, counted in the client's list (all unfinished downloads
  are in the snapshot). It is worded "3 downloading" because the Active tab also counts queued, preparing and paused.
- **ARIA:** `<header>`. The figures are not a live region: they change every second.

### 3.5 ListToolbar
Grid. Narrow: row 1 SearchField + menu button, row 2 FilterTabs. Wide: FilterTabs, SearchField (at most 240, right),
menu button in one row. Hidden when there are no downloads at all.

### 3.6 FilterTabs
- Four text tabs: All, Active (`queued`, `preparing`, `downloading`, `paused`), Completed, Failed, each with a count.
  The selected tab is `text` with a 2px `text` underline; the others are `text-2`. No fill.
- `<div role="group" aria-label>` with `<button aria-pressed>`. Not `role="tab"`: the buttons filter one list, they do
  not switch panels. Each is a normal Tab stop.
- The filter is kept in the URL as `?filter=active|completed|failed` with `replaceState`. Counts ignore the search text.
  While loading, counts are empty strings. If the
  tabs do not fit, the row scrolls sideways; the page does not.

### 3.7 SearchField
`<input type="search">` with a leading icon and a clear button that appears when there is text. Filters while typing,
case-insensitive substring of `name`, combined with the active tab. Escape clears; if already empty, it blurs. 300 ms
after typing stops, a visually hidden `aria-live="polite"` region announces `search.results`.

### 3.8 DownloadGroup
`<section>` with an `<h2>` and `<ul class="download-list">`. All groups share one bordered container (`surface`, radius
`lg` from 640px, edge to edge below). The heading is 12/500 in `text-2`. Order: "In progress" (`downloading`,
`preparing`, `paused`, newest `added_at_ms` first), "Queued" (`queued`, ordered by `queue_position` ascending), then
one group per local calendar day of `finished_at_ms` (Today, Yesterday, date), newest first. Empty groups are not
rendered. The heading "In progress" is also shown when it is the only group.

### 3.9 DownloadCard
The name is historical: it is a row.
- **Props:** `download: Download`, `selected`, `disabled`, `justChanged`, `instant`, `busyAction`.
- **Anatomy:** kind glyph (16, `text-2`) · name link · meta line · failure reason · figures · actions · bar along the
  bottom edge.
- **Wide list** (from 680px): 56 high, name on one line with ellipsis, figures in fixed right-aligned columns (percent,
  bytes, speed, time left). Below 900px of list width the figures take two lines: percent and bytes, then speed and time
  left. Finished rows are 40 high with one line: name, status icon, size, location, time.
- **Narrow list:** name (2 lines, then ellipsis) and actions, then status and speed, then percent, bytes and time left.
- **Failure reason:** always on a line of its own, full width, and it wraps. It is never cut off.
- **The whole row is the link.** `.download-card__link::after` covers it, including the text; the buttons sit above at
  `--z-card-action`. Do not add a click handler to the `<li>`.
- **Actions** are hidden until hover or focus within the row on `(hover: hover) and (pointer: fine)`, and always visible
  otherwise. Their space is always reserved.

| Status | Meta line (dot-separated) | Bar | Figures | Buttons |
|---|---|---|---|---|
| `queued` | status · location | none | size (with bytes: percent, bytes) | Queue menu (`…`: Move to top / Move up / Move down), Pause, Remove |
| `preparing` | status · location | muted indeterminate | `progress.preparing`, `progress.preparingPeers` | Pause, Remove |
| `downloading` | status · location | wine | percent, bytes, speed, time left | Pause, Remove (plus Retry when `stalled`) |
| `downloading`, size unknown | status · location | wine indeterminate | `progress.bytesUnknown`, speed, `size.unknown` | Pause, Remove (plus Retry when `stalled`) |
| `paused` | status · location | muted | percent, bytes | Resume, Remove |
| `completed` | status icon, size · location · finish time | none; green for 2.4 s after completing live | none | Remove |
| `failed` | status · location · finish time; the reason on the next line | muted at the point of failure; none if no bytes were received | percent, bytes | Retry, Remove |

- When active at `speed_bps === 0`, time left shows `progress.connecting` (`Connecting…`) until the daemon marks
  `stalled === true`; once `stalled` is true, rows show `progress.stalled` (or `progress.stalledNoPeers` on 0-peer
  magnets/torrents) alongside a one-click Retry action. When speed is above 0 but `eta_seconds` is null, time left is
  `progress.etaUnknown`.
- **Selected** (its detail panel is open): `surface-2` and a 2px `text-2` line at the left, `aria-current="true"` on the
  link.
- **Disabled** (no connection or engine): buttons disabled, link still works.
- Pressing Pause, Resume or Retry shows the button busy until the `download` event arrives. If the call fails: toast
  `toast.actionFailed`, button back to normal.
- **ARIA:** `<li>`; glyph has `role="img"` with the kind name; button labels contain the download's name.

### 3.10 DownloadCardSkeleton
Eight rows with a glyph and two lines, shown from app start until the first `state`. After 3 s without a connection,
replaced by the "never connected" empty state.

### 3.11 StatusLabel
Icon 14 + word in `text-2`. Only the icon is coloured.

| Status | Icon | Icon colour |
|---|---|---|
| queued | `queued` | `text-2` |
| preparing | `spinner`, turning | `text-2` |
| downloading | `loc-download` | `text-2` |
| paused | `pause` | `warning` |
| completed | `completed` | `success` |
| failed | `error` | `danger` |

### 3.12 ProgressBar
- **Props:** `value: number | null` (0–100, null = indeterminate),
  `state: 'preparing' | 'downloading' | 'unknown' | 'paused' | 'completed' | 'failed'`, `size: 'sm' | 'md' | 'lg'`,
  `label`, `valueText`, `justChanged`, `instant`. A queued download has no bar.
- **Markup:** `.progress > .progress__track > .progress__fill`, nothing else. One flat colour per state.
- Set the value only through `style:--progress={value}` (see section 10, warning 1).
- Sizes: `md` 2px along the bottom of a row, `lg` 4px in the detail view, `sm` 4px in the torrent file list.
- **ARIA:** `role="progressbar"`, `aria-label` = `progress.label`, `aria-valuemin="0"`, `aria-valuemax="100"`,
  `aria-valuenow` = floor of the value (omitted when indeterminate), `aria-valuetext` such as
  "64%, 264.9 MiB of 412.6 MiB". Not a live region.
- Behaviour: section 5.

### 3.13 DownloadDetail
- **Placement:** route `/downloads/:id`. Below 1100px a full page with the page header. From 1100px a sticky side panel
  (416) beside the list with a close button; the list stays usable and selecting another row swaps the content.
- **Data:** the live `Download` from the store plus `GET /api/downloads/{id}` for `average_speed_bps` and `files`.
  Refetch every 2 s while the status is `downloading` and the view is visible, and on every status change.
- Blocks are separated by hairlines. There are no boxes inside the view.

| Block | Content |
|---|---|
| Head | Kind glyph, full name (wraps), StatusLabel |
| Hero | Percent with one decimal (22/600), bytes, ProgressBar `lg`. Preparing: `progress.preparing` instead of the percent. Queued without bytes: `progress.queued` and no bar. Unknown size: `progress.bytesUnknown` instead of the percent. Completed: 100 and the size |
| Figures | Label and value rows. Downloading: speed, time left, connections (HTTP, FTP) or peers and seeders (magnet). Preparing: peers. Other statuses: block absent |
| Failure | `Notice danger`: `dlError.*` text, then `detail.errorCode` with `aria2_code` (or `code` when null) and the daemon's message |
| Actions | Pause, Resume or Retry (`secondary`), and Remove (`danger-quiet`). Completed: Remove alone |
| Files | Only when `file_count` > 1. See 3.15 |
| Source link, Saved to | CopyRow each. Saved to shows `path`, or `dir` while `path` is null |
| History | Added, Started, Finished (`detail.notYet` when null), Average speed (row absent when 0), Type, Location |

- **Keyboard:** opening from a row moves focus to the detail heading (`tabindex="-1"`). In the panel, Escape closes it.
  Closing returns focus to the row's link.
- **Not found:** 404 or removed while open → EmptyState "unknown download".

### 3.14 CopyRow
Mono value that wraps (about 5 lines, then scrolls) with a copy `IconButton`. The value has `user-select: all` and
`tabindex="0"`, so it can be scrolled and copied by keyboard. Success: toast `toast.linkCopied` or `toast.pathCopied`.
Failure: `toast.copyFailed`.

### 3.15 FileList
One `<li>` per file, divided by hairlines: directory part in `text-2`, file name in `text`, size at the right, 4px bar
and percent below. No bars while the download is queued, also not for finished files. Finished file: green bar and `detail.fileDone`. If every path
starts with the same folder, leave that folder out. Render 200 rows, then more as the user scrolls.

### 3.16 DetailRows
`<dl class="rows">`: label in `text-2` left, value right-aligned. Also used for About.

### 3.17 Notice
Inline message: icon, optional title, optional detail. No box and no tinted background. Tones `info`, `warning` and
`danger` colour the icon only. `danger` has `role="alert"`; the others have no role. Never closable: it goes away when
its cause does.

### 3.18 Add download and AddShortcut
The add button is part of AppHeader at every width. There is no floating button: it would cover the actions of the rows
below it. The header is sticky, so the button is always visible on `/`. It has the name `header.add` and
`aria-keyshortcuts="N"`. `AddShortcut` renders nothing; it handles the key `N` on every route, when no input has focus,
no dialog is open and no modifier is held.

### 3.19 Dialog
- **Purpose:** the frame for AddDialog, FolderBrowser, LocationForm. Props `title`, `onback?`, `onclose`, `size`.
- **Narrow:** bottom sheet, full width, top corners 10, height fits content up to the screen minus 24px and the top safe
  area. **Wide:** centred, 560 (add, location form) or 720 (folder browser), at most 760 high.
- Header, scrolling body, footer. Header and footer never scroll. Sections inside are divided by hairlines, not boxed.
- **One dialog at a time.** The folder browser replaces the content of the dialog that opened it, with a back arrow, and
  does not stack a second dialog.
- **Behaviour:** render into `<body>` beside `.app`; set `inert` on `.app`; lock body scroll. Focus goes to the first
  field, or to the dialog element itself on touch devices so the keyboard does not cover the sheet. Escape and the X
  close. A click on the backdrop closes only if nothing would be lost (no text, no previews, no edits). On close, focus
  returns to the opener.
- **ARIA:** `role="dialog"`, `aria-modal="true"`, `aria-labelledby`.
- **Android back gesture:** opening pushes one history entry; `popstate` closes the dialog.

### 3.20 AddDialog
Two steps in one dialog, both titled `add.title`.

| Step | Body | Footer |
|---|---|---|
| 1 Links | LinkInput | Cancel, Show preview (disabled until there is a valid line, and above 50 lines) |
| 2 Preview, one probe (back arrow) | One PreviewCard with its own LocationChips | none |
| 2 Preview, two or more (back arrow) | "Save all to" LocationChips, PreviewCards, then "Not added" with rejected lines | `add.readyCount`, Start all |

- Show preview sends the text (`POST /api/probes`), busy until answered. If the answer has only rejected lines, stay in
  step 1 and list them.
- The back arrow cancels all probes and returns to step 1 with the text intact.
- **Start all** starts the `ready` previews, in order. Previews still probing or failed stay open. Disabled when none is
  ready. It is the only primary button in a batch; the buttons of each preview are secondary.
- Each started or cancelled preview leaves the list; when none is left the dialog closes. If the count drops from two to
  one, keep the batch layout.
- Closing the dialog cancels every remaining probe with `DELETE /api/probes/{id}`.

### 3.21 LinkInput
Mono textarea, 4 rows, grows to 8, then scrolls.

| State | Look |
|---|---|
| clipboard being read | Empty field, no button, no message |
| empty | Placeholder `add.linkPlaceholder`, hint |
| clipboard unavailable | Same, plus the Paste button above the field |
| from clipboard | Text filled, badge `add.fromClipboard`, Clear button. The badge goes away at the first edit |
| from share target | Same with badge `add.fromShare` |
| typed, valid | No decoration; `add.countValid` when there are two or more links |
| with invalid lines | `add.counts`, then one InvalidLineList row per bad line. Checked 400 ms after typing stops, and never for the line that contains the cursor |
| more than 50 lines | `invalid.tooMany` in `danger` under the field, `aria-invalid="true"` |

Enter inserts a new line; Ctrl+Enter or Cmd+Enter submits. The Paste button inserts whatever text the clipboard holds; if
reading fails again, it only focuses the field.

### 3.22 InvalidLineList
`<ul>` of plain rows: `danger` icon, "Line 3: Not a link", and the text of the line in mono, one line with ellipsis.

### 3.23 PreviewCard
`<article aria-label={name}>`: glyph, name, facts line, close button; below it a part that depends on the state. Several
previews are divided by hairlines.

| State | Glyph | Facts | Below |
|---|---|---|---|
| probing HTTP/FTP | kind | provisional name from the probe; kind · host; one skeleton line; spinner + `preview.probing` | nothing |
| probing magnet | magnet | `dn` name; size from `xl` or `size.unknown` · Magnet; spinner + peers · elapsed | skeleton file list |
| probing magnet over 60 s | magnet | same | Info notice `preview.slowMagnet`, location, Start anyway |
| ready HTTP/FTP | kind | size · kind · host; pencil button | location, Start download |
| ready magnet | magnet | size · Magnet · n files | first 3 files + "and n more files", location, Start download |
| renaming | kind | as ready, no pencil | field `preview.nameLabel` + Done; Start disabled while the name is invalid |
| failed | `error` in `danger` | name, link in mono on one line | Notice with `probeError.*`, location, Start anyway + Retry |
| duplicate | as ready | as ready | Warning notice `preview.duplicate` first; Start stays enabled |
| start failed | as ready | as ready | Danger notice `startError.*` directly above Start |

- `aria-busy="true"` while probing; the spinner line is `role="status"` but the elapsed time inside it is `aria-hidden`, so it is not read every second.
- Elapsed time counts from `started_at_ms`, format `m:ss`.
- The X cancels this probe only.
- Rename: the pencil shows the field with the text before the last dot selected. Enter or Done applies, Escape restores. The daemon receives `name` only if it was changed.
- **Buttons:** one preview has one primary button (Start download, or Retry when the probe failed). In a batch they are all
  secondary, because Start all is the primary one.
- **Location inside a batch:** a compact row "Save to · icon · name · Change". Change replaces the row by LocationChips. Once the user picks there, this preview ignores "Save all to". Until then it follows it.

### 3.24 LocationChips
Radio chips in saved order, wrapping, 32 high, radius `md`; the last item is the borderless button "Other…". The default
location is preselected. Selected: `surface-3` fill, `text` outline. No accent colour.
- **One-off folder:** an extra selected chip with the path in mono appears before "Other…". It disappears when the dialog closes.
- **Unavailable location** (`available: false`): warning icon, still selectable, because the drive may be back. Starting shows `startError.dir_unavailable`.
- **ARIA:** `role="radiogroup"` labelled by "Save to"; chips `role="radio"`. "Other…" is outside the arrow-key order and has `aria-haspopup="dialog"`.

### 3.25 FolderBrowser
- **Props:** `startPath`, `mode: 'pick' | 'one-off'`, `onpick(path, saveAsName?)`.
- **Anatomy:** path field + Go · shortcuts (a scrolling row on narrow, a left column on wide) · pane with up button, breadcrumbs, New folder, Show hidden, list (240 high) · footer with the selected folder and the primary button.
- **The open folder is the selected folder.** Tapping a row opens it.
- Shortcuts come from the API: `home` → icon `home`, `location` → that location's icon, `volume` → `loc-drive`.
- Breadcrumbs: inside `home_dir` the first item is "Home"; elsewhere it is "Computer" (`/`). They scroll to the right end after each move. The up button is disabled at `/`.

| State | Look |
|---|---|
| loading | List area shows a centred spinner after 200 ms; the old list stays until then |
| empty folder | `folder.empty` in the list area |
| path not found, relative, not readable | Error under the path field; the last folder stays open |
| not writable (`writable: false`) | Error in the footer; Use this folder and New folder disabled |
| new folder | Inline field above the list. Create makes the folder and opens it. Escape closes the field |
| request failed | `folder.errLoad` and Retry in the list area |
| one-off mode | Footer adds the checkbox `folder.saveAs`; when checked, a name field prefilled with the folder's name |

- **Keyboard:** Enter in the path field = Go. Arrow Up and Down move between rows; Enter opens; Backspace on the list goes up.
- **ARIA:** breadcrumbs `<nav aria-label>` with `<ol>`; rows are buttons in a `<ul aria-label="Folders in …">`. After opening a folder, focus moves to the first row, or to the up button if there is none.

### 3.26 LocationsManager, LocationRow
Route `/locations`. One divided list. Rows: location glyph, name + neutral Default badge, path in mono, move up / move down
buttons (from 640px, on hover and focus like the row actions of 3.9), More button. Add location is the primary button
below the list.
- More menu: Make default (absent on the default), Edit location, Move up, Move down, separator, Delete. The first row's Move up and the last row's Move down are disabled. With one location Delete is `aria-disabled` and `loc.deleteLast` is shown under it.
- Reordering sends `PUT /api/locations/order` at once; focus stays on the pressed button. There is no drag and drop.
- `available: false`: third line with a warning icon and `loc.unavailable`.
- Only one location: info Notice `loc.onlyBody` below the list.

### 3.27 LocationForm, IconPicker
Dialog with name (1–40 characters), read-only folder + Browse…, icon grid (12 options, 32 × 32), default switch, Cancel / Save. Errors appear under their field after Save or on blur. When editing the default location the switch is on and disabled. Choosing a folder fills an empty name with the folder's name.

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

### 3.28 ConfirmDialog
Small Dialog (416), no X. Props `title`, `body`, `confirmLabel`, `checkbox?`. `role="alertdialog"`, `aria-describedby` = body. Initial focus on Cancel. Narrow: stacked full-width buttons, confirm on top.

| Use | Checkbox | Confirm label |
|---|---|---|
| Remove, unfinished or failed | `remove.deletePartial`, **checked** | `remove.confirmDelete`; `action.remove` when unchecked |
| Remove, completed | `remove.deleteFiles`, **not checked** | `action.remove`; `remove.confirmDelete` when checked |
| Clear finished | none | `bulk.clearFinished` |
| Delete location | none | `loc.deleteConfirm` |

The line under the checkbox changes with it: `remove.deleteHint` or `remove.keepHint`. If a failed download has 0 bytes, leave the checkbox out and send `delete_files=true`.

### 3.29 Menu, BulkActionsMenu
Popup under its button, right-aligned, at least 192 wide; opens upwards if there is less than its height below. Items 32 high. Delete is in `danger`. `role="menu"`, `role="menuitem"`. Opening focuses the first enabled item; arrows move and wrap; Home, End; typing a letter jumps; Escape or Tab closes and returns focus; a click outside closes.

BulkActionsMenu items: Pause all (disabled if nothing is queued, preparing or downloading), Resume all (disabled if nothing is paused), separator, Clear finished (disabled if nothing is finished; opens a confirmation).

### 3.30 Toast, ToastRegion
Icon, title, optional detail (2 lines), optional action, dismiss. Tones `info`, `success`, `danger` colour the icon only; the surface is always `surface-2`.
- Stacked card deck: newest toast sits on front; up to 2 older toasts peek subtly beneath it (`translateY` + progressive scale) so multiple notifications occupy a single-card footprint instead of a tall column. Hovering or focusing on desktop (or tapping the stack body on touch) fans the stack out and pauses auto-dismiss.
- Position: bottom (full width on narrow; bottom right, 352 wide, from 640px) so the header, toolbar, and top downloads are never covered; scrollable pages add matching bottom clearance while toasts are visible. When any modal dialog is open (`body.dialog-open`), the stack repositions to the top (full width on narrow, top right from 640px) and dialogs reserve matching top clearance so toasts never cover bottom-sheet actions or dialog content.
- At most 3 toasts; a fourth removes the oldest. Visible 5 s, `danger` 10 s; the timer stops while hovered, focused, expanded, or while the page is hidden.
- Several downloads finishing within 1 s: one toast each, up to the limit.
- No completion toast for the download whose detail view is open.
- `role="status"`, `danger` uses `role="alert"`. The region is always in the DOM.

### 3.31 ConnectionBanner
Full-width neutral strip (`surface-2`, hairline below) under the header on every route, in normal flow. Only its icon has
the `warning` colour. `role="status"`.

| Condition | Icon | Strings | List |
|---|---|---|---|
| no server for 2 s | `offline` | `conn.disconnected` | dimmed, actions disabled |
| `engine.state` `starting` or `restarting` for 2 s | `spinner` | `conn.engine` | dimmed, actions disabled |
| `engine.state` `unavailable` | `warning` | `conn.engineUnavailable` | dimmed, actions disabled |

Disconnected wins over the engine states. The 2 s delay prevents flashing on short drops. Dimming = wrap toolbar and list in `<div class="stale" data-stale="true">`, which also freezes the bars. Search, filters and opening a detail still work. In open dialogs, submit buttons are disabled. Settings and Locations: controls that call the API are disabled, theme choice still works.

### 3.32 EmptyState
Plain icon (20, `text-3`), title (16/600), at most one sentence, at most one secondary button. No illustration.

| Variant | Icon | Strings | Button |
|---|---|---|---|
| no downloads | `loc-download` | `empty.title`, `empty.body` | Add download (secondary, because the header has the primary one) |
| search | `no-results` | `empty.searchTitle` | `empty.searchAction` |
| Active | `loc-download` | `empty.activeTitle` | `empty.showAll` |
| Completed | `completed` | `empty.completedTitle` | `empty.showAll` |
| Failed | `completed` | `empty.failedTitle` | `empty.showAll` |
| never connected | `offline` | `conn.neverTitle`, `conn.neverBody` | none |
| unknown download | `missing` | `detail.goneTitle`, `detail.goneBody` | `detail.goneAction` |

### 3.33 SettingsPage
Route `/settings`, column 720. Sections are divided by hairlines, not boxed; from 640px the section title is at the left
and its controls at the right. Sections in order: NotificationSettings, InstallSection, ThemeChoice, Storage (link to
`/locations` with the count), AboutSection.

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

**ThemeChoice.** Segmented radio group System / Dark / Light; the selected segment is `surface-3`, not accent. Saved in `localStorage` under `sangria.theme`. System removes `data-theme`.

**InstallSection.** Not rendered in standalone mode. If `beforeinstallprompt` was captured: `settings.installBody` and the Install app button. Otherwise the steps for the current browser:

| Browser | Steps |
|---|---|
| iOS, iPadOS | `install.ios*` |
| Android | `install.android*` |
| Chrome or Edge on a computer | `install.chrome*` |
| Safari on macOS | `install.mac*` |
| anything else | `install.other*` |

**AboutSection.** DetailRows: app version, daemon version, download engine ("aria2 1.37.0 · Running"), host.

### 3.34 Switch, Checkbox, Segmented, Field, Input
Switch: `<button role="switch" aria-checked>`, track 32 × 18 (44 × 26 on touch), hit area as high as a control. On is a `text` track with a `bg` knob. Checkbox: native
input, 16 (20 on touch), whole label clickable. Field: label above, error or hint below, linked with `aria-describedby`; invalid = `danger` border + `aria-invalid="true"` + icon + text.

### 3.35 UpdatePrompt
In the toast region, below the toasts, on every route. Appears when a new service worker is waiting. Reload (secondary) activates it and reloads once. Later hides it until the next launch. Stays until answered. `role="status"`.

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

Motion shows a change of state; it never decorates. Only `transform`, `opacity` and colours are animated. Never animate
width, height, or anything that moves neighbours.

### 5.1 Progress bar while downloading

1. **Value.** `.progress__fill` is as wide as the track and shifted:
   `transform: translateX(calc(var(--progress) * 1% - 100%))`. Each server update sets a new `--progress`;
   `transition: transform 1000ms linear` spreads it over the second until the next update.
2. **Never backwards.** While the status stays `downloading`, display `max(previous, new)`. Reset only when the status
   changes or on Retry.
3. **Jump instead of sweep.** Set `data-instant="true"` for one frame when the value comes from a `state` event or when
   the page becomes visible again.
4. **Flat.** One solid colour. No gradient, sheen, glow, bubbles or moving tip.

### 5.2 Other bar states

| State | Motion |
|---|---|
| `preparing`, `unknown` | `progress-slide`: a segment 30% wide moves from left to right in 1800 ms, `--ease-in-out`, forever |
| `paused`, `failed` | None |
| stale (disconnected) | Paused in place |

### 5.3 Completion

Triggered when a `download` event changes a known download from an unfinished status to `completed`. Set `justChanged`
for 2400 ms.

| Time | What happens |
|---|---|
| 0 ms | `data-state="completed"`: fill runs to 100% in 320 ms, `--ease-out`; status icon and word change |
| 320 ms | The fill turns green in 200 ms |
| 2400 ms | The bar goes away and the row takes its finished form under "Today" |

If the page is hidden, or the change arrives in a `state` event, skip the sequence and show the final form.

### 5.4 Everything else

- Dialogs, menus, toasts, the side panel and list changes appear and disappear at once.
- Controls change their background, border and text colour in 120 ms. The switch moves in 200 ms.
- The spinner turns once in 900 ms. The skeleton fades between two greys in 1600 ms.

### 5.5 Numbers

- Numbers are replaced at each update, at most once per second. No count-up, no fade, no rolling digits.
- `font-variant-numeric: tabular-nums` on every live figure.
- In a wide list every figure has a column of fixed width, right-aligned: percent, bytes, speed, time left.
- Time left changes at most every 2 s, except when it falls below 10 s.

### 5.6 Reduced motion

With `prefers-reduced-motion: reduce`:
- Spinner turning and the skeleton's fading are off.
- The bar jumps to each new value.
- `preparing` and `unknown` show the whole track filled at 55% opacity, not moving. The text says what is happening.
- The completion sequence is only the change to green; the row still moves to "Today" after 2400 ms.

---

## 6. Screens

| Route | Screen | Narrow (< 640) | Wide (640–1099) | Panel (≥ 1100) |
|---|---|---|---|---|
| `/` | Downloads | Header; search + menu; tabs; groups | Header; tabs, search, menu in one row; column 1120 | Same as wide, centred |
| `/?add=1` | Downloads + AddDialog | Bottom sheet | Modal 560 | Modal 560 |
| `/share?title=&text=&url=` | Downloads + AddDialog, filled from the share | Bottom sheet | Modal 560 | Modal 560 |
| `/downloads/:id` | Download detail | Page with back arrow, no add button | Page, column 720 | List + panel 416, both centred as a pair |
| `/locations` | Locations | Page with back arrow | Column 720; move buttons on hover | Same |
| `/settings` | Settings and About | Page with back arrow | Column 720 | Same |
| anything else | Redirect to `/` | | | |

- Side padding is 16px plus the safe-area insets; 24px in the split view.
- Nothing floats over the list except toasts and menus, so every row action can always be tapped.
- `document.title`: `header.settings`, `loc.title`, the download's name, or `app.name`; with running downloads `app.titleActive` on `/`.
- **History beyond the snapshot.** `state` holds the 200 newest finished downloads. After the first render, load the rest with `GET /api/downloads?before_id=` in pages of 200 while idle, so that search covers everything. The Completed and Failed counts do not wait for this: they come from `server.completed_total` and `server.failed_total` (api-contract §2.5), and the All count is those two plus the unfinished downloads in the list.
- **Long lists.** Render the first 60 finished rows, then 60 more whenever a sentinel comes within 600px of the viewport. `content-visibility: auto` on the row does the rest (DL-13).

---

## 7. Flows

### 7.1 Add one link
1. Press Add download (header button or `N`). The dialog opens at once; reading the clipboard starts in the same click.
2. The field is empty or prefilled (7.2). The user types or pastes a link; Show preview becomes active.
3. Show preview → step 2 with a PreviewCard in `probing`.
4. `probe` event with `ready` → size, name and host appear; the default location is selected.
5. The user may rename the file or pick another chip.
6. Start download → button busy → on success the dialog closes and the new row appears at the top of "In progress". Focus goes to that row's link.
7. On failure the notice appears above the button and the preview stays.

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
1. Trash button on the row or Remove in the detail view → ConfirmDialog.
2. The checkbox is on for unfinished and failed downloads, off for completed ones. The button text follows it.
3. Confirm → busy → on `download_removed` the row leaves, toast `toast.removed` or `toast.removedFiles`. If the detail view was open, go to `/`.
4. Focus goes to the next row's link, else the previous, else the search field.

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
5. If the app starts without a connection there is no known list: the "never connected" empty state.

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
| `header.add` | Add download | Header button and empty state |
| `header.addShortcut` | Add download (N) | title attribute of the header button |
| `header.settings` | Settings | aria-label of the gear button; settings page title |
| `header.speedLabel` | Total download speed | aria-label of the speed figure |
| `header.active` | {count} downloading | Header; counts status downloading only, so it can differ from the Active tab (same form for 1) |
| `header.idle` | Idle | Header, replaces speed and count when nothing is active |
| `header.offline` | Offline | Header, replaces speed and count while disconnected |
| `header.engineDown` | Engine down | Header, replaces speed and count while the engine restarts |
| `header.speedCap` | Cap {speed} | Subtle header indicator when a global download speed limit is active |
| `filter.label` | Filter downloads | aria-label of the filter group |
| `filter.all` | All | Filter tab |
| `filter.active` | Active | Filter tab |
| `filter.completed` | Completed | Filter tab |
| `filter.failed` | Failed | Filter tab |
| `search.label` | Search downloads | aria-label of the search field |
| `search.placeholder` | Search | Placeholder |
| `search.clear` | Clear search | aria-label of the X inside the field |
| `search.results` | {count} results | Live region after typing stops (300 ms) |
| `search.resultsOne` | 1 result | Same, for exactly one |
| `list.unfinished` | In progress | Heading above unfinished downloads |
| `list.queued` | Queued | Heading above queued downloads ordered by execution priority |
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
| `bulk.clearBody` | Removes {count} finished downloads from the list. Files on {host} stay. | Confirmation body |
| `bulk.clearBodyOne` | Removes 1 finished download from the list. Files on {host} stay. | Confirmation body for exactly one |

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
| `kind.torrent` | Torrent | Kind label for uploaded .torrent files |
| `progress.label` | Progress of {name} | aria-label of the progress bar |
| `progress.bytes` | {done} of {total} | Bytes line, size known |
| `progress.bytesUnknown` | {done} downloaded | Bytes line, size unknown |
| `progress.queued` | Waiting for a free slot | Detail view, queued with no bytes yet |
| `progress.preparing` | Fetching metadata | Second line of a preparing download |
| `progress.preparingPeers` | {count} peers | Right side of a preparing download |
| `progress.etaUnknown` | Time unknown | Replaces the time left when it cannot be calculated |
| `progress.connecting` | Connecting… | Shown while active with 0 B/s before stall threshold |
| `progress.stalled` | Stalled | Shown once active download has 0 byte progress past stall timeout |
| `progress.stalledNoPeers` | No peers yet — check trackers or DHT | Shown on stalled magnet/torrent with 0 connected peers |
| `progress.stalledHint` | No progress for a while. Retry to reconnect. | Detail notice on a stalled download |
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
| `action.moveTop` | Move to top | Queued row menu and detail action |
| `action.moveUp` | Move up | Queued row menu and detail action |
| `action.moveDown` | Move down | Queued row menu and detail action |
| `action.queuePosition` | #{pos} in queue | Subtle position indicator on queued rows |

### 8.7 Remove confirmation

| Key | Text | Where |
|---|---|---|
| `remove.title` | Remove download? | Title |
| `remove.bodyUnfinished` | “{name}” hasn’t finished. Removing it stops the download. | Body, unfinished or failed |
| `remove.bodyCompleted` | “{name}” will be removed from the list. | Body, completed |
| `remove.deletePartial` | Also delete partial files | Checkbox, unfinished or failed; checked by default |
| `remove.deleteFiles` | Also delete downloaded files | Checkbox, completed; not checked by default |
| `remove.deleteHint` | Deletes {size} from {path}. This can’t be undone. | Under the checkbox, when checked |
| `remove.keepHint` | Files stay in {path}. | Under the checkbox, when not checked |
| `remove.confirmDelete` | Remove and delete files | Confirm button while the checkbox is checked |

### 8.8 Download detail

| Key | Text | Where |
|---|---|---|
| `detail.title` | Download | Page title; aria-label of the side panel |
| `detail.speed` | Speed | Figure label |
| `detail.timeLeft` | Time left | Figure label |
| `detail.connections` | Connections | Figure label, HTTP and FTP |
| `detail.peers` | Peers | Figure label, magnets |
| `detail.seeders` | Seeders | Figure label, magnets |
| `detail.averageSpeed` | Average speed | Row label |
| `detail.type` | Type | Row label |
| `detail.location` | Location | Row label |
| `detail.link` | Source | Section label |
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
| `detail.fileSkipped` | Skipped | Replaces progress on an unselected torrent file |
| `detail.nextStep` | Suggested next step | Heading above per-error recovery hint in detail view |
| `detail.errorCode` | Error code {code}: {message} | Raw engine text; detail view only |
| `detail.goneTitle` | This download is no longer in the list | Unknown id, for example from an old notification |
| `detail.goneBody` | It was removed or cleared. | Body |
| `detail.goneAction` | Show all downloads | Button |

### 8.9 Add download

| Key | Text | Where |
|---|---|---|
| `add.title` | Add download | Dialog title, both steps |
| `add.linkLabel` | Links | Label of the text area |
| `add.linkHint` | One per line, up to 50. HTTP, FTP, SFTP or magnet. | Under the field |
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
| `add.uploadTorrent` | Choose .torrent files | File picker button in Add dialog |
| `add.dropHint` | Paste links or drop .torrent files here | Drop-zone helper text in Add dialog |
| `add.torrentTooLarge` | {name} is larger than 4 MiB. | Rejected .torrent file over size cap |
| `add.torrentInvalid` | {name} isn’t a valid .torrent file. | Rejected non-bencode or corrupted .torrent file |

### 8.10 Link validation (reason for one line)

| Key | Text | Where |
|---|---|---|
| `invalid.notALink` | Not a link | reason not_a_link |
| `invalid.scheme` | Link type not supported | reason unsupported_scheme |
| `invalid.magnet` | No valid torrent hash | reason bad_magnet |
| `invalid.tooMany` | Add up to 50 links at once | More than 50 lines; also API code too_many_links; disables Show preview |
| `invalid.line` | Line {line} | Prefix of each rejected line |

### 8.11 Preview

| Key | Text | Where |
|---|---|---|
| `preview.probing` | Checking link… | HTTP and FTP while probing |
| `preview.probingMagnet` | Finding peers… | Magnet while probing, 0 peers |
| `preview.probingPeers` | {count} peers found | Magnet while probing, 1 or more peers |
| `preview.elapsed` | {time} elapsed | Magnet while probing |
| `preview.slowMagnet` | Rare torrents can take a few minutes. Keep waiting or start anyway. | Magnet, after 60 s |
| `preview.files` | {count} files | Magnet, ready |
| `preview.filesOne` | 1 file | Magnet, ready, exactly one |
| `preview.moreFiles` | and {count} more files | Last row of the file list |
| `preview.rename` | Edit file name | aria-label of the pencil button |
| `preview.nameLabel` | File name | Label of the file name field |
| `preview.nameDone` | Done | Confirms the edited name |
| `preview.duplicate` | Already in your list and not finished. | Duplicate hint |
| `preview.cancelNamed` | Cancel {name} | aria-label of the X on a preview |
| `preview.startAnyway` | Start anyway | Failed preview; magnet after 60 s; disk-space override |
| `preview.selectAll` | Select all | File selection toolbar in preview |
| `preview.selectNone` | Select none | File selection toolbar in preview |
| `preview.selectedCount` | {selected} of {total} selected · {size} | Selection summary in preview |
| `preview.filterFiles` | Filter files… | Search input in multi-file preview |
| `preview.pieceBoundaryNote` | aria2 may also download small edge parts of neighbouring files. | Honest note under selective file picker |
| `preview.tooManyFilesNote` | This torrent has {count} files — all files will download. | Shown when file_count exceeds 1000 |
| `preview.selectAtLeastOne` | Select at least one file to start. | Shown when all checkboxes are unchecked |
| `nameError.empty` | Enter a file name | Name is empty |
| `nameError.separator` | A file name can’t contain / or \ | Path separator |
| `nameError.reserved` | This file name is not allowed | Name is . or .. |

### 8.12 Preview failures

| Key | Text | Where |
|---|---|---|
| `probeError.not_found` | File not found. The link may be old or mistyped. | error.code not_found |
| `probeError.access_denied` | Access denied by the server. | error.code access_denied |
| `probeError.network` | Couldn’t reach {host}. | error.code network |
| `probeError.timed_out` | {host} stopped responding. | error.code timed_out |
| `probeError.probe_timeout` | {host} didn’t respond within 20 seconds. | error.code probe_timeout |
| `probeError.bad_link` | Not a valid link. | error.code bad_link |
| `probeError.bad_response` | {host} sent an invalid response. | error.code bad_response |
| `probeError.interrupted` | The download engine stopped. Try again in a moment. | error.code interrupted |
| `probeError.unknown` | Couldn’t get details for this link. | error.code unknown, no_space, file_error, or any new code |

### 8.13 Start failures

| Key | Text | Where |
|---|---|---|
| `startError.dir_unavailable` | Can’t save to {path}. The folder is missing or not writable. Choose another location. | API code dir_unavailable (LOC-7) |
| `startError.probe_not_found` | This preview expired. Add the link again. | API code probe_not_found (30 minutes, ADD-10) |
| `startError.location_not_found` | This location was deleted. Choose another one. | API code location_not_found |
| `startError.engine_unavailable` | The download engine is restarting. Try again in a moment. | API code engine_unavailable |
| `startError.insufficient_space` | Needs {needed}, but only {available} is free on this drive. | API code insufficient_space |
| `startError.pickAnother` | Pick another location | Action beside insufficient_space notice |
| `startError.unknown` | Couldn’t start the download. Try again. | Everything else |

### 8.14 Download failures

| Key | Text | Where |
|---|---|---|
| `dlError.not_found` | File not found on the server. | error.code not_found |
| `dlError.timed_out` | The server stopped responding or was too slow. | error.code timed_out |
| `dlError.network` | Couldn’t reach the server. | error.code network |
| `dlError.access_denied` | Access denied. The link needs a login or has expired. | error.code access_denied |
| `dlError.bad_response` | The server sent an invalid response. | error.code bad_response |
| `dlError.no_space` | Not enough disk space on {host}. | error.code no_space; {host} is server.host_name |
| `dlError.file_error` | Couldn’t write the file. Check the folder’s permissions. | error.code file_error |
| `dlError.bad_link` | The link or torrent data is damaged. | error.code bad_link |
| `dlError.interrupted` | The download engine stopped before the file finished. Retry to continue. | error.code interrupted |
| `dlError.unknown` | Failed for an unknown reason. | error.code unknown, probe_timeout, or any new code |
| `dlHint.not_found` | Open the source link in a browser to check if the file moved or expired. | Next-action hint for not_found |
| `dlHint.timed_out` | Check your internet connection or retry later — the host may be overloaded. | Next-action hint for timed_out |
| `dlHint.network` | Verify the host is reachable from {host} and retry once the network recovers. | Next-action hint for network |
| `dlHint.access_denied` | The link may need authentication or a fresh signed URL — copy a new link and add it again. | Next-action hint for access_denied |
| `dlHint.bad_response` | The server returned an unexpected response or rate-limited the request (e.g. HTTP 429). Wait a moment and retry. | Next-action hint for bad_response |
| `dlHint.no_space` | Free up disk space on {host} or remove old downloads, then retry or pick another location. | Next-action hint for no_space |
| `dlHint.file_error` | Check folder permissions and ensure the target directory exists on {host}. | Next-action hint for file_error |
| `dlHint.bad_link` | Check that the URL, magnet URI, or .torrent file is intact and add it again. | Next-action hint for bad_link |
| `dlHint.interrupted` | Retry to resume from the bytes already saved on disk. | Next-action hint for interrupted |
| `dlHint.probe_timeout` | The remote host was slow to answer — try starting directly or check the link. | Next-action hint for probe_timeout |
| `dlHint.unknown` | Retry the download, or inspect `sangria doctor` and service logs on {host}. | Next-action hint for unknown |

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
| `folder.empty` | No folders here | Empty directory |
| `folder.selected` | Selected folder | Label above the path in the footer |
| `folder.use` | Use this folder | Primary button |
| `folder.saveAs` | Save as location | Checkbox, only when opened from “Other…” |
| `folder.saveAsName` | Location name | Field shown while the checkbox is checked |
| `folder.errNotFound` | This folder doesn’t exist. | Path field error; API code dir_not_found |
| `folder.errRelative` | Enter a full path starting with /. | Path field error; API code bad_path |
| `folder.errDenied` | No permission to open this folder. | Path field error; API code dir_not_readable |
| `folder.errNotWritable` | Can’t write to this folder. Choose another one or change its permissions. | Footer when writable is false; disables Use this folder and New folder. Also API code dir_not_writable |
| `folder.errName` | A folder name can’t be empty or contain /. | New folder field error; API code bad_name |
| `folder.errExists` | A folder with this name already exists. | New folder field error; API code already_exists |
| `folder.errCreate` | Couldn’t create the folder. | New folder field error |
| `folder.errLoad` | Couldn’t load this folder. | List area, with Retry |

### 8.16 Locations

| Key | Text | Where |
|---|---|---|
| `loc.title` | Locations | Page title |
| `loc.intro` | Folders on {host} you can save to. | Under the title |
| `loc.add` | Add location | Button; form title when adding |
| `loc.edit` | Edit location | Menu item; form title when editing |
| `loc.default` | Default | Badge |
| `loc.makeDefault` | Make default | Menu item |
| `loc.moveUp` | Move up | Menu item and aria-label |
| `loc.moveDown` | Move down | Menu item and aria-label |
| `loc.delete` | Delete | Menu item |
| `loc.onlyBody` | Add folders such as Movies or an external drive to choose from. | Hint card body |
| `loc.name` | Name | Form field |
| `loc.folder` | Folder | Form field |
| `loc.browse` | Browse… | Button beside the folder path |
| `loc.icon` | Icon | Form field |
| `loc.useDefault` | Use as default location | Switch in the form |
| `loc.useDefaultHint` | Used unless you pick another location. | Under the switch |
| `loc.errNameEmpty` | Enter a name | Name error |
| `loc.errNameLong` | Use 40 characters or fewer | Name error |
| `loc.errNameTaken` | Another location already has this name | Name error; API code name_taken |
| `loc.errFolderEmpty` | Choose a folder | Folder error |
| `loc.errFolderUnavailable` | This folder is missing or not writable | Folder error; API code dir_unavailable |
| `loc.unavailable` | Folder missing or not writable | Location row and disabled chip description, when available is false |
| `loc.deleteTitle` | Delete location “{name}”? | Confirmation title |
| `loc.deleteBody` | The folder {path} and its files stay on {host}. | Confirmation body |
| `loc.deleteConfirm` | Delete location | Confirm button |
| `loc.deleteLast` | You can’t delete the last location | Under the disabled Delete item |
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
| `conn.disconnectedBody` | Showing the last known list. | Banner body |
| `conn.engine` | Download engine restarting | Banner title |
| `conn.engineBody` | Downloads will resume automatically. | Banner body |
| `conn.engineUnavailable` | Download engine not available | Banner title, engine.state unavailable |
| `conn.engineUnavailableBody` | aria2 is missing or too old on {host}. Run “sangria doctor” there. | Banner body |
| `conn.neverTitle` | Can’t connect | Full-page state: opened offline with no known list |
| `conn.neverBody` | Check that this device is on Tailscale and the host is running. | Body |
| `conn.restored` | Connected again | Toast after recovery |

### 8.19 Empty states

| Key | Text | Where |
|---|---|---|
| `empty.title` | No downloads yet | List has never had an entry, or was cleared |
| `empty.body` | Paste a link to save a file to {host}. | Body |
| `empty.searchTitle` | No downloads match “{query}” | Search without results |
| `empty.searchAction` | Clear search | Button |
| `empty.activeTitle` | Nothing downloading | Filter Active is empty |
| `empty.completedTitle` | Nothing finished yet | Filter Completed is empty |
| `empty.failedTitle` | No failed downloads | Filter Failed is empty |
| `empty.showAll` | Show all | Button for the Active, Completed and Failed variants |

### 8.20 Toasts

| Key | Text | Where |
|---|---|---|
| `toast.completed` | Download complete | Title; second line is the name and size |
| `toast.failed` | Download failed | Title; second line is the name and reason |
| `toast.nameAndDetail` | {name} · {detail} | Second line of both |
| `toast.view` | View | Action; opens the detail view |
| `toast.linkCopied` | Link copied | After Copy source link |
| `toast.pathCopied` | Path copied | After Copy path |
| `toast.copyFailed` | Couldn’t copy. Select the text and copy it manually. | Clipboard write refused |
| `toast.removed` | Download removed | After Remove without files |
| `toast.removedFiles` | Download and files removed | After Remove with files |
| `toast.cleared` | {count} downloads cleared | After Clear finished |
| `toast.locationSaved` | Location “{name}” saved | After saving a location |
| `toast.locationDeleted` | Location “{name}” deleted | After deleting a location |
| `toast.testSent` | Test notification sent | After Send test notification |
| `toast.actionFailed` | That didn’t work. Try again. | Any other failed action |
| `toast.dismiss` | Dismiss | aria-label of the X |

### 8.21 Settings and About

| Key | Text | Where |
|---|---|---|
| `settings.notifications` | Notifications | Section heading |
| `settings.notifyToggle` | Notify this device | Switch label |
| `settings.notifyHint` | When a download completes or fails. | Under the switch |
| `settings.notifyWaiting` | Waiting for your permission… | While the browser prompt is open |
| `settings.notifyTest` | Send test notification | Button, only when on |
| `settings.notifyUnsupported` | This browser doesn’t support notifications. | Switch disabled |
| `settings.notifyIos` | Add the app to your Home Screen, then turn on notifications there. | Switch disabled: iOS, not installed |
| `settings.notifyBlocked` | Blocked in the browser. Allow notifications for this site, then come back. | Switch disabled: permission denied |
| `settings.notifyError` | Couldn’t turn on notifications. Try again. | Registration failed; switch returns to off |
| `settings.appearance` | Appearance | Section heading |
| `settings.theme` | Theme | aria-label of the group |
| `settings.themeSystem` | System | Choice |
| `settings.themeDark` | Dark | Choice |
| `settings.themeLight` | Light | Choice |
| `settings.storage` | Storage | Section heading |
| `settings.locationsCount` | {count} saved | Right side of the Download locations row |
| `settings.bandwidth` | Download speed limit | Section heading in Settings |
| `settings.bandwidthHint` | Applies immediately to all downloads on {host}. | Helper text under speed limit |
| `settings.bandwidthUnlimited` | Unlimited | Preset label for 0 |
| `settings.bandwidthCustom` | Custom (MiB/s) | Label for custom speed limit input |
| `settings.bandwidthApply` | Apply | Button beside custom speed input |
| `settings.bandwidthReset` | Reset to config default ({speed}) | Button to clear runtime override |
| `settings.bandwidthSaved` | Speed limit updated | Toast after saving speed limit |
| `settings.bandwidthErr` | Enter 0 or a positive number. | Validation error on custom speed input |
| `settings.install` | Install app | Section heading; button |
| `settings.installBody` | Opens in its own window from your dock or home screen. | Section body |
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
| `install.ios3` | Tap “Add”, then open the app from your Home Screen. | Step 3 |
| `install.androidTitle` | Android (Chrome) | Heading |
| `install.android1` | Open the Chrome menu (three dots). | Step 1 |
| `install.android2` | Choose “Add to Home screen”, then “Install”. | Step 2 |
| `install.android3` | Open the app from your home screen. | Step 3 |
| `install.chromeTitle` | Chrome and Edge on a computer | Heading |
| `install.chrome1` | Click the install icon at the right end of the address bar. | Step 1 |
| `install.chrome2` | Click “Install”. | Step 2 |
| `install.macTitle` | Safari on Mac | Heading |
| `install.mac1` | Open the File menu. | Step 1 |
| `install.mac2` | Choose “Add to Dock”, then click “Add”. | Step 2 |
| `install.otherTitle` | This browser can’t install apps | Heading: Firefox desktop and unknown browsers |
| `install.otherBody` | Open this address in Chrome, Edge or Safari to install. | Body |

### 8.23 App update

| Key | Text | Where |
|---|---|---|
| `update.title` | Update available | Prompt title |
| `update.body` | Reload for the new version. Downloads keep running. | Prompt body |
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
| `bad_status` | Pause, resume, retry | No message; the next event corrects the row |
| anything else | Any action | toast `toast.actionFailed` |

---

## 9. Formatting

All in `web/src/lib/format.ts`.

| What | Rule | Examples |
|---|---|---|
| Size | Base 1024. B without decimals, all others with one. Move to the next unit at 1024 | `512 B`, `4.2 KiB`, `412.6 MiB`, `1.4 GiB` |
| Speed | Size + `/s` | `18.4 MiB/s`, `0 B/s` |
| Percent in lists | Rounded down, no decimals. 100% only when completed | `64%` |
| Percent in the detail view | Rounded down to one decimal; `100%` when completed | `64.2%` |
| Time left, under 60 s | Seconds, rounded up | `9 s left` |
| Time left, under 60 min | Minutes, rounded up | `3 min left` |
| Time left, under 24 h | Hours and minutes; no minutes part when 0 | `1 h 12 min left`, `2 h left` |
| Time left, under 7 days | Days and hours | `2 d 4 h left` |
| Time left, 7 days or more | `duration.long` | `More than a week` |
| Time left as a figure | Same without "left" | `12 min` |
| Elapsed (preview) | `m:ss`, from 1 h `h:mm:ss` | `0:34`, `1:02:07` |
| Finish time in a list | Time only; the group gives the day | `14:32` or `2:32 PM` |
| Day heading | Today, Yesterday, then weekday, day, month; add the year if it is not the current one | `Sunday, 27 December` |
| Date and time in the detail view | "Today, 14:31", "Yesterday, 21:05", else day, month, time | `27 Dec, 16:12` |
| Host in previews | `host` as given by the API | `releases.ubuntu.com` |

Dates and times use `Intl.DateTimeFormat(undefined, …)`: the device decides 12 or 24 hours and the order of day and month. Decimal separator is always a point. Between number and unit is a no-break space (U+00A0).

---

## 10. Implementation warnings

1. **The Content-Security-Policy blocks inline styles and scripts** (SEC-9: own origin only). Never write a `style="…"` attribute in a template. Set `--progress` with `style:--progress={value}`, which goes through the CSSOM.
2. **Theme before first paint.** An inline script is blocked too. Load a tiny same-origin file, `<script src="/theme.js"></script>`, in `<head>` before the stylesheet. It reads `sangria.theme` and sets `data-theme`. It must also set `<meta name="theme-color">`: `#111113` dark, `#ffffff` light.
3. **Safari 16.4** is the oldest browser. Not available there: CSS nesting, `light-dark()`, `popover`, `@starting-style`, `content-visibility` (harmless). Do not use them for anything the layout needs.
4. **`viewport` meta:** `width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content`. Without `viewport-fit=cover` the safe-area insets are 0.
5. **iOS keyboard** covers bottom sheets. While a field in a sheet has focus, set the bottom padding of `.dialog-layer` to `innerHeight - visualViewport.height - visualViewport.offsetTop`, through the CSSOM.
6. **`--color-text-3` is not for text.** It is below 4.5:1. Use `text-2`.
7. **Do not nest the row's buttons inside its link.** See 3.9.
8. **Fonts are self-hosted.** The CSP has `font-src 'self'`. Never load a font or icon from another origin.
   The licence text of each font ships in `web/public/licenses/`; the build fails without it.
9. **Keep `docs/design/tokens.css` and `web/src/tokens.css` identical.** A unit test fails when they differ.
10. **Out of scope** (requirements §2.2), even if a similar app has it: speed limits, queue or schedule controls, login, torrent file upload, choosing files in a torrent, sending a file to the browsing device.
11. **Manifest:** `background_color` and `theme_color` are `#111113`.
