#!/bin/sh
# AT-13 installer smoke test in a clean container.
# POSIX sh, passes shellcheck -s sh.
set -eu

ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)

log() {
  printf '==> %s\n' "$*"
}

fail() {
  printf 'test-installer: %s\n' "$*" >&2
  exit 1
}

TMP_ROOT=""
cleanup() {
  if [ -n "$TMP_ROOT" ] && [ -d "$TMP_ROOT" ]; then
    rm -rf "$TMP_ROOT"
  fi
}

detect_runtime() {
  RUNTIME=""
  if command -v docker >/dev/null 2>&1 &&
    docker info >/dev/null 2>&1; then
    RUNTIME=docker
  elif command -v podman >/dev/null 2>&1 &&
    podman info >/dev/null 2>&1; then
    RUNTIME=podman
  else
    if [ "${SANGRIA_ALLOW_NO_CONTAINER:-}" = "1" ]; then
      log "no usable docker or podman; skipping installer smoke test (SANGRIA_ALLOW_NO_CONTAINER=1)"
      exit 0
    fi
    fail "docker or podman is required to run the installer smoke test (set SANGRIA_ALLOW_NO_CONTAINER=1 to skip)"
  fi
  log "using container runtime: $RUNTIME"
}

detect_target() {
  TEST_OS=$(uname -s)
  TEST_ARCH=$(uname -m)
  case "$TEST_OS:$TEST_ARCH" in
    Linux:x86_64 | Linux:amd64)
      TEST_TARGET=linux-x86_64
      ;;
    Linux:aarch64 | Linux:arm64)
      TEST_TARGET=linux-arm64
      ;;
    *)
      fail "container smoke test requires a Linux host (got $TEST_OS/$TEST_ARCH)"
      ;;
  esac
}

ensure_artifacts() {
  if [ ! -x "$ROOT/daemon/sangria" ] ||
    [ ! -f "$ROOT/web/dist/index.html" ]; then
    log "building web app"
    (cd "$ROOT/web" && npm run build)
    log "building daemon"
    (cd "$ROOT/daemon" && blood build -o sangria)
  fi
}

# Build a distinguishable daemon so /api/health proves which process is
# running. Only the version constant in a temporary source copy differs.
build_drill_archives() {
  log "building synthetic 0.1.0-test daemon for live upgrade drills"
  mkdir -p "$TMP_ROOT/daemon" "$TMP_ROOT/drill"
  cp "$ROOT/.blood-version" "$TMP_ROOT/"
  cp "$ROOT/daemon/"*.blood "$ROOT/daemon/package.lock" "$TMP_ROOT/daemon/"
  sed 's/^pub const VERSION: str = .*/pub const VERSION: str = "0.1.0-test"/' \
    "$ROOT/daemon/version.blood" > "$TMP_ROOT/daemon/version.blood"
  (cd "$TMP_ROOT/daemon" && blood build --dev -o "$TMP_ROOT/drill/sangria")
  cp -R "$ROOT/web/dist" "$TMP_ROOT/drill/web"
  tar -czf "$TMP_MOUNT/old.tar.gz" -C "$TMP_ROOT/drill" sangria web
  printf '#!/bin/sh\nexit 1\n' > "$TMP_ROOT/drill/sangria"
  tar -czf "$TMP_MOUNT/broken.tar.gz" -C "$TMP_ROOT/drill" sangria web
  (cd "$TMP_MOUNT" && sha256sum old.tar.gz broken.tar.gz >> SHA256SUMS.txt)
  chmod 644 "$TMP_MOUNT/old.tar.gz" "$TMP_MOUNT/broken.tar.gz"
}

write_container_harness() {
  cat > "$TMP_MOUNT/run-tests.sh" <<'HARNESS'
#!/bin/sh
# AT-13 installer smoke test, executed inside the clean container.
set -eu

VERSION=${SANGRIA_TEST_VERSION:?}
TARBALL_NAME=${SANGRIA_TEST_TARBALL:?}
TARBALL="/mnt/$TARBALL_NAME"

log() {
  printf '==> %s\n' "$*"
}

fail() {
  printf 'FAIL: %s\n' "$*" >&2
  exit 1
}

assert_file() {
  [ -f "$1" ] || fail "expected file to exist: $1"
}

assert_exists() {
  if [ ! -e "$1" ] && [ ! -L "$1" ]; then
    fail "expected path to exist: $1"
  fi
}

assert_missing() {
  if [ -e "$1" ] || [ -L "$1" ]; then
    fail "expected path to be absent: $1"
  fi
}

if [ "$(id -u)" -eq 0 ]; then
  log "step 1: root refusal"
  if SANGRIA_NO_SERVICE=1 SANGRIA_NO_TAILSCALE=1 \
    SANGRIA_TARBALL="$TARBALL" \
    sh /mnt/install.sh >/tmp/root-install.log 2>&1; then
    fail "install.sh succeeded when run as root"
  fi
  grep -q "regular user, not root" /tmp/root-install.log ||
    fail "root refusal message missing"
  log "root refusal OK"

  log "switching to non-root test user"
  mkdir -p /home/tester
  chown 1000:1000 /home/tester
  cd /home/tester
  exec /usr/bin/env -i \
    HOME=/home/tester \
    USER=tester \
    LOGNAME=tester \
    PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
    SANGRIA_TEST_VERSION="$VERSION" \
    SANGRIA_TEST_TARBALL="$TARBALL_NAME" \
    /usr/bin/setpriv --reuid=1000 --regid=1000 --clear-groups \
    sh /mnt/run-tests.sh
fi

DATA_ROOT="$HOME/.local/share/sangria"
VERSIONS="$DATA_ROOT/versions"
VERSION_DIR="$VERSIONS/$VERSION"
CURRENT="$DATA_ROOT/current"
BIN="$HOME/.local/bin/sangria"
CONFIG_ROOT="$HOME/.config/sangria"
CONFIG="$CONFIG_ROOT/config.toml"
DATA_STATE="$DATA_ROOT/data"
DOWNLOADS="$HOME/Downloads"
KEEP_FILE="$DOWNLOADS/keep-me.bin"

install_sangria() {
  SANGRIA_NO_SERVICE=1 SANGRIA_NO_TAILSCALE=1 \
    SANGRIA_TARBALL="$TARBALL" sh /mnt/install.sh
}

files_only() {
  SANGRIA_NO_SERVICE=1 SANGRIA_NO_TAILSCALE=1 \
    sh /mnt/install.sh "$@"
}

log "step 2: checksum mismatch refusal"
if SANGRIA_NO_SERVICE=1 SANGRIA_NO_TAILSCALE=1 \
  SANGRIA_TARBALL="$TARBALL" \
  SANGRIA_SHA256SUMS=/mnt/bad/SHA256SUMS.txt \
  sh /mnt/install.sh >/tmp/checksum.log 2>&1; then
  fail "install.sh succeeded despite checksum mismatch"
fi
grep -q "SHA-256 mismatch" /tmp/checksum.log ||
  fail "checksum mismatch message missing"
assert_missing "$VERSION_DIR"
log "checksum mismatch refusal OK"

log "step 3: fresh install"
install_sangria
assert_file "$VERSION_DIR/sangria"
[ -x "$VERSION_DIR/sangria" ] ||
  fail "installed binary is not executable"
assert_file "$VERSION_DIR/web/index.html"
[ -L "$CURRENT" ] || fail "current symlink missing"
[ -L "$BIN" ] || fail "bin symlink missing"
assert_file "$CONFIG"
[ -d "$DATA_STATE" ] || fail "data directory missing"
DATA_MODE=$(stat -c '%a' "$DATA_STATE")
[ "$DATA_MODE" = "700" ] ||
  fail "data directory mode is $DATA_MODE, expected 700"
VERSION_OUTPUT=$("$BIN" version)
[ "$VERSION_OUTPUT" = "sangria $VERSION" ] ||
  fail "sangria version printed '$VERSION_OUTPUT', expected 'sangria $VERSION'"
log "fresh install OK"

log "step 4: idempotent update"
printf '\n# sentinel-config-preserved\n' >> "$CONFIG"
printf '{"sentinel":"keep"}\n' > "$DATA_STATE/downloads.json"
mkdir -p "$DOWNLOADS"
printf 'downloaded-file-content\n' > "$KEEP_FILE"
KEEP_SUM=$(sha256sum "$KEEP_FILE" | awk '{print $1}')
install_sangria
grep -q '# sentinel-config-preserved' "$CONFIG" ||
  fail "config.toml was overwritten on update"
[ -f "$DATA_STATE/downloads.json" ] ||
  fail "data/downloads.json missing after update"
grep -q 'sentinel' "$DATA_STATE/downloads.json" ||
  fail "data/downloads.json content changed"
[ -f "$KEEP_FILE" ] || fail "user downloaded file disappeared on update"
AFTER_SUM=$(sha256sum "$KEEP_FILE" | awk '{print $1}')
[ "$AFTER_SUM" = "$KEEP_SUM" ] ||
  fail "user downloaded file changed on update"
VERSION_OUTPUT=$("$BIN" version)
[ "$VERSION_OUTPUT" = "sangria $VERSION" ] ||
  fail "sangria version after update printed '$VERSION_OUTPUT'"
log "idempotent update OK"

log "step 5: uninstall without purge keeps data and config"
files_only --uninstall
assert_missing "$VERSIONS"
assert_missing "$CURRENT"
assert_missing "$BIN"
assert_file "$CONFIG"
assert_file "$DATA_STATE/downloads.json"
assert_file "$KEEP_FILE"
log "uninstall without purge OK"

log "step 6: reinstall then uninstall with purge"
install_sangria
assert_file "$BIN"
assert_file "$CONFIG"
files_only --uninstall --purge
assert_missing "$VERSIONS"
assert_missing "$CURRENT"
assert_missing "$BIN"
assert_missing "$CONFIG"
assert_missing "$CONFIG_ROOT"
assert_missing "$DATA_STATE"
assert_missing "$DATA_ROOT"
assert_file "$KEEP_FILE"
PURGE_SUM=$(sha256sum "$KEEP_FILE" | awk '{print $1}')
[ "$PURGE_SUM" = "$KEEP_SUM" ] ||
  fail "user downloaded file changed during purge"
log "uninstall with purge OK"

log "step 7: idempotent repeat uninstall"
if ! files_only --uninstall; then
  fail "repeat --uninstall exited non-zero"
fi
log "repeat uninstall OK"

log "step 8: stubbed tailscale removes only Sangria entry"
STUB_DIR="$HOME/stub-bin"
TS_LOG="$HOME/tailscale.log"
mkdir -p "$STUB_DIR"
cat > "$STUB_DIR/tailscale" <<'STUB'
#!/bin/sh
printf '%s\n' "$*" >> "$TAILSCALE_LOG"
case "$*" in
  "serve status --json")
    cat <<'JSON'
{
  "TCP": {},
  "Web": {
    "sangria-test.tailnet.ts.net:443": {
      "Handlers": {
        "/": {
          "Proxy": "http://127.0.0.1:9999"
        }
      }
    },
    "sangria-test.tailnet.ts.net:8443": {
      "Handlers": {
        "/": {
          "Proxy": "http://127.0.0.1:7264"
        }
      }
    }
  }
}
JSON
    ;;
  "serve --https=8443 off")
    exit 0
    ;;
  *)
    printf 'tailscale stub: unexpected invocation: %s\n' "$*" >&2
    exit 1
    ;;
esac
STUB
chmod 755 "$STUB_DIR/tailscale"
: > "$TS_LOG"
if ! (
  unset SANGRIA_NO_TAILSCALE
  PATH="$STUB_DIR:$PATH" TAILSCALE_LOG="$TS_LOG" SANGRIA_NO_SERVICE=1 \
    sh /mnt/install.sh --uninstall >/tmp/ts-uninstall.log 2>&1
); then
  cat /tmp/ts-uninstall.log >&2
  fail "uninstall with stubbed tailscale failed"
fi
grep -q 'serve --https=8443 off' "$TS_LOG" ||
  fail "tailscale serve entry on port 8443 was not turned off"
if grep -q 'serve --https=443 off' "$TS_LOG"; then
  fail "unexpectedly turned off unrelated tailscale serve entry on port 443"
fi
if grep -q 'reset' "$TS_LOG"; then
  fail "uninstall ran tailscale serve reset"
fi
log "stubbed tailscale selective removal OK"

log "step 9: upgrade retains both releases, user files and rollback metadata"
OLD=0.1.0-test
PREVIOUS="$DATA_ROOT/.previous-version"
SANGRIA_NO_SERVICE=1 SANGRIA_NO_TAILSCALE=1 SANGRIA_VERSION="$OLD" \
  SANGRIA_TARBALL=/mnt/old.tar.gz sh /mnt/install.sh
[ "$("$BIN" version)" = "sangria $OLD" ] || fail "wrong initial version"
assert_missing "$PREVIOUS"

expect_failure() {
  rc=0
  "$@" > /tmp/expected-failure.log 2>&1 || rc=$?
  if [ "$rc" -ne 1 ]; then
    cat /tmp/expected-failure.log >&2
    fail "expected exit 1, got $rc from $*"
  fi
}

expect_failure files_only --rollback
grep -q 'no previous version installed' /tmp/expected-failure.log ||
  fail "missing rollback guidance"
expect_failure files_only --rollback --uninstall
expect_failure files_only --purge --rollback
[ "$(readlink "$CURRENT")" = "$VERSIONS/$OLD" ] || fail "current changed on refusal"

# The container has its own loopback namespace. Use an OS-selected port.
PORT=$(perl -MIO::Socket::INET -e '
  print IO::Socket::INET->new(LocalAddr=>"127.0.0.1", LocalPort=>0, Listen=>1)->sockport')
printf '[server]\nport = %s\n# upgrade sentinel\n' "$PORT" > "$CONFIG"
printf '{"schema":1,"next_id":42,"downloads":[]}\n' > "$DATA_STATE/downloads.json"
assert_preserved() {
  grep -q '# upgrade sentinel' "$CONFIG" || fail "lost config"
  grep -q '"next_id":42' "$DATA_STATE/downloads.json" || fail "lost state"
  [ "$(sha256sum "$KEEP_FILE" | awk '{print $1}')" = "$KEEP_SUM" ] || fail "download changed"
}

assert_version() {
  [ "$(readlink "$CURRENT")" = "$VERSIONS/$1" ] || fail "expected current $1"
  [ "$(cat "$PREVIOUS")" = "$2" ] || fail "expected previous $2"
  assert_preserved
}

install_sangria
assert_file "$VERSIONS/$OLD/sangria"
assert_file "$VERSION_DIR/sangria"
assert_version "$VERSION" "$OLD"
install_sangria
assert_version "$VERSION" "$OLD"
# Invalid metadata must fall back to a lower release, with stable above rc.
for candidate in 0.1.0 0.1.0-rc1 99.9.0 99.10.0; do
  mkdir "$VERSIONS/$candidate"
  cp "$BIN" "$VERSIONS/$candidate/sangria"
done
ln -s "$VERSION_DIR" "$VERSIONS/999.0.0"
printf '../current\n' > "$PREVIOUS"
files_only --rollback
assert_version 0.1.0 "$VERSION"
files_only --rollback
assert_version "$VERSION" 0.1.0
rm -rf "$VERSIONS/0.1.0" "$VERSIONS/0.1.0-rc1"
rm "$PREVIOUS"
files_only --rollback
assert_version "$OLD" "$VERSION"
# Without a lower release, numeric order must put 99.10 above 99.9.
rm "$PREVIOUS"
files_only --rollback
assert_version 99.10.0 "$OLD"
files_only --rollback
assert_version "$OLD" 99.10.0
rm -rf "$VERSIONS/99.9.0" "$VERSIONS/99.10.0" "$VERSIONS/999.0.0"
# Start the first-upgrade drill with only A installed.
rm -rf "$VERSION_DIR"
rm "$PREVIOUS"
log "upgrade, files-only rollback and fallback OK"

log "step 10: failed live upgrade automatically restores the healthy daemon"
# ubuntu:24.04 has no curl or init system. The client makes a real loopback
# HTTP request. The systemctl stand-in stops and starts the installed binary.
cat > "$STUB_DIR/curl" <<'CLIENT'
#!/usr/bin/perl
use strict;
use IO::Socket::INET;
alarm 2;
my ($port) = $ARGV[-1] =~ m{^http://127\.0\.0\.1:(\d+)/api/health$} or die "unexpected URL";
my $sock = IO::Socket::INET->new(PeerAddr=>"127.0.0.1", PeerPort=>$port, Timeout=>2) or exit 1;
print $sock "GET /api/health HTTP/1.1\r\nHost: 127.0.0.1:$port\r\nConnection: close\r\n\r\n";
local $/;
my ($headers, $body) = split /\r\n\r\n/, <$sock>, 2;
exit 1 unless $headers =~ m{^HTTP/1\.[01] 200 };
print $body;
CLIENT
cat > "$STUB_DIR/systemctl" <<'SERVICE'
#!/bin/sh
set -eu
case "$*" in
  "--user daemon-reload" | "--user enable sangria.service") exit 0 ;;
  "--user reset-failed sangria.service") touch "$HOME/reset"; exit 0 ;;
  "--user restart sangria.service")
    # Model systemd's start limit on every restart, including recovery.
    [ -f "$HOME/reset" ] || { echo start-limit-hit >&2; exit 1; }
    rm "$HOME/reset"
    ;;
  "--user stop sangria.service") ;;
  *) exit 1 ;;
esac
if [ -f "$HOME/pid" ]; then
  pid=$(cat "$HOME/pid")
  kill "$pid" 2>/dev/null || true
  retries=100
  while [ -e "/proc/$pid/stat" ] && ! grep -q ') Z ' "/proc/$pid/stat"; do
    [ "$retries" -gt 0 ] || exit 1
    retries=$((retries - 1))
    sleep 0.1
  done
  rm "$HOME/pid"
fi
if [ "$2" = restart ]; then
  current="$HOME/.local/share/sangria/current"
  readlink "$current" >> "$HOME/restarts"
  if [ -f "$HOME/fail-restart" ]; then
    rm "$HOME/fail-restart"
    exit 1
  fi
  "$current/sangria" serve </dev/null >>"$HOME/service.log" 2>&1 &
  echo "$!" > "$HOME/pid"
fi
SERVICE
cat > "$STUB_DIR/aria2c" <<'ARIA'
#!/bin/sh
[ "$1" = --version ] || exit 1
echo "aria2 version 1.37.0"
ARIA
chmod 755 "$STUB_DIR/systemctl" "$STUB_DIR/curl" "$STUB_DIR/aria2c"
export PATH="$STUB_DIR:$PATH" SANGRIA_NO_TAILSCALE=1
trap 'systemctl --user stop sangria.service' EXIT

assert_healthy() {
  health=$(curl -fsS --max-time 2 "http://127.0.0.1:$PORT/api/health") ||
    fail "health endpoint unavailable"
  log "live health: $health"
  printf '%s' "$health" | grep -q '"ok":true' || fail "unhealthy daemon"
  printf '%s' "$health" | grep -Fq "\"version\":\"$1\"" || fail "wrong running version"
}

assert_rollback_refused() {
  before=$(cat "$HOME/restarts")
  expect_failure sh /mnt/install.sh --rollback
  grep -q 'no previous version installed' /tmp/expected-failure.log ||
    fail "failed release was eligible for rollback"
  [ "$(readlink "$CURRENT")" = "$VERSIONS/$OLD" ] || fail "refusal changed current"
  [ "$(cat "$HOME/restarts")" = "$before" ] || fail "refusal restarted the service"
  assert_healthy "$OLD"
  assert_preserved
}

failed_upgrade() {
  expect_failure env SANGRIA_VERSION="$VERSION" SANGRIA_TARBALL=/mnt/broken.tar.gz sh /mnt/install.sh
  cat /tmp/expected-failure.log
  grep -Fq "automatically reverted to $OLD (healthy)" /tmp/expected-failure.log ||
    fail "missing automatic revert diagnostic"
  [ "$(tail -n 2 "$HOME/restarts" | head -n 1)" = "$VERSION_DIR" ] || fail "upgrade never started"
  [ "$(tail -n 1 "$HOME/restarts")" = "$VERSIONS/$OLD" ] || fail "previous daemon never restarted"
  assert_file "$VERSIONS/.failed-$VERSION"
  assert_rollback_refused
}

SANGRIA_VERSION="$OLD" SANGRIA_TARBALL=/mnt/old.tar.gz sh /mnt/install.sh
assert_healthy "$OLD"
assert_missing "$PREVIOUS"
# The original symlink has no redundant separators.
export XDG_DATA_HOME="$HOME/.local/share///"
failed_upgrade
assert_missing "$PREVIOUS"
log "first failed upgrade auto-revert and rollback refusal OK"

log "step 11: healthy upgrade and live manual rollback"
SANGRIA_TARBALL="$TARBALL" sh /mnt/install.sh
assert_missing "$VERSIONS/.failed-$VERSION"
assert_version "$VERSION" "$OLD"
assert_healthy "$VERSION"
sh /mnt/install.sh --rollback
assert_version "$OLD" "$VERSION"
assert_healthy "$OLD"
log "live rollback OK"

log "step 12: failed reinstall of the recorded rollback target"
failed_upgrade
assert_version "$OLD" "$VERSION"
log "stale recorded release and failed fallback both refused"

interrupt_upgrade() {
  # Confirm the candidate is eligible before each interruption so a marker
  # from an earlier drill cannot hide a missing write during the switch.
  SANGRIA_TARBALL="$TARBALL" sh /mnt/install.sh
  sh /mnt/install.sh --rollback
  assert_missing "$VERSIONS/.failed-$VERSION"
  assert_version "$OLD" "$VERSION"
  signal=$1
  log_file="$HOME/interrupt-$signal.log"
  SANGRIA_TARBALL=/mnt/broken.tar.gz SANGRIA_VERSION="$VERSION" \
    sh /mnt/install.sh >"$log_file" 2>&1 &
  installer=$!
  retries=100
  until grep -q "waiting for http://127.0.0.1:$PORT/api/health" "$log_file"; do
    if ! kill -0 "$installer" 2>/dev/null || [ "$retries" -eq 0 ]; then
      cat "$log_file" >&2
      fail "installer did not enter health wait"
    fi
    retries=$((retries - 1))
    sleep 0.1
  done
  assert_version "$VERSION" "$OLD"
  assert_file "$VERSIONS/.failed-$VERSION"
  kill -s "$signal" "$installer"
  rc=0
  wait "$installer" || rc=$?
  cat "$log_file"
  [ "$rc" -eq "$2" ] || fail "$signal exited $rc, expected $2"
}

log "step 13: TERM during health wait restores the running release"
interrupt_upgrade TERM 143
assert_rollback_refused
log "interrupted upgrade auto-revert OK"

log "step 14: KILL during health wait and retry of the same version"
interrupt_upgrade KILL 137
assert_version "$VERSION" "$OLD"
failed_upgrade
log "hard-kill retry recovery OK"

log "step 15: failed manual rollback explains how to recover"
SANGRIA_TARBALL="$TARBALL" sh /mnt/install.sh
assert_healthy "$VERSION"
touch "$HOME/fail-restart"
expect_failure sh /mnt/install.sh --rollback
grep -Fq -- '--rollback' /tmp/expected-failure.log || fail "missing rollback retry guidance"
grep -Fq 'README.md' /tmp/expected-failure.log || fail "missing downgrade guidance"
grep -Fq 'SANGRIA_ALLOW_UNKNOWN_CONFIG=1' /tmp/expected-failure.log || fail "missing config guidance"
assert_file "$VERSIONS/.failed-$OLD"
assert_version "$OLD" "$VERSION"
sh /mnt/install.sh --rollback
assert_healthy "$VERSION"
log "manual rollback failure guidance and recovery OK"

systemctl --user stop sangria.service
trap - EXIT
assert_preserved

log "all AT-13 checks passed"
HARNESS
  chmod 644 "$TMP_MOUNT/run-tests.sh"
}

main() {
  detect_runtime
  detect_target
  TMP_ROOT=$(mktemp -d "${TMPDIR:-/tmp}/sangria-installer-test.XXXXXX")
  trap cleanup EXIT INT TERM
  TMP_OUT="$TMP_ROOT/out"
  TMP_MOUNT="$TMP_ROOT/mnt"
  mkdir -p "$TMP_OUT" "$TMP_MOUNT/bad"

  ensure_artifacts

  VERSION=$(tr -d ' \t\r\n' < "$ROOT/VERSION")
  VERSION=${VERSION#v}
  [ -n "$VERSION" ] || fail "VERSION file is empty"
  ARCHIVE_NAME="sangria-$VERSION-$TEST_TARGET.tar.gz"

  log "building release archive"
  "$ROOT/scripts/build-release.sh" --skip-build --out-dir "$TMP_OUT"

  for f in "$TMP_OUT"/*; do
    if [ -f "$f" ]; then
      chmod 644 "$f"
    fi
  done
  chmod 755 "$TMP_OUT"

  cp "$TMP_OUT/$ARCHIVE_NAME" "$TMP_MOUNT/$ARCHIVE_NAME"
  cp "$TMP_OUT/SHA256SUMS.txt" "$TMP_MOUNT/SHA256SUMS.txt"
  cp "$ROOT/install.sh" "$TMP_MOUNT/install.sh"
  awk -v name="$ARCHIVE_NAME" \
    'BEGIN { print "0000000000000000000000000000000000000000000000000000000000000000  " name }' \
    > "$TMP_MOUNT/bad/SHA256SUMS.txt"
  chmod 644 "$TMP_MOUNT/$ARCHIVE_NAME" \
    "$TMP_MOUNT/SHA256SUMS.txt" \
    "$TMP_MOUNT/install.sh" \
    "$TMP_MOUNT/bad/SHA256SUMS.txt"
  build_drill_archives
  write_container_harness

  chmod 755 "$TMP_ROOT" "$TMP_OUT" "$TMP_MOUNT" "$TMP_MOUNT/bad"

  log "running AT-13 in a clean ubuntu:24.04 container"
  "$RUNTIME" run --rm \
    --network none \
    -v "$TMP_MOUNT:/mnt:ro" \
    -e "SANGRIA_TEST_VERSION=$VERSION" \
    -e "SANGRIA_TEST_TARBALL=$ARCHIVE_NAME" \
    ubuntu:24.04 sh /mnt/run-tests.sh

  log "installer smoke test passed"
}

main "$@"
