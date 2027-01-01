# WP-PUSH — Web Push TLS/Crypto Review and Endpoint Allowlist (#7, #8)

## STATUS

done

## COMMIT

32d6c85 (implementation, tests and docs); this report is the next commit.

## FILES CHANGED

- `daemon/push_vapid.blood`, `daemon/push_vapid_tests.blood`
- `daemon/push_ece.blood`, `daemon/push_ece_tests.blood`
- `daemon/push_sender.blood`, `daemon/push_sender_tests.blood`
- `daemon/config.blood`, `daemon/config_tests.blood`
- `daemon/model.blood`, `daemon/main.blood`
- `daemon/api_locations_tests.blood`
- `docs/api-contract.md`, `docs/threat-model.md`, `README.md`
- `reports/WP-PUSH.md`

## ACCEPTANCE OUTPUT

`./scripts/check.sh daemon` on commit 32d6c85, exit 0 (complete output):

```
==> [check] daemon
ok: check
ok: 0 lint findings
ok listed=0 picked=141 executed=122 passed=141 failed=0 skipped=0 refused=0 cached=19
ok: built sangria.main -> sangria
==> [check] daemon OK
```

An earlier run of the same gate also printed a toolchain warning: Clang
23.1.5 on this machine has a known loop-vectorization miscompile at -O2/-O3,
and Blood asks for 23.1.8 or later. Use a newer Clang for release builds.

The web gate was not run, because no web file changed.

Manual check, not part of the gate: with the same client settings, plain GETs
completed verified TLS to `fcm.googleapis.com`, `android.googleapis.com`,
`updates.push.services.mozilla.com`, `web.push.apple.com` and
`wns2-bl2p.notify.windows.com`. No real push message was sent.

## DEVIATIONS FROM THE BRIEF

- **No `max_redirects` setting.** `http.ClientFetchConfig` 0.0.26 has only
  `allow_http` and `allow_private_ips`. The client makes one hop and returns
  a 3xx as a response. A test confirms the redirect target is not contacted.
- **The 50 cap refuses instead of evicting.** A new endpoint at the cap gets
  400. Previously the oldest subscription was dropped.
- **Existing tests changed** because the required behaviour changed:
  - `bad_subscription` expectations moved from 422 to 400.
  - `vapid_auth_header_and_origin_extraction` now expects `:8443`, IPv6 and
    userinfo URLs to be refused; it used to accept them.
  - The cap test now expects refusal at 50.
  - `push_state_init` calls pass an allowed host for the test endpoints.
- **`daemon/api_locations.blood` is unchanged.** The handler already passes
  the error through.
- **Self-hosted push is limited.** `push.allowed_hosts` extends the host list
  only. Private or tailnet addresses and ports other than 443 stay blocked.
- **Extra fixes from the review:** 64 KiB reply limit, any 2xx counts as
  delivered, key length checks before decoding, one-record plaintext limit,
  and wiping of derived keys.
- **Extra doc edits:** `docs/api-contract.md` §5.1 and §7. The documented
  back-off (2/10/60 s) did not match the existing code (5/15/60 s).
- **Loopback test.** `push_client_verifies_certificates_in_a_real_tls_handshake`
  opens a loopback socket. It uses no external network.

## QUESTIONS

1. `fixtures/errors.json:29`, `web/mock/server.mjs` (lines 69, 1538, 1553 and
   1558) and `web/mock/verify-mock.mjs` (lines 1102 and 1106) still use 422
   for `bad_subscription`. They are outside this task. Should the
   orchestrator change them to 400 before the release?
2. Is refusing at the 50 cap acceptable? Devices that vanish without
   unsubscribing hold a slot until their push service returns 404 or 410.

Seen but not changed:

- Shutdown waits for the push worker, whose retry sleeps can take up to 80 s
  for one message.
- A full push queue drops messages without a log line.
- If saving `push.json` fails during subscribe, the entry stays in memory.
- `SECURITY.md:88` still says "unaudited"; the other documents now say "not
  independently audited".

## NOTES ADDED TO blood-notes.md

None. No Blood issue cost more than ten minutes.
