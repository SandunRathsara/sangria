#!/bin/sh
# Sangria installer and updater.
# POSIX sh: all logic lives in functions, invoked from the final main "$@" line.
set -eu

usage() {
  cat <<'EOF'
Usage: install.sh [OPTIONS]

Installs or updates Sangria under the current user's home directory.
Can be run directly or piped from the README one-liner.

Options:
  -h, --help       Show this help and exit
  --rollback       Restore the previous installed version and restart the service.
  --uninstall      Stop and remove Sangria's service, its own tailscale serve
                   entry, program files and the ~/.local/bin/sangria symlink.
                   Configuration, history and downloaded files are kept.
  --purge          Must be used with --uninstall. Also removes configuration
                   and state (never removes downloaded files).

Environment:
  SANGRIA_REPO          GitHub owner/repository (default: SandunRathsara/sangria)
  SANGRIA_VERSION       Release version to install (default: latest release)
  SANGRIA_TARBALL       Install from a local .tar.gz instead of downloading
  SANGRIA_SHA256SUMS    Checksum file to use with SANGRIA_TARBALL
  SANGRIA_PORT          Daemon loopback port (default: 7264)
  SANGRIA_HTTPS_PORT    HTTPS port for tailscale serve (default: 443, then 8443/10000)
  SANGRIA_NO_TAILSCALE  Set to 1 to skip tailscale serve publishing
  SANGRIA_NO_SERVICE    Set to 1 to install files only and skip service setup
EOF
}

# A closed pipe or terminal must not stop recovery through set -e.
log() {
  printf '%s\n' "$*" || :
}

warn() {
  printf 'install.sh: warning: %s\n' "$*" >&2 || :
}

fail() {
  printf 'install.sh: %s\n' "$*" >&2
  exit 1
}

parse_args() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      -h | --help)
        usage
        exit 0
        ;;
      --rollback)
        ROLLBACK=1
        ;;
      --uninstall)
        UNINSTALL=1
        ;;
      --purge)
        PURGE=1
        ;;
      --)
        shift
        if [ "$#" -gt 0 ]; then
          fail "unexpected argument: $1 (try --help)"
        fi
        break
        ;;
      -*)
        fail "unknown option: $1 (try --help)"
        ;;
      *)
        fail "unexpected argument: $1 (try --help)"
        ;;
    esac
    shift
  done

  if [ "$ROLLBACK" -eq 1 ] && { [ "$UNINSTALL" -eq 1 ] || [ "$PURGE" -eq 1 ]; }; then
    fail "--rollback cannot be combined with --uninstall or --purge"
  fi
  if [ "$PURGE" -eq 1 ] && [ "$UNINSTALL" -ne 1 ]; then
    fail "--purge must be combined with --uninstall (try: install.sh --uninstall --purge)"
  fi
}

refuse_root() {
  RR_UID=$(id -u)
  if [ "$RR_UID" -eq 0 ]; then
    printf 'Sangria must be installed as a regular user, not root.\n' >&2
    exit 1
  fi
}

validate_repo() {
  VR_REPO=$1
  case "$VR_REPO" in
    '' | *[!A-Za-z0-9._/-]*)
      fail "SANGRIA_REPO must be in owner/repository form (got '$VR_REPO')"
      ;;
  esac
  case "$VR_REPO" in
    */*) ;;
    *) fail "SANGRIA_REPO must be in owner/repository form (got '$VR_REPO')" ;;
  esac
  VR_OWNER=${VR_REPO%%/*}
  VR_NAME=${VR_REPO#*/}
  case "$VR_NAME" in
    '' | */*)
      fail "SANGRIA_REPO must be in owner/repository form (got '$VR_REPO')"
      ;;
  esac
  case "$VR_OWNER" in
    '' | . | ..)
      fail "SANGRIA_REPO must be in owner/repository form (got '$VR_REPO')"
      ;;
  esac
  case "$VR_NAME" in
    . | ..)
      fail "SANGRIA_REPO must be in owner/repository form (got '$VR_REPO')"
      ;;
  esac
}

normalize_port() {
  NP_VALUE=$1
  NP_NAME=$2
  case "$NP_VALUE" in
    '' | *[!0-9]*)
      fail "$NP_NAME must be an integer from 1 to 65535 (got '$1')"
      ;;
  esac
  while [ "${NP_VALUE#0}" != "$NP_VALUE" ]; do
    NP_VALUE=${NP_VALUE#0}
  done
  if [ -z "$NP_VALUE" ]; then
    NP_VALUE=0
  fi
  if [ "${#NP_VALUE}" -gt 5 ] ||
    [ "$NP_VALUE" -lt 1 ] ||
    [ "$NP_VALUE" -gt 65535 ]; then
    fail "$NP_NAME must be an integer from 1 to 65535 (got '$1')"
  fi
  printf '%s\n' "$NP_VALUE"
}

normalize_version() {
  NV_VALUE=$1
  NV_VALUE=${NV_VALUE#v}
  if [ -z "$NV_VALUE" ]; then
    fail "version must not be empty"
  fi
  case "$NV_VALUE" in
    . | .. | *[!A-Za-z0-9._+-]*)
      fail "invalid version string: $1"
      ;;
  esac
  printf '%s\n' "$NV_VALUE"
}

# The root directory becomes an empty prefix, so "$prefix/name" stays valid.
normalize_dir() {
  ND_PATH=$(printf '%s\n' "$1" | sed 's|//*|/|g')
  printf '%s\n' "${ND_PATH%/}"
}

load_env() {
  if [ -z "${HOME:-}" ]; then
    fail "HOME is not set"
  fi

  LE_REPO=${SANGRIA_REPO:-SandunRathsara/sangria}
  validate_repo "$LE_REPO"
  REPO=$LE_REPO

  PORT=$(normalize_port "${SANGRIA_PORT:-7264}" "SANGRIA_PORT")
  if [ -n "${SANGRIA_HTTPS_PORT:-}" ]; then
    HTTPS_PORT=$(normalize_port "$SANGRIA_HTTPS_PORT" "SANGRIA_HTTPS_PORT")
  else
    HTTPS_PORT=""
  fi

  NO_SERVICE=0
  if [ "${SANGRIA_NO_SERVICE:-}" = "1" ]; then
    NO_SERVICE=1
  fi
  NO_TAILSCALE=0
  if [ "${SANGRIA_NO_TAILSCALE:-}" = "1" ]; then
    NO_TAILSCALE=1
  fi

  if [ -n "${SANGRIA_VERSION:-}" ]; then
    VERSION=$(normalize_version "$SANGRIA_VERSION")
  else
    VERSION=""
  fi

  CHECKSUM_FILE=""
  if [ -n "${SANGRIA_TARBALL:-}" ]; then
    TARBALL_PATH=$SANGRIA_TARBALL
    DOWNLOAD_MODE=0
    if [ -n "${SANGRIA_SHA256SUMS:-}" ]; then
      CHECKSUM_FILE=$SANGRIA_SHA256SUMS
    fi
  else
    TARBALL_PATH=""
    DOWNLOAD_MODE=1
  fi

  CONFIG_BASE=$(normalize_dir "${XDG_CONFIG_HOME:-$HOME/.config}")
  CONFIG_ROOT="$CONFIG_BASE/sangria"
  DATA_BASE=$(normalize_dir "${XDG_DATA_HOME:-$HOME/.local/share}")
  DATA_ROOT="$DATA_BASE/sangria"
  BIN_DIR="$HOME/.local/bin"
}

detect_platform() {
  OS_NAME=$(uname -s)
  ARCH_NAME=$(uname -m)
  case "$OS_NAME" in
    Linux)
      OS_KIND=linux
      case "$ARCH_NAME" in
        x86_64 | amd64) TARGET=linux-x86_64 ;;
        aarch64 | arm64) TARGET=linux-arm64 ;;
        *)
          fail "unsupported platform: $OS_NAME/$ARCH_NAME (supported: Linux x86_64, Linux arm64, macOS arm64)"
          ;;
      esac
      ;;
    Darwin)
      OS_KIND=macos
      case "$ARCH_NAME" in
        arm64 | aarch64) TARGET=macos-arm64 ;;
        *)
          fail "unsupported platform: $OS_NAME/$ARCH_NAME (supported: Linux x86_64, Linux arm64, macOS arm64)"
          ;;
      esac
      ;;
    *)
      fail "unsupported platform: $OS_NAME/$ARCH_NAME (supported: Linux x86_64, Linux arm64, macOS arm64)"
      ;;
  esac
}

require_tool() {
  RT_NAME=$1
  if ! command -v "$RT_NAME" >/dev/null 2>&1; then
    fail "required tool not found: $RT_NAME"
  fi
}

check_tools() {
  require_tool tar
  if [ "$DOWNLOAD_MODE" -eq 1 ] || [ "$NO_SERVICE" -eq 0 ]; then
    require_tool curl
  fi
  if command -v sha256sum >/dev/null 2>&1; then
    :
  elif command -v shasum >/dev/null 2>&1; then
    :
  else
    fail "required SHA-256 tool not found (need sha256sum or shasum)"
  fi
}

cleanup() {
  trap '' INT TERM HUP PIPE
  # The switch stopped, by signal or error, before current was replaced. A
  # reinstall selects the same version throughout, so SWITCHING decides.
  if [ "${SWITCHING:-0}" -eq 1 ] && {
    [ "$PREVIOUS" = "$VERSION" ] ||
      [ "$(current_version || true)" != "$VERSION" ]
  }; then
    restore_record || true
    if [ "$HAD_FAILED_MARKER" -eq 0 ]; then
      rm -f "$DATA_ROOT/versions/.failed-$VERSION" || true
    fi
  fi
  if [ -n "${TMP_SWITCH:-}" ] && [ -d "$TMP_SWITCH" ]; then
    rm -rf "$TMP_SWITCH"
  fi
  if [ -n "${TMP_VER_OLD:-}" ] && [ -e "$TMP_VER_OLD" ]; then
    if [ -n "${VERSION_DIR:-}" ] && [ ! -e "$VERSION_DIR" ]; then
      mv "$TMP_VER_OLD" "$VERSION_DIR" 2>/dev/null || true
    else
      rm -rf "$TMP_VER_OLD" 2>/dev/null || true
    fi
  fi
  if [ -n "${TMP_VER_DIR:-}" ] && [ -e "$TMP_VER_DIR" ]; then
    rm -rf "$TMP_VER_DIR" 2>/dev/null || true
  fi
  if [ -n "${TMP_DIR:-}" ] && [ -d "$TMP_DIR" ]; then
    rm -rf "$TMP_DIR" 2>/dev/null || true
  fi
}

setup_temp() {
  trap cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  trap 'exit 129' HUP
  TMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/sangria-install.XXXXXX")
}

run_printed() {
  RP_CMD=""
  for RP_ARG in "$@"; do
    if [ -z "$RP_CMD" ]; then
      RP_CMD=$RP_ARG
    else
      RP_CMD="$RP_CMD $RP_ARG"
    fi
  done
  log "==> running: $RP_CMD"
  if ! "$@"; then
    fail "command failed: $RP_CMD"
  fi
}

ensure_aria2() {
  if command -v aria2c >/dev/null 2>&1; then
    ARIA2_VERSION=$(aria2c --version 2>/dev/null |
      sed -n '1{s/.*version \([0-9][0-9]*\.[0-9][0-9]*\(\.[0-9][0-9]*\)*\).*/\1/p;q;}')
    if [ -z "$ARIA2_VERSION" ]; then
      warn "could not determine aria2c version; continuing"
      return 0
    fi
    ARIA2_MAJOR=${ARIA2_VERSION%%.*}
    ARIA2_REST=${ARIA2_VERSION#*.}
    ARIA2_MINOR=${ARIA2_REST%%.*}
    ARIA2_OK=0
    if [ "$ARIA2_MAJOR" -gt 1 ]; then
      ARIA2_OK=1
    elif [ "$ARIA2_MAJOR" -eq 1 ] && [ "$ARIA2_MINOR" -ge 36 ]; then
      ARIA2_OK=1
    fi
    if [ "$ARIA2_OK" -eq 1 ]; then
      log "==> aria2c $ARIA2_VERSION OK"
    else
      fail "aria2c $ARIA2_VERSION is too old; Sangria requires aria2 1.36 or newer. Upgrade aria2 and re-run the installer."
    fi
    return 0
  fi

  if [ "$NO_SERVICE" -eq 1 ]; then
    log "==> aria2c not found; skipping package installation because SANGRIA_NO_SERVICE=1"
    return 0
  fi
  install_aria2
}

install_aria2() {
  if [ "$OS_KIND" = "macos" ]; then
    if command -v brew >/dev/null 2>&1; then
      run_printed brew install aria2
    else
      fail "aria2c is not installed and Homebrew was not found; install aria2 from https://brew.sh or install aria2c 1.36+ and re-run the installer."
    fi
  elif command -v sudo >/dev/null 2>&1; then
    if command -v apt-get >/dev/null 2>&1; then
      run_printed sudo apt-get install -y aria2
    elif command -v dnf >/dev/null 2>&1; then
      run_printed sudo dnf install -y aria2
    elif command -v pacman >/dev/null 2>&1; then
      run_printed sudo pacman -S --noconfirm aria2
    elif command -v zypper >/dev/null 2>&1; then
      run_printed sudo zypper --non-interactive install aria2
    elif command -v apk >/dev/null 2>&1; then
      run_printed sudo apk add aria2
    else
      fail "aria2c is not installed and no supported package manager was found (tried apt-get, dnf, pacman, zypper, apk, brew)."
    fi
  else
    fail "aria2c is not installed and sudo is required to install it with the system package manager."
  fi

  if ! command -v aria2c >/dev/null 2>&1; then
    fail "aria2 package installation completed but aria2c is still not on PATH."
  fi
  log "==> aria2c installed OK"
}

resolve_latest_version() {
  RL_URL="https://github.com/$REPO/releases/latest"
  log "==> resolving latest release from $RL_URL"
  if ! RL_EFFECTIVE=$(curl -fsSLI --proto '=https' --proto-redir '=https' \
    --tlsv1.2 -o /dev/null -w '%{url_effective}' "$RL_URL"); then
    fail "could not resolve the latest Sangria release; set SANGRIA_VERSION=<version> and re-run"
  fi
  case "$RL_EFFECTIVE" in
    */releases/tag/v*)
      RL_TAG=${RL_EFFECTIVE##*/releases/tag/}
      ;;
    *)
      fail "could not determine the latest release tag from $RL_URL (got '$RL_EFFECTIVE'); set SANGRIA_VERSION=<version> and re-run"
      ;;
  esac
  RL_TAG=${RL_TAG%%[?#]*}
  RL_VER=${RL_TAG#v}
  VERSION=$(normalize_version "$RL_VER")
  log "==> resolved latest release: v$VERSION"
}

download_https() {
  DH_URL=$1
  DH_DEST=$2
  log "==> downloading $DH_URL"
  if ! curl -fsSL --proto '=https' --proto-redir '=https' \
    --tlsv1.2 -o "$DH_DEST" "$DH_URL"; then
    fail "download failed: $DH_URL"
  fi
}

sha256_of_file() {
  SHA_FILE=$1
  if command -v sha256sum >/dev/null 2>&1; then
    SHA_LINE=$(sha256sum "$SHA_FILE")
  elif command -v shasum >/dev/null 2>&1; then
    SHA_LINE=$(shasum -a 256 "$SHA_FILE")
  else
    fail "no SHA-256 tool found (need sha256sum or shasum)"
  fi
  printf '%s\n' "${SHA_LINE%% *}"
}

verify_checksum() {
  VC_ARCHIVE=$1
  VC_SUMS=$2
  VC_BASENAME=${VC_ARCHIVE##*/}
  if [ ! -f "$VC_SUMS" ]; then
    fail "checksum file not found: $VC_SUMS"
  fi
  if [ ! -r "$VC_SUMS" ]; then
    fail "checksum file is not readable: $VC_SUMS"
  fi

  VC_EXPECTED=""
  VC_CR=$(printf '\r')
  while IFS= read -r VC_LINE || [ -n "$VC_LINE" ]; do
    VC_LINE=${VC_LINE%"$VC_CR"}
    case "$VC_LINE" in
      '' | '#'*) continue ;;
    esac
    VC_HASH=${VC_LINE%% *}
    VC_REST=${VC_LINE#* }
    while :; do
      case "$VC_REST" in
        ' '*) VC_REST=${VC_REST#?} ;;
        *) break ;;
      esac
    done
    case "$VC_REST" in
      \*"$VC_BASENAME" | "$VC_BASENAME")
        VC_EXPECTED=$VC_HASH
        break
        ;;
    esac
  done < "$VC_SUMS"

  if [ -z "$VC_EXPECTED" ]; then
    fail "no SHA-256 entry for $VC_BASENAME in $VC_SUMS"
  fi
  case "$VC_EXPECTED" in
    *[!0-9A-Fa-f]*)
      fail "invalid SHA-256 digest for $VC_BASENAME in $VC_SUMS"
      ;;
  esac
  if [ "${#VC_EXPECTED}" -ne 64 ]; then
    fail "invalid SHA-256 digest length for $VC_BASENAME in $VC_SUMS"
  fi

  VC_EXPECTED=$(printf '%s' "$VC_EXPECTED" | tr 'A-F' 'a-f')
  VC_ACTUAL=$(sha256_of_file "$VC_ARCHIVE")
  VC_ACTUAL=$(printf '%s' "$VC_ACTUAL" | tr 'A-F' 'a-f')

  if [ "$VC_ACTUAL" != "$VC_EXPECTED" ]; then
    fail "SHA-256 mismatch for $VC_BASENAME: expected $VC_EXPECTED, got $VC_ACTUAL"
  fi
  log "==> SHA-256 OK: $VC_BASENAME"
}

fetch_archive() {
  if [ "$DOWNLOAD_MODE" -eq 1 ]; then
    if [ -z "$VERSION" ]; then
      resolve_latest_version
    fi
    FA_ARCHIVE="sangria-$VERSION-$TARGET.tar.gz"
    FA_BASE_URL="https://github.com/$REPO/releases/download/v$VERSION"
    TARBALL_FILE="$TMP_DIR/$FA_ARCHIVE"
    FA_SUMS="$TMP_DIR/SHA256SUMS.txt"
    download_https "$FA_BASE_URL/$FA_ARCHIVE" "$TARBALL_FILE"
    download_https "$FA_BASE_URL/SHA256SUMS.txt" "$FA_SUMS"
    verify_checksum "$TARBALL_FILE" "$FA_SUMS"
    return 0
  fi

  if [ ! -f "$TARBALL_PATH" ]; then
    fail "SANGRIA_TARBALL does not exist: $TARBALL_PATH"
  fi
  if [ ! -r "$TARBALL_PATH" ]; then
    fail "SANGRIA_TARBALL is not readable: $TARBALL_PATH"
  fi
  TARBALL_FILE=$TARBALL_PATH

  if [ -n "$CHECKSUM_FILE" ]; then
    if [ ! -f "$CHECKSUM_FILE" ]; then
      fail "SANGRIA_SHA256SUMS does not exist: $CHECKSUM_FILE"
    fi
    verify_checksum "$TARBALL_FILE" "$CHECKSUM_FILE"
    return 0
  fi

  FA_DIR=$(dirname "$TARBALL_FILE")
  if [ -f "$FA_DIR/SHA256SUMS.txt" ]; then
    verify_checksum "$TARBALL_FILE" "$FA_DIR/SHA256SUMS.txt"
  else
    log "==> no SHA256SUMS.txt beside $TARBALL_FILE; skipping checksum verification"
  fi
}

extract_archive() {
  STAGE_DIR="$TMP_DIR/stage"
  mkdir -p "$STAGE_DIR"
  log "==> extracting ${TARBALL_FILE##*/}"
  if ! tar -xzf "$TARBALL_FILE" -C "$STAGE_DIR"; then
    fail "failed to extract archive: $TARBALL_FILE"
  fi
  if [ ! -f "$STAGE_DIR/sangria" ]; then
    fail "archive is missing the sangria binary"
  fi
  if [ ! -x "$STAGE_DIR/sangria" ]; then
    fail "archive sangria binary is not executable"
  fi
  if [ ! -f "$STAGE_DIR/web/index.html" ]; then
    fail "archive is missing web/index.html"
  fi
  log "==> archive contents OK"
}

infer_local_version() {
  if [ -n "$VERSION" ]; then
    return 0
  fi

  IL_BASE=${TARBALL_FILE##*/}
  IL_SUFFIX="-$TARGET.tar.gz"
  case "$IL_BASE" in
    sangria-*"$IL_SUFFIX")
      IL_VER=${IL_BASE#sangria-}
      IL_VER=${IL_VER%"$IL_SUFFIX"}
      case "$IL_VER" in
        '' | . | .. | *[!A-Za-z0-9._+-]*) : ;;
        *)
          VERSION=$IL_VER
          log "==> using version $VERSION from archive filename"
          return 0
          ;;
      esac
      ;;
  esac

  if [ -x "$STAGE_DIR/sangria" ]; then
    if IL_OUTPUT=$("$STAGE_DIR/sangria" version 2>/dev/null); then
      case "$IL_OUTPUT" in
        "sangria "*)
          IL_VER=${IL_OUTPUT#sangria }
          case "$IL_VER" in
            '' | . | .. | *[!A-Za-z0-9._+-]*) : ;;
            *)
              VERSION=$IL_VER
              log "==> using version $VERSION from binary"
              return 0
              ;;
          esac
          ;;
      esac
    fi
  fi

  VERSION=local
  log "==> could not determine version; using 'local'"
}

write_default_config() {
  WDC_PATH=$1
  if [ "$PORT" != "7264" ]; then
    cat > "$WDC_PATH" <<EOF
[server]
port = $PORT
EOF
  else
    cat > "$WDC_PATH" <<'EOF'
# Sangria configuration (created by install.sh).
# All keys are optional; see docs/api-contract.md section 8.
#
# [server]
# port = 7264
# allowed_hosts = []
#
# [aria2]
# path = "aria2c"
# rpc_port = 7265
# max_concurrent_downloads = 3
# connections_per_download = 8
#
# [downloads]
# default_dir = "~/Downloads"
# history_limit = 2000
EOF
  fi
  log "==> wrote default configuration: $WDC_PATH"
}

# Only direct, installed children of versions/ are eligible. Never follow a
# symlink supplied by stale metadata or pick a temporary staging directory.
installed_version() {
  case "$1" in
    '' | .* | *[!A-Za-z0-9._+-]*) return 1 ;;
  esac
  [ ! -L "$DATA_ROOT/versions" ] &&
    [ ! -L "$DATA_ROOT/versions/$1" ] &&
    [ -d "$DATA_ROOT/versions/$1" ] &&
    [ -f "$DATA_ROOT/versions/$1/sangria" ] &&
    [ -x "$DATA_ROOT/versions/$1/sangria" ]
}

current_version() {
  CV_LINK=$(readlink "$DATA_ROOT/current" 2>/dev/null) || return 1
  # Earlier installers kept repeated slashes from the environment in the link.
  CV_LINK=$(normalize_dir "$CV_LINK")
  case "$CV_LINK" in
    "$DATA_ROOT"/versions/*) CV_NAME=${CV_LINK#"$DATA_ROOT"/versions/} ;;
    versions/*) CV_NAME=${CV_LINK#versions/} ;;
    *) return 1 ;;
  esac
  installed_version "$CV_NAME" || return 1
  printf '%s\n' "$CV_NAME"
}

# Stage on the same filesystem and rename over the link itself. Plain mv
# follows a destination symlink to a directory on both supported platforms.
replace_entry() {
  if [ "$OS_KIND" = macos ]; then
    /bin/mv -fh "$1" "$2"
  else
    mv -Tf "$1" "$2"
  fi
}

replace_link() {
  # An interrupted switch can leave a staged link. ln would follow it and
  # create the new link inside the release directory it points to.
  rm -f "$TMP_SWITCH/current"
  ln -s "$DATA_ROOT/versions/$1" "$TMP_SWITCH/current"
  replace_entry "$TMP_SWITCH/current" "$DATA_ROOT/current"
}

# A release under test stays ineligible even if the installer is killed.
eligible_version() {
  [ "$1" != "$2" ] && installed_version "$1" &&
    [ ! -e "$DATA_ROOT/versions/.failed-$1" ]
}

recorded_version() {
  RV_FILE="$DATA_ROOT/.previous-version"
  [ -f "$RV_FILE" ] && [ ! -L "$RV_FILE" ] || return 1
  RV_NAME=$(cat "$RV_FILE") || return 1
  eligible_version "$RV_NAME" "$1" || return 1
  printf '%s\n' "$RV_NAME"
}

# True when the daemon answering on the configured port is healthy and is
# the given release. Another release still running must not vouch for it.
running_healthy() {
  # Check curl itself. A truncated body can still contain both fields.
  RH_RAW=$(curl -fsS --max-time 2 "http://127.0.0.1:$PORT/api/health" 2>/dev/null) ||
    return 1
  RH_BODY=$(printf '%s' "$RH_RAW" | tr -d '[:space:]')
  healthy_body "$RH_BODY" "$1"
}

# $1 is a health response without whitespace, $2 the expected version.
healthy_body() {
  case "$1" in
    *'"ok":true'*) ;;
    *) return 1 ;;
  esac
  case "$1" in
    *"\"version\":\"$2\""*) return 0 ;;
  esac
  return 1
}

switch_version() {
  TMP_SWITCH=$(mktemp -d "$DATA_ROOT/.switch.XXXXXX")
  # The user may have repaired and restarted a release that failed here.
  if [ "$NO_SERVICE" -eq 0 ] && [ -n "$PREVIOUS" ] &&
    [ "$PREVIOUS" != "$VERSION" ] &&
    [ -e "$DATA_ROOT/versions/.failed-$PREVIOUS" ] &&
    running_healthy "$PREVIOUS"; then
    rm -f "$DATA_ROOT/versions/.failed-$PREVIOUS"
    log "==> Sangria $PREVIOUS is healthy again; it can be used for rollback"
  fi
  if [ -e "$DATA_ROOT/versions/.failed-$VERSION" ]; then
    HAD_FAILED_MARKER=1
  fi
  if eligible_version "$PREVIOUS" "$VERSION"; then
    REVERT_TO=$PREVIOUS
    printf '%s\n' "$PREVIOUS" > "$TMP_SWITCH/previous"
    if [ -f "$DATA_ROOT/.previous-version" ] && [ ! -L "$DATA_ROOT/.previous-version" ]; then
      cp "$DATA_ROOT/.previous-version" "$TMP_SWITCH/before"
    fi
  elif routine_reinstall; then
    REVERT_TO=""
  else
    # A retry after SIGKILL may already point at the unverified version.
    REVERT_TO=$(recorded_version "$VERSION") || REVERT_TO=""
  fi
  # From here until current is replaced, cleanup undoes a partial switch.
  SWITCHING=1
  if [ -f "$TMP_SWITCH/previous" ]; then
    replace_entry "$TMP_SWITCH/previous" "$DATA_ROOT/.previous-version"
  fi
  if [ "$NO_SERVICE" -eq 0 ]; then
    trap 'interrupt_switch 130' INT
    trap 'interrupt_switch 143' TERM
    trap 'interrupt_switch 129' HUP
    : > "$TMP_SWITCH/pending"
    replace_entry "$TMP_SWITCH/pending" "$DATA_ROOT/versions/.failed-$VERSION"
  fi
  replace_link "$VERSION"
  SWITCHING=0
}

# Put back the older choice only if this switch changed the record.
restore_record() {
  if [ -f "$TMP_SWITCH/before" ]; then
    replace_entry "$TMP_SWITCH/before" "$DATA_ROOT/.previous-version"
  elif [ -n "$PREVIOUS" ] && [ "$PREVIOUS" = "$REVERT_TO" ]; then
    rm -f "$DATA_ROOT/.previous-version"
  fi
}

# Reinstalling the selected release is routine unless an earlier attempt at
# it failed or was killed, which leaves its marker behind.
routine_reinstall() {
  [ "$PREVIOUS" = "$VERSION" ] && [ "$HAD_FAILED_MARKER" -eq 0 ]
}

rollback_target() {
  if recorded_version "$PREVIOUS"; then
    return 0
  fi
  # Sort the current version together with the candidates. Prefer its
  # immediate predecessor, using the highest other release only if needed.
  # The fourth key places prereleases before the corresponding stable build.
  {
    printf '%s\n' "$PREVIOUS"
    for RT_DIR in "$DATA_ROOT"/versions/*; do
      RT_NAME=${RT_DIR##*/}
      if eligible_version "$RT_NAME" "$PREVIOUS"; then
        printf '%s\n' "$RT_NAME"
      fi
    done
  } | LC_ALL=C awk -F. '{ print $1+0, $2+0, $3+0, ($0 !~ /-/), $0 }' |
    LC_ALL=C sort -k1,1n -k2,2n -k3,3n -k4,4n -k5,5 |
    awk -v current="$PREVIOUS" '
      $5 == current { lower = last; next }
      { last = $5 }
      END { print (lower != "" ? lower : last) }
    '
}

rollback() {
  PREVIOUS=$(current_version) || fail "no active Sangria version; install Sangria first"
  VERSION=$(rollback_target)
  if [ -z "$VERSION" ]; then
    fail "no previous version installed; install a specific release with SANGRIA_VERSION"
  fi
  if [ "$NO_SERVICE" -eq 0 ]; then
    require_tool curl
  fi
  setup_temp
  switch_version
  if [ "$NO_SERVICE" -eq 0 ]; then
    if ! verify_switch; then
      warn "restored $VERSION but the service is unhealthy; check logs"
      warn "Run sh install.sh --rollback again to return to $PREVIOUS."
      warn "See README.md for downgrade guidance. Remove unsupported keys such as push.allowed_hosts."
      fail "For compatible daemons, you can also set SANGRIA_ALLOW_UNKNOWN_CONFIG=1."
    fi
  fi
  log "==> restored Sangria $VERSION"
}

install_versioned_files() {
  PREVIOUS=$(current_version) || PREVIOUS=""
  IV_VERSIONS="$DATA_ROOT/versions"
  VERSION_DIR="$IV_VERSIONS/$VERSION"
  IV_CURRENT="$DATA_ROOT/current"
  TMP_VER_DIR="$IV_VERSIONS/.$VERSION.new.$$"
  TMP_VER_OLD="$IV_VERSIONS/.$VERSION.old.$$"

  mkdir -p "$IV_VERSIONS"
  rm -rf "$TMP_VER_DIR" "$TMP_VER_OLD"
  mkdir -p "$TMP_VER_DIR"
  cp -R "$STAGE_DIR/." "$TMP_VER_DIR/"
  chmod 0755 "$TMP_VER_DIR/sangria"

  if [ -e "$VERSION_DIR" ] || [ -L "$VERSION_DIR" ]; then
    mv "$VERSION_DIR" "$TMP_VER_OLD"
  fi
  mv "$TMP_VER_DIR" "$VERSION_DIR"
  TMP_VER_DIR=""
  if [ -e "$TMP_VER_OLD" ] || [ -L "$TMP_VER_OLD" ]; then
    rm -rf "$TMP_VER_OLD"
  fi
  TMP_VER_OLD=""

  mkdir -p "$BIN_DIR"
  ln -sfn "$IV_CURRENT/sangria" "$BIN_DIR/sangria"

  mkdir -p "$DATA_ROOT/data"
  chmod 0700 "$DATA_ROOT/data"

  mkdir -p "$CONFIG_ROOT"
  if [ -f "$CONFIG_ROOT/config.toml" ]; then
    log "==> keeping existing configuration: $CONFIG_ROOT/config.toml"
  else
    write_default_config "$CONFIG_ROOT/config.toml"
  fi
}

install_service() {
  if [ "$OS_KIND" = "linux" ]; then
    install_systemd_service
  else
    install_launchd_service
  fi
}

install_systemd_service() {
  IS_UNIT_DIR="$CONFIG_BASE/systemd/user"
  IS_UNIT="$IS_UNIT_DIR/sangria.service"
  mkdir -p "$IS_UNIT_DIR"
  cat > "$IS_UNIT" <<EOF
[Unit]
Description=Sangria download manager
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=$DATA_ROOT/current/sangria serve
Restart=always
RestartSec=2
KillMode=control-group
TimeoutStopSec=15
Environment="PATH=$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"

[Install]
WantedBy=default.target
EOF
  log "==> wrote systemd user unit: $IS_UNIT"

  log "==> running: systemctl --user daemon-reload"
  if ! systemctl --user daemon-reload; then
    fail "systemctl --user daemon-reload failed; ensure your systemd user session is available"
  fi
  log "==> running: systemctl --user enable sangria.service"
  if ! systemctl --user enable sangria.service; then
    fail "failed to enable sangria.service"
  fi
  ensure_linger
}

ensure_linger() {
  EL_USER=${USER:-}
  if [ -z "$EL_USER" ]; then
    EL_USER=$(id -un)
  fi
  EL_ENABLED=0
  if [ -f "/var/lib/systemd/linger/$EL_USER" ]; then
    EL_ENABLED=1
  elif command -v loginctl >/dev/null 2>&1; then
    if EL_STATUS=$(loginctl show-user "$EL_USER" -p Linger 2>/dev/null); then
      case "$EL_STATUS" in
        Linger=yes | yes) EL_ENABLED=1 ;;
      esac
    fi
  fi
  if [ "$EL_ENABLED" -eq 1 ]; then
    log "==> linger is enabled for $EL_USER"
    return 0
  fi

  if command -v loginctl >/dev/null 2>&1; then
    log "==> running: loginctl enable-linger \"$EL_USER\""
    if loginctl enable-linger "$EL_USER" 2>/dev/null; then
      log "==> linger enabled for $EL_USER"
      return 0
    fi
  fi
  if command -v sudo >/dev/null 2>&1; then
    log "==> running: sudo loginctl enable-linger \"$EL_USER\""
    if sudo loginctl enable-linger "$EL_USER"; then
      log "==> linger enabled for $EL_USER"
      return 0
    fi
  fi
  warn "could not enable linger automatically; run: sudo loginctl enable-linger \"$EL_USER\""
}

install_launchd_service() {
  IL_AGENTS="$HOME/Library/LaunchAgents"
  IL_PLIST="$IL_AGENTS/dev.sangria.daemon.plist"
  mkdir -p "$IL_AGENTS" "$HOME/Library/Logs"
  cat > "$IL_PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key>
	<string>dev.sangria.daemon</string>
	<key>ProgramArguments</key>
	<array>
		<string>$DATA_ROOT/current/sangria</string>
		<string>serve</string>
	</array>
	<key>EnvironmentVariables</key>
	<dict>
		<key>PATH</key>
		<string>$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
	</dict>
	<key>RunAtLoad</key>
	<true/>
	<key>KeepAlive</key>
	<true/>
	<key>StandardOutPath</key>
	<string>$HOME/Library/Logs/sangria.log</string>
	<key>StandardErrorPath</key>
	<string>$HOME/Library/Logs/sangria.log</string>
</dict>
</plist>
EOF
  log "==> wrote LaunchAgent plist: $IL_PLIST"
}

restart_service() {
  if [ "$OS_KIND" = linux ]; then
    # A crash loop can exhaust systemd's start limit before any restart.
    systemctl --user reset-failed sangria.service 2>/dev/null || true
    log "==> running: systemctl --user restart sangria.service"
    systemctl --user restart sangria.service || return 1
    return 0
  fi
  IL_UID=$(id -u)
  IL_PLIST="$HOME/Library/LaunchAgents/dev.sangria.daemon.plist"
  log "==> running: launchctl bootout gui/$IL_UID \"$IL_PLIST\""
  if ! launchctl bootout "gui/$IL_UID" "$IL_PLIST" 2>/dev/null; then
    log "==> LaunchAgent was not loaded (continuing)"
  fi
  log "==> running: launchctl bootstrap gui/$IL_UID \"$IL_PLIST\""
  # bootout can return while the previous job is still unloading.
  IL_RETRIES=5
  until launchctl bootstrap "gui/$IL_UID" "$IL_PLIST"; do
    [ "$IL_RETRIES" -gt 0 ] || return 1
    IL_RETRIES=$((IL_RETRIES - 1))
    sleep 1
  done
}

print_service_logs() {
  printf '%s\n' '--- last 40 service log lines ---' >&2
  if [ "$OS_KIND" = "linux" ]; then
    if command -v journalctl >/dev/null 2>&1; then
      journalctl --user -u sangria.service -n 40 --no-pager >&2 || true
    else
      printf 'journalctl not found\n' >&2
    fi
  else
    if [ -f "$HOME/Library/Logs/sangria.log" ]; then
      tail -n 40 "$HOME/Library/Logs/sangria.log" >&2 || true
    else
      printf 'log file not found: %s\n' "$HOME/Library/Logs/sangria.log" >&2
    fi
  fi
  printf '%s\n' '--- end service logs ---' >&2
}

# Wait until the daemon reports itself healthy as version $1.
wait_for_health() {
  WF_URL="http://127.0.0.1:$PORT/api/health"
  WF_START=$(date +%s)
  WF_DEADLINE=$((WF_START + 30))
  WF_LAST=""
  log "==> waiting for $WF_URL (up to 30 s)"
  while :; do
    WF_BODY=""
    if WF_BODY=$(curl -fsS --max-time 2 "$WF_URL" 2>/dev/null); then
      WF_COMPACT=$(printf '%s' "$WF_BODY" | tr -d '[:space:]')
      if healthy_body "$WF_COMPACT" "$1"; then
        log "==> health check OK: $WF_BODY"
        return 0
      fi
      WF_LAST=$WF_BODY
    fi
    if [ "$(date +%s)" -ge "$WF_DEADLINE" ]; then
      break
    fi
    sleep 1
  done
  printf 'install.sh: service did not answer %s as healthy version %s within 30 seconds.\n' \
    "$WF_URL" "$1" >&2
  if [ -n "$WF_LAST" ]; then
    printf 'install.sh: last response: %s\n' "$WF_LAST" >&2
  fi
  print_service_logs
  return 1
}

verify_switch() {
  restart_service || return 1
  RESTARTED=1
  wait_for_health "$VERSION" || return 1
  trap 'exit 130' INT
  trap 'exit 143' TERM
  trap 'exit 129' HUP
  rm -f "$DATA_ROOT/versions/.failed-$VERSION"
}

interrupt_switch() {
  # PIPE too: Ctrl-C can kill a downstream tee before recovery prints.
  trap '' INT TERM HUP PIPE
  if routine_reinstall; then
    rm -f "$DATA_ROOT/versions/.failed-$VERSION"
    warn "reinstall of Sangria $VERSION was interrupted; keeping $VERSION"
    # On macOS the service may be unloaded at this point.
    if [ "$RESTARTED" -eq 0 ] && ! restart_service; then
      warn "could not restart the service; check logs"
    fi
    exit "$1"
  fi
  if [ "$ROLLBACK" -eq 1 ] && [ "$HAD_FAILED_MARKER" -eq 0 ]; then
    # Interrupting a rollback says nothing about the target's health.
    rm -f "$DATA_ROOT/versions/.failed-$VERSION"
  fi
  if [ "$(current_version || true)" = "$VERSION" ]; then
    revert_upgrade "$1" "was interrupted before health verification"
  fi
  exit "$1"
}

revert_upgrade() {
  # Do not interrupt recovery a second time while restoring the old service.
  trap '' INT TERM HUP PIPE
  SWITCHING=0
  if routine_reinstall; then
    warn "Sangria $VERSION $2 after a reinstall and remains selected; check logs"
    warn "To return to an earlier release, run sh install.sh --rollback."
    exit "$1"
  fi
  if [ -z "$REVERT_TO" ]; then
    warn "Sangria $VERSION $2 and no previous version is available"
    exit "$1"
  fi
  warn "Sangria $VERSION $2; reverting to $REVERT_TO"
  replace_link "$REVERT_TO"
  restore_record
  if restart_service && wait_for_health "$REVERT_TO"; then
    warn "upgrade $2; automatically reverted to $REVERT_TO (healthy)"
  else
    warn "reverted current to $REVERT_TO but the service is unhealthy; check logs"
  fi
  exit "$1"
}

tailscale_guide() {
  TSG_REASON=$1
  TSG_MANUAL=${2:-}
  {
    printf '\n'
    printf 'Sangria is installed locally, but publishing on your tailnet did not complete.\n'
    printf 'Reason: %s\n' "$TSG_REASON"
    printf 'Local address: http://127.0.0.1:%s\n' "$PORT"
    printf '\nTo finish publishing:\n'
    printf '  1. Install Tailscale if needed: https://tailscale.com/download\n'
    printf '  2. Sign in and connect: tailscale up\n'
    printf '  3. Enable DNS/MagicDNS and HTTPS certificates in the Tailscale admin console:\n'
    printf '     https://login.tailscale.com/admin/dns\n'
    if [ -n "$TSG_MANUAL" ]; then
      printf '  4. Manual command once Tailscale and HTTPS are ready:\n'
      printf '     %s\n' "$TSG_MANUAL"
      printf '  5. Re-run the installer command to complete publishing:\n'
    else
      printf '  4. Re-run the installer command to complete publishing:\n'
    fi
    printf '     curl -fsSL https://raw.githubusercontent.com/%s/main/install.sh | sh\n' "$REPO"
  } >&2
  exit 1
}

extract_tailscale_dns() {
  printf '%s\n' "$TS_STATUS" | awk '
    {
      line = $0
      while ((i = index(line, "\"DNSName\"")) > 0) {
        rest = substr(line, i + 9)
        if (match(rest, /^[[:space:]]*:[[:space:]]*"[^"]*"/)) {
          val = substr(rest, RSTART, RLENGTH)
          sub(/^[[:space:]]*:[[:space:]]*"/, "", val)
          sub(/"$/, "", val)
          print val
          exit
        }
        line = substr(line, i + 9)
      }
    }'
}

extract_serve_pairs() {
  printf '%s' "$SERVE_STATUS" | tr -d '[:space:]' | awk '
    {
      s = $0
      current_port = ""
      while (length(s) > 0) {
        q = index(s, "\"")
        if (q == 0) {
          break
        }
        s = substr(s, q + 1)
        e = index(s, "\"")
        if (e == 0) {
          break
        }
        token = substr(s, 1, e - 1)
        rest = substr(s, e + 1)
        if (substr(rest, 1, 1) == ":" && match(token, /^[^\/]+:[0-9]+$/)) {
          current_port = substr(token, index(token, ":") + 1)
          print current_port " -"
        }
        if (token == "Proxy" && substr(rest, 1, 1) == ":") {
          q2 = index(rest, "\"")
          if (q2 > 0) {
            rest2 = substr(rest, q2 + 1)
            e2 = index(rest2, "\"")
            if (e2 > 0 && current_port != "") {
              url = substr(rest2, 1, e2 - 1)
              print current_port " " url
            }
          }
        }
        s = rest
      }
    }'
}

port_is_used() {
  case " $USED_PORTS" in
    *" $1 "*) return 0 ;;
    *) return 1 ;;
  esac
}

run_tailscale_serve() {
  RTS_PORT=$1
  log "==> running: tailscale serve --bg --https=$RTS_PORT http://127.0.0.1:$PORT"
  if RTS_OUTPUT=$(tailscale serve --bg "--https=$RTS_PORT" \
    "http://127.0.0.1:$PORT" 2>&1); then
    return 0
  fi
  printf '%s\n' "$RTS_OUTPUT" >&2

  case "$RTS_OUTPUT" in
    *permission* | *Permission* | *denied* | *Denied* | *permitted* | \
      *Permitted* | *root* | *Root* | *sudo*)
      ;;
    *)
      tailscale_guide "tailscale serve failed: ${RTS_OUTPUT:-unknown error}" \
        "tailscale serve --bg --https=$RTS_PORT http://127.0.0.1:$PORT"
      ;;
  esac

  if ! command -v sudo >/dev/null 2>&1; then
    tailscale_guide "tailscale serve needs elevated permissions and sudo is not available." \
      "sudo tailscale serve --bg --https=$RTS_PORT http://127.0.0.1:$PORT"
  fi
  log "==> running: sudo tailscale serve --bg --https=$RTS_PORT http://127.0.0.1:$PORT"
  if ! RTS_SUDO_OUTPUT=$(sudo tailscale serve --bg "--https=$RTS_PORT" \
    "http://127.0.0.1:$PORT" 2>&1); then
    printf '%s\n' "$RTS_SUDO_OUTPUT" >&2
    tailscale_guide "sudo tailscale serve failed: ${RTS_SUDO_OUTPUT:-unknown error}" \
      "sudo tailscale serve --bg --https=$RTS_PORT http://127.0.0.1:$PORT"
  fi
}

publish_tailscale() {
  if ! command -v tailscale >/dev/null 2>&1; then
    tailscale_guide "tailscale was not found on PATH."
  fi

  if ! TS_STATUS=$(tailscale status --json 2>/dev/null); then
    tailscale_guide "tailscale status failed; Tailscale may not be running or you may not be logged in."
  fi
  TS_COMPACT=$(printf '%s' "$TS_STATUS" | tr -d '[:space:]')
  case "$TS_COMPACT" in
    *'"BackendState":"Running"'*) ;;
    *)
      tailscale_guide "Tailscale is not connected (BackendState is not Running). Run 'tailscale up' and sign in."
      ;;
  esac

  TS_DNS=$(extract_tailscale_dns)
  TS_DNS=${TS_DNS%.}
  if [ -z "$TS_DNS" ]; then
    tailscale_guide "could not determine this machine's tailnet DNS name; enable MagicDNS and HTTPS certificates."
  fi

  if ! SERVE_STATUS=$(tailscale serve status --json 2>/dev/null); then
    SERVE_STATUS='{}'
  fi
  if [ -z "$SERVE_STATUS" ]; then
    SERVE_STATUS='{}'
  fi
  SERVE_PAIRS=$(extract_serve_pairs)

  EXISTING_HTTPS_PORT=""
  USED_PORTS=""
  if [ -n "$SERVE_PAIRS" ]; then
    while read -r SERVED_PORT SERVED_PROXY; do
      if [ -z "$SERVED_PORT" ]; then
        continue
      fi
      USED_PORTS="$USED_PORTS$SERVED_PORT "
      if [ "$SERVED_PROXY" = "-" ] || [ -z "$SERVED_PROXY" ]; then
        continue
      fi
      SP_CLEAN=${SERVED_PROXY%/}
      case "$SP_CLEAN" in
        "http://127.0.0.1:$PORT" | "http://localhost:$PORT" | \
          "https://127.0.0.1:$PORT" | "https://localhost:$PORT")
          if [ -z "$EXISTING_HTTPS_PORT" ]; then
            EXISTING_HTTPS_PORT=$SERVED_PORT
          fi
          ;;
      esac
    done <<EOF
$SERVE_PAIRS
EOF
  fi

  CHOSEN_HTTPS_PORT=""
  if [ -n "$EXISTING_HTTPS_PORT" ]; then
    CHOSEN_HTTPS_PORT=$EXISTING_HTTPS_PORT
    log "==> existing tailscale serve entry proxies to 127.0.0.1:$PORT; reusing HTTPS port $CHOSEN_HTTPS_PORT"
  elif [ -n "$HTTPS_PORT" ]; then
    CHOSEN_HTTPS_PORT=$HTTPS_PORT
    if port_is_used "$CHOSEN_HTTPS_PORT"; then
      warn "HTTPS port $CHOSEN_HTTPS_PORT already has a tailscale serve entry; updating as requested by SANGRIA_HTTPS_PORT"
    fi
    log "==> using SANGRIA_HTTPS_PORT=$CHOSEN_HTTPS_PORT"
  else
    for CANDIDATE in 443 8443 10000; do
      if ! port_is_used "$CANDIDATE"; then
        CHOSEN_HTTPS_PORT=$CANDIDATE
        break
      fi
    done
    if [ -z "$CHOSEN_HTTPS_PORT" ]; then
      fail "HTTPS ports 443, 8443 and 10000 are all in use by existing tailscale serve entries; set SANGRIA_HTTPS_PORT=<port> and re-run the installer"
    fi
    log "==> selected HTTPS port $CHOSEN_HTTPS_PORT (not used by existing tailscale serve entries)"
  fi

  run_tailscale_serve "$CHOSEN_HTTPS_PORT"

  if [ "$CHOSEN_HTTPS_PORT" = "443" ]; then
    HTTPS_URL="https://$TS_DNS/"
  else
    HTTPS_URL="https://$TS_DNS:$CHOSEN_HTTPS_PORT/"
  fi
  log "==> published on Tailscale HTTPS port $CHOSEN_HTTPS_PORT"
}


read_config_port() {
  RCP_FILE=$1
  if [ ! -f "$RCP_FILE" ] || [ ! -r "$RCP_FILE" ]; then
    return 0
  fi
  awk '
    {
      line = $0
      sub(/\r$/, "", line)
      if (line ~ /^[[:space:]]*#/) next
      if (line ~ /^[[:space:]]*\[/) {
        section = line
        sub(/^[[:space:]]*\[/, "", section)
        sub(/\].*$/, "", section)
        gsub(/[[:space:]]/, "", section)
        next
      }
      if (section == "server" && line ~ /^[[:space:]]*port[[:space:]]*=/) {
        val = line
        sub(/^[^=]*=[[:space:]]*/, "", val)
        sub(/[[:space:]]*#.*$/, "", val)
        gsub(/^[[:space:]]+|[[:space:]]+$/, "", val)
        if (val ~ /^[0-9][0-9]*$/) {
          print val
          exit
        }
      }
    }
  ' "$RCP_FILE"
}

resolve_config_port() {
  if [ -n "${SANGRIA_PORT:-}" ]; then
    return 0
  fi
  RUP_CONFIG="$CONFIG_ROOT/config.toml"
  RUP_PORT=$(read_config_port "$RUP_CONFIG")
  if [ -z "$RUP_PORT" ]; then
    return 0
  fi
  RUP_CLEAN=$(printf '%s' "$RUP_PORT" | sed 's/^0*//')
  if [ -z "$RUP_CLEAN" ]; then
    RUP_CLEAN=0
  fi
  if [ "${#RUP_CLEAN}" -le 5 ] &&
    [ "$RUP_CLEAN" -ge 1 ] &&
    [ "$RUP_CLEAN" -le 65535 ]; then
    PORT=$RUP_CLEAN
    log "==> using port $PORT from $RUP_CONFIG"
  fi
}

uninstall_systemd_service() {
  if command -v systemctl >/dev/null 2>&1; then
    log "==> running: systemctl --user stop sangria.service"
    systemctl --user stop sangria.service >/dev/null 2>&1 || true
    log "==> running: systemctl --user disable sangria.service"
    systemctl --user disable sangria.service >/dev/null 2>&1 || true
  else
    warn "systemctl not found; removing unit file only"
  fi

  US_UNIT="$CONFIG_BASE/systemd/user/sangria.service"
  if [ -e "$US_UNIT" ] || [ -L "$US_UNIT" ]; then
    rm -f "$US_UNIT"
    log "==> removed systemd user unit: $US_UNIT"
  else
    log "==> no systemd user unit at $US_UNIT"
  fi

  if command -v systemctl >/dev/null 2>&1; then
    log "==> running: systemctl --user daemon-reload"
    systemctl --user daemon-reload >/dev/null 2>&1 || true
  fi
}

uninstall_launchd_service() {
  UL_PLIST="$HOME/Library/LaunchAgents/dev.sangria.daemon.plist"
  UL_UID=$(id -u)
  if command -v launchctl >/dev/null 2>&1; then
    log "==> running: launchctl bootout gui/$UL_UID \"$UL_PLIST\""
    launchctl bootout "gui/$UL_UID" "$UL_PLIST" >/dev/null 2>&1 || true
  else
    warn "launchctl not found; removing plist only"
  fi
  if [ -e "$UL_PLIST" ] || [ -L "$UL_PLIST" ]; then
    rm -f "$UL_PLIST"
    log "==> removed LaunchAgent plist: $UL_PLIST"
  else
    log "==> no LaunchAgent plist at $UL_PLIST"
  fi
}

uninstall_service() {
  if [ "$NO_SERVICE" -eq 1 ]; then
    log "==> skipping service removal (SANGRIA_NO_SERVICE=1)"
    return 0
  fi
  if [ "$OS_KIND" = "linux" ]; then
    uninstall_systemd_service
  else
    uninstall_launchd_service
  fi
}

tailscale_serve_off() {
  TSO_PORT=$1
  log "==> running: tailscale serve --https=$TSO_PORT off"
  if TSO_OUTPUT=$(tailscale serve "--https=$TSO_PORT" off 2>&1); then
    log "==> removed tailscale serve entry on HTTPS port $TSO_PORT"
    return 0
  fi
  printf '%s\n' "$TSO_OUTPUT" >&2

  case "$TSO_OUTPUT" in
    *permission* | *Permission* | *denied* | *Denied* | *permitted* | \
      *Permitted* | *root* | *Root* | *sudo*)
      ;;
    *)
      warn "could not remove tailscale serve entry on HTTPS port $TSO_PORT"
      return 0
      ;;
  esac

  if ! command -v sudo >/dev/null 2>&1; then
    warn "tailscale serve --https=$TSO_PORT off needs elevated permissions and sudo is not available"
    return 0
  fi
  log "==> running: sudo tailscale serve --https=$TSO_PORT off"
  if ! sudo tailscale serve "--https=$TSO_PORT" off; then
    warn "sudo tailscale serve --https=$TSO_PORT off failed; remove the entry manually"
  else
    log "==> removed tailscale serve entry on HTTPS port $TSO_PORT"
  fi
}

uninstall_tailscale() {
  if [ "$NO_TAILSCALE" -eq 1 ]; then
    log "==> skipping tailscale serve cleanup (SANGRIA_NO_TAILSCALE=1)"
    return 0
  fi
  if ! command -v tailscale >/dev/null 2>&1; then
    log "==> tailscale not found; skipping serve entry removal"
    return 0
  fi
  if ! SERVE_STATUS=$(tailscale serve status --json 2>/dev/null); then
    log "==> tailscale serve status unavailable; skipping serve entry removal"
    return 0
  fi
  if [ -z "$SERVE_STATUS" ]; then
    log "==> tailscale serve status is empty; nothing to remove"
    return 0
  fi

  SERVE_PAIRS=$(extract_serve_pairs)
  UTS_FOUND=0
  if [ -n "$SERVE_PAIRS" ]; then
    while read -r SERVED_PORT SERVED_PROXY; do
      if [ -z "$SERVED_PORT" ]; then
        continue
      fi
      if [ "$SERVED_PROXY" = "-" ] || [ -z "$SERVED_PROXY" ]; then
        continue
      fi
      UTS_CLEAN=${SERVED_PROXY%/}
      case "$UTS_CLEAN" in
        "http://127.0.0.1:$PORT" | "http://localhost:$PORT" | \
          "https://127.0.0.1:$PORT" | "https://localhost:$PORT")
          tailscale_serve_off "$SERVED_PORT"
          UTS_FOUND=1
          ;;
      esac
    done <<EOF
$SERVE_PAIRS
EOF
  fi
  if [ "$UTS_FOUND" -eq 0 ]; then
    log "==> no tailscale serve entry for 127.0.0.1:$PORT; nothing to remove"
  fi
}

uninstall_program_files() {
  UPF_BIN="$BIN_DIR/sangria"
  if [ -L "$UPF_BIN" ]; then
    UPF_TARGET=$(readlink "$UPF_BIN" 2>/dev/null || true)
    UPF_TARGET=$(normalize_dir "$UPF_TARGET")
    case "$UPF_TARGET" in
      "$DATA_ROOT"/*)
        rm -f "$UPF_BIN"
        log "==> removed $UPF_BIN"
        ;;
      *)
        warn "not removing $UPF_BIN because it does not point under $DATA_ROOT"
        ;;
    esac
  elif [ -e "$UPF_BIN" ]; then
    warn "not removing $UPF_BIN because it is not a symlink managed by Sangria"
  fi

  rm -f "$DATA_ROOT/.previous-version"
  # A killed installer cannot remove its staging directory.
  rm -rf "$DATA_ROOT"/.switch.*
  if [ -L "$DATA_ROOT/current" ] || [ -e "$DATA_ROOT/current" ]; then
    if ! rm -f "$DATA_ROOT/current" 2>/dev/null; then
      rm -rf "$DATA_ROOT/current"
    fi
    log "==> removed $DATA_ROOT/current"
  fi
  if [ -L "$DATA_ROOT/versions" ] || [ -e "$DATA_ROOT/versions" ]; then
    rm -rf "$DATA_ROOT/versions"
    log "==> removed $DATA_ROOT/versions"
  fi
}

uninstall_purge_data() {
  if [ -L "$CONFIG_ROOT" ] || [ -e "$CONFIG_ROOT" ]; then
    rm -rf "$CONFIG_ROOT"
    log "==> removed configuration: $CONFIG_ROOT"
  fi
  if [ -L "$DATA_ROOT/data" ] || [ -e "$DATA_ROOT/data" ]; then
    rm -rf "$DATA_ROOT/data"
    log "==> removed data: $DATA_ROOT/data"
  fi
  if [ -d "$DATA_ROOT" ]; then
    rmdir "$DATA_ROOT" 2>/dev/null || true
  fi
  log "==> downloaded files were not touched"
}

uninstall() {
  if [ "$PURGE" -eq 1 ]; then
    log "==> uninstalling Sangria (with purge)"
  else
    log "==> uninstalling Sangria"
  fi
  uninstall_service
  uninstall_tailscale
  uninstall_program_files
  if [ "$PURGE" -eq 1 ]; then
    uninstall_purge_data
  else
    log "==> kept configuration: $CONFIG_ROOT"
    log "==> kept data: $DATA_ROOT/data"
  fi
  log "==> Sangria uninstall complete"
}

print_summary() {
  PS_UID=$(id -u)
  printf '\n'
  log "Sangria $VERSION is installed."
  if [ -n "$HTTPS_URL" ]; then
    log "Tailscale URL:  $HTTPS_URL"
  elif [ "$NO_TAILSCALE" -eq 1 ]; then
    log "Tailscale:      publishing skipped (SANGRIA_NO_TAILSCALE=1)"
  fi
  log "Local URL:      http://127.0.0.1:$PORT"
  if [ "$NO_SERVICE" -eq 1 ]; then
    log "Service:        skipped (SANGRIA_NO_SERVICE=1)"
  fi
  if [ "$OS_KIND" = "macos" ]; then
    log "Status:         launchctl print gui/$PS_UID/dev.sangria.daemon"
    log "Logs:           tail -n 40 \"$HOME/Library/Logs/sangria.log\""
  else
    log "Status:         systemctl --user status sangria.service"
    log "Logs:           journalctl --user -u sangria.service -f"
  fi
  log "Uninstall:      curl -fsSL https://raw.githubusercontent.com/$REPO/main/install.sh | sh -s -- --uninstall"
}

main() {
  TMP_DIR=""
  TMP_VER_DIR=""
  TMP_VER_OLD=""
  VERSION_DIR=""
  OS_NAME=""
  ARCH_NAME=""
  OS_KIND=""
  TARGET=""
  REPO=""
  VERSION=""
  PORT="7264"
  HTTPS_PORT=""
  TARBALL_PATH=""
  CHECKSUM_FILE=""
  DOWNLOAD_MODE=1
  NO_SERVICE=0
  NO_TAILSCALE=0
  DATA_ROOT=""
  CONFIG_BASE=""
  CONFIG_ROOT=""
  BIN_DIR=""
  STAGE_DIR=""
  TARBALL_FILE=""
  USED_PORTS=""
  SERVE_STATUS=""
  TS_STATUS=""
  TS_DNS=""
  CHOSEN_HTTPS_PORT=""
  HTTPS_URL=""
  TMP_SWITCH=""
  PREVIOUS=""
  REVERT_TO=""
  HAD_FAILED_MARKER=0
  RESTARTED=0
  SWITCHING=0
  ROLLBACK=0
  UNINSTALL=0
  PURGE=0

  parse_args "$@"
  refuse_root
  load_env
  detect_platform
  resolve_config_port

  if [ "$ROLLBACK" -eq 1 ]; then
    rollback
    return 0
  fi

  if [ "$UNINSTALL" -eq 1 ]; then
    uninstall
    return 0
  fi

  check_tools
  setup_temp
  ensure_aria2
  fetch_archive
  extract_archive
  infer_local_version
  install_versioned_files
  if [ "$NO_SERVICE" -eq 0 ]; then
    install_service
  fi
  switch_version
  log "==> installed Sangria $VERSION in $VERSION_DIR"

  if [ "$NO_SERVICE" -eq 0 ]; then
    verify_switch || revert_upgrade 1 "failed health checks"
  else
    log "==> skipping service installation (SANGRIA_NO_SERVICE=1)"
  fi

  if [ "$NO_TAILSCALE" -eq 1 ]; then
    log "==> skipping Tailscale publishing (SANGRIA_NO_TAILSCALE=1)"
  else
    publish_tailscale
  fi

  print_summary
}

main "$@"
