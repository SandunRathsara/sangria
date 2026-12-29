# Sangria wireframes

Low-fidelity layout of every screen, for readers without image support. Exact sizes and colours: [design-spec.md](design-spec.md). Exact markup: [mockups/](mockups/). Text in the drawings is the real microcopy.

**Legend**

| Sign | Meaning | Sign | Meaning |
|---|---|---|---|
| `[ Text ]` | Button or input | `(H)` `(F)` `(M)` | Kind icon: HTTP, FTP, magnet |
| `( Text )` | Chip or floating button | `[‖]` `[▷]` `[↻]` `[x]` | Pause, Resume, Retry, Remove |
| `*Text*` | Selected | `[⋮]` `[⚙]` `[×]` `[←]` | More, Settings, Close, Back |
| `~Text~` | Disabled | `█` `░` `▒` | Bar filled, bar empty, moving segment or skeleton |
| `{Text}` | Badge | `(o  )` `(  *)` | Switch off, on |
| `①` | Callout, explained under the drawing | `…` at the end of a name | Shortened here only |

Bars in the drawings have one width; the real colours per status are in design-spec.md, 3.9 and 3.12.

## 1. Downloads list — `/`

Home screen with all statuses. History is grouped by day.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ [S] Sangria ①              ↓ 25.7 MiB/s      │
│                        3 downloading ②  [⚙]③ │
├──────────────────────────────────────────────┤
│ [⌕ Search by name            ⑤]         [⋮]⑥ │
│ [*All 12*|Active 6|Completed 5|Failed 1]     │
│ ⑦                                            │
│ In progress ⑧                                │
│ ┌──────────────────────────────────────────┐ │
│ │ (M) Cosmos Laundromat            [‖] [x] │ │
│ │     ◌ Preparing · Movies                 │ │
│ │ ░░░░░░░░░░░░░░░░░░░░▒▒▒▒▒▒▒▒▒▒▒▒▒▒░░░░░░ │ │
│ │ Fetching file list from peers    5 peers │ │
│ └──────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────┐ │
│ │ (H) blender-5.1.0-linux-x64…     [‖] [x] │ │
│ │     ↓ Downloading · Downloads            │ │
│ │ ██████████████████████████░░░░░░░░░░░░░░ │ │
│ │ 64%                           18.4 MiB/s │ │
│ │ 264.9 MiB of 412.6 MiB          9 s left │ │
│ └──────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────┐ │
│ │ (H) europe-latest.osm.pbf        [‖] [x] │ │
│ │     ◷ Queued · Downloads                 │ │
│ │ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │ │
│ │ Waiting for a free slot         31.4 GiB │ │
│ └──────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────┐ │
│ │ (H) debian-13.3.0-amd64…         [▷] [x] │ │
│ │     ‖ Paused · Disk images               │ │
│ │ ████████████████░░░░░░░░░░░░░░░░░░░░░░░░ │ │
│ │ 41%                                      │ │
│ │ 1.6 GiB of 3.7 GiB                       │ │
│ └──────────────────────────────────────────┘ │
│ Today ⑨                                      │
│ ┌──────────────────────────────────────────┐ │
│ │ (H) imagenet-sample-ann…         [↻] [x] │ │
│ │     ! Failed · Downloads · 13:58         │ │
│ │     Access denied. The link needs a      │ │
│ │     login or has expired.                │ │
│ │ ████████████████░░░░░░░░░░░░░░░░░░░░░░░░ │ │
│ │ 41%                                      │ │
│ │ 61.8 MiB of 148.2 MiB                    │ │
│ └──────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────┐ │
│ │ (H) ubuntu-26.04-desktop…            [x] │ │
│ │     ✓ Completed · 5.9 GiB ·              │ │
│ │     Disk images · 11:42                  │ │
│ └──────────────────────────────────────────┘ │
│                          ( + Add download )④ │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [S] Sangria ①                                           ↓ 25.7 MiB/s ②   [+ Add download]④  [⚙]③ │
│                                                      3 downloading                               │
├──────────────────────────────────────────────────────────────────────────────────────────────────┤
│ [*All 12*|Active 6|Completed 5|Failed 1]⑦  [⌕ Search by name ⑤                           ]  [⋮]⑥ │
│                                                                                                  │
│ In progress ⑧                                                                                    │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ (M) Cosmos Laundromat, First Cycle                                                   [‖] [x] │ │
│ │     ◌ Preparing · Movies                                                                     │ │
│ │ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒░░░░░░░░░░░░░░░░░░░░░░ │ │
│ │ Fetching file list from peers                                                        5 peers │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ (H) blender-5.1.0-linux-x64.tar.xz                                                   [‖] [x] │ │
│ │     ↓ Downloading · Downloads                                                                │ │
│ │ ███████████████████████████████████████████████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │ │
│ │ 64%  264.9 MiB of 412.6 MiB                                            18.4 MiB/s   9 s left │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────────┘ │
│ Today ⑨                                                                                          │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ (H) imagenet-sample-annotations-v2.zip                                               [↻] [x] │ │
│ │     ! Failed · Downloads · 13:58                                                             │ │
│ │     Access denied. The link needs a login or has expired.                                    │ │
│ │ ██████████████████████████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │ │
│ │ 41%  61.8 MiB of 148.2 MiB                                                                   │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ (H) ubuntu-26.04-desktop-amd64.iso                                                       [x] │ │
│ │     ✓ Completed · 5.9 GiB · Disk images · 11:42                                              │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Logo and name, link to `/` | AppHeader | UX-1 |
| 2 | Total speed and running downloads | AppHeader | DL-10 |
| 3 | Settings | AppHeader, IconButton | PWA-4 |
| 4 | Add download: floating on mobile, in the header on desktop, key `N` | AddButton | ADD-1, UX-3 |
| 5 | Search by name | SearchField | DL-8 |
| 6 | List actions menu | BulkActionsMenu | DL-7 |
| 7 | Filters with counts | FilterTabs | DL-8 |
| 8 | Unfinished downloads, newest first | DownloadGroup, DownloadCard, ProgressBar, StatusLabel | DL-1 to DL-6 |
| 9 | Finished downloads by day | DownloadGroup, DownloadCard | DL-1, DL-2 |

Mockups: [downloads-populated](mockups/downloads-populated.html), [downloads-loading](mockups/downloads-loading.html), [downloads-toasts](mockups/downloads-toasts.html)

## 2. List actions menu

Opens under the menu button, right-aligned. The rest of the screen is as in 1.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ [S] Sangria                ↓ 25.7 MiB/s      │
│                          3 downloading   [⚙] │
├──────────────────────────────────────────────┤
│ [⌕ Search by name             ]         [⋮]① │
│                     ┌──────────────────────┐ │
│                     │ ‖  Pause all         │ │
│                     │ ▷  Resume all        │ │
│                     ├──────────────────────┤ │
│                     │ ≡  Clear finished    │ │
│                     └──────────────────────┘ │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [S] Sangria                                                ↓ 25.7 MiB/s    [+ Add download]  [⚙] │
│                                                      3 downloading                               │
├──────────────────────────────────────────────────────────────────────────────────────────────────┤
│ [*All 12*|Active 6|Completed 5|Failed 1]   [⌕ Search by name                             ]  [⋮]① │
│                                                                         ┌──────────────────────┐ │
│                                                                         │ ‖  Pause all         │ │
│                                                                         │ ▷  Resume all        │ │
│                                                                         ├──────────────────────┤ │
│                                                                         │ ≡  Clear finished    │ │
│                                                                         └──────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Menu button and menu | BulkActionsMenu, Menu | DL-7 |
|  | Clear finished opens a confirmation (screen 10) | ConfirmDialog | UX-4 |

Mockups: [downloads-bulk-menu](mockups/downloads-bulk-menu.html), [clear-finished-confirm](mockups/clear-finished-confirm.html)

## 3. Empty list

No toolbar while there is nothing to filter.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ [S] Sangria                        Idle  [⚙] │
├──────────────────────────────────────────────┤
│                                              │
│                    ( ↓ )                     │
│                                              │
│              No downloads yet ①              │
│      Paste a link and Sangria downloads      │
│      the file to homeserver, even after      │
│             you close this app.              │
│                                              │
│                          ( + Add download )③ │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [S] Sangria                                                        Idle   [+ Add download]③  [⚙] │
├──────────────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                                  │
│                                              ( ↓ )                                               │
│                                                                                                  │
│                                        No downloads yet ①                                        │
│    Paste a link and Sangria downloads the file to homeserver, even after you close this app.     │
│                                                                                                  │
│                                        [+ Add download]②                                         │
│                                                                                                  │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Explanation | EmptyState | UX-6 |
| 2 | Button, from 640px only | EmptyState, Button | UX-6 |
| 3 | Add download | AddButton | ADD-1 |

Mockups: [downloads-empty](mockups/downloads-empty.html)

## 4. No results

Toolbar stays. The same layout is used for an empty filter tab.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ [S] Sangria                ↓ 25.7 MiB/s      │
│                          3 downloading   [⚙] │
├──────────────────────────────────────────────┤
│ [⌕ fedora                [×]]            [⋮] │
│ [*All 0*|Active 0|Completed 0|Failed 0]      │
│                                              │
│                    ( ⌕ )                     │
│                                              │
│        No downloads match “fedora” ①         │
│       Check the spelling or search in        │
│                all downloads.                │
│                                              │
│               [Clear search]②                │
│                                              │
│                           ( + Add download ) │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [S] Sangria                                                ↓ 25.7 MiB/s    [+ Add download]  [⚙] │
│                                                      3 downloading                               │
├──────────────────────────────────────────────────────────────────────────────────────────────────┤
│ [*All 0*|Active 0|Completed 0|Failed 0]   [⌕ fedora                                    [×]]  [⋮] │
│                                                                                                  │
│                                              ( ⌕ )                                               │
│                                                                                                  │
│                                  No downloads match “fedora” ①                                   │
│                          Check the spelling or search in all downloads.                          │
│                                                                                                  │
│                                         [Clear search]②                                          │
│                                                                                                  │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Title and advice | EmptyState | UX-6, DL-8 |
| 2 | One way out | Button | UX-6 |
|  | Filter variants: “Nothing is downloading”, “Nothing finished yet”, “No failed downloads”, each with “Show all downloads” | EmptyState | UX-6 |

Mockups: [downloads-no-results](mockups/downloads-no-results.html), [downloads-filter-empty](mockups/downloads-filter-empty.html)

## 5. Disconnected and engine states

Banner under the header. The last known list stays, dimmed (shown with `~`), bars frozen, buttons disabled.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ [S] Sangria                   Offline ①  [⚙] │
├──────────────────────────────────────────────┤
│ (!) Disconnected — retrying ②                │
│     Showing the last known list.             │
│     Controls are off until Sangria is        │
│     reachable again.                         │
├──────────────────────────────────────────────┤
│ [⌕ Search by name             ]        [~⋮~] │
│ [*All 12*|Active 6|Completed 5|Failed 1]     │
│ In progress ③                                │
│ ┌──────────────────────────────────────────┐ │
│ │ (H) blender-5.1.0-linux-x64…     [~] [~] │ │
│ │     ↓ Downloading · Downloads            │ │
│ │ ██████████████████████████░░░░░░░░░░░░░░ │ │
│ │ 64%                           18.4 MiB/s │ │
│ │ 264.9 MiB of 412.6 MiB          9 s left │ │
│ └──────────────────────────────────────────┘ │
│                          (~+ Add download~)④ │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [S] Sangria                                                 Offline ①   [~+ Add download~]④  [⚙] │
├──────────────────────────────────────────────────────────────────────────────────────────────────┤
│ (!) Disconnected — retrying ②                                                                    │
│     Showing the last known list. Controls are off until Sangria is reachable again.              │
├──────────────────────────────────────────────────────────────────────────────────────────────────┤
│ [*All 12*|Active 6|Completed 5|Failed 1]   [⌕ Search by name                            ]  [~⋮~] │
│ In progress ③                                                                                    │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ (H) blender-5.1.0-linux-x64.tar.xz                                                   [~] [~] │ │
│ │     ↓ Downloading · Downloads                                                                │ │
│ │ ███████████████████████████████████████████████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │ │
│ │ 64%  264.9 MiB of 412.6 MiB                                            18.4 MiB/s   9 s left │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Replaces speed and count: “Offline” or “Engine down” | AppHeader | DL-11 |
| 2 | Banner. Engine restarting: “Download engine restarting”. aria2 missing: “Download engine not available” | ConnectionBanner | DL-11, DMN-3 |
| 3 | Dimmed last known list; search, filters and details still work | `.stale` wrapper, DownloadCard | DL-11, PWA-2 |
| 4 | Disabled | AddButton | DL-11 |
|  | No known list: empty state “Cannot reach Sangria” instead of 3 | EmptyState | PWA-2 |

Mockups: [downloads-disconnected](mockups/downloads-disconnected.html), [downloads-engine-restarting](mockups/downloads-engine-restarting.html), [downloads-engine-unavailable](mockups/downloads-engine-unavailable.html), [downloads-never-connected](mockups/downloads-never-connected.html)

## 6. Download detail — `/downloads/:id`

A page below 1100px, a side panel beside the list from 1100px. At 640 to 1099px it is the mobile layout in a 640px column.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ [←]① Download details                        │
├──────────────────────────────────────────────┤
│ (H) blender-5.1.0-linux-x64.tar.xz           │
│     ↓ Downloading ②                          │
│                                              │
│ 64.2%                 264.9 MiB of 412.6 MiB │
│ ████████████████████████████░░░░░░░░░░░░░░░░ │
│ ████████████████████████████░░░░░░░░░░░░░░░░ │
│ ③                                            │
│ Speed        Time left    Connections        │
│ 18.4 MiB/s   9 s          8        ④         │
│                                              │
│ [ ‖ Pause    ]⑤  [ x Remove    ]⑤            │
├──────────────────────────────────────────────┤
│ Source link ⑥                                │
│ https://download.blender.org/            [⧉] │
│ release/Blender5.1/blender-5…                │
│ Saved to ⑦                                   │
│ /home/sam/Downloads/                     [⧉] │
│ blender-5.1.0-linux-x64.tar.xz               │
├──────────────────────────────────────────────┤
│ History ⑧                                    │
│ Added                           Today, 14:31 │
│ Started                         Today, 14:31 │
│ Finished                             Not yet │
│ Average speed                     17.9 MiB/s │
│ Type                                    HTTP │
│ Location                           Downloads │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [S] Sangria                                                ↓ 25.7 MiB/s    [+ Add download]  [⚙] │
│                                                      3 downloading                               │
├──────────────────────────────────────────────────────────────────────────────────────────────────┤
│ [*All 12*|Active 6|Completed 5|Failed 1]            ┌──────────────────────────────────────────┐ │
│ [⌕ Search by name               ]  [⋮]              │ Download details                    [×]① │ │
│                                                     │ (H) blender-5.1.0-linux-x64.tar.xz       │ │
│ In progress                                         │     ↓ Downloading ②                      │ │
│ ┌────────────────────────────────────────────────┐  │                                          │ │
│ │ (M) Cosmos Laundromat, First Cy…       [‖] [x] │  │ 64.2%             264.9 MiB of 412.6 MiB │ │
│ │     ◌ Preparing · Movies                       │  │ ██████████████████████████░░░░░░░░░░░░░░ │ │
│ │ ░░░░░░░░░░░░░░░░░░░░░░░▒▒▒▒▒▒▒▒▒▒▒▒▒▒░░░░░░░░░ │  │ ██████████████████████████░░░░░░░░░░░░░░ │ │
│ │ Fetching file list from peers          5 peers │  │ ③                                        │ │
│ └────────────────────────────────────────────────┘  │ Speed        Time left    Connections    │ │
│ ┌────────────────────────────────────────────────┐  │ 18.4 MiB/s   9 s          8        ④     │ │
│ │ (H) blender-5.1.0-linux-x64… ◀         [‖] [x] │  │                                          │ │
│ │     ↓ Downloading · Downloads                  │  │ [ ‖ Pause    ]⑤  [ x Remove    ]⑤        │ │
│ │ █████████████████████████████░░░░░░░░░░░░░░░░░ │  ├──────────────────────────────────────────┤ │
│ │ 64%  264.9 of 412.6 MiB             18.4 MiB/s │  │ Source link ⑥                            │ │
│ └────────────────────────────────────────────────┘  │ https://download.blender.org/        [⧉] │ │
│    ◀ = selected card, accent border ⑩               │ release/Blender5.1/blender-5…            │ │
│                                                     │ Saved to ⑦                               │ │
│                                                     │ /home/sam/Downloads/                 [⧉] │ │
│                                                     │ blender-5.1.0-linux-x64.tar.xz           │ │
│                                                     ├──────────────────────────────────────────┤ │
│                                                     │ History ⑧                                │ │
│                                                     │ Added                       Today, 14:31 │ │
│                                                     │ Started                     Today, 14:31 │ │
│                                                     │ Finished                         Not yet │ │
│                                                     │ Average speed                 17.9 MiB/s │ │
│                                                     │ Type                                HTTP │ │
│                                                     │ Location                       Downloads │ │
│                                                     └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Back arrow (page) or close (panel) | AppHeader page variant; panel header | UX-3, PWA-5 |
| 2 | Kind, name, status | DownloadDetail, StatusLabel | DL-3, DL-9 |
| 3 | Large bar with percent and bytes | ProgressBar `lg` | DL-2, DL-5 |
| 4 | Live figures; magnets show Peers and Seeders | DownloadDetail | DL-9 |
| 5 | Pause, Resume or Retry, and Remove | Button | DL-6 |
| 6 | Full link with copy | CopyRow | DL-9 |
| 7 | Full path with copy | CopyRow | DL-9 |
| 8 | Times and average speed | DetailRows | DL-9 |
| 10 | Card of the open download | DownloadCard `selected` | UX-3 |

Mockups: [detail-downloading](mockups/detail-downloading.html), [detail-preparing](mockups/detail-preparing.html), [detail-completed](mockups/detail-completed.html), [detail-not-found](mockups/detail-not-found.html)

## 7. Detail: failed, and multi-file torrent

Only the blocks that differ from 6. On desktop the same blocks are inside the 440px panel. Left: failed. Right: torrent.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐  ┌──────────────────────────────────────────────┐
│ [←] Download details                         │  │ [←] Download details                         │
├──────────────────────────────────────────────┤  ├──────────────────────────────────────────────┤
│ (H) imagenet-sample-annotations…             │  │ (M) Sintel (2010) 4K open movie              │
│     ! Failed                                 │  │     ↓ Downloading                            │
│ 41.7%                  61.8 MiB of 148.2 MiB │  │ 21.5%                     1.1 GiB of 5.2 GiB │
│ ██████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░ │  │ █████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
├──────────────────────────────────────────────┤  │ Speed      Time left  Peers  Seeders         │
│ ┌──────────────────────────────────────────┐ │  │ 6.2 MiB/s  12 min     23     14              │
│ │ (!) Access denied. The link needs a      │ │  │ [ ‖ Pause    ]   [ x Remove    ]             │
│ │     login or has expired. ①              │ │  ├──────────────────────────────────────────────┤
│ │     Error code 24: Authorization         │ │  │ Files (5) ④                                  │
│ │     failed (HTTP 403). ②                 │ │  │ sintel-2160p.mkv                     4.9 GiB │
│ └──────────────────────────────────────────┘ │  │ ███████░░░░░░░░░░░░░░░░░░░░░░░░░░░       20% │
│ [ ↻ Retry    ]③  [ x Remove    ]             │  │ sintel-2160p.en.srt                  4.2 KiB │
└──────────────────────────────────────────────┘  │ ██████████████████████████████████      Done │
                                                  │ Audio/sintel-soundtrack.flac       312.4 MiB │
                                                  │ ███████████░░░░░░░░░░░░░░░░░░░░░░░       31% │
                                                  └──────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Reason in plain words | Notice `danger` | UX-4, DL-2 |
| 2 | Raw code and message, only here | Notice | DL-9, UX-4 |
| 3 | Retry is the primary button | Button | DL-6 |
| 4 | Files with size and progress | FileList | DL-9 |

Mockups: [detail-failed](mockups/detail-failed.html), [detail-torrent](mockups/detail-torrent.html)

## 8. Add download, step 1 — `/?add=1`

Bottom sheet on mobile, 600px modal on desktop, over the dimmed list. First: clipboard not readable. Second: link found in the clipboard. Third: batch with one bad line.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐  ┌──────────────────────────────────────────────┐  ┌──────────────────────────────────────────────┐
│ Add download                            [×]① │  │ Add download                            [×]① │  │ Add download                             [×] │
│                                              │  │                                              │  │                                              │
│ Links                             [⎘ Paste]② │  │ Links            {⎘ From clipboard} [Clear]⑤ │  │ Links                                        │
│ ┌──────────────────────────────────────────┐ │  │ ┌──────────────────────────────────────────┐ │  │ ┌──────────────────────────────────────────┐ │
│ │ https://example.com/file.zip             │ │  │ │ https://releases.ubuntu.com/26.04        │ │  │ │ https://releases.ubuntu.com/26.0…        │ │
│ │                                          │ │  │ │ /ubuntu-26.04-desktop-amd64.iso          │ │  │ │ https://download.blender.org/rel…        │ │
│ │                                          │ │  │ │                                          │ │  │ │ see attached notes from friday           │ │
│ └──────────────────────────────────────────┘ │  │ └──────────────────────────────────────────┘ │  │ │ magnet:?xt=urn:btih:08ada5a7a618…        │ │
│ ③                                            │  │ ③                                            │  │ └──────────────────────────────────────────┘ │
│ One link per line, up to 50. HTTP,           │  │ One link per line, up to 50. HTTP,           │  │ One link per line, up to 50. HTTP,           │
│ HTTPS, FTP, SFTP and magnet links.           │  │ HTTPS, FTP, SFTP and magnet links.           │  │ HTTPS, FTP, SFTP and magnet links.           │
├──────────────────────────────────────────────┤  ├──────────────────────────────────────────────┤  │ 3 valid, 1 not valid ⑥                       │
│ [ Cancel ]   [~Show preview~]④               │  │ [ Cancel ]   [ Show preview ]④               │  │ ┌──────────────────────────────────────────┐ │
└──────────────────────────────────────────────┘  └──────────────────────────────────────────────┘  │ │ (!) Line 3: Not a link ⑦                 │ │
                                                                                                    │ │     see attached notes from friday       │ │
                                                                                                    │ └──────────────────────────────────────────┘ │
                                                                                                    ├──────────────────────────────────────────────┤
                                                                                                    │ [ Cancel ]   [ Show preview ]                │
                                                                                                    └──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
            ┌──────────────────────────────────────────────────────────────────────────┐
            │ Add download                                                        [×]① │
            │                                                                          │
            │ Links                                        {⎘ From clipboard} [Clear]⑤ │
            │ ┌──────────────────────────────────────────────────────────────────────┐ │
            │ │ https://releases.ubuntu.com/26.04/ubuntu-26.04-desktop-amd64.iso     │ │
            │ │                                                                      │ │
            │ │                                                                      │ │
            │ │                                                                      │ │
            │ └──────────────────────────────────────────────────────────────────────┘ │
            │ ③                                                                        │
            │ One link per line, up to 50. HTTP, HTTPS, FTP, SFTP and magnet links.    │
            ├──────────────────────────────────────────────────────────────────────────┤
            │                                            [ Cancel ]  [ Show preview ]④ │
            └──────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Title and close | Dialog | UX-3 |
| 2 | Paste button, only when the clipboard cannot be read | LinkInput | ADD-3 |
| 3 | Link field | LinkInput | ADD-2, ADD-4 |
| 4 | Show preview; disabled without a valid line | Button | ADD-5 |
| 5 | Badge and Clear | LinkInput | ADD-3 |
| 6 | Counts | LinkInput | ADD-4 |
| 7 | Rejected line with its reason | InvalidLineList | ADD-4 |

Mockups: [add-empty-paste](mockups/add-empty-paste.html), [add-empty](mockups/add-empty.html), [add-from-clipboard](mockups/add-from-clipboard.html), [add-batch-invalid](mockups/add-batch-invalid.html)

## 9. Add download, step 2: previews

First: probing. Second: ready, with the rejected line. Third: failed. With a single link there is no “Save all to” and no footer; the card shows the location chips itself (see 9b).

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐  ┌──────────────────────────────────────────────┐  ┌──────────────────────────────────────────────┐
│ [←] Preview                             [×]① │  │ [←] Preview                              [×] │  │ [←] Preview                              [×] │
│                                              │  │                                              │  │                                              │
│ Save all to ②                                │  │ Save all to ②                                │  │ ┌──────────────────────────────────────────┐ │
│ (*↓ Downloads*) (▤ Movies) (♪ Music)         │  │ (*↓ Downloads*) (▤ Movies) (♪ Music)         │  │ │ (!) toolkit-2.4.zip                  [×] │ │
│ (▣ Disk images) (▭ Other…)                   │  │ (▣ Disk images) (▭ Other…)                   │  │ │     https://releases.example…            │ │
│ ┌──────────────────────────────────────────┐ │  │ ┌──────────────────────────────────────────┐ │  │ │ ┌──────────────────────────────────────┐ │ │
│ │ (H) ubuntu-26.04-desktop…           [×]③ │ │  │ │ (H) ubuntu-26.04-des…            [✎]⑥[×] │ │  │ │ │ (!) File not found. The link         │ │ │
│ │     HTTP · releases.ubuntu.com           │ │  │ │     5.9 GiB · HTTP ·                     │ │  │ │ │     may be old or mistyped. ⑩        │ │ │
│ │     ▒▒▒▒▒▒▒▒▒▒                           │ │  │ │     releases.ubuntu.com                  │ │  │ │ └──────────────────────────────────────┘ │ │
│ │     ◌ Looking up file details…           │ │  │ │ Save to ↓ Downloads            [Change]⑦ │ │  │ │ Save to ↓ Downloads             [Change] │ │
│ └──────────────────────────────────────────┘ │  │ │ [       ↓ Start download      ]⑧         │ │  │ │ [ Start anyway ]⑪ [ ↻ Retry ]⑪           │ │
│ ┌──────────────────────────────────────────┐ │  │ └──────────────────────────────────────────┘ │  │ └──────────────────────────────────────────┘ │
│ │ (M) Sintel (2010) 4K op…             [×] │ │  │ ┌──────────────────────────────────────────┐ │  └──────────────────────────────────────────────┘
│ │     Unknown size · Magnet                │ │  │ │ (M) Sintel (2010) 4K op…             [×] │ │
│ │     ◌ 12 peers found · 0:34              │ │  │ │     5.2 GiB · Magnet · 5 files           │ │
│ │       elapsed ④                          │ │  │ │ sintel-2160p.mkv                 4.9 GiB │ │
│ │     ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒                    │ │  │ │ sintel-2160p.en.srt              4.2 KiB │ │
│ └──────────────────────────────────────────┘ │  │ │ sintel-soundtrack.flac         312.4 MiB │ │
├──────────────────────────────────────────────┤  │ │ and 2 more files ⑨                       │ │
│ 0 of 2 ready                  [~Start all~]⑤ │  │ │ Save to ▤ Movies                [Change] │ │
└──────────────────────────────────────────────┘  │ │ [       ↓ Start download      ]          │ │
                                                  │ └──────────────────────────────────────────┘ │
                                                  │ Not added                                    │
                                                  │ ┌──────────────────────────────────────────┐ │
                                                  │ │ (!) Line 3: Not a link                   │ │
                                                  │ │     see attached notes from friday       │ │
                                                  │ └──────────────────────────────────────────┘ │
                                                  ├──────────────────────────────────────────────┤
                                                  │ 2 of 2 ready                  [ Start all ]⑤ │
                                                  └──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
            ┌──────────────────────────────────────────────────────────────────────────┐
            │ [←] Preview                                                         [×]① │
            │                                                                          │
            │ Save all to ②                                                            │
            │ (*↓ Downloads*) (▤ Movies) (♪ Music) (▣ Disk images) (▭ Other…)          │
            │ ┌──────────────────────────────────────────────────────────────────────┐ │
            │ │ (H) ubuntu-26.04-desktop-amd64.iso                         [✎]⑥ [×]③ │ │
            │ │     5.9 GiB · HTTP · releases.ubuntu.com                             │ │
            │ │ Save to ↓ Downloads                                        [Change]⑦ │ │
            │ │ [                     ↓ Start download                     ]⑧        │ │
            │ └──────────────────────────────────────────────────────────────────────┘ │
            │ ┌──────────────────────────────────────────────────────────────────────┐ │
            │ │ (M) Sintel (2010) 4K open movie                                  [×] │ │
            │ │     5.2 GiB · Magnet · 5 files                                       │ │
            │ │ sintel-2160p.mkv                                             4.9 GiB │ │
            │ │ sintel-2160p.en.srt                                          4.2 KiB │ │
            │ │ sintel-soundtrack.flac                                     312.4 MiB │ │
            │ │ and 2 more files ⑨                                                   │ │
            │ │ Save to ▤ Movies                                            [Change] │ │
            │ │ [                     ↓ Start download                     ]         │ │
            │ └──────────────────────────────────────────────────────────────────────┘ │
            ├──────────────────────────────────────────────────────────────────────────┤
            │ 2 of 2 ready                                              [ Start all ]⑤ │
            └──────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Back to the links, close | Dialog | ADD-10 |
| 2 | Location for all | LocationChips | ADD-8, LOC-6 |
| 3 | Cancel one preview | PreviewCard | ADD-10 |
| 4 | Peers and elapsed time | PreviewCard `probing` | ADD-5, ADD-6 |
| 5 | Ready count and Start all | AddDialog | ADD-8 |
| 6 | Edit the file name, HTTP and FTP only | PreviewCard | ADD-11 |
| 7 | Own location for this item | PreviewCard, LocationChips | ADD-8 |
| 8 | Start this one | Button | ADD-9 |
| 9 | First files of the magnet | PreviewCard | ADD-5 |
| 10 | Reason | Notice `danger` | ADD-7 |
| 11 | Start anyway, Retry | Button | ADD-7 |

Mockups: [add-probing](mockups/add-probing.html), [add-probing-slow-magnet](mockups/add-probing-slow-magnet.html), [add-previews-ready](mockups/add-previews-ready.html), [add-preview-failed](mockups/add-preview-failed.html)

## 9b. One preview, and its special cases

First: duplicate hint (1), one-off folder (2) and refused start (3), drawn together to save space; they appear independently. Second: renaming with an error. The desktop drawing is the plain case.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐  ┌──────────────────────────────────────────────┐
│ [←] Preview                              [×] │  │ [←] Preview                              [×] │
│                                              │  │                                              │
│ ┌──────────────────────────────────────────┐ │  │ ┌──────────────────────────────────────────┐ │
│ │ (H) ubuntu-26.04-des…            [✎] [×] │ │  │ │ (H) ubuntu-26.04-desktop…            [×] │ │
│ │     5.9 GiB · HTTP ·                     │ │  │ │     5.9 GiB · HTTP ·                     │ │
│ │     releases.ubuntu.com                  │ │  │ │     releases.ubuntu.com                  │ │
│ │ ┌──────────────────────────────────────┐ │ │  │ │ File name ④                              │ │
│ │ │ (!) This link is already in          │ │ │  │ │ [ubuntu/26.04-desktop…] [~Done~]         │ │
│ │ │     your list and not                │ │ │  │ │ (!) A file name cannot contain           │ │
│ │ │     finished. You can still          │ │ │  │ │     / or \                               │ │
│ │ │     start it again. ①                │ │ │  │ │ Save to                                  │ │
│ │ └──────────────────────────────────────┘ │ │  │ │ (↓ Downloads) (▤ Movies)                 │ │
│ │ Save to                                  │ │  │ │ (♪ Music) (*▣ Disk images*)              │ │
│ │ (↓ Downloads) (▤ Movies)                 │ │  │ │ (▭ Other…)                               │ │
│ │ (♪ Music) (▣ Disk images)                │ │  │ │ [      ~↓ Start download~     ]          │ │
│ │ (*▭ /mnt/media/Talks/2026*)②             │ │  │ └──────────────────────────────────────────┘ │
│ │ (▭ Other…)                               │ │  └──────────────────────────────────────────────┘
│ │ ┌──────────────────────────────────────┐ │ │
│ │ │ (!) Sangria cannot save to           │ │ │
│ │ │     /mnt/media/Talks/2026. … ③       │ │ │
│ │ └──────────────────────────────────────┘ │ │
│ │ [       ↓ Start download      ]          │ │
│ └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
            ┌──────────────────────────────────────────────────────────────────────────┐
            │ [←] Preview                                                          [×] │
            │                                                                          │
            │ ┌──────────────────────────────────────────────────────────────────────┐ │
            │ │ (H) ubuntu-26.04-desktop-amd64.iso                           [✎] [×] │ │
            │ │     5.9 GiB · HTTP · releases.ubuntu.com                             │ │
            │ │ Save to                                                              │ │
            │ │ (↓ Downloads) (▤ Movies) (♪ Music) (*▣ Disk images*) (▭ Other…)      │ │
            │ │ [                     ↓ Start download                     ]         │ │
            │ └──────────────────────────────────────────────────────────────────────┘ │
            └──────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Duplicate hint | Notice `warning` | ADD-12 |
| 2 | One-off folder as an extra chip | LocationChips | LOC-6 |
| 3 | Start refused; no download is created | Notice `danger` | LOC-7 |
| 4 | File name field | PreviewCard `renaming` | ADD-11 |

Mockups: [add-preview-single](mockups/add-preview-single.html), [add-preview-magnet](mockups/add-preview-magnet.html), [add-preview-rename](mockups/add-preview-rename.html), [add-preview-duplicate](mockups/add-preview-duplicate.html), [add-start-failed](mockups/add-start-failed.html), [add-one-off-location](mockups/add-one-off-location.html)

## 10. Confirmations

Mobile: an unfinished download. Desktop: a completed download. “Clear finished downloads?” and “Delete location “{name}”?” use the same frame without the checkbox.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ Remove download? ①                           │
│                                              │
│ “blender-5.1.0-linux-x64.tar.xz” is          │
│ not finished. Removing it stops the          │
│ download.                                    │
│                                              │
│ [x] Also delete partial files ②              │
│     Deletes 264.9 MiB from /home/sam/        │
│     Downloads. This cannot be undone.        │
│                                              │
│ [      Remove and delete files      ]③       │
│ [              Cancel               ]        │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
                       ┌────────────────────────────────────────────────────┐
                       │ Remove download? ①                                 │
                       │                                                    │
                       │ “ubuntu-26.04-desktop-amd64.iso” will be           │
                       │ removed from the list.                             │
                       │                                                    │
                       │ [ ] Also delete downloaded files ②                 │
                       │     Files stay in /home/sam/Images.                │
                       │                                                    │
                       │                            [ Cancel ]  [ Remove ]③ │
                       └────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Question | ConfirmDialog | UX-4 |
| 2 | Delete files: on for unfinished and failed, off for completed | ConfirmDialog, Checkbox | DL-6 |
| 3 | Red button; its text follows the checkbox | Button `danger` | DL-6, UX-4 |

Mockups: [remove-confirm-unfinished](mockups/remove-confirm-unfinished.html), [remove-confirm-completed](mockups/remove-confirm-completed.html), [clear-finished-confirm](mockups/clear-finished-confirm.html), [locations-delete-confirm](mockups/locations-delete-confirm.html)

## 11. Folder browser

Replaces the content of the dialog that opened it. Drawn as opened from “Other…”; from the location form, region 9 is absent.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ [←] Choose a folder                      [×] │
│                                              │
│ Folder path on homeserver ①                  │
│ [/mnt/media/Talks              ] [Go]        │
│ Shortcuts ②                                  │
│ (⌂ Home)(↓ Downloads)(▤ Movies)(♪ Mus→       │
│ ┌──────────────────────────────────────────┐ │
│ │ [↰]③ … › mnt › media › *Talks*④          │ │
│ ├──────────────────────────────────────────┤ │
│ │ [+ New folder]⑤ Show hidden (o  )⑥       │ │
│ ├──────────────────────────────────────────┤ │
│ │ ▭ 2024                                 › │ │
│ │ ▭ 2025  ⑦                              › │ │
│ │ ▭ 2026                                 › │ │
│ └──────────────────────────────────────────┘ │
├──────────────────────────────────────────────┤
│ Selected folder ⑧                            │
│ /mnt/media/Talks                             │
│ [x] Save as location ⑨                       │
│ Location name                                │
│ [Talks                              ]        │
│ [         Use this folder         ]⑩         │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
      ┌──────────────────────────────────────────────────────────────────────────────────────┐
      │ [←] Choose a folder                                                              [×] │
      │                                                                                      │
      │ Folder path on homeserver ①                                                          │
      │ [/mnt/media/Talks                                                             ] [Go] │
      │ Shortcuts ②         ┌────────────────────────────────────────────────────────────┐   │
      │ ⌂ Home              │ [↰]③ Computer › mnt › media › *Talks*④                     │   │
      │ ↓ Downloads         ├────────────────────────────────────────────────────────────┤   │
      │ ▤ Movies            │ [+▭ New folder]⑤                        Show hidden (o  )⑥ │   │
      │ ♪ Music             ├────────────────────────────────────────────────────────────┤   │
      │ ▣ Disk images       │ ▭ 2024                                                   › │   │
      │ ⛁ media             │ ▭ 2025  ⑦                                                › │   │
      │ ⛁ backup            │ ▭ 2026                                                   › │   │
      │                     │                                                            │   │
      │                     │                                                            │   │
      │                     └────────────────────────────────────────────────────────────┘   │
      ├──────────────────────────────────────────────────────────────────────────────────────┤
      │ Selected folder ⑧                                                                    │
      │ /mnt/media/Talks                                                                     │
      │ [x] Save as location ⑨                                                               │
      │ Location name                                                                        │
      │ [Talks                                  ]                       [ Use this folder ]⑩ │
      └──────────────────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Typed or pasted path. Errors under the field, for example “This folder does not exist.” | FolderBrowser | LOC-3, LOC-4 |
| 2 | Home, saved locations, volumes | FolderShortcuts (part of FolderBrowser) | LOC-3 |
| 3 | Up one level | IconButton | LOC-3 |
| 4 | Breadcrumbs | Breadcrumbs (part of FolderBrowser) | LOC-3 |
| 5 | New folder: shows a name field and Create above the list | FolderBrowser | LOC-3 |
| 6 | Show hidden | Switch | LOC-3 |
| 7 | Folders only | FolderBrowser | LOC-3 |
| 8 | The open folder is the selected one. Not writable: error here, button disabled | FolderBrowser | LOC-4 |
| 9 | Save as location, with a name | Checkbox, Field | LOC-6 |
| 10 | Use this folder | Button | LOC-3 |

Mockups: [folder-browser](mockups/folder-browser.html), [folder-browser-one-off](mockups/folder-browser-one-off.html), [folder-browser-new-folder](mockups/folder-browser-new-folder.html), [folder-browser-not-found](mockups/folder-browser-not-found.html), [folder-browser-not-writable](mockups/folder-browser-not-writable.html)

## 12. Locations — `/locations`

Mobile drawing has the More menu beside it. Desktop content is a 640px column.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ [←] Download locations                       │
├──────────────────────────────────────────────┤
│ Folders on homeserver that you can           │  More menu ②:
│ pick when you add a download.                │  ┌──────────────────────┐
│ ┌──────────────────────────────────────────┐ │  │ ☆  Make default      │
│ │ (↓) Downloads {Default}①            [⋮]② │ │  │ ✎  Edit location     │
│ │     /home/sam/Downloads                  │ │  │ ↑  Move up           │
│ ├──────────────────────────────────────────┤ │  │ ↓  Move down         │
│ │ (▤) Movies                           [⋮] │ │  ├──────────────────────┤
│ │     /mnt/media/Movies                    │ │  │ x  Delete            │
│ │     (!) Folder missing or not            │ │  └──────────────────────┘
│ │     writable ③                           │ │
│ ├──────────────────────────────────────────┤ │
│ │ (♪) Music                            [⋮] │ │
│ │     /mnt/media/Music                     │ │
│ └──────────────────────────────────────────┘ │
│ [+ Add location]④                            │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
            ┌──────────────────────────────────────────────────────────────────────────┐
            │ [←] Download locations                                                   │
            ├──────────────────────────────────────────────────────────────────────────┤
            │ Folders on homeserver that you can pick when you add a download.         │
            │ ┌──────────────────────────────────────────────────────────────────────┐ │
            │ │ (↓) Downloads {Default}①                             [~↑~] [↓]⑤ [⋮]② │ │
            │ │     /home/sam/Downloads                                              │ │
            │ ├──────────────────────────────────────────────────────────────────────┤ │
            │ │ (▤) Movies                                               [↑] [↓] [⋮] │ │
            │ │     /mnt/media/Movies                                                │ │
            │ │     (!) Folder missing or not writable ③                             │ │
            │ ├──────────────────────────────────────────────────────────────────────┤ │
            │ │ (♪) Music                                              [↑] [~↓~] [⋮] │ │
            │ │     /mnt/media/Music                                                 │ │
            │ └──────────────────────────────────────────────────────────────────────┘ │
            │ [+ Add location]④                                                        │
            └──────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Default marker | LocationRow | LOC-2 |
| 2 | Make default, edit, move, delete | Menu | LOC-5 |
| 3 | Folder is missing or not writable | LocationRow | LOC-7 |
| 4 | Add location | Button, LocationForm | LOC-1 |
| 5 | Reorder buttons, from 640px; on mobile in the menu | IconButton | LOC-5 |
|  | One location only: info box “Add more places to save to”; Delete is disabled | Notice | UX-6, LOC-5 |

Mockups: [locations-list](mockups/locations-list.html), [locations-menu](mockups/locations-menu.html), [locations-unavailable](mockups/locations-unavailable.html), [locations-only-default](mockups/locations-only-default.html)

## 13. Location form

Dialog for adding and editing. Errors appear under their field.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ Edit location                            [×] │
│                                              │
│ Name ①                                       │
│ [Movies                             ]        │
│ Folder ②                                     │
│ [/mnt/media/Movies   ] [▭ Browse…]           │
│ Icon ③                                       │
│ [▭] [↓] [*▤*] [▢] [♪] [▨]                    │
│ [□] [≡] [▣] [◈] [▧] [⛁]                      │
│ Use as default location               (o  )④ │
│ New downloads are saved here unless          │
│ you pick another location.                   │
├──────────────────────────────────────────────┤
│ [   Cancel   ]    [    Save    ]             │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
            ┌──────────────────────────────────────────────────────────────────────────┐
            │ Edit location                                                        [×] │
            │                                                                          │
            │ Name ①                                                                   │
            │ [Movies                                                                ] │
            │ Folder ②                                                                 │
            │ [/mnt/media/Movies                                         ] [▭ Browse…] │
            │ Icon ③                                                                   │
            │ [▭] [↓] [*▤*] [▢] [♪] [▨] [□] [≡] [▣] [◈] [▧] [⛁]                        │
            │ Use as default location                                           (o  )④ │
            │ New downloads are saved here unless you pick another location.           │
            ├──────────────────────────────────────────────────────────────────────────┤
            │                                                     [ Cancel ]  [ Save ] │
            └──────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | 1 to 40 characters, unique | LocationForm, Field | LOC-1 |
| 2 | Read-only path; Browse… opens the folder browser | LocationForm | LOC-3, LOC-4 |
| 3 | 12 icons | IconPicker | LOC-1 |
| 4 | Default switch | Switch | LOC-5 |

Mockups: [locations-form-edit](mockups/locations-form-edit.html), [locations-form-errors](mockups/locations-form-errors.html)

## 14. Settings and About — `/settings`

A 640px column on desktop.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ [←] Settings                                 │
├──────────────────────────────────────────────┤
│ Notifications                                │
│ ┌──────────────────────────────────────────┐ │
│ │ Notify this device                (  *)① │ │
│ │ Get a message when a download            │ │
│ │ completes or fails, even when the        │ │
│ │ app is closed.                           │ │
│ │ [ Send test notification ]②              │ │
│ └──────────────────────────────────────────┘ │
│ Install app ③                                │
│ ┌──────────────────────────────────────────┐ │
│ │ Open Sangria from your home screen       │ │
│ │ or dock, in its own window.              │ │
│ │ [ Install app ]                          │ │
│ └──────────────────────────────────────────┘ │
│ Appearance ④                                 │
│ [  *System*  |    Dark    |   Light   ]      │
│ Storage                                      │
│ ┌──────────────────────────────────────────┐ │
│ │ ▭ Download locations ⑤        4 saved  › │ │
│ └──────────────────────────────────────────┘ │
│ About ⑥                                      │
│ ┌──────────────────────────────────────────┐ │
│ │ App version                        1.0.0 │ │
│ │ Daemon version                     1.0.0 │ │
│ │ Download engine           aria2 1.37.0 · │ │
│ │                                  Running │ │
│ │ Host                          homeserver │ │
│ └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
            ┌──────────────────────────────────────────────────────────────────────────┐
            │ [←] Settings                                                             │
            ├──────────────────────────────────────────────────────────────────────────┤
            │ Notifications                                                            │
            │ ┌──────────────────────────────────────────────────────────────────────┐ │
            │ │ Notify this device                                            (  *)① │ │
            │ │ Get a message when a download completes or fails, even when the app  │ │
            │ │ is closed.                                                           │ │
            │ │ [ Send test notification ]②                                          │ │
            │ └──────────────────────────────────────────────────────────────────────┘ │
            │ Install app ③                                                            │
            │ ┌──────────────────────────────────────────────────────────────────────┐ │
            │ │ Open Sangria from your home screen or dock, in its own window.       │ │
            │ │ [ Install app ]                                                      │ │
            │ └──────────────────────────────────────────────────────────────────────┘ │
            │ Appearance ④                                                             │
            │ [  *System*  |    Dark    |   Light   ]                                  │
            │ Storage                                                                  │
            │ ┌──────────────────────────────────────────────────────────────────────┐ │
            │ │ ▭ Download locations ⑤                                    4 saved  › │ │
            │ └──────────────────────────────────────────────────────────────────────┘ │
            │ About ⑥                                                                  │
            │ ┌──────────────────────────────────────────────────────────────────────┐ │
            │ │ App version                                                    1.0.0 │ │
            │ │ Daemon version                                                 1.0.0 │ │
            │ │ Download engine                               aria2 1.37.0 · Running │ │
            │ │ Host                                                      homeserver │ │
            │ └──────────────────────────────────────────────────────────────────────┘ │
            └──────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Notifications for this device. Not possible: switch disabled, with the reason below it (unsupported, blocked, or iOS not installed) | NotificationSettings, Switch, Notice | NTF-1, NTF-3, NTF-4 |
| 2 | Only when on | Button | NTF-1 |
| 3 | Button when the browser offers installation, else the steps for this browser (screen 15). Absent when installed | InstallSection | PWA-4, PWA-6 |
| 4 | Theme | ThemeChoice | PWA-4, UX-1 |
| 5 | Link to `/locations` | SettingsPage | LOC-1 |
| 6 | Versions, engine state, host | AboutSection | PWA-4 |
|  | `push.enabled = false`: the Notifications section is absent | NotificationSettings | NTF-7 |

Mockups: [settings-notifications-off](mockups/settings-notifications-off.html), [settings-notifications-waiting](mockups/settings-notifications-waiting.html), [settings-notifications-on](mockups/settings-notifications-on.html), [settings-notifications-unsupported](mockups/settings-notifications-unsupported.html), [settings-notifications-blocked](mockups/settings-notifications-blocked.html), [settings-push-disabled](mockups/settings-push-disabled.html)

## 15. Settings: iOS before installation, and install steps

Shows how a disabled notification switch and the install steps look. Other browsers get their own steps from `install.*`. The desktop drawing is an iPad in landscape.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ [←] Settings                                 │
├──────────────────────────────────────────────┤
│ Notifications                                │
│ ┌──────────────────────────────────────────┐ │
│ │ Notify this device               (~o  ~) │ │
│ │ Get a message when a download            │ │
│ │ completes or fails, even when the        │ │
│ │ app is closed.                           │ │
│ │ (i) On iPhone and iPad, add Sangria      │ │
│ │     to your Home Screen first. Then      │ │
│ │     turn on notifications in the         │ │
│ │     installed app. ①                     │ │
│ └──────────────────────────────────────────┘ │
│ Install app                                  │
│ ┌──────────────────────────────────────────┐ │
│ │ iPhone and iPad (Safari) ②               │ │
│ │ (1) Tap the Share button in          [⇪] │ │
│ │     Safari.                              │ │
│ │ (2) Choose “Add to Home Screen”.     [+] │ │
│ │ (3) Tap “Add”, then open Sangria         │ │
│ │     from your Home Screen.               │ │
│ └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
            ┌──────────────────────────────────────────────────────────────────────────┐
            │ [←] Settings                                                             │
            ├──────────────────────────────────────────────────────────────────────────┤
            │ Notifications                                                            │
            │ ┌──────────────────────────────────────────────────────────────────────┐ │
            │ │ Notify this device                                           (~o  ~) │ │
            │ │ Get a message when a download completes or fails, even when the app  │ │
            │ │ is closed.                                                           │ │
            │ │ (i) On iPhone and iPad, add Sangria to your Home Screen first.       │ │
            │ │     Then turn on notifications in the installed app. ①               │ │
            │ └──────────────────────────────────────────────────────────────────────┘ │
            │ Install app                                                              │
            │ ┌──────────────────────────────────────────────────────────────────────┐ │
            │ │ iPhone and iPad (Safari) ②                                           │ │
            │ │ (1) Tap the Share button in Safari.                              [⇪] │ │
            │ │ (2) Choose “Add to Home Screen”.                                 [+] │ │
            │ │ (3) Tap “Add”, then open Sangria from your Home Screen.              │ │
            │ └──────────────────────────────────────────────────────────────────────┘ │
            └──────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | Why the switch is disabled | Notice `info` | NTF-3 |
| 2 | Steps for this browser | InstallSection | PWA-4 |

Mockups: [settings-notifications-unsupported](mockups/settings-notifications-unsupported.html), [install-instructions](mockups/install-instructions.html)

## 16. Toasts and update prompt

Above the floating button on mobile, bottom right on desktop. The list behind is as in 1.

**Mobile (below 640px)**

```text
┌──────────────────────────────────────────────┐
│ [S] Sangria                ↓ 25.7 MiB/s      │
│                          3 downloading   [⚙] │
├──────────────────────────────────────────────┤
│    … list as in 1 …                          │
│                                              │
│ ┌──────────────────────────────────────────┐ │
│ │ (✓) Download complete ①       [View] [×] │ │
│ │     blender-5.1.0-linux-x64…             │ │
│ │     412.6 MiB                            │ │
│ └──────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────┐ │
│ │ (⟳) Update available ②                   │ │
│ │     Reload to use the new version.       │ │
│ │     Downloads keep running.              │ │
│ │                       [Later] [ Reload ] │ │
│ └──────────────────────────────────────────┘ │
│                           ( + Add download ) │
└──────────────────────────────────────────────┘
```

**Desktop (1280px)**

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [S] Sangria                                                ↓ 25.7 MiB/s    [+ Add download]  [⚙] │
│                                                      3 downloading                               │
├──────────────────────────────────────────────────────────────────────────────────────────────────┤
│    … list as in 1 …                                                                              │
│                                                                                                  │
│                                                   ┌────────────────────────────────────────────┐ │
│                                                   │ (✓) Download complete ①         [View] [×] │ │
│                                                   │     blender-5.1.0-linux-x64.tar.xz         │ │
│                                                   │     · 412.6 MiB                            │ │
│                                                   └────────────────────────────────────────────┘ │
│                                                   ┌────────────────────────────────────────────┐ │
│                                                   │ (⟳) Update available ②                     │ │
│                                                   │     Reload to use the new version.         │ │
│                                                   │     Downloads keep running.                │ │
│                                                   │                         [Later] [ Reload ] │ │
│                                                   └────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

| # | Region | Component | Requirements |
|---|---|---|---|
| 1 | In-app message on completion or failure; at most three | ToastRegion, Toast | NTF-5, UX-4 |
| 2 | New web app version | UpdatePrompt | PWA-3 |

Mockups: [downloads-toasts](mockups/downloads-toasts.html), [downloads-update-available](mockups/downloads-update-available.html)
