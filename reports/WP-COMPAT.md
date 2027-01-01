STATUS
done

Round 2 review fixes applied: the live route sweep is now driven from
`fixtures/v1_api_snapshot.json` and dispatches every snapshot route
(including `GET /api/events`) through `SangriaExchange`; route count checks
use a subset/superset rule for additive routes; HTTP error `{ code, status }`
pairs are frozen and enforced live and in `fixtures/errors.json`; enum values
are frozen in the snapshot/docs and checked in both test suites; docs and
fixtures were corrected for all minor findings (202 status, config error
wording, SPA fallback 404 and `400 bad_path`, optional request fields,
installer 130/143 and uninstall skip behavior, `0.2.0` replay version, and
allowlisted FCM endpoint with valid RFC 8291 keys).

COMMIT
74cd23c9bd4f3482ff25c2f8b14862e520998375

FILES CHANGED
- `docs/compatibility.md`
- `fixtures/v1_api_snapshot.json`
- `fixtures/v02_client_replay.json`
- `fixtures/errors.json`
- `daemon/compat_tests.blood`
- `web/tests/contracts.test.ts`
- `reports/WP-COMPAT.md`

ACCEPTANCE OUTPUT
```
 ✓ tests/smoke.test.ts (1 test) 5ms
 ✓ tests/locations.test.ts (19 tests) 2635ms
   ✓ IconPicker > renders all 12 icons in spec order with roving tabindex and keyboard selection  458ms
   ✓ FolderBrowser > loads the home folder, shows shortcuts, and navigates with rows, up, and breadcrumbs  681ms

 Test Files  10 passed (10)
      Tests  168 passed (168)
   Start at  14:22:31
   Duration  6.21s (transform 4.51s, setup 0ms, collect 14.84s, tests 9.88s, environment 8.23s, prepare 1.56s)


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
- The original brief listed `DELETE /api/push/subscribe`; the actual v1 route
  in `daemon/api_routes.blood` is `POST /api/push/unsubscribe`, so the replay
  uses that route.
- Added baseline-frozen enum and HTTP error pair checks in both test suites,
  and added `400 bad_path` plus `405 bad_request` to `fixtures/errors.json`
  and the snapshot so every live error pair is recorded.
- The static `400 bad_path` live check invokes `serve_static_or_spa` directly
  with a crafted request because the HTTP router rejects raw backslash/dot
  targets before the handler runs through `TestServer`.

QUESTIONS
None.

NOTES ADDED TO blood-notes.md
None.
