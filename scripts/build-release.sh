#!/bin/sh
# Build and package a Sangria release archive and SHA256SUMS.txt.
set -eu

REPO_ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)

usage() {
  cat <<'EOF'
Usage: ./scripts/build-release.sh [--out-dir DIR] [--target TARGET]
                                  [--version VER] [--skip-build]

Options:
  --out-dir DIR    Directory to write the archive and SHA256SUMS.txt
                   (default: <repo>/dist)
  --target TARGET  linux-x86_64 | linux-arm64 | macos-arm64
                   (default: auto-detected from uname)
  --version VER    Release version (default: contents of <repo>/VERSION)
  --skip-build     Reuse existing daemon/sangria and web/dist artifacts
  -h, --help       Show this help
EOF
}

log() {
  printf '%s\n' "$*"
}

fail() {
  printf 'build-release: %s\n' "$*" >&2
  exit 1
}

detect_target() {
  os_name=$(uname -s)
  arch_name=$(uname -m)
  case "$os_name" in
    Linux)
      case "$arch_name" in
        x86_64 | amd64) printf '%s\n' "linux-x86_64" ;;
        aarch64 | arm64) printf '%s\n' "linux-arm64" ;;
        *) fail "unsupported OS/arch: $os_name/$arch_name" ;;
      esac
      ;;
    Darwin)
      case "$arch_name" in
        arm64 | aarch64) printf '%s\n' "macos-arm64" ;;
        *) fail "unsupported OS/arch: $os_name/$arch_name" ;;
      esac
      ;;
    *)
      fail "unsupported OS/arch: $os_name/$arch_name"
      ;;
  esac
}

validate_target() {
  case "$1" in
    linux-x86_64 | linux-arm64 | macos-arm64) ;;
    *) fail "unsupported target: $1 (expected linux-x86_64, linux-arm64 or macos-arm64)" ;;
  esac
}

sha256_of_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -- "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 -- "$1" | awk '{print $1}'
  else
    fail "no SHA-256 tool found (need sha256sum or shasum)"
  fi
}

read_version() {
  [ -f "$REPO_ROOT/VERSION" ] || fail "VERSION file not found at $REPO_ROOT/VERSION"
  tr -d ' \t\r\n' < "$REPO_ROOT/VERSION"
}

do_build() {
  log "==> building web app"
  (cd "$REPO_ROOT/web" && npm run build)
  log "==> building daemon"
  (cd "$REPO_ROOT/daemon" && blood build -o sangria)
}

check_artifacts() {
  [ -x "$REPO_ROOT/daemon/sangria" ] ||
    fail "missing daemon binary at $REPO_ROOT/daemon/sangria (run without --skip-build)"
  [ -f "$REPO_ROOT/web/dist/index.html" ] ||
    fail "missing web build at $REPO_ROOT/web/dist/index.html (run without --skip-build)"
  [ -f "$REPO_ROOT/web/dist/sw.js" ] ||
    fail "missing web service worker at $REPO_ROOT/web/dist/sw.js"
  [ -f "$REPO_ROOT/web/dist/icons/icon-192.png" ] ||
    fail "missing web icon at $REPO_ROOT/web/dist/icons/icon-192.png"
  [ -f "$REPO_ROOT/LICENSE" ] ||
    fail "missing LICENSE at $REPO_ROOT/LICENSE"
  for font_license in LICENSE-Inter.txt LICENSE-JetBrains-Mono.txt; do
    [ -s "$REPO_ROOT/web/dist/licenses/$font_license" ] ||
      fail "missing or empty font licence at $REPO_ROOT/web/dist/licenses/$font_license"
  done
}

stage_payload() {
  STAGE="$TMP_DIR/stage"
  mkdir -p "$STAGE/web"

  cp "$REPO_ROOT/daemon/sangria" "$STAGE/sangria"
  chmod 0755 "$STAGE/sangria"

  (cd "$REPO_ROOT/web/dist" && cp -R . "$STAGE/web/")

  cp "$REPO_ROOT/LICENSE" "$STAGE/LICENSE"

  STAGE_ITEMS="sangria web LICENSE"
  if [ -f "$REPO_ROOT/THIRD-PARTY-NOTICES.md" ]; then
    cp "$REPO_ROOT/THIRD-PARTY-NOTICES.md" "$STAGE/THIRD-PARTY-NOTICES.md"
    STAGE_ITEMS="$STAGE_ITEMS THIRD-PARTY-NOTICES.md"
  else
    log "note: THIRD-PARTY-NOTICES.md not found; packaging without it"
  fi
  if [ -f "$REPO_ROOT/README.md" ]; then
    cp "$REPO_ROOT/README.md" "$STAGE/README.md"
    STAGE_ITEMS="$STAGE_ITEMS README.md"
  else
    log "note: README.md not found; packaging without it"
  fi
}

make_archive() {
  ARCHIVE_NAME="sangria-${VERSION}-${TARGET}.tar.gz"
  ARCHIVE_PATH="$OUT_DIR/$ARCHIVE_NAME"

  # Build from the staging directory's top level, with no wrapper folder.
  # shellcheck disable=SC2086 # STAGE_ITEMS is a fixed list built above.
  (cd "$STAGE" && tar -czf "$TMP_DIR/$ARCHIVE_NAME" $STAGE_ITEMS)

  cp "$TMP_DIR/$ARCHIVE_NAME" "$OUT_DIR/$ARCHIVE_NAME"

  digest=$(sha256_of_file "$OUT_DIR/$ARCHIVE_NAME")
  case "$digest" in
    [0-9a-f][0-9a-f]*) ;;
    *) fail "unexpected sha256 output for $ARCHIVE_NAME" ;;
  esac
  if [ "${#digest}" -ne 64 ]; then
    fail "unexpected sha256 length (${#digest}) for $ARCHIVE_NAME"
  fi

  printf '%s  %s\n' "$digest" "$ARCHIVE_NAME" > "$OUT_DIR/SHA256SUMS.txt"

  log "archive: $ARCHIVE_PATH"
  log "checksum: $digest  $ARCHIVE_NAME"
  log "checksums: $OUT_DIR/SHA256SUMS.txt"
}

cleanup() {
  if [ -n "$TMP_DIR" ] && [ -d "$TMP_DIR" ]; then
    rm -rf "$TMP_DIR"
  fi
}

main() {
  OUT_DIR=""
  TARGET=""
  VERSION=""
  SKIP_BUILD=0
  TMP_DIR=""

  while [ "$#" -gt 0 ]; do
    case "$1" in
      --out-dir)
        [ "$#" -ge 2 ] || fail "--out-dir requires a value"
        OUT_DIR=$2
        shift 2
        ;;
      --target)
        [ "$#" -ge 2 ] || fail "--target requires a value"
        TARGET=$2
        shift 2
        ;;
      --version)
        [ "$#" -ge 2 ] || fail "--version requires a value"
        VERSION=$2
        shift 2
        ;;
      --skip-build)
        SKIP_BUILD=1
        shift
        ;;
      -h | --help)
        usage
        exit 0
        ;;
      *)
        fail "unknown option: $1 (try --help)"
        ;;
    esac
  done

  if [ -z "$VERSION" ]; then
    VERSION=$(read_version)
  fi
  [ -n "$VERSION" ] || fail "version must not be empty"
  case "$VERSION" in
    *[!A-Za-z0-9._+-]*) fail "invalid version string: $VERSION" ;;
  esac
  VERSION=${VERSION#v}

  if [ -z "$TARGET" ]; then
    TARGET=$(detect_target)
  fi
  validate_target "$TARGET"

  if [ -z "$OUT_DIR" ]; then
    OUT_DIR="$REPO_ROOT/dist"
  fi
  mkdir -p "$OUT_DIR"
  OUT_DIR=$(CDPATH='' cd -- "$OUT_DIR" && pwd)

  TMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/sangria-release.XXXXXX")
  trap cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  if [ "$SKIP_BUILD" -eq 1 ]; then
    log "==> skipping build (--skip-build)"
  else
    do_build
  fi

  check_artifacts
  stage_payload
  make_archive
}

main "$@"
