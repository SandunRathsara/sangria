# WP-D3-GUARD Report

## STATUS

done

## COMMIT

389c4357ec4d63608b84f78dc199e2be2c458cc6

## FILES CHANGED

- `daemon/api_guard.blood`
- `daemon/api_guard_tests.blood`

## ACCEPTANCE OUTPUT

```
==> [check] daemon
ok: check
ok: 0 lint findings
ok listed=0 picked=167 executed=163 passed=167 failed=0 skipped=0 refused=0 cached=4
ok: built sangria.main -> sangria
==> [check] daemon OK
```

## DEVIATIONS FROM THE BRIEF

None in the owned files.

Integration note (not edited because `daemon/api_routes.blood` is
orchestrator-owned): `http.RoutePolicy` supports a per-route `max_body:
Option<u64>` and the `http` server enforces it pre-body (plain-text `413`,
before `check_head`). The guard helper `check_request_body_size(req)` is
implemented and tested for already-buffered/chunked bodies, but
`SangriaExchange.handle` in `daemon/api_routes.blood` currently does not call
it. Wiring that call (or setting a route policy on each non-torrent route)
is needed for chunked payloads over 256 KiB on non-torrent routes to be
rejected at runtime.

## QUESTIONS

Should `SangriaExchange.handle` call `check_request_body_size(req)` at the
start of `handle`, or should the orchestrator wire per-route
`RoutePolicy { max_body: .Some(...) }` on every route in
`daemon/api_routes.blood`?

## NOTES ADDED TO blood-notes.md

None.
