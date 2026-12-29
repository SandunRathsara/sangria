# Sangria design files

Design for the Sangria web app, made to be built from by people and by text-only models. Requirements: [requirements.md](../requirements.md). API: [api-contract.md](../api-contract.md).

| File | What it is |
|---|---|
| [design-spec.md](design-spec.md) | Written specification: tokens, components, motion, screens, flows, microcopy, formatting |
| [tokens.css](tokens.css) | CSS custom properties for both themes. Copy into the app unchanged |
| [icons.svg](icons.svg) | SVG sprite with every icon used (Lucide, ISC licence) |
| [wireframes.md](wireframes.md) | Text drawings of every screen, mobile and desktop, with callouts |
| [mockups/](mockups/) | 55 static HTML pages, one per state, with `mockup.css` |
| [screens/](screens/) | 162 PNG screenshots of the mockups |

## How to use these files

1. Read design-spec.md sections 1, 2, 3.0 and 10 once. For one component, read its entry in section 3 and open the mockup named there. You do not need the images.
2. Copy `tokens.css` unchanged. Copy the CSS section named in the component's entry from `mockups/mockup.css` into the component. Copy the markup from the mockup.
3. Take every visible text from design-spec.md section 8 by its key. Do not write new text. Sample data in the mockups (file names, sizes, `homeserver`, `/home/sam`) is not product text.
4. Do not invent colours, sizes, components or states. If something is missing, stop and ask.
5. In the mockups, the part of the page behind a dialog repeats the downloads list. Copy only from `<div class="dialog-layer">` on.
6. If files disagree: requirements.md, then api-contract.md, then `tokens.css` and `mockup.css`, then design-spec.md, then the mockup HTML, then wireframes.md, then the screenshots.

Open a mockup directly from disk. Press **T** to switch the theme, or add `?theme=light` to the address. Resize the window for the three layouts: below 640px, from 640px, from 1100px.

Screenshots are named `<mockup>.<mobile|desktop>.<dark|light>.png`: mobile is 390 × 844 at double density, desktop is 1280 × 800. Where content continues below the visible area there is also a `mobile-full` or `desktop-full` image made with a taller window. From 1100px the detail mockups show the side panel, so their desktop screenshots are the side-panel layout.

## Index

### Downloads list

| State | Mockup | Screenshots | Requirements | Svelte components |
|---|---|---|---|---|
| Downloads list with all six statuses, an unknown-size download and history grouped by day | [downloads-populated](mockups/downloads-populated.html) | [desktop-full dark](screens/downloads-populated.desktop-full.dark.png), [desktop dark](screens/downloads-populated.desktop.dark.png), [desktop light](screens/downloads-populated.desktop.light.png), [mobile-full dark](screens/downloads-populated.mobile-full.dark.png), [mobile dark](screens/downloads-populated.mobile.dark.png), [mobile light](screens/downloads-populated.mobile.light.png) | DL-1, DL-2, DL-3, DL-5, DL-6, DL-8, DL-10, ADD-1, UX-3 | AppHeader, ListToolbar, FilterTabs, SearchField, DownloadGroup, DownloadCard, ProgressBar, StatusLabel, AddButton |
| First load before the first server snapshot arrives | [downloads-loading](mockups/downloads-loading.html) | [desktop dark](screens/downloads-loading.desktop.dark.png), [mobile dark](screens/downloads-loading.mobile.dark.png) | PWA-2, REL-5 | AppHeader, ListToolbar, DownloadCardSkeleton |
| No downloads yet | [downloads-empty](mockups/downloads-empty.html) | [desktop dark](screens/downloads-empty.desktop.dark.png), [mobile dark](screens/downloads-empty.mobile.dark.png) | UX-6 | AppHeader, EmptyState, AddButton |
| Search without results | [downloads-no-results](mockups/downloads-no-results.html) | [desktop dark](screens/downloads-no-results.desktop.dark.png), [mobile dark](screens/downloads-no-results.mobile.dark.png) | DL-8, UX-6 | FilterTabs, SearchField, EmptyState |
| A filter tab with no entries (Failed shown; Active and Completed use the same layout with their own strings) | [downloads-filter-empty](mockups/downloads-filter-empty.html) | [desktop dark](screens/downloads-filter-empty.desktop.dark.png), [mobile dark](screens/downloads-filter-empty.mobile.dark.png) | DL-8, UX-6 | FilterTabs, EmptyState |
| Host or daemon unreachable: last known list dimmed, actions disabled | [downloads-disconnected](mockups/downloads-disconnected.html) | [desktop-full dark](screens/downloads-disconnected.desktop-full.dark.png), [desktop dark](screens/downloads-disconnected.desktop.dark.png), [mobile-full dark](screens/downloads-disconnected.mobile-full.dark.png), [mobile dark](screens/downloads-disconnected.mobile.dark.png) | DL-11, PWA-2 | ConnectionBanner, AppHeader, DownloadCard (stale) |
| Daemon reachable, aria2 engine down | [downloads-engine-restarting](mockups/downloads-engine-restarting.html) | [desktop-full dark](screens/downloads-engine-restarting.desktop-full.dark.png), [desktop dark](screens/downloads-engine-restarting.desktop.dark.png), [mobile-full dark](screens/downloads-engine-restarting.mobile-full.dark.png), [mobile dark](screens/downloads-engine-restarting.mobile.dark.png) | DL-11, DMN-3 | ConnectionBanner, AppHeader, DownloadCard (stale) |
| aria2 is missing or too old: list readable, starting and resuming disabled | [downloads-engine-unavailable](mockups/downloads-engine-unavailable.html) | [desktop-full dark](screens/downloads-engine-unavailable.desktop-full.dark.png), [desktop dark](screens/downloads-engine-unavailable.desktop.dark.png), [mobile-full dark](screens/downloads-engine-unavailable.mobile-full.dark.png), [mobile dark](screens/downloads-engine-unavailable.mobile.dark.png) | DL-11, DMN-3 | ConnectionBanner |
| Installed app opened offline with no known list | [downloads-never-connected](mockups/downloads-never-connected.html) | [desktop dark](screens/downloads-never-connected.desktop.dark.png), [mobile dark](screens/downloads-never-connected.mobile.dark.png) | DL-11, PWA-2 | ConnectionBanner, EmptyState |
| List actions menu open | [downloads-bulk-menu](mockups/downloads-bulk-menu.html) | [desktop-full dark](screens/downloads-bulk-menu.desktop-full.dark.png), [desktop dark](screens/downloads-bulk-menu.desktop.dark.png), [mobile-full dark](screens/downloads-bulk-menu.mobile-full.dark.png), [mobile dark](screens/downloads-bulk-menu.mobile.dark.png) | DL-7 | BulkActionsMenu, Menu |
| In-app toasts, and a card at the moment of completion | [downloads-toasts](mockups/downloads-toasts.html) | [desktop-full dark](screens/downloads-toasts.desktop-full.dark.png), [desktop dark](screens/downloads-toasts.desktop.dark.png), [mobile-full dark](screens/downloads-toasts.mobile-full.dark.png), [mobile dark](screens/downloads-toasts.mobile.dark.png) | NTF-5, DL-5, UX-4 | ToastRegion, Toast, DownloadCard (just completed) |
| A new web app version is ready | [downloads-update-available](mockups/downloads-update-available.html) | [desktop-full dark](screens/downloads-update-available.desktop-full.dark.png), [desktop dark](screens/downloads-update-available.desktop.dark.png), [mobile-full dark](screens/downloads-update-available.mobile-full.dark.png), [mobile dark](screens/downloads-update-available.mobile.dark.png) | PWA-3 | UpdatePrompt |

### Download detail

| State | Mockup | Screenshots | Requirements | Svelte components |
|---|---|---|---|---|
| HTTP download in progress (page below 1100 px, side panel from 1100 px) | [detail-downloading](mockups/detail-downloading.html) | [desktop-full dark](screens/detail-downloading.desktop-full.dark.png), [desktop dark](screens/detail-downloading.desktop.dark.png), [desktop light](screens/detail-downloading.desktop.light.png), [mobile-full dark](screens/detail-downloading.mobile-full.dark.png), [mobile dark](screens/detail-downloading.mobile.dark.png), [mobile light](screens/detail-downloading.mobile.light.png) | DL-9, DL-2, DL-5, DL-6, UX-3 | DownloadDetail, ProgressBar (lg), CopyRow, DetailRows |
| Multi-file torrent with per-file progress | [detail-torrent](mockups/detail-torrent.html) | [desktop-full dark](screens/detail-torrent.desktop-full.dark.png), [desktop dark](screens/detail-torrent.desktop.dark.png), [mobile-full dark](screens/detail-torrent.mobile-full.dark.png), [mobile dark](screens/detail-torrent.mobile.dark.png) | DL-9 | DownloadDetail, ProgressBar (lg), CopyRow, DetailRows, FileList |
| Magnet metadata being fetched | [detail-preparing](mockups/detail-preparing.html) | [desktop-full dark](screens/detail-preparing.desktop-full.dark.png), [desktop dark](screens/detail-preparing.desktop.dark.png), [mobile-full dark](screens/detail-preparing.mobile-full.dark.png), [mobile dark](screens/detail-preparing.mobile.dark.png) | DL-3, DL-9 | DownloadDetail, ProgressBar (lg), CopyRow, DetailRows |
| Failed download with reason, raw engine code and Retry | [detail-failed](mockups/detail-failed.html) | [desktop-full dark](screens/detail-failed.desktop-full.dark.png), [desktop dark](screens/detail-failed.desktop.dark.png), [mobile-full dark](screens/detail-failed.mobile-full.dark.png), [mobile dark](screens/detail-failed.mobile.dark.png) | DL-9, DL-6, UX-4 | DownloadDetail, ProgressBar (lg), CopyRow, DetailRows, Notice |
| Completed download | [detail-completed](mockups/detail-completed.html) | [desktop-full dark](screens/detail-completed.desktop-full.dark.png), [desktop dark](screens/detail-completed.desktop.dark.png), [mobile-full dark](screens/detail-completed.mobile-full.dark.png), [mobile dark](screens/detail-completed.mobile.dark.png) | DL-9, DL-2 | DownloadDetail, ProgressBar (lg), CopyRow, DetailRows |
| The id in the address is not in the list any more | [detail-not-found](mockups/detail-not-found.html) | [desktop-full dark](screens/detail-not-found.desktop-full.dark.png), [desktop dark](screens/detail-not-found.desktop.dark.png), [mobile dark](screens/detail-not-found.mobile.dark.png) | NTF-2 | EmptyState |

### Add download

| State | Mockup | Screenshots | Requirements | Svelte components |
|---|---|---|---|---|
| Clipboard could not be read: empty field with Paste button | [add-empty-paste](mockups/add-empty-paste.html) | [desktop dark](screens/add-empty-paste.desktop.dark.png), [mobile dark](screens/add-empty-paste.mobile.dark.png) | ADD-2, ADD-3 | AddDialog, LinkInput |
| Clipboard was readable but held no valid link: empty field, no Paste button, no message | [add-empty](mockups/add-empty.html) | [desktop dark](screens/add-empty.desktop.dark.png), [mobile dark](screens/add-empty.mobile.dark.png) | ADD-3 | AddDialog, LinkInput |
| One valid link prefilled from the clipboard | [add-from-clipboard](mockups/add-from-clipboard.html) | [desktop dark](screens/add-from-clipboard.desktop.dark.png), [mobile dark](screens/add-from-clipboard.mobile.dark.png) | ADD-3, ADD-13 | AddDialog, LinkInput |
| Four lines, one of them not a link | [add-batch-invalid](mockups/add-batch-invalid.html) | [desktop dark](screens/add-batch-invalid.desktop.dark.png), [mobile dark](screens/add-batch-invalid.mobile.dark.png) | ADD-4, ADD-2 | AddDialog, LinkInput, InvalidLineList |
| Previews loading: HTTP skeleton, and a magnet with peers and elapsed time | [add-probing](mockups/add-probing.html) | [desktop dark](screens/add-probing.desktop.dark.png), [mobile dark](screens/add-probing.mobile.dark.png) | ADD-5, ADD-6, ADD-10 | AddDialog, PreviewCard (probing), LocationChips |
| Magnet still without peers after 60 seconds | [add-probing-slow-magnet](mockups/add-probing-slow-magnet.html) | [desktop dark](screens/add-probing-slow-magnet.desktop.dark.png), [mobile dark](screens/add-probing-slow-magnet.mobile.dark.png) | ADD-6, ADD-10 | AddDialog, PreviewCard (probing, slow) |
| Batch with an HTTP and a magnet preview ready, plus the rejected line; shared location chips and Start all | [add-previews-ready](mockups/add-previews-ready.html) | [desktop-full dark](screens/add-previews-ready.desktop-full.dark.png), [desktop dark](screens/add-previews-ready.desktop.dark.png), [desktop light](screens/add-previews-ready.desktop.light.png), [mobile-full dark](screens/add-previews-ready.mobile-full.dark.png), [mobile dark](screens/add-previews-ready.mobile.dark.png), [mobile light](screens/add-previews-ready.mobile.light.png) | ADD-4, ADD-5, ADD-8, LOC-6 | AddDialog, PreviewCard (ready), LocationChips, InvalidLineList |
| One HTTP preview ready, with its own location chips | [add-preview-single](mockups/add-preview-single.html) | [desktop dark](screens/add-preview-single.desktop.dark.png), [mobile dark](screens/add-preview-single.mobile.dark.png) | ADD-5, ADD-8, ADD-9, LOC-6 | AddDialog, PreviewCard (ready), LocationChips |
| File name being edited, with a validation error | [add-preview-rename](mockups/add-preview-rename.html) | [desktop dark](screens/add-preview-rename.desktop.dark.png), [mobile dark](screens/add-preview-rename.mobile.dark.png) | ADD-11 | PreviewCard (editing name) |
| One magnet preview ready with its first files | [add-preview-magnet](mockups/add-preview-magnet.html) | [desktop dark](screens/add-preview-magnet.desktop.dark.png), [mobile dark](screens/add-preview-magnet.mobile.dark.png) | ADD-5, ADD-6 | PreviewCard (ready, magnet) |
| Failed probe with Retry and Start anyway | [add-preview-failed](mockups/add-preview-failed.html) | [desktop dark](screens/add-preview-failed.desktop.dark.png), [mobile dark](screens/add-preview-failed.mobile.dark.png) | ADD-7 | PreviewCard (failed), Notice |
| The same link is already in an unfinished download | [add-preview-duplicate](mockups/add-preview-duplicate.html) | [desktop dark](screens/add-preview-duplicate.desktop.dark.png), [mobile dark](screens/add-preview-duplicate.mobile.dark.png) | ADD-12 | PreviewCard (duplicate hint), Notice |
| Start refused because the location folder is missing | [add-start-failed](mockups/add-start-failed.html) | [desktop dark](screens/add-start-failed.desktop.dark.png), [mobile dark](screens/add-start-failed.mobile.dark.png) | LOC-7, UX-4 | PreviewCard (start error), Notice |
| A one-off folder chosen with “Other…” is selected as an extra chip | [add-one-off-location](mockups/add-one-off-location.html) | [desktop dark](screens/add-one-off-location.desktop.dark.png), [mobile dark](screens/add-one-off-location.mobile.dark.png) | LOC-6 | LocationChips (one-off) |

### Folder browser

| State | Mockup | Screenshots | Requirements | Svelte components |
|---|---|---|---|---|
| Folder browser at the home directory | [folder-browser](mockups/folder-browser.html) | [desktop dark](screens/folder-browser.desktop.dark.png), [mobile dark](screens/folder-browser.mobile.dark.png) | LOC-3 | FolderBrowser, Breadcrumbs, FolderShortcuts |
| Opened from “Other…”, with Save as location switched on | [folder-browser-one-off](mockups/folder-browser-one-off.html) | [desktop dark](screens/folder-browser-one-off.desktop.dark.png), [mobile-full dark](screens/folder-browser-one-off.mobile-full.dark.png), [mobile dark](screens/folder-browser-one-off.mobile.dark.png) | LOC-6, LOC-3 | FolderBrowser (one-off) |
| Creating a folder in an empty directory | [folder-browser-new-folder](mockups/folder-browser-new-folder.html) | [desktop dark](screens/folder-browser-new-folder.desktop.dark.png), [mobile dark](screens/folder-browser-new-folder.mobile.dark.png) | LOC-3, LOC-4 | FolderBrowser (new folder) |
| Typed path does not exist; the last folder stays open | [folder-browser-not-found](mockups/folder-browser-not-found.html) | [desktop dark](screens/folder-browser-not-found.desktop.dark.png), [mobile dark](screens/folder-browser-not-found.mobile.dark.png) | LOC-3, LOC-4 | FolderBrowser (path error) |
| Folder can be opened but not written to | [folder-browser-not-writable](mockups/folder-browser-not-writable.html) | [desktop dark](screens/folder-browser-not-writable.desktop.dark.png), [mobile dark](screens/folder-browser-not-writable.mobile.dark.png) | LOC-4 | FolderBrowser (not writable) |

### Locations

| State | Mockup | Screenshots | Requirements | Svelte components |
|---|---|---|---|---|
| Saved locations with the default marker | [locations-list](mockups/locations-list.html) | [desktop dark](screens/locations-list.desktop.dark.png), [mobile dark](screens/locations-list.mobile.dark.png) | LOC-1, LOC-2, LOC-5 | LocationsManager, LocationRow |
| Actions for one location | [locations-menu](mockups/locations-menu.html) | [desktop dark](screens/locations-menu.desktop.dark.png), [mobile dark](screens/locations-menu.mobile.dark.png) | LOC-5 | LocationsManager, Menu |
| A location whose folder is missing or not writable | [locations-unavailable](mockups/locations-unavailable.html) | [desktop dark](screens/locations-unavailable.desktop.dark.png), [mobile dark](screens/locations-unavailable.mobile.dark.png) | LOC-4, LOC-7 | LocationsManager, LocationRow (unavailable) |
| Only the first location exists | [locations-only-default](mockups/locations-only-default.html) | [desktop dark](screens/locations-only-default.desktop.dark.png), [mobile dark](screens/locations-only-default.mobile.dark.png) | LOC-2, UX-6 | LocationsManager, Notice |
| Editing a location | [locations-form-edit](mockups/locations-form-edit.html) | [desktop dark](screens/locations-form-edit.desktop.dark.png), [mobile dark](screens/locations-form-edit.mobile.dark.png) | LOC-1, LOC-4, LOC-5 | LocationForm, IconPicker |
| Adding a location: name taken, no folder chosen | [locations-form-errors](mockups/locations-form-errors.html) | [desktop dark](screens/locations-form-errors.desktop.dark.png), [mobile dark](screens/locations-form-errors.mobile.dark.png) | LOC-1, LOC-4 | LocationForm (errors) |
| Delete confirmation for a location | [locations-delete-confirm](mockups/locations-delete-confirm.html) | [desktop dark](screens/locations-delete-confirm.desktop.dark.png), [mobile dark](screens/locations-delete-confirm.mobile.dark.png) | LOC-5, UX-4 | ConfirmDialog |

### Confirmations

| State | Mockup | Screenshots | Requirements | Svelte components |
|---|---|---|---|---|
| Remove an unfinished download: delete files is preselected | [remove-confirm-unfinished](mockups/remove-confirm-unfinished.html) | [desktop dark](screens/remove-confirm-unfinished.desktop.dark.png), [mobile dark](screens/remove-confirm-unfinished.mobile.dark.png) | DL-6, UX-4 | ConfirmDialog (remove) |
| Remove a completed download: files are kept unless chosen | [remove-confirm-completed](mockups/remove-confirm-completed.html) | [desktop dark](screens/remove-confirm-completed.desktop.dark.png), [mobile dark](screens/remove-confirm-completed.mobile.dark.png) | DL-6, UX-4 | ConfirmDialog (remove) |
| Confirm Clear finished | [clear-finished-confirm](mockups/clear-finished-confirm.html) | [desktop dark](screens/clear-finished-confirm.desktop.dark.png), [mobile dark](screens/clear-finished-confirm.mobile.dark.png) | DL-7, UX-4 | ConfirmDialog |

### Settings and install

| State | Mockup | Screenshots | Requirements | Svelte components |
|---|---|---|---|---|
| Notifications off; install button for browsers that offer the native prompt | [settings-notifications-off](mockups/settings-notifications-off.html) | [desktop-full dark](screens/settings-notifications-off.desktop-full.dark.png), [desktop dark](screens/settings-notifications-off.desktop.dark.png), [desktop light](screens/settings-notifications-off.desktop.light.png), [mobile-full dark](screens/settings-notifications-off.mobile-full.dark.png), [mobile dark](screens/settings-notifications-off.mobile.dark.png), [mobile light](screens/settings-notifications-off.mobile.light.png) | PWA-4, PWA-6, NTF-1 | SettingsPage, NotificationSettings, ThemeChoice, InstallSection, AboutSection |
| Browser permission prompt is open | [settings-notifications-waiting](mockups/settings-notifications-waiting.html) | [desktop dark](screens/settings-notifications-waiting.desktop.dark.png), [mobile dark](screens/settings-notifications-waiting.mobile.dark.png) | NTF-1 | NotificationSettings (busy) |
| Notifications on with the test button; app already installed, so no install section | [settings-notifications-on](mockups/settings-notifications-on.html) | [desktop dark](screens/settings-notifications-on.desktop.dark.png), [desktop light](screens/settings-notifications-on.desktop.light.png), [mobile dark](screens/settings-notifications-on.mobile.dark.png), [mobile light](screens/settings-notifications-on.mobile.light.png) | NTF-1, NTF-4, PWA-4 | NotificationSettings (on) |
| iOS Safari, not installed: switch disabled with the reason, and matching install steps | [settings-notifications-unsupported](mockups/settings-notifications-unsupported.html) | [desktop-full dark](screens/settings-notifications-unsupported.desktop-full.dark.png), [desktop dark](screens/settings-notifications-unsupported.desktop.dark.png), [mobile-full dark](screens/settings-notifications-unsupported.mobile-full.dark.png), [mobile dark](screens/settings-notifications-unsupported.mobile.dark.png) | NTF-3, PWA-4 | NotificationSettings (unsupported), InstallSection |
| Permission was denied in the browser; other browsers without push use the same layout | [settings-notifications-blocked](mockups/settings-notifications-blocked.html) | [desktop-full dark](screens/settings-notifications-blocked.desktop-full.dark.png), [desktop dark](screens/settings-notifications-blocked.desktop.dark.png), [mobile-full dark](screens/settings-notifications-blocked.mobile-full.dark.png), [mobile dark](screens/settings-notifications-blocked.mobile.dark.png) | NTF-3 | NotificationSettings (blocked) |
| Push turned off for the whole instance: the notification section is not rendered; engine restarting | [settings-push-disabled](mockups/settings-push-disabled.html) | [desktop dark](screens/settings-push-disabled.desktop.dark.png), [mobile dark](screens/settings-push-disabled.mobile.dark.png) | NTF-7, DMN-3 | SettingsPage |
| Every install variant side by side. The app shows only the one that matches the browser | [install-instructions](mockups/install-instructions.html) | [desktop-full dark](screens/install-instructions.desktop-full.dark.png), [desktop dark](screens/install-instructions.desktop.dark.png), [mobile-full dark](screens/install-instructions.mobile-full.dark.png), [mobile dark](screens/install-instructions.mobile.dark.png) | PWA-4, PWA-6 | InstallSection |

### Component states

| State | Mockup | Screenshots | Requirements | Svelte components |
|---|---|---|---|---|
| Gallery of every component state that is hard to see in a full screen | [components](mockups/components.html) | [desktop-full dark](screens/components.desktop-full.dark.png), [desktop-full light](screens/components.desktop-full.light.png), [desktop dark](screens/components.desktop.dark.png), [desktop light](screens/components.desktop.light.png), [mobile-full dark](screens/components.mobile-full.dark.png), [mobile-full light](screens/components.mobile-full.light.png), [mobile dark](screens/components.mobile.dark.png), [mobile light](screens/components.mobile.light.png) | DL-5, UX-2 | Button, IconButton, FilterTabs, LocationChips, ProgressBar, StatusLabel, inputs, switches, toasts |

## Requirements without a mockup of their own

| Requirement | Where it is covered |
|---|---|
| DL-4 | design-spec.md 5.1, 7.9 (behaviour) |
| DL-12 | daemon behaviour, nothing to draw |
| DL-13 | design-spec.md 6 (long lists) |
| PWA-1 | design-spec.md 10, items 2 and 11 (manifest, colours) |
| PWA-5 | design-spec.md 3.13, 3.19, 10 (safe areas, back) |
| NTF-6 | daemon behaviour, nothing to draw |
| UX-1 | tokens.css; design-spec.md 2 |
| UX-5 | design-spec.md 9 |

Outside sections 4.3 to 4.7 and 5.3 the mockups also touch REL-5, DMN-3.
