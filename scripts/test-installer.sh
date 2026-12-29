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

uninstall_sangria() {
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
uninstall_sangria --uninstall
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
uninstall_sangria --uninstall --purge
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
if ! uninstall_sangria --uninstall; then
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
