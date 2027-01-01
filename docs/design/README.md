# Sangria design

| File | What it is |
|---|---|
| [design-spec.md](design-spec.md) | Principles, tokens, components, motion, screens, flows, all text, formatting rules |
| [tokens.css](tokens.css) | Every colour, size, radius, shadow and duration. Identical to `web/src/tokens.css` |
| [icons.svg](icons.svg) | The icon sprite (Lucide) |
| [wireframes.md](wireframes.md) | Text drawings of each screen |
| [screens/](screens/) | Screenshots of the running app |

The Svelte components in `web/src/` are the reference for markup. There are no separate mockups to keep in step.

## How to use these files

1. Read design-spec.md sections 1, 2, 3.0 and 10 once. For one component, read its entry in section 3 and its source.
2. Take every visible text from design-spec.md section 8 by its key. After editing that section, run
   `node scripts/gen-strings.mjs` in the repository root and `npx prettier --write src/lib/strings.ts` in `web/`.
3. Change a token in both `tokens.css` files. A unit test fails when they differ.
4. Do not invent colours, sizes, components or states. If something is missing, stop and ask.
5. If files disagree: requirements.md, then api-contract.md, then `tokens.css`, then design-spec.md, then wireframes.md,
   then the screenshots.

## Screenshots

`web/scripts/capture-screens.mjs` opens the production build in Chromium with fixed sample data and a fixed clock, and
writes the files below. It needs no daemon and no network. It fails if a page logs an error.

```sh
cd web
npm run build
npm run screens
```

It needs Node 22.18 or newer. Chromium is found in the same way as for the Playwright tests. Run it after every visible
change and commit the result.

Files are named `<screen>.<desktop|mobile>.<dark|light>.png`. Desktop is 1280 × 800 and mobile is 390 × 844, both at
double density. Motion is reduced in the pictures, so a download that is being prepared shows a full, dimmed bar instead
of a moving segment.

| Screen | Screenshots | Requirements |
|---|---|---|
| Downloads list with every status | [desktop dark](screens/downloads-populated.desktop.dark.png), [desktop light](screens/downloads-populated.desktop.light.png), [mobile dark](screens/downloads-populated.mobile.dark.png) | DL-1 to DL-10, UX-3 |
| No downloads yet | [desktop dark](screens/downloads-empty.desktop.dark.png) | UX-6 |
| aria2 missing or too old: list dimmed, actions off | [desktop dark](screens/downloads-engine-unavailable.desktop.dark.png) | DL-11, DMN-3 |
| Previews of several links | [desktop dark](screens/add-previews-ready.desktop.dark.png) | ADD-4, ADD-5, ADD-8, LOC-6 |
| Download detail beside the list | [desktop dark](screens/detail-downloading.desktop.dark.png) | DL-9, DL-5, UX-3 |
| Folder browser | [desktop dark](screens/folder-browser.desktop.dark.png) | LOC-3, LOC-6 |
| Saved locations | [desktop dark](screens/locations-list.desktop.dark.png) | LOC-1, LOC-2, LOC-5 |
| Settings with notifications on | [desktop dark](screens/settings-notifications-on.desktop.dark.png) | NTF-1, NTF-4, PWA-4 |

States without a screenshot are described in design-spec.md section 3, and component states can be seen at
`/dev/components` in the development build.
