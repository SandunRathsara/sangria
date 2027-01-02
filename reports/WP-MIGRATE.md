## STATUS

done

## COMMIT

- Retry 3 Round-4 review fixes and drills — `c76a8cfeab7b37e02eea30c579b8da397e88b2bd`
- Retry 2 Round-3 review fixes and drills — `33bd7c3751de5aa8a0ee3a8186ac47e1a580fd0c`
- Retry 1 Round-2 review fixes and drills — `e9165b590dd4c8c273f01afafaee06d753d4046b`
- Strike 1 installer fixes and drills — `4a4da34274451eef6271c36f7dcb49d947000653`
- Initial implementation — `ba5e5c7beb5cee639bf989810bd4b34589df0703`

## FILES CHANGED

- `fixtures/state/v0.1.0/` and `fixtures/state/v0.2.0/` each contain
  `downloads.json`, `locations.json`, `push.json` and `vapid.json`.
- `daemon/store.blood` and `daemon/store_tests.blood`
- `daemon/config.blood` and `daemon/config_tests.blood`
- `daemon/main.blood` and `daemon/main_tests.blood`
- `install.sh` and `scripts/test-installer.sh`
- `README.md` and `docs/compatibility.md`
- `reports/WP-MIGRATE.md` in the subsequent report commit

Retries 2 and 3 changed `install.sh`, `scripts/test-installer.sh`,
`docs/compatibility.md` and this report.
Retry 1 changed `install.sh`, `scripts/test-installer.sh`, `README.md`,
`docs/compatibility.md` and this report. Strike 1 changed only the installer, its Docker harness, both runbooks and
this report.

**Release capture on nemeton**

From the repository root, download the official Linux x86_64 assets and
check each release against its own published checksums.

```sh
set -eu
work=$(mktemp -d)
for v in 0.1.0 0.2.0; do
  d="$work/$v"
  mkdir "$d"
  a="sangria-$v-linux-x86_64.tar.gz"
  gh release download "v$v" -R SandunRathsara/sangria \
    -p "$a" -p SHA256SUMS.txt -D "$d"
  (
    cd "$d"
    grep -F "$a" SHA256SUMS.txt | sha256sum -c -
    tar xzf "$a"
    ./sangria version
  )
done
```

The binaries identified themselves as `sangria 0.1.0` and `sangria 0.2.0`.
The verified archive SHA-256 digests were

```text
0.1.0  c5bab8ecaeccbe87320fabdcfe595e78a0ed3dbd6f2dc7cf996fa9dfe95d70d6
0.2.0  be92e4268e8fc21ce6cc06ee9dc5fc5fae757dadd91c54a46cbd09f6d54c58b2
```

I ran a Python standard-library capture driver under
`unshare -Urn` with only `ip link set lo up`. Repeat these steps separately
for each extracted release. The fixture server and Sangria run in that same
isolated namespace. Ports, timestamps, aria2 GIDs and test keys vary by run.

1. Create a fresh temporary home under the release directory with empty
   `Downloads` and `Media` directories. Allocate distinct ephemeral ports
   by binding to `127.0.0.1:0`. Write `[aria2]` followed by
   `rpc_port = <rpc port>` on its own line in `$HOME/config.toml`.
2. Start a Python `ThreadingHTTPServer` on loopback. Answer HEAD and GET
   for `/guide.pdf` and `/movie.mp4` with HTTP 200 and Content-Length
   65536 and 8388608 respectively. For GET write 16384-byte blocks of
   ASCII x, sleeping 50 ms after each movie block. Return HTTP 404 on
   HEAD and GET for `/missing.zip`.
3. Run the extracted `sangria serve` from the temporary home with a fresh
   environment containing `HOME`, `USER=fixture`, `PATH=/usr/bin:/bin`,
   `SANGRIA_CONFIG=$HOME/config.toml`, `SANGRIA_DATA_DIR=$HOME/data`,
   `SANGRIA_PORT=<daemon port>` and `SANGRIA_WEB_DIR=<release>/web`.
   The real aria2c was 1.37.0. Poll GET `/api/health` every 200 ms until
   `engine_state` is `running`. All requests use the daemon's loopback
   URL and `Content-Type: application/json`.
4. GET `/api/state` to bootstrap Downloads and read its ID. POST
   `/api/locations` with the following object, expanding the home path.

   ```json
   {"name":"Media","path":"<home>/Media","icon":"film","is_default":false}
   ```

5. In order, submit guide.pdf and missing.zip to Downloads and movie.mp4
   to Media. For each POST `/api/probes` with
   `{"text":"http://127.0.0.1:<fixture port>/<filename>"}`. Poll GET
   `/api/probes/{id}` until ready or failed, then POST `/api/downloads`
   using the returned probe ID and the selected location ID.

   ```json
   {"probe_id":1,"location_id":1,"dir":null,"name":null}
   ```

   Poll GET `/api/downloads/{id}` at 200 ms intervals. Wait for completed,
   failed and downloading respectively. For the movie wait another 1.1 s,
   POST `{}` to `/api/downloads/{id}/pause` and confirm paused. Both 404
   records have aria2 code 3 and both movie records have 655360 bytes.
6. After those transitions, generate a fresh ephemeral subscriber key
   with `openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256`.
   Pipe it into `openssl pkey -pubout -outform DER` and take the last 65
   bytes (uncompressed public point). Encode those and 16 bytes from
   `os.urandom(16)` separately as unpadded base64url. POST
   `/api/push/subscribe` with the object below, using suffix `v010` or
   `v020`. Sangria generated its own disposable VAPID pair for each run.
   No real subscription or production key was used.

   ```json
   {
     "endpoint": "https://fcm.googleapis.com/fcm/send/fixture-token-v010",
     "keys": {"p256dh":"<point>","auth":"<random bytes>"}
   }
   ```

7. Send SIGTERM, wait for clean shutdown, then stop the fixture server.
   Read the four JSON files from the data directory, replace the temporary
   home prefix with `/home/fixture`, and pretty-print with two spaces and
   a final newline. I compared all eight parsed documents to the originals
   after path substitution and checked the decoded subscription key sizes.

## ACCEPTANCE OUTPUT

**Retry 3, Round-4 review fixes on nemeton**

`./scripts/check.sh all` exited 0 in 1 min 59 s with Docker and with
`SANGRIA_ALLOW_NO_CONTAINER` unset. It ran on the Retry 3 commit above.
Only this report changed afterwards. `shellcheck -s sh` on both scripts and
`git diff --check` were clean.

```text
ok: 0 lint findings
ok listed=0 picked=163 executed=142 passed=163 failed=0 skipped=0 refused=0 cached=21
      Tests  177 passed (177)
  budget total: 95387 / 307200 B (93.2 KiB)
==> all AT-13 checks passed (failures)
==> all AT-13 checks passed (interrupts)
==> all AT-13 checks passed (repairs)
==> all AT-13 checks passed (unattended)
==> all AT-13 checks passed (paths)
```

- B1: `replace_link` removes a stale staged link first, and
  `wait_for_health` requires the expected version. Step 14c combines KILL
  with a retry stopped by TERM during `ln`. It checks exit 143, `current`,
  the live version, the marker, the refused rollback and that the release
  directory contains no links. Step 23a proves that a healthy daemon of
  another version fails verification and is reverted.
- M1: `cleanup` undoes the marker while `SWITCHING` is set, even when a
  reinstall selects the same version throughout. Step 18a covers a failing
  `ln` during a routine reinstall. Step 16a is unchanged.
- `cleanup` now ignores signals from its first line, so a second signal
  cannot cut the undo short.

All five groups also passed with the installer running under bash. Four
deliberately broken installers each failed their drill. Removing both B1
changes reproduced the reviewed fault, with `current` still at 0.2.0.

Last 30 lines of the Retry 3 full gate

```text
==> version mismatch OK
==> step 24: purge removes what a killed installer left behind
==> using port 51687 from /home/tester/.config/sangria/config.toml
==> aria2c 1.37.0 OK
==> SHA-256 OK: broken.tar.gz
==> extracting broken.tar.gz
==> archive contents OK
==> keeping existing configuration: /home/tester/.config/sangria/config.toml
==> wrote systemd user unit: /home/tester/.config/systemd/user/sangria.service
==> running: systemctl --user daemon-reload
==> running: systemctl --user enable sangria.service
install.sh: warning: could not enable linger automatically; run: sudo loginctl enable-linger "tester"
==> installed Sangria 9.9.9-broken in /home/tester/.local/share/sangria/versions/9.9.9-broken
==> running: systemctl --user restart sangria.service
==> waiting for http://127.0.0.1:51687/api/health (up to 30 s)
==> using port 51687 from /home/tester/.config/sangria/config.toml
==> uninstalling Sangria (with purge)
==> skipping service removal (SANGRIA_NO_SERVICE=1)
==> skipping tailscale serve cleanup (SANGRIA_NO_TAILSCALE=1)
==> removed /home/tester/.local/bin/sangria
==> removed /home/tester/.local/share/sangria/current
==> removed /home/tester/.local/share/sangria/versions
==> removed configuration: /home/tester/.config/sangria
==> removed data: /home/tester/.local/share/sangria/data
==> downloaded files were not touched
==> Sangria uninstall complete
==> purge after KILL OK
==> all AT-13 checks passed (paths)
==> installer smoke test passed
==> [check] all OK
```

**Retry 2, Round-3 review fixes on nemeton**

`./scripts/check.sh all` exited 0 in 2 min 1 s with Docker and with
`SANGRIA_ALLOW_NO_CONTAINER` unset. It ran on the Retry 2 commit above.
Only this report changed afterwards. `shellcheck -s sh` on both scripts and
`git diff --check` were clean.

```text
ok: 0 lint findings
ok listed=0 picked=163 executed=142 passed=163 failed=0 skipped=0 refused=0 cached=21
      Tests  177 passed (177)
  budget total: 95387 / 307200 B (93.2 KiB)
==> all AT-13 checks passed (failures)
==> all AT-13 checks passed (interrupts)
==> all AT-13 checks passed (repairs)
==> all AT-13 checks passed (unattended)
==> all AT-13 checks passed (paths)
```

- Blocking 1: steps 21 to 24 use `9.9.9-broken`, and the harness refuses to
  run if `VERSION` ever equals it. The full harness also passed in a
  temporary copy built with `VERSION` and the daemon set to 0.3.0.
- Blocking 2: `running_healthy` checks curl before parsing. Step 14b serves
  a healthy-looking truncated body with exit 18 and the marker survives.
- Minor 3: `cleanup` now undoes a switch that stops before `current` is
  replaced. This covers signals, failed commands and
  `SANGRIA_NO_SERVICE=1`. Step 18a stops the installer between the record
  update and the link change. It checks TERM, HUP, a failing `ln`, an
  absent earlier record and a marker that existed before.
- Minor 4: every group except the purge group rechecks preserved files
  after the final stop.
- Minor 5: `cleanup` waits for each client. Sending TERM during a live run
  exited 143 and left no container or harness directory.
- Item 6: step 16a drills the failed routine reinstall. The policy is
  unchanged.

All five groups also passed with the installer running under bash. Five
deliberately broken installers, one or more per behavior change and the
reinstall policy, each failed their drill.

Last 30 lines of the Retry 2 full gate

```text
==> trailing slash OK
==> step 24: purge removes what a killed installer left behind
==> using port 57775 from /home/tester/.config/sangria/config.toml
==> aria2c 1.37.0 OK
==> SHA-256 OK: broken.tar.gz
==> extracting broken.tar.gz
==> archive contents OK
==> keeping existing configuration: /home/tester/.config/sangria/config.toml
==> wrote systemd user unit: /home/tester/.config/systemd/user/sangria.service
==> running: systemctl --user daemon-reload
==> running: systemctl --user enable sangria.service
install.sh: warning: could not enable linger automatically; run: sudo loginctl enable-linger "tester"
==> installed Sangria 9.9.9-broken in /home/tester/.local/share/sangria/versions/9.9.9-broken
==> running: systemctl --user restart sangria.service
==> waiting for http://127.0.0.1:57775/api/health (up to 30 s)
==> using port 57775 from /home/tester/.config/sangria/config.toml
==> uninstalling Sangria (with purge)
==> skipping service removal (SANGRIA_NO_SERVICE=1)
==> skipping tailscale serve cleanup (SANGRIA_NO_TAILSCALE=1)
==> removed /home/tester/.local/bin/sangria
==> removed /home/tester/.local/share/sangria/current
==> removed /home/tester/.local/share/sangria/versions
==> removed configuration: /home/tester/.config/sangria
==> removed data: /home/tester/.local/share/sangria/data
==> downloaded files were not touched
==> Sangria uninstall complete
==> purge after KILL OK
==> all AT-13 checks passed (paths)
==> installer smoke test passed
==> [check] all OK
```

**Retry 1, Round-2 review fixes on nemeton**

The exact acceptance command exited 0 in 2 min 24 s with Docker and without
`SANGRIA_ALLOW_NO_CONTAINER`. It ran on the commit above. Only a line wrap
in `docs/compatibility.md` and this report changed afterwards.

```sh
(cd web && [ -d node_modules ] || npm ci) && ./scripts/check.sh all
```

```text
ok: 0 lint findings
ok listed=0 picked=163 executed=163 passed=163 failed=0 skipped=0 refused=0
      Tests  177 passed (177)
  budget total: 95387 / 307200 B (93.2 KiB)
==> all AT-13 checks passed (failures)
==> all AT-13 checks passed (interrupts)
==> all AT-13 checks passed (repairs)
==> all AT-13 checks passed (leftovers)
```

How each finding is covered by a live drill:

- Blocking: scenario A is step 19, B is step 20, C is step 21 and D is
  step 22. C uses SIGKILL because SIGHUP now triggers recovery. Step 14a
  proves an unhealthy failed release stays excluded.
- Minor 1: step 23 (`HOME` with a trailing slash). Step 24 also uninstalls
  a program symlink that an earlier installer wrote with repeated slashes.
- Minor 2: step 13a. Minor 3: step 13b, which closes the output pipe first.
- Minor 4: step 16. Minor 5: step 17. Minor 6: step 24.
- Minor 7: step 18.

Ignoring PIPE alone was not enough. The failed `printf` then returned
nonzero and `set -e` ended recovery with exit 1, so `log` and `warn` now
tolerate write errors. This also covers a terminal lost through SIGHUP.

I broke each fix in a temporary copy of the installer, eleven variants in
all, and a drill failed every time. Every group also passed with the
installer running under bash instead of dash.

Last 30 lines of the Retry 1 full gate

```text
==> trailing slash OK
==> step 24: purge removes what a killed installer left behind
==> using port 42459 from /home/tester/.config/sangria/config.toml
==> aria2c 1.37.0 OK
==> SHA-256 OK: broken.tar.gz
==> extracting broken.tar.gz
==> archive contents OK
==> keeping existing configuration: /home/tester/.config/sangria/config.toml
==> wrote systemd user unit: /home/tester/.config/systemd/user/sangria.service
==> running: systemctl --user daemon-reload
==> running: systemctl --user enable sangria.service
install.sh: warning: could not enable linger automatically; run: sudo loginctl enable-linger "tester"
==> installed Sangria 0.3.0 in /home/tester/.local/share/sangria/versions/0.3.0
==> running: systemctl --user restart sangria.service
==> waiting for http://127.0.0.1:42459/api/health (up to 30 s)
==> using port 42459 from /home/tester/.config/sangria/config.toml
==> uninstalling Sangria (with purge)
==> skipping service removal (SANGRIA_NO_SERVICE=1)
==> skipping tailscale serve cleanup (SANGRIA_NO_TAILSCALE=1)
==> removed /home/tester/.local/bin/sangria
==> removed /home/tester/.local/share/sangria/current
==> removed /home/tester/.local/share/sangria/versions
==> removed configuration: /home/tester/.config/sangria
==> removed data: /home/tester/.local/share/sangria/data
==> downloaded files were not touched
==> Sangria uninstall complete
==> purge after KILL OK
==> all AT-13 checks passed (leftovers)
==> installer smoke test passed
==> [check] all OK
```

**Strike 1 review fixes on nemeton**

The new fallback test first reproduced the old behavior, selecting 99.10.0
instead of the available lower stable release 0.1.0. The updated installer
prefers the recorded eligible version, then the highest lower candidate,
then the highest remaining alternative. A service switch marks its target
before replacing `current`. Successful health verification clears the mark.
Both metadata lookup and directory scanning skip failed versions.

The Docker harness exercises a first failed upgrade with only one original
release, a failed reinstall with stale metadata, and a successful reinstall
that clears the failure marker. It rejects restarts without a preceding
systemd reset. Each signal drill begins with a healthy upgrade and rollback
to ensure no failure marker is left over from a previous drill.

- TERM during the real health wait exits 143 after restoring and checking
  the previous daemon. KILL exits 137. A retry of the broken version then
  restores the recorded daemon and exits 1. Live checks verify the version.
- A forced manual rollback restart failure prints recovery and config
  guidance. Retrying rollback restores the release that was running.
- A separate temporary-HOME check with stubbed service and HTTP commands
  verified SIGINT exit 130, legacy symlink paths containing repeated
  slashes, and fallback past a marked saved version. A same-version retry
  also rejected a marked recovery target.
- A launchctl stub succeeded on the third bootstrap attempt and failed
  after six attempts when the job stayed unavailable. The Darwin branch
  uses `/bin/mv -fh`. Native macOS execution remains unverified.

`./scripts/check.sh installer` passed. After strengthening the interruption
assertions, I ran `./scripts/check.sh all` with Docker and ShellCheck.

```text
ok: 0 lint findings
ok listed=0 picked=163 executed=142 passed=163 failed=0 skipped=0 refused=0 cached=21
      Tests  177 passed (177)
  budget total: 95387 / 307200 B (93.2 KiB)
==> using container runtime: docker
==> upgrade, files-only rollback and fallback OK
==> first failed upgrade auto-revert and rollback refusal OK
==> live rollback OK
==> stale recorded release and failed fallback both refused
==> interrupted upgrade auto-revert OK
==> hard-kill retry recovery OK
==> manual rollback failure guidance and recovery OK
```

Last 30 lines of the Strike 1 full gate

```text
==> archive contents OK
==> using version 0.2.0 from archive filename
==> keeping existing configuration: /home/tester/.config/sangria/config.toml
==> wrote systemd user unit: /home/tester/.config/systemd/user/sangria.service
==> running: systemctl --user daemon-reload
==> running: systemctl --user enable sangria.service
install.sh: warning: could not enable linger automatically; run: sudo loginctl enable-linger "tester"
==> installed Sangria 0.2.0 in /home/tester/.local/share/sangria/versions/0.2.0
==> running: systemctl --user restart sangria.service
==> waiting for http://127.0.0.1:36189/api/health (up to 30 s)
==> health check OK: {"ok":true,"version":"0.2.0","engine_state":"starting"}
==> skipping Tailscale publishing (SANGRIA_NO_TAILSCALE=1)

Sangria 0.2.0 is installed.
Tailscale:      publishing skipped (SANGRIA_NO_TAILSCALE=1)
Local URL:      http://127.0.0.1:36189
Status:         systemctl --user status sangria.service
Logs:           journalctl --user -u sangria.service -f
Uninstall:      curl -fsSL https://raw.githubusercontent.com/SandunRathsara/sangria/main/install.sh | sh -s -- --uninstall
==> live health: {"ok":true,"version":"0.2.0","engine_state":"starting"}
==> using port 36189 from /home/tester/.config/sangria/config.toml
==> running: systemctl --user restart sangria.service
==> waiting for http://127.0.0.1:36189/api/health (up to 30 s)
==> health check OK: {"ok":true,"version":"0.2.0","engine_state":"starting"}
==> restored Sangria 0.2.0
==> live health: {"ok":true,"version":"0.2.0","engine_state":"starting"}
==> manual rollback failure guidance and recovery OK
==> all AT-13 checks passed
==> installer smoke test passed
==> [check] all OK
```

**Initial implementation**

All four acceptance commands exited 0 on nemeton. Blood 0.0.26 passed 163
tests with zero lint findings. The web suite passed 177 tests and the gzip
budget measured 95,387 of 307,200 bytes. Docker ran Ubuntu 24.04 with
`--network none`. The failed upgrade exited 1 and reported successful
recovery after a real 30-second timeout. Live HTTP checks independently
confirmed 0.1.0-test, 0.2.0 and the restored 0.1.0-test.

I also ran the compiled CLI with bad commands and flags (exit 2), verified
strict config rejection, and exercised both serve flag forms and the exact
environment opt-in on isolated loopback. Warnings named the ignored keys
and sections without their test values.

```sh
./scripts/check.sh daemon
./scripts/check.sh web
./scripts/check.sh installer
./scripts/check.sh all
```

Last 30 lines of the full gate

```text
==> archive contents OK
==> using version 0.2.0 from archive filename
==> keeping existing configuration: /home/tester/.config/sangria/config.toml
==> wrote systemd user unit: /home/tester/.config/systemd/user/sangria.service
==> running: systemctl --user daemon-reload
==> running: systemctl --user enable sangria.service
install.sh: warning: could not enable linger automatically; run: sudo loginctl enable-linger "tester"
==> installed Sangria 0.2.0 in /home/tester/.local/share/sangria/versions/0.2.0
==> running: systemctl --user restart sangria.service
==> waiting for http://127.0.0.1:45189/api/health (up to 30 s)
==> health check OK: {"ok":true,"version":"0.2.0","engine_state":"starting"}
==> skipping Tailscale publishing (SANGRIA_NO_TAILSCALE=1)

Sangria 0.2.0 is installed.
Tailscale:      publishing skipped (SANGRIA_NO_TAILSCALE=1)
Local URL:      http://127.0.0.1:45189
Status:         systemctl --user status sangria.service
Logs:           journalctl --user -u sangria.service -f
Uninstall:      curl -fsSL https://raw.githubusercontent.com/SandunRathsara/sangria/main/install.sh | sh -s -- --uninstall
==> live health: {"ok":true,"version":"0.2.0","engine_state":"starting"}
==> using port 45189 from /home/tester/.config/sangria/config.toml
==> running: systemctl --user restart sangria.service
==> waiting for http://127.0.0.1:45189/api/health (up to 30 s)
==> health check OK: {"ok":true,"version":"0.1.0-test","engine_state":"starting"}
==> restored Sangria 0.1.0-test
==> live health: {"ok":true,"version":"0.1.0-test","engine_state":"starting"}
==> live rollback OK
==> all AT-13 checks passed
==> installer smoke test passed
==> [check] all OK
```

## DEVIATIONS FROM THE BRIEF

**Retry 3**

- M1 reuses the existing `SWITCHING` flag instead of adding
  `LINK_REPLACED`.
- The strict version check means a service install with a custom
  `SANGRIA_VERSION` or archive name fails verification unless it matches
  the version built into the daemon. Official releases always match.
  `docs/compatibility.md` states this.
- The harness builds a second synthetic daemon, because the 0.0.9 rollback
  drill previously ran a 0.1.0-test binary.

**Retry 2**

- The `leftovers` drill group is now two groups, `unattended` and `paths`,
  to shorten the gate. No drill was removed.
- INT and TERM now make the harness exit after cleanup. Before, it cleaned
  up and then carried on without its temporary directory.

**Retry 1**

- The drills now run as four independent groups in parallel containers.
  The brief did not ask for this. The longer serial run had passed 4.5
  minutes, mostly in 30-second health timeouts. The installer gate now
  takes 1 min 45 s. Existing drills were regrouped, none were removed.
- As specified for Minor 4, a reinstall of an unmarked current version has
  no automatic fallback. This also applies when it fails its health check,
  which previously reverted to the recorded release. It now stays selected,
  is marked failed and prints the `--rollback` command.
- SIGINT was not drilled directly because a background shell job ignores
  it. It shares its handler with the drilled TERM and HUP paths.

**Earlier rounds**

The container uses a systemctl stand-in to manage real daemon
processes and a small Perl HTTP client in place of curl, which is absent
from the offline base image. The installer drill stubs aria2c discovery
and checks daemon health, independent of engine readiness. Native macOS
launchd was not exercised on this Linux host.

Blood warned about a known loop-vectorization issue in the installed
Clang 23.1.5 during optimized compilation. The build and tests passed.

## QUESTIONS

None. Round 3 confirmed the reinstall policy questioned in Retry 1.

## NOTES ADDED TO blood-notes.md

None.
