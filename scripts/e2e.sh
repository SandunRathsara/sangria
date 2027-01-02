#!/bin/sh
# End-to-end harness for Sangria: builds daemon + web, starts the fixture
# server and a real daemon (with real aria2c) in an isolated temp dir, runs a
# curl/node smoke check plus web/e2e/real Playwright specs when present, and
# tears everything down cleanly.
set -eu

REPO_ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
SKIP_BUILD="${SANGRIA_E2E_SKIP_BUILD:-0}"

TMP_DIR=""
FIXTURE_PID=""
DAEMON_PID=""
FIXTURE_PORT=""
DAEMON_PORT=""
ARIA2_RPC_PORT=""
CLEANED=0

log() {
  printf '%s\n' "$*"
}

fail() {
  printf 'e2e: %s\n' "$*" >&2
  exit 1
}

orphan_aria2_pids() {
  pgrep -f "aria2c.*$TMP_DIR" 2>/dev/null || true
}

wait_for_zero_aria2() {
  wz_limit=${1:-50}
  wz_i=0
  while [ "$wz_i" -lt "$wz_limit" ]; do
    wz_pids=$(orphan_aria2_pids)
    if [ -z "$wz_pids" ]; then
      return 0
    fi
    wz_i=$((wz_i + 1))
    sleep 0.1
  done
  return 1
}

stop_daemon() {
  if [ -z "$DAEMON_PID" ]; then
    return 0
  fi
  sd_pid=$DAEMON_PID
  if kill -0 "$sd_pid" 2>/dev/null; then
    kill -TERM "$sd_pid" 2>/dev/null || true
    sd_i=0
    while kill -0 "$sd_pid" 2>/dev/null && [ "$sd_i" -lt 100 ]; do
      sd_i=$((sd_i + 1))
      sleep 0.1
    done
    if kill -0 "$sd_pid" 2>/dev/null; then
      kill -KILL "$sd_pid" 2>/dev/null || true
    fi
  fi
  sd_rc=0
  if wait "$sd_pid"; then
    sd_rc=0
  else
    sd_rc=$?
  fi
  DAEMON_PID=""
  return "$sd_rc"
}

stop_fixture() {
  if [ -z "$FIXTURE_PID" ]; then
    return 0
  fi
  sf_pid=$FIXTURE_PID
  if kill -0 "$sf_pid" 2>/dev/null; then
    kill -TERM "$sf_pid" 2>/dev/null || true
    sf_i=0
    while kill -0 "$sf_pid" 2>/dev/null && [ "$sf_i" -lt 50 ]; do
      sf_i=$((sf_i + 1))
      sleep 0.1
    done
    if kill -0 "$sf_pid" 2>/dev/null; then
      kill -KILL "$sf_pid" 2>/dev/null || true
    fi
  fi
  wait "$sf_pid" 2>/dev/null || true
  FIXTURE_PID=""
}

cleanup() {
  cleanup_status=$?
  if [ "$CLEANED" -eq 1 ]; then
    return 0
  fi
  CLEANED=1
  trap - EXIT INT TERM
  set +e
  if [ -n "$DAEMON_PID" ]; then
    stop_daemon >/dev/null 2>&1
  fi
  if [ -n "$FIXTURE_PID" ]; then
    stop_fixture >/dev/null 2>&1
  fi
  if [ -n "$TMP_DIR" ]; then
    if [ "$cleanup_status" -ne 0 ]; then
      if [ -f "$TMP_DIR/daemon.log" ]; then
        printf '%s\n' '--- daemon.log (last 50 lines) ---' >&2
        tail -n 50 "$TMP_DIR/daemon.log" >&2
      fi
      if [ -f "$TMP_DIR/fixture.log" ]; then
        printf '%s\n' '--- fixture.log (last 30 lines) ---' >&2
        tail -n 30 "$TMP_DIR/fixture.log" >&2
      fi
    fi
    if ! wait_for_zero_aria2 50; then
      cleanup_pids=$(orphan_aria2_pids)
      if [ -n "$cleanup_pids" ]; then
        printf 'e2e: terminating orphan aria2c processes: %s\n' "$cleanup_pids" >&2
        # shellcheck disable=SC2086
        kill -TERM $cleanup_pids 2>/dev/null
        sleep 0.2
        cleanup_pids=$(orphan_aria2_pids)
        if [ -n "$cleanup_pids" ]; then
          # shellcheck disable=SC2086
          kill -KILL $cleanup_pids 2>/dev/null
        fi
      fi
    fi
    rm -rf "$TMP_DIR"
  fi
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

build_all() {
  if [ "$SKIP_BUILD" = "1" ]; then
    log "e2e: skipping build (SANGRIA_E2E_SKIP_BUILD=1)"
    if [ ! -x "$REPO_ROOT/daemon/sangria" ]; then
      fail "SANGRIA_E2E_SKIP_BUILD=1 but daemon/sangria is missing"
    fi
    if [ ! -f "$REPO_ROOT/web/dist/index.html" ]; then
      fail "SANGRIA_E2E_SKIP_BUILD=1 but web/dist/index.html is missing"
    fi
    return 0
  fi
  log "e2e: building daemon"
  (cd "$REPO_ROOT/daemon" && blood build -o sangria)
  log "e2e: building web"
  (cd "$REPO_ROOT/web" && npm run build)
}

pick_ports() {
  pick_ports_out=$(node --input-type=module <<'EOF'
import net from 'node:net';

const openPort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });

const servers = await Promise.all([openPort(), openPort(), openPort()]);
const ports = servers.map((server) => server.address().port);
await Promise.all(
  servers.map(
    (server) =>
      new Promise((resolve) => {
        server.close(() => resolve());
      }),
  ),
);
console.log(ports.join(' '));
EOF
)
  read -r FIXTURE_PORT DAEMON_PORT ARIA2_RPC_PORT <<EOF
$pick_ports_out
EOF
  case "$FIXTURE_PORT:$DAEMON_PORT:$ARIA2_RPC_PORT" in
    *[!0-9:]* | :* | *: | *::*)
      fail "could not allocate three free loopback ports"
      ;;
  esac
}

prepare_workspace() {
  TMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/sangria-e2e.XXXXXX")
  mkdir -p "$TMP_DIR/data" "$TMP_DIR/downloads"
  cat > "$TMP_DIR/config.toml" <<EOF
[server]
port = $DAEMON_PORT

[aria2]
rpc_port = $ARIA2_RPC_PORT

[downloads]
default_dir = "$TMP_DIR/downloads"

[push]
enabled = false
EOF
}

start_fixture() {
  FIXTURE_PORT="$FIXTURE_PORT" node "$REPO_ROOT/scripts/fixture-server.mjs" \
    > "$TMP_DIR/fixture.log" 2>&1 &
  FIXTURE_PID=$!
  sfx_i=0
  while [ "$sfx_i" -lt 100 ]; do
    if ! kill -0 "$FIXTURE_PID" 2>/dev/null; then
      cat "$TMP_DIR/fixture.log" >&2
      fail "fixture server exited before becoming ready"
    fi
    if curl -fsS "http://127.0.0.1:$FIXTURE_PORT/health" >/dev/null 2>&1; then
      log "e2e: fixture server ready at http://127.0.0.1:$FIXTURE_PORT"
      return 0
    fi
    sfx_i=$((sfx_i + 1))
    sleep 0.1
  done
  cat "$TMP_DIR/fixture.log" >&2
  fail "fixture server did not answer /health within 10 s"
}

start_daemon() {
  SANGRIA_CONFIG="$TMP_DIR/config.toml" \
  SANGRIA_DATA_DIR="$TMP_DIR/data" \
  SANGRIA_WEB_DIR="$REPO_ROOT/web/dist" \
    "$REPO_ROOT/daemon/sangria" serve > "$TMP_DIR/daemon.log" 2>&1 &
  DAEMON_PID=$!
  sd_start_i=0
  while [ "$sd_start_i" -lt 200 ]; do
    if ! kill -0 "$DAEMON_PID" 2>/dev/null; then
      cat "$TMP_DIR/daemon.log" >&2
      fail "daemon exited before becoming healthy"
    fi
    health_body=$(curl -fsS "http://127.0.0.1:$DAEMON_PORT/api/health" 2>/dev/null || true)
    if printf '%s\n' "$health_body" | grep -Eq \
      '"engine_state"[[:space:]]*:[[:space:]]*"running"'; then
      log "e2e: daemon ready at http://127.0.0.1:$DAEMON_PORT"
      return 0
    fi
    sd_start_i=$((sd_start_i + 1))
    sleep 0.1
  done
  cat "$TMP_DIR/daemon.log" >&2
  fail "daemon did not report engine_state running within 20 s"
}

run_doctor() {
  # Use the real local tools, without consulting a developer's tailnet.
  # This disposable port deliberately has no tailscale serve entry.
  doctor_bin="$TMP_DIR/doctor-bin"
  mkdir "$doctor_bin"
  ln -s "$(command -v aria2c)" "$doctor_bin/aria2c"
  ln -s "$(command -v df)" "$doctor_bin/df"
  doctor_rc=0
  doctor_output=$(
    PATH="$doctor_bin" SANGRIA_CONFIG="$TMP_DIR/config.toml" \
    SANGRIA_DATA_DIR="$TMP_DIR/data" SANGRIA_WEB_DIR="$REPO_ROOT/web/dist" \
      "$REPO_ROOT/daemon/sangria" doctor 2>&1
  ) || doctor_rc=$?
  log "$doctor_output"
  printf '%s\n' "$doctor_output" | grep -q '^OK disk_space:' ||
    fail "doctor did not confirm free disk space"
  if [ "$doctor_rc" -ne 0 ]; then
    doctor_failures=$(printf '%s\n' "$doctor_output" | grep '^FAIL ' || true)
    if [ "$doctor_rc" -ne 1 ] || [ "$doctor_failures" != 'FAIL tailscale: tailscale CLI not found in PATH
FAIL tailscale_serve: tailscale CLI not found' ]; then
      fail "unexpected doctor failure (status $doctor_rc)"
    fi
  fi
}

run_smoke() {
  node - "$DAEMON_PORT" "$FIXTURE_PORT" "$TMP_DIR" "$TMP_DIR/downloads" <<'NODE'
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const daemonPort = process.argv[2];
const fixturePort = process.argv[3];
const tmpDir = process.argv[4];
const downloadDir = process.argv[5];
const daemonUrl = `http://127.0.0.1:${daemonPort}`;
const fixtureUrl = `http://127.0.0.1:${fixturePort}`;

function fail(message) {
  throw new Error(`smoke: ${message}`);
}

function expect(condition, message) {
  if (!condition) fail(message);
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function curl(method, url, body) {
  const args = ['-sS', '-X', method];
  const methodUpper = String(method).toUpperCase();
  if (body !== undefined || (methodUpper !== 'GET' && methodUpper !== 'HEAD')) {
    args.push('-H', 'Content-Type: application/json');
  }
  if (body !== undefined) {
    args.push('--data-binary', JSON.stringify(body));
  }
  args.push('-w', '\n%{http_code}', url);
  let output;
  try {
    output = execFileSync('curl', args, { encoding: 'utf8' });
  } catch (error) {
    fail(`curl ${method} ${url} failed: ${error.message}`);
  }
  const split = output.lastIndexOf('\n');
  const status = Number(output.slice(split + 1));
  const text = output.slice(0, split);
  return { status, text };
}

function jsonRequest(method, url, body, expectedStatus) {
  const response = curl(method, url, body);
  expect(
    response.status === expectedStatus,
    `${method} ${url}: expected ${expectedStatus}, got ${response.status} (${response.text})`,
  );
  if (response.text.trim() === '') return null;
  try {
    return JSON.parse(response.text);
  } catch {
    fail(`${method} ${url}: response is not JSON: ${response.text}`);
  }
}

// 1. Health and state.
const health = jsonRequest('GET', `${daemonUrl}/api/health`, undefined, 200);
expect(health && health.ok === true, '/api/health did not return ok=true');
expect(health.engine_state === 'running', '/api/health engine_state is not running');

const state = jsonRequest('GET', `${daemonUrl}/api/state`, undefined, 200);
expect(Array.isArray(state.downloads), '/api/state downloads is not an array');
expect(Array.isArray(state.probes), '/api/state probes is not an array');
expect(Array.isArray(state.locations), '/api/state locations is not an array');
expect(state.locations.length > 0, '/api/state has no locations');
const defaultLocation =
  state.locations.find((item) => item.is_default) || state.locations[0];
expect(
  Number.isInteger(defaultLocation.id) && defaultLocation.id > 0,
  '/api/state default location has no id',
);

// 2. Probe the small fixture reaches ready with total_bytes === 65536.
const created = jsonRequest(
  'POST',
  `${daemonUrl}/api/probes`,
  { text: `${fixtureUrl}/files/small.bin` },
  200,
);
expect(Array.isArray(created.probes) && created.probes.length === 1, 'probe was not created');
const probeId = created.probes[0].id;
let probe = null;
const probeDeadline = Date.now() + 20000;
for (;;) {
  probe = jsonRequest('GET', `${daemonUrl}/api/probes/${probeId}`, undefined, 200);
  if (probe.status === 'ready' || probe.status === 'failed') break;
  if (Date.now() > probeDeadline) fail('probe did not finish within 20 s');
  sleep(200);
}
expect(
  probe.status === 'ready',
  `probe failed: ${JSON.stringify(probe.error || probe)}`,
);
expect(
  probe.total_bytes === 65536,
  `probe total_bytes was ${probe.total_bytes}, expected 65536`,
);

// 3. Start the download and wait for completion; verify file on disk.
const download = jsonRequest(
  'POST',
  `${daemonUrl}/api/downloads`,
  { probe_id: probeId, location_id: defaultLocation.id, dir: null, name: null },
  201,
);
expect(Number.isInteger(download.id), 'download has no id');
let detail = null;
const downloadDeadline = Date.now() + 20000;
for (;;) {
  detail = jsonRequest(
    'GET',
    `${daemonUrl}/api/downloads/${download.id}`,
    undefined,
    200,
  );
  if (detail.status === 'completed' || detail.status === 'failed') break;
  if (Date.now() > downloadDeadline) fail('download did not finish within 20 s');
  sleep(200);
}
expect(
  detail.status === 'completed',
  `download ended as ${detail.status}: ${JSON.stringify(detail.error || detail)}`,
);

const filePath = `${downloadDir}/small.bin`;
expect(fs.existsSync(filePath), `expected file missing: ${filePath}`);
const content = fs.readFileSync(filePath);
expect(content.length === 65536, `file has ${content.length} bytes, expected 65536`);
for (let i = 0; i < content.length; i += 1) {
  const expectedByte = (i * 31 + 17) & 0xff;
  if (content[i] !== expectedByte) {
    fail(`file byte ${i} was ${content[i]}, expected ${expectedByte}`);
  }
}

// 4. Remove with delete_files=true returns 204 and removes the file.
const deleteResponse = curl(
  'DELETE',
  `${daemonUrl}/api/downloads/${download.id}?delete_files=true`,
);
expect(
  deleteResponse.status === 204,
  `DELETE expected 204, got ${deleteResponse.status} (${deleteResponse.text})`,
);
let removed = false;
for (let i = 0; i < 20; i += 1) {
  if (!fs.existsSync(filePath)) {
    removed = true;
    break;
  }
  sleep(100);
}
expect(removed, `file was not deleted: ${filePath}`);

console.log('e2e: smoke check passed');
NODE
}

run_playwright_if_present() {
  real_spec=$(find "$REPO_ROOT/web/e2e/real" -type f -name '*.spec.ts' -print 2>/dev/null | head -n 1 || true)
  if [ -z "$real_spec" ]; then
    log "e2e: no web/e2e/real/*.spec.ts yet; smoke check passed"
    return 0
  fi
  log "e2e: running web/e2e/real Playwright suite"
  SANGRIA_E2E_URL="http://127.0.0.1:$DAEMON_PORT"
  SANGRIA_FIXTURE_URL="http://127.0.0.1:$FIXTURE_PORT"
  SANGRIA_E2E_TMP="$TMP_DIR"
  SANGRIA_E2E_CONFIG="$TMP_DIR/config.toml"
  SANGRIA_E2E_DATA_DIR="$TMP_DIR/data"
  SANGRIA_E2E_DOWNLOAD_DIR="$TMP_DIR/downloads"
  SANGRIA_E2E_DAEMON_BIN="$REPO_ROOT/daemon/sangria"
  SANGRIA_E2E_WEB_DIR="$REPO_ROOT/web/dist"
  SANGRIA_E2E_DAEMON_PID="$DAEMON_PID"
  SANGRIA_E2E_DAEMON_PORT="$DAEMON_PORT"
  SANGRIA_E2E_RPC_PORT="$ARIA2_RPC_PORT"
  export SANGRIA_E2E_URL SANGRIA_FIXTURE_URL SANGRIA_E2E_TMP
  export SANGRIA_E2E_CONFIG SANGRIA_E2E_DATA_DIR SANGRIA_E2E_DOWNLOAD_DIR
  export SANGRIA_E2E_DAEMON_BIN SANGRIA_E2E_WEB_DIR SANGRIA_E2E_DAEMON_PID
  export SANGRIA_E2E_DAEMON_PORT SANGRIA_E2E_RPC_PORT
  if [ -n "${SANGRIA_E2E_PLAYWRIGHT_ARGS:-}" ]; then
    # shellcheck disable=SC2086
    (cd "$REPO_ROOT/web" && npx playwright test e2e/real/ $SANGRIA_E2E_PLAYWRIGHT_ARGS)
  else
    (cd "$REPO_ROOT/web" && npx playwright test e2e/real/)
  fi
}

main() {
  build_all
  pick_ports
  prepare_workspace
  start_fixture
  start_daemon
  run_doctor
  run_smoke
  run_playwright_if_present

  if stop_daemon; then
    :
  else
    sd_exit=$?
    fail "daemon did not exit cleanly with SIGTERM (status $sd_exit)"
  fi
  stop_fixture

  if ! wait_for_zero_aria2 50; then
    leftover_pids=$(orphan_aria2_pids)
    fail "aria2c processes still running after shutdown: $leftover_pids"
  fi
  log "e2e: teardown complete, no orphan aria2c processes"
  log "e2e: OK"
}

main "$@"
