# WP-UI — Calm, dense web UI

## STATUS

done

## COMMIT

- First version: a40bebe2648a8fcaf747075d68041eb004d1a90f
- Review fixes (strike 1): 153bfc006c09c788f0ef39e982ef0c2d2b0f1cb1

This report is committed on top.

## REVIEW FIXES (STRIKE 1)

Blocking:

1. Failure reasons have a line of their own and wrap. Lists from 680 to 899px wide stack the figures in two lines, because
   the fixed columns also cut names short there.
2. The floating add button is gone. Add download is in the sticky header at every width. Tabs, breadcrumbs and text
   buttons are at least 44px wide on touch.
3. The header fits at 320px: two short lines of figures and an icon-only add button.
4. Both OFL texts are in `web/public/licenses/` and ship in `web/dist/licenses/`. The release archive also has
   `THIRD-PARTY-NOTICES.md`. `build-pwa.mjs --check` and `build-release.sh` fail if a licence is missing.

Small: the row link receives clicks on the status line, figures and reason; queued torrents show no file bars.

Nits: duplicate assertion replaced, `STATUS.md` and the plan updated, skeleton count is 8 in the spec, whitespace fixed.

New tests: `web/e2e/mock/layout.spec.ts` (5, including long-hostname `no_space` wrapping) and two unit tests. All five E2E tests fail on 9a0ba57.

Round-2 review follow-up (applied directly by dispatcher):

- Added `min-width: 0; overflow-wrap: anywhere;` to `.download-card__reason` in `web/src/components/DownloadCard.svelte` and a long-hostname `no_space` wrapping assertion at 320px, 768px, and 1200px in `web/e2e/mock/layout.spec.ts`.
- Changed font licence check in `scripts/build-release.sh` from `-f` to `-s` to reject zero-byte licence files.

## FILES CHANGED

298 files changed, ~3,160 insertions, ~16,236 deletions. Main areas:

- `web/src/`: tokens, `app.css`, all components and routes, `strings.ts`, bundled fonts
- `web/public/`, `web/index.html`: flat mark, theme colours
- `web/scripts/capture-screens.mjs`, `web/package.json`: `npm run screens`
- `web/tests/`, `web/e2e/`: assertions on old markup, colours and copy
- `docs/`: DL-5, UX-1 to UX-3, design spec, design README, wireframes; 55 mockups removed, 10 screenshots

## ACCEPTANCE OUTPUT

`./scripts/check.sh web` (last 30 lines):

```text
 ✓ tests/lib_and_stores.test.ts (15 tests) 143ms
 ✓ tests/locations.test.ts (19 tests) 2397ms
   ✓ IconPicker > renders all 12 icons in spec order with roving tabindex and keyboard selection  425ms
   ✓ FolderBrowser > loads the home folder, shows shortcuts, and navigates with rows, up, and breadcrumbs  563ms
 Test Files  10 passed (10)
      Tests  165 passed (165)
   Start at  13:03:59
   Duration  5.77s (transform 4.57s, setup 0ms, collect 13.78s, tests 8.85s, environment 8.24s, prepare 1.61s)
> sangria-web@0.2.0 build
> vite build && node scripts/build-pwa.mjs --check
vite v6.4.6 building for production...
transforming...
✓ 214 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                               13.91 kB │ gzip:  3.34 kB
dist/assets/jetbrains-mono-latin-wght-normal-xHmpkLLx.woff2   39.54 kB
dist/assets/inter-latin-wght-normal-CKz6SPC4.woff2            49.24 kB
dist/assets/index-hk6OtMrD.css                                62.91 kB │ gzip: 10.20 kB
dist/assets/index-Re6lNupQ.js                                252.81 kB │ gzip: 79.61 kB
✓ built in 1.81s
build-pwa: 3 icons, BUILD_ID=cc916641a08d, 12 precache URLs (verified)
  budget: assets/index-Re6lNupQ.js -> 79523 B gzip
  budget: assets/index-hk6OtMrD.css -> 10143 B gzip
  budget: assets/inter-latin-wght-normal-CKz6SPC4.woff2 -> 49260 B gzip
  budget: assets/jetbrains-mono-latin-wght-normal-xHmpkLLx.woff2 -> 39573 B gzip
  budget: index.html -> 3282 B gzip
  budget: theme.js -> 930 B gzip
  budget total: 182711 / 307200 B (178.4 KiB)
==> [check] web OK
```

`npx playwright test e2e/mock`:

```text
25 passed (1.1m)
```

`scripts/e2e.sh` (real daemon and aria2): 7 passed, 1 skipped (magnet test, no peers).

## DEVIATIONS FROM THE BRIEF

- `#6c6c75` is 3.4:1 on the dark surface, below WCAG AA for text. It is used for separators and decorative glyphs only;
  metadata uses `#a0a0a8`.
- Finished rows show the status icon without the visible word. The word stays in the markup for screen readers.
- UX-1, UX-2 and UX-3 in `docs/requirements.md` were updated with DL-5, because the old text contradicted the design.
- ADD-1 and UX-3 asked for a floating, bottom-anchored add button on phones. Both now ask for a header button, which the
  review offered as a fix.
- Only screen 1 of `docs/design/wireframes.md` was redrawn. The file says the others show the first version's boxes
  and floating button.

## QUESTIONS

- The 2,000-entry responsiveness test has a 1 s limit and failed once (1,654 ms) when three E2E shards ran at the same
  time. Alone it takes about 160 ms, and the full serial run passes. Do not run it next to other heavy jobs.
- `npm run screens` needs Node 22.18 or newer, because it imports the TypeScript Playwright config.

## NOTES ADDED TO blood-notes.md

None.
