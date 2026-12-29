#!/bin/sh
set -eu

if [ ! -x ./spike-background ]; then
  echo "spike-background not found; build it with: blood build -o spike-background" >&2
  exit 1
fi

TMP_ROOT=$(mktemp -d)
SLOW_PID=""
SPIKE_PID=""

cleanup() {
  if [ -n "$SPIKE_PID" ]; then
    kill "$SPIKE_PID" 2>/dev/null || true
    wait "$SPIKE_PID" 2>/dev/null || true
  fi
  if [ -n "$SLOW_PID" ]; then
    kill "$SLOW_PID" 2>/dev/null || true
    wait "$SLOW_PID" 2>/dev/null || true
  fi
  rm -rf "$TMP_ROOT"
}
trap cleanup EXIT

cat > "$TMP_ROOT/slow-server.cjs" <<'NODE'
const http = require('node:http');
const fs = require('node:fs');

const portFile = process.argv[2];
const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/slow') {
    setTimeout(() => {
      res.writeHead(200, {
        'Content-Type': 'text/plain',
        'Content-Length': Buffer.byteLength('delayed-ok'),
      });
      res.end('delayed-ok');
    }, 5000);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('not found');
});

server.listen(0, '127.0.0.1', () => {
  const port = String(server.address().port);
  fs.writeFileSync(portFile + '.tmp', port);
  fs.renameSync(portFile + '.tmp', portFile);
});
NODE

cat > "$TMP_ROOT/driver.cjs" <<'NODE'
const http = require('node:http');

const slowPort = Number(process.env.SLOW_PORT);
const spikePort = Number(process.env.SPIKE_PORT);

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : Buffer.from(body);
    const headers = payload
      ? { 'Content-Type': 'application/json', 'Content-Length': payload.length }
      : {};
    const req = http.request(
      { host: '127.0.0.1', port: spikePort, method, path, headers, agent: false },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.setTimeout(3000, () => req.destroy(new Error(`timeout: ${method} ${path}`)));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForPing() {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      const res = await request('GET', '/ping');
      if (res.status === 200) return;
    } catch {
      // server is still starting
    }
    await sleep(25);
  }
  throw new Error('spike-background did not answer /ping in time');
}

async function main() {
  await waitForPing();

  const postStarted = process.hrtime.bigint();
  const post = await request(
    'POST',
    '/jobs',
    JSON.stringify({ url: `http://127.0.0.1:${slowPort}/slow` }),
  );
  const postMs = Number(process.hrtime.bigint() - postStarted) / 1e6;
  if (post.status !== 202) {
    throw new Error(`POST /jobs returned ${post.status}: ${post.body}`);
  }
  const accepted = JSON.parse(post.body);
  if (accepted.job_id !== 1 || accepted.status !== 'queued') {
    throw new Error(`unexpected POST /jobs body: ${post.body}`);
  }
  console.log(`POST /jobs: 202 in ${postMs.toFixed(2)} ms`);

  let running = false;
  const runDeadline = Date.now() + 2000;
  while (Date.now() < runDeadline && !running) {
    const state = await request('GET', '/jobs/1');
    if (state.status !== 200) {
      throw new Error(`GET /jobs/1 returned ${state.status}: ${state.body}`);
    }
    const job = JSON.parse(state.body);
    if (job.status === 'running') running = true;
    else await sleep(10);
  }
  if (!running) throw new Error('job never reached running state');

  const pingStarted = process.hrtime.bigint();
  const ping = await request('GET', '/ping');
  const pingMs = Number(process.hrtime.bigint() - pingStarted) / 1e6;
  if (ping.status !== 200) {
    throw new Error(`GET /ping returned ${ping.status}: ${ping.body}`);
  }
  if (JSON.parse(ping.body).ok !== true) {
    throw new Error(`unexpected GET /ping body: ${ping.body}`);
  }
  if (!(pingMs < 50)) {
    throw new Error(`GET /ping took ${pingMs.toFixed(2)} ms (must be under 50 ms)`);
  }
  console.log(`GET /ping while job in flight: 200 in ${pingMs.toFixed(2)} ms`);

  let done = null;
  const doneDeadline = Date.now() + 10000;
  while (Date.now() < doneDeadline && done === null) {
    const state = await request('GET', '/jobs/1');
    if (state.status !== 200) {
      throw new Error(`GET /jobs/1 returned ${state.status}: ${state.body}`);
    }
    const job = JSON.parse(state.body);
    if (job.status === 'done') done = job;
    else if (job.status === 'failed') throw new Error(`job failed: ${job.error}`);
    else await sleep(50);
  }
  if (done === null) throw new Error('job did not finish in time');
  if (done.http_status !== 200) {
    throw new Error(`expected http_status 200, got ${done.http_status}`);
  }
  if (done.body_len !== 10) {
    throw new Error(`expected body_len 10, got ${done.body_len}`);
  }
  if (done.error !== '') {
    throw new Error(`expected empty error, got ${done.error}`);
  }
  console.log(`job done: http_status=${done.http_status} body_len=${done.body_len}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
NODE

node "$TMP_ROOT/slow-server.cjs" "$TMP_ROOT/slow-port" &
SLOW_PID=$!

waited=0
while [ ! -s "$TMP_ROOT/slow-port" ]; do
  waited=$((waited + 1))
  if [ "$waited" -gt 100 ]; then
    echo "slow server did not report a listening port" >&2
    exit 1
  fi
  sleep 0.05
done
SLOW_PORT=$(cat "$TMP_ROOT/slow-port")

SPIKE_PORT=$(node -e '
const net = require("node:net");
const s = net.createServer();
s.listen(0, "127.0.0.1", () => {
  console.log(s.address().port);
  s.close();
});
')

SPIKE_PORT="$SPIKE_PORT" ./spike-background > "$TMP_ROOT/spike.log" 2>&1 &
SPIKE_PID=$!

if ! SLOW_PORT="$SLOW_PORT" SPIKE_PORT="$SPIKE_PORT" node "$TMP_ROOT/driver.cjs"; then
  echo "--- spike-background log ---" >&2
  cat "$TMP_ROOT/spike.log" >&2
  exit 1
fi

kill -TERM "$SPIKE_PID"
set +e
wait "$SPIKE_PID"
SPIKE_STATUS=$?
set -e
SPIKE_PID=""
if [ "$SPIKE_STATUS" -ne 0 ]; then
  echo "spike-background exited with status $SPIKE_STATUS after SIGTERM" >&2
  cat "$TMP_ROOT/spike.log" >&2
  exit 1
fi
echo "SIGTERM exit status: 0"
