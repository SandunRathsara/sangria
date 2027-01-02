# WP-PUSH — Web Push TLS/Crypto Review and Endpoint Allowlist (#7, #8)

## STATUS

done (round 2: all Strike 1 findings fixed)

## COMMIT

ccb04d1 (round 2 fixes). Round 1 was 32d6c85. This report is the next commit.

## FILES CHANGED

- `daemon/push_vapid.blood`, `daemon/push_vapid_tests.blood`
- `daemon/push_ece.blood`, `daemon/push_ece_tests.blood`
- `daemon/push_sender.blood`, `daemon/push_sender_tests.blood`
- `daemon/config.blood`, `daemon/config_tests.blood`
- `daemon/model.blood`, `daemon/main.blood`
- `daemon/api_locations_tests.blood`
- `docs/api-contract.md`, `docs/threat-model.md`, `README.md`
- `web/src/lib/push.ts`, `web/tests/push.test.ts` (authorized in round 2)
- `reports/WP-PUSH.md`

## ACCEPTANCE OUTPUT

Round 2, on the tree committed as ccb04d1. Both gates exit 0. They were run at the
same time rather than joined with `&&`.

`./scripts/check.sh daemon` (complete output):

```
==> [check] daemon
ok: check
ok: 0 lint findings
ok listed=0 picked=145 executed=126 passed=145 failed=0 skipped=0 refused=0 cached=19
warning: Clang 23.1.5 has a known loop-vectorization miscompile at -O2/-O3;
  upgrade to Clang 23.1.8+ or set BLOOD_CC to another Clang 16+ driver
ok: built sangria.main -> sangria
==> [check] daemon OK
```

The Clang warning is about this machine. Use 23.1.8 or later for release builds.

`./scripts/check.sh web` (last lines; 171 tests in 11 files passed):

```
 Test Files  11 passed (11)
      Tests  171 passed (171)
vite v6.4.6 building for production...
✓ 215 modules transformed.
✓ built in 3.49s
build-pwa: 3 icons, BUILD_ID=7441f1ddd69d, 10 precache URLs (verified)
  budget: assets/index-B6HHDKne.css -> 10728 B gzip
  budget: assets/index-RPlfm_AP.js -> 80438 B gzip
  budget: index.html -> 3284 B gzip
  budget: theme.js -> 937 B gzip
  budget total: 95387 / 307200 B (93.2 KiB)
==> [check] web OK
```

### Round 2 summary

- **M1:** `bad_subscription` is 422 again in code, tests and the API contract.
  All endpoint, key, allowlist and capacity checks are unchanged.
- **M2:** `enablePushNotifications` unsubscribes a browser subscription it
  created when the daemon answers 400, 403 or 422. It keeps the subscription
  on 5xx and network errors, and never removes one that already existed.
- **Capacity recovery:** the limit still refuses at 50. The recovery steps are
  in `docs/api-contract.md` §3.5 and `docs/threat-model.md`. A new test loads
  a full `push.json` and covers refusal, refresh and recovery.
- **Logging:** a full or closed queue now logs each dropped message. Encryption,
  signing and request build failures use the same line format. §7 lists every
  category. New tests check the exact lines, except for `request_build_failed`.
- **TLS test:** the server waits at most 5 s for a connection. A new test
  checks that the wait ends when no client connects.
- **Disabled mode:** the threat model now says the VAPID key is not loaded, but
  the records in `push.json` still are.

Manual check, not part of the gate: with the same client settings, plain GETs
completed verified TLS to `fcm.googleapis.com`, `android.googleapis.com`,
`updates.push.services.mozilla.com`, `web.push.apple.com` and
`wns2-bl2p.notify.windows.com`. No real push message was sent.

## DEVIATIONS FROM THE BRIEF

- **No `max_redirects` setting.** `http.ClientFetchConfig` 0.0.26 has only
  `allow_http` and `allow_private_ips`. The client makes one hop and returns
  a 3xx as a response. A test confirms the redirect target is not contacted.
- **The 50 cap refuses instead of evicting.** A new endpoint at the cap gets
  422. Previously the oldest subscription was dropped. Confirmed in round 2.
- **Existing tests changed** because the required behaviour changed:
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

None. Round 2 settled both earlier questions: 422 stays, and the cap refuses.

Seen but not changed:

- Shutdown waits for the push worker, whose retry sleeps can take up to 80 s
  for one message.
- A new browser subscription kept after a 5xx or network error counts as
  already existing on the next try. If that try gets a 422, it is not removed.
  This follows the round 2 rules.
- A 404 `push_disabled` answer is not in the cleanup list, so a subscription
  created just as push is turned off stays in the browser.
- If saving `push.json` fails during subscribe, the entry stays in memory.
- `SECURITY.md:88` still says "unaudited"; the other documents now say "not
  independently audited".

## NOTES ADDED TO blood-notes.md

None. No Blood issue cost more than ten minutes.
