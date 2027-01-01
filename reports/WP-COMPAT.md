STATUS
done

COMMIT
a2e7afb9424f2f5245d0d62039db74412c006868

FILES CHANGED
- `docs/compatibility.md` (new)
- `README.md` (documentation links section only: added link to `docs/compatibility.md`)
- `fixtures/v1_api_snapshot.json` (new v1 API surface snapshot)
- `fixtures/v02_client_replay.json` (new recorded v0.2.x client replay)
- `daemon/compat_tests.blood` (new snapshot validator, SSE, live routes, replay tests)
- `web/tests/contracts.test.ts` (snapshot/replay contract validation tests)
- `reports/WP-COMPAT.md` (new, this report)

ACCEPTANCE OUTPUT
```
 ✓ tests/contracts.test.ts (17 tests) 48ms
 ✓ tests/locations.test.ts (19 tests) 2600ms
   ✓ IconPicker > renders all 12 icons in spec order with roving tabindex and keyboard selection  421ms
   ✓ FolderBrowser > loads the home folder, shows shortcuts, and navigates with rows, up, and breadcrumbs  635ms

 Test Files  10 passed (10)
      Tests  168 passed (168)
   Start at  13:55:05
   Duration  6.07s (transform 4.39s, setup 0ms, collect 14.17s, tests 9.85s, environment 8.21s, prepare 1.53s)


> sangria-web@0.2.0 build
> vite build && node scripts/build-pwa.mjs --check

vite v6.4.6 building for production...
transforming...
✓ 215 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                  13.91 kB │ gzip:  3.34 kB
dist/assets/index-B6HHDKne.css   66.72 kB │ gzip: 10.77 kB
dist/assets/index-DrDcsSTy.js   255.32 kB │ gzip: 80.45 kB
✓ built in 1.83s
build-pwa: 3 icons, BUILD_ID=72cc5e600734, 10 precache URLs (verified)
  budget: assets/index-B6HHDKne.css -> 10728 B gzip
  budget: assets/index-DrDcsSTy.js -> 80365 B gzip
  budget: index.html -> 3282 B gzip
  budget: theme.js -> 937 B gzip
  budget total: 95312 / 307200 B (93.1 KiB)
==> [check] web OK
```
Daemon portion of the same command exited 0 with:
`ok: check`, `ok: 0 lint findings`, `ok picked=133 passed=133 failed=0`,
`ok: built sangria.main -> sangria`, `==> [check] daemon OK`.

DEVIATIONS FROM THE BRIEF
- The brief listed `DELETE /api/push/subscribe`; `daemon/api_routes.blood` and
  `docs/api-contract.md` define the actual v1 route as
  `POST /api/push/unsubscribe`, so the replay fixture uses that exact route.
- The compiled-router cross-check asserts `http.Router.len(router) == 29`
  (27 API routes + 2 static routes) and exercises every snapshot route through
  `SangriaExchange`. `Router.route_pattern` is not enumerated by dense index
  because `SangriaExchange` assigns sparse route IDs (1..61).
- Added extra web tests validating `fixtures/v02_client_replay.json` structure
  in `web/tests/contracts.test.ts` (beyond the required snapshot assertions).

QUESTIONS
None.

NOTES ADDED TO blood-notes.md
None.
