# WP-UI — Calm, dense web UI

## STATUS

done

## COMMIT

a40bebe2648a8fcaf747075d68041eb004d1a90f (this report is committed on top)

## FILES CHANGED

 292 files changed, 2476 insertions(+), 16132 deletions(-). Main areas:

- `web/src/`: tokens, `app.css`, all components and routes, `strings.ts`, bundled fonts
- `web/public/`, `web/index.html`: flat mark, theme colours
- `web/scripts/capture-screens.mjs`, `web/package.json`: `npm run screens`
- `web/tests/`, `web/e2e/`: assertions on old markup, colours and copy
- `docs/`: DL-5, UX-1 to UX-3, design spec, design README, wireframes; 55 mockups removed, 10 screenshots

## ACCEPTANCE OUTPUT

`./scripts/check.sh web` (last 30 lines):

```text
 ✓ tests/smoke.test.ts (1 test) 4ms
 ✓ tests/lib_and_stores.test.ts (15 tests) 100ms
 ✓ tests/locations.test.ts (19 tests) 1876ms
   ✓ FolderBrowser > loads the home folder, shows shortcuts, and navigates with rows, up, and breadcrumbs  448ms
 Test Files  10 passed (10)
      Tests  163 passed (163)
   Start at  12:33:03
   Duration  4.62s (transform 3.46s, setup 0ms, collect 11.28s, tests 7.08s, environment 6.53s, prepare 1.25s)
> sangria-web@0.2.0 build
> vite build && node scripts/build-pwa.mjs --check
vite v6.4.6 building for production...
transforming...
✓ 215 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                               13.91 kB │ gzip:  3.34 kB
dist/assets/jetbrains-mono-latin-wght-normal-xHmpkLLx.woff2   39.54 kB
dist/assets/inter-latin-wght-normal-CKz6SPC4.woff2            49.24 kB
dist/assets/index-CHXgkKlC.css                                61.85 kB │ gzip: 10.13 kB
dist/assets/index-C8hxeMY4.js                                253.36 kB │ gzip: 79.83 kB
✓ built in 1.65s
build-pwa: 3 icons, BUILD_ID=351f8ea24a2e, 12 precache URLs (verified)
  budget: assets/index-C8hxeMY4.js -> 79746 B gzip
  budget: assets/index-CHXgkKlC.css -> 10083 B gzip
  budget: assets/inter-latin-wght-normal-CKz6SPC4.woff2 -> 49260 B gzip
  budget: assets/jetbrains-mono-latin-wght-normal-xHmpkLLx.woff2 -> 39573 B gzip
  budget: index.html -> 3279 B gzip
  budget: theme.js -> 930 B gzip
  budget total: 182871 / 307200 B (178.6 KiB)
==> [check] web OK
```

`npx playwright test e2e/mock`:

```text
20 passed (49.8s)
```

`scripts/e2e.sh` (real daemon and aria2): 7 passed, 1 skipped (magnet test, no peers).

## DEVIATIONS FROM THE BRIEF

- `#6c6c75` is 3.4:1 on the dark surface, below WCAG AA for text. It is used for separators and decorative glyphs only;
  metadata uses `#a0a0a8`.
- Finished rows show the status icon without the visible word. The word stays in the markup for screen readers.
- UX-1, UX-2 and UX-3 in `docs/requirements.md` were updated with DL-5, because the old text contradicted the design.
- Only screen 1 of `docs/design/wireframes.md` was redrawn. The file says the others show the first version's boxes.

## QUESTIONS

- `docs/STATUS.md` still describes DL-5 as "animated gradient bar + sheen". It was left for the orchestrator.
- The 2,000-entry responsiveness test has a 1 s limit and failed once (1,654 ms) when three E2E shards ran at the same
  time. Alone it takes about 160 ms, and the full serial run passes. Do not run it next to other heavy jobs.
- `npm run screens` needs Node 22.18 or newer, because it imports the TypeScript Playwright config.

## NOTES ADDED TO blood-notes.md

None.
