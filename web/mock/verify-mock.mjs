import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMockServer } from './server.mjs';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(MODULE_DIR, '..', '..', 'fixtures');
const SERVER_FILE = path.join(MODULE_DIR, 'server.mjs');

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8'));
}

const HEALTH_FIXTURE = readFixture('health.json');
const SERVER_FIXTURE = readFixture('server.json');
const LOCATION_FIXTURE = readFixture('location.json');
const PROBE_READY_FIXTURE = readFixture('probe.ready.json');
const FS_LIST_FIXTURE = readFixture('fs_list.json');
const LINKS_FIXTURE = readFixture('links.json');
const ERRORS_FIXTURE = readFixture('errors.json');

const DOWNLOAD_KEYS = [
  'id',
  'kind',
  'source',
  'name',
  'dir',
  'path',
  'location_id',
  'location_name',
  'status',
  'total_bytes',
  'completed_bytes',
  'speed_bps',
  'eta_seconds',
  'connections',
  'seeders',
  'file_count',
  'error',
  'added_at_ms',
  'started_at_ms',
  'finished_at_ms',
  'queue_position',
  'stalled',
  'stalled_since_ms',
];

const PROBE_KEYS = [
  'id',
  'status',
  'kind',
  'source',
  'host',
  'name',
  'total_bytes',
  'file_count',
  'files',
  'peers',
  'started_at_ms',
  'error',
  'duplicate_of',
];

const LOCATION_KEYS = ['id', 'name', 'path', 'icon', 'is_default', 'position', 'available'];
const SERVER_KEYS = [
  'version',
  'host_name',
  'engine',
  'push',
  'home_dir',
  'speed_bps',
  'active_count',
  'completed_total',
  'failed_total',
  'max_overall_download_limit_bps',
  'default_download_limit_bps',
];
const STATE_KEYS = ['server', 'downloads', 'locations', 'probes'];
const FILESYSTEM_KEYS = ['path', 'parent', 'writable', 'entries', 'shortcuts'];

function assertKeys(object, keys, label) {
  assert.ok(object && typeof object === 'object', `${label} must be an object`);
  for (const key of keys) {
    assert.ok(Object.prototype.hasOwnProperty.call(object, key), `${label} is missing key ${key}`);
  }
}

function assertDownloadShape(download, label = 'download') {
  assertKeys(download, DOWNLOAD_KEYS, label);
  assert.equal(typeof download.id, 'number');
  assert.ok(['http', 'ftp', 'magnet', 'torrent'].includes(download.kind));
  assert.ok(
    ['queued', 'preparing', 'downloading', 'paused', 'completed', 'failed'].includes(
      download.status,
    ),
  );
  assert.equal(typeof download.name, 'string');
  assert.equal(typeof download.dir, 'string');
  assert.equal(typeof download.completed_bytes, 'number');
  assert.equal(typeof download.speed_bps, 'number');
  assert.equal(typeof download.file_count, 'number');
}

function assertProbeShape(probe, label = 'probe') {
  assertKeys(probe, PROBE_KEYS, label);
  assert.equal(typeof probe.id, 'number');
  assert.ok(['probing', 'ready', 'failed'].includes(probe.status));
  assert.ok(['http', 'ftp', 'magnet', 'torrent'].includes(probe.kind));
  assert.equal(typeof probe.source, 'string');
  assert.equal(typeof probe.name, 'string');
  assert.equal(typeof probe.file_count, 'number');
  assert.ok(Array.isArray(probe.files));
  assert.equal(typeof probe.started_at_ms, 'number');
}

function assertLocationShape(location, label = 'location') {
  assertKeys(location, LOCATION_KEYS, label);
  assert.equal(typeof location.id, 'number');
  assert.equal(typeof location.name, 'string');
  assert.equal(typeof location.path, 'string');
  assert.equal(typeof location.is_default, 'boolean');
  assert.equal(typeof location.position, 'number');
  assert.equal(typeof location.available, 'boolean');
}

function assertServerShape(server, label = 'server') {
  assertKeys(server, SERVER_KEYS, label);
  assert.equal(typeof server.version, 'string');
  assert.equal(typeof server.host_name, 'string');
  assert.equal(typeof server.engine.state, 'string');
  assert.equal(typeof server.push.enabled, 'boolean');
  assert.equal(typeof server.home_dir, 'string');
  assert.equal(typeof server.speed_bps, 'number');
  assert.equal(typeof server.active_count, 'number');
  assert.equal(typeof server.completed_total, 'number');
  assert.equal(typeof server.failed_total, 'number');
}

function assertStateShape(state, label = 'state') {
  assertKeys(state, STATE_KEYS, label);
  assertServerShape(state.server, `${label}.server`);
  assert.ok(Array.isArray(state.downloads));
  assert.ok(Array.isArray(state.locations));
  assert.ok(Array.isArray(state.probes));
  state.downloads.forEach((download, index) =>
    assertDownloadShape(download, `${label}.downloads[${index}]`),
  );
  state.locations.forEach((location, index) =>
    assertLocationShape(location, `${label}.locations[${index}]`),
  );
  state.probes.forEach((probe, index) => assertProbeShape(probe, `${label}.probes[${index}]`));
}

function assertFsListShape(listing) {
  assertKeys(listing, FILESYSTEM_KEYS, 'fs list');
  assert.equal(typeof listing.path, 'string');
  assert.ok(listing.parent === null || typeof listing.parent === 'string');
  assert.equal(typeof listing.writable, 'boolean');
  assert.ok(Array.isArray(listing.entries));
  assert.ok(Array.isArray(listing.shortcuts));
  for (const entry of listing.entries) {
    assert.equal(typeof entry.name, 'string');
    assert.equal(typeof entry.path, 'string');
  }
  for (const shortcut of listing.shortcuts) {
    assert.equal(typeof shortcut.name, 'string');
    assert.equal(typeof shortcut.path, 'string');
    assert.ok(['home', 'location', 'volume'].includes(shortcut.kind));
  }
}

async function request(baseUrl, method, pathname, options = {}) {
  const headers = { ...(options.headers || {}) };
  const upper = method.toUpperCase();
  let body;
  if (options.body !== undefined) {
    if (typeof options.body === 'string') body = options.body;
    else body = JSON.stringify(options.body);
  }
  if (options.noContentType) {
    delete headers['Content-Type'];
  } else if (options.contentType) {
    headers['Content-Type'] = options.contentType;
  } else if (upper !== 'GET' && upper !== 'HEAD') {
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(`${baseUrl}${pathname}`, { method: upper, headers, body });
  const text = await response.text();
  let data = null;
  if (text !== '') {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: response.status, headers: response.headers, data, text };
}

function assertApiError(response, status, code) {
  assert.equal(response.status, status, `expected HTTP ${status}, got ${response.status}`);
  assert.ok(response.data && response.data.error, 'error envelope missing');
  assert.equal(response.data.error.code, code);
  assert.equal(typeof response.data.error.message, 'string');
  assert.ok(response.data.error.message.length > 0);
}

function parseSseBlock(block) {
  let eventName = 'message';
  const dataLines = [];
  for (const rawLine of block.split('\n')) {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (line.startsWith(':')) continue;
    if (line.startsWith('event:')) eventName = line.slice(6).trim();
    if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
  }
  if (dataLines.length === 0) return null;
  return { event: eventName, data: JSON.parse(dataLines.join('\n')) };
}

class SseReader {
  constructor(response, controller) {
    this.response = response;
    this.controller = controller;
    this.reader = response.body.getReader();
    this.decoder = new TextDecoder();
    this.buffer = '';
    this.events = [];
    this.done = false;
    this.timer = null;
  }

  async readNext(timeoutMs = 5000) {
    if (this.events.length > 0) return this.events.shift();
    const deadline = Date.now() + timeoutMs;
    while (!this.done) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error('Timed out waiting for SSE event');
      let result;
      try {
        result = await Promise.race([
          this.reader.read(),
          new Promise((_, reject) => {
            this.timer = setTimeout(
              () => reject(new Error('Timed out waiting for SSE event')),
              remaining,
            );
          }),
        ]);
      } finally {
        if (this.timer) {
          clearTimeout(this.timer);
          this.timer = null;
        }
      }
      if (result.done) {
        this.done = true;
        throw new Error('SSE stream ended');
      }
      this.buffer += this.decoder.decode(result.value, { stream: true });
      let boundary = this.buffer.indexOf('\n\n');
      while (boundary >= 0) {
        const block = this.buffer.slice(0, boundary);
        this.buffer = this.buffer.slice(boundary + 2);
        const parsed = parseSseBlock(block);
        if (parsed) this.events.push(parsed);
        boundary = this.buffer.indexOf('\n\n');
      }
      if (this.events.length > 0) return this.events.shift();
    }
    throw new Error('SSE stream ended');
  }

  async waitFor(predicate, timeoutMs = 5000) {
    const deadline = Date.now() + timeoutMs;
    while (true) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error('Timed out waiting for matching SSE event');
      const event = await this.readNext(remaining);
      if (predicate(event)) return event;
    }
  }

  close() {
    this.done = true;
    try {
      this.controller.abort();
    } catch {
      // ignore abort errors
    }
    this.reader.cancel().catch(() => {});
  }
}

async function openSse(baseUrl) {
  const controller = new AbortController();
  const response = await fetch(`${baseUrl}/api/events`, {
    signal: controller.signal,
    headers: { Accept: 'text/event-stream' },
  });
  assert.equal(response.status, 200);
  assert.ok(String(response.headers.get('content-type') || '').startsWith('text/event-stream'));
  const reader = new SseReader(response, controller);
  const first = await reader.readNext(3000);
  assert.equal(first.event, 'state');
  assertStateShape(first.data, 'initial sse state');
  return { reader, first };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForExit(child, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Timed out waiting for child process exit'));
    }, timeoutMs);
    child.once('exit', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal });
    });
  });
}

async function testDirectCli() {
  const child = spawn(process.execPath, [SERVER_FILE], {
    env: { ...process.env, MOCK_PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => {
    stdout += chunk.toString('utf8');
  });
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString('utf8');
  });
  const listenLine = await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`No MOCK_LISTENING line. stdout=${stdout}`)),
      5000,
    );
    const onData = () => {
      const match = /MOCK_LISTENING (http:\/\/127\.0\.0\.1:\d+)/.exec(stdout);
      if (match) {
        clearTimeout(timer);
        child.stdout.off('data', onData);
        resolve(match[1]);
      }
    };
    child.stdout.on('data', onData);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Child exited early (${code}): ${stderr}`));
    });
  });
  const health = await request(listenLine, 'GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  const controller = new AbortController();
  const sseResponse = await fetch(`${listenLine}/api/events`, {
    signal: controller.signal,
    headers: { Accept: 'text/event-stream' },
  });
  assert.equal(sseResponse.status, 200);
  const reading = sseResponse.body.getReader().read();
  const chunk = await Promise.race([
    reading,
    sleep(2000).then(() => {
      throw new Error('Timed out waiting for CLI SSE first chunk');
    }),
  ]);
  assert.ok(chunk.value && chunk.value.length > 0);
  child.kill('SIGTERM');
  const exit = await waitForExit(child, 4000);
  controller.abort();
  assert.equal(exit.code, 0, `CLI exit code was ${exit.code}, signal ${exit.signal}`);
}

async function main() {
  const mock = createMockServer({ port: 0, tickMs: 200 });
  try {
    const { url } = await mock.start();
    assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(url));
    assert.equal(mock.url, url);
    assert.ok(mock.port > 0);

    // 3.1 Health and initial state.
    const health = await request(url, 'GET', '/api/health');
    assert.equal(health.status, 200);
    assert.deepEqual(health.data, HEALTH_FIXTURE);
    assert.deepEqual(Object.keys(health.data).sort(), Object.keys(HEALTH_FIXTURE).sort());

    const stateResponse = await request(url, 'GET', '/api/state');
    assert.equal(stateResponse.status, 200);
    assertStateShape(stateResponse.data, 'initial state');
    assert.deepEqual(stateResponse.data.server, SERVER_FIXTURE);
    const statuses = new Set(stateResponse.data.downloads.map((download) => download.status));
    for (const status of ['queued', 'preparing', 'downloading', 'paused', 'completed', 'failed']) {
      assert.ok(statuses.has(status), `initial state missing status ${status}`);
    }
    const byId = new Map(stateResponse.data.downloads.map((download) => [download.id, download]));
    assert.equal(byId.get(40).status, 'queued');
    assert.equal(byId.get(41).status, 'preparing');
    assert.equal(byId.get(42).status, 'downloading');
    assert.equal(byId.get(43).status, 'paused');
    assert.equal(byId.get(44).status, 'completed');
    assert.equal(byId.get(45).status, 'failed');
    assert.equal(
      byId.get(42).source,
      'https://releases.example.org/tool-2.4.1-linux-x86_64.tar.gz',
    );
    assert.equal(byId.get(42).speed_bps, 5242880);
    const completedInSnapshot = stateResponse.data.downloads.filter(
      (download) => download.status === 'completed',
    ).length;
    const failedInSnapshot = stateResponse.data.downloads.filter(
      (download) => download.status === 'failed',
    ).length;
    assert.equal(completedInSnapshot, SERVER_FIXTURE.completed_total);
    assert.equal(failedInSnapshot, SERVER_FIXTURE.failed_total);
    const unfinished = stateResponse.data.downloads.filter(
      (download) => !['completed', 'failed'].includes(download.status),
    );
    for (let index = 1; index < unfinished.length; index += 1) {
      assert.ok(unfinished[index - 1].added_at_ms >= unfinished[index].added_at_ms);
    }
    const finished = stateResponse.data.downloads.filter((download) =>
      ['completed', 'failed'].includes(download.status),
    );
    for (let index = 1; index < finished.length; index += 1) {
      assert.ok(finished[index - 1].finished_at_ms >= finished[index].finished_at_ms);
    }
    assert.equal(stateResponse.data.locations.length, 2);
    assert.deepEqual(stateResponse.data.locations[0], LOCATION_FIXTURE);
    assert.equal(stateResponse.data.locations[1].name, 'Movies');
    assert.equal(stateResponse.data.locations[1].path, '/mnt/media/Movies');
    assert.equal(stateResponse.data.locations[1].is_default, false);
    assert.deepEqual(stateResponse.data.probes[0], PROBE_READY_FIXTURE);
    assert.equal(stateResponse.data.probes.length, 1);

    // Event stream: immediate state, then live progress events.
    const sse = await openSse(url);
    assertStateShape(sse.first.data, 'sse state');
    const initial42 = sse.first.data.downloads.find((download) => download.id === 42);
    assert.ok(initial42);
    const progressEvent = await sse.reader.waitFor(
      (event) =>
        event.event === 'download' &&
        event.data.id === 42 &&
        event.data.completed_bytes > initial42.completed_bytes,
      5000,
    );
    assertDownloadShape(progressEvent.data, 'progress event download');
    assert.ok(progressEvent.data.completed_bytes > initial42.completed_bytes);
    const laterEvent = await sse.reader.waitFor(
      (event) =>
        event.event === 'download' &&
        event.data.id === 42 &&
        event.data.completed_bytes > progressEvent.data.completed_bytes,
      5000,
    );
    assert.ok(laterEvent.data.completed_bytes >= progressEvent.data.completed_bytes);
    sse.reader.close();

    // 3.2 Probes: batch, dedup, rejects, limits.
    const batchProbe = await request(url, 'POST', '/api/probes', {
      body: {
        text: [
          'https://ok.test/files/demo.bin',
          'not a link',
          'https://ok.test/files/demo.bin',
          'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=Some+Name&xl=314572800',
        ].join('\n'),
      },
    });
    assert.equal(batchProbe.status, 200);
    assertKeys(batchProbe.data, ['probes', 'rejected'], 'create probes');
    assert.equal(batchProbe.data.probes.length, 2);
    assert.equal(batchProbe.data.rejected.length, 1);
    assert.deepEqual(batchProbe.data.rejected[0], {
      line: 2,
      text: 'not a link',
      reason: 'not_a_link',
    });
    assertProbeShape(batchProbe.data.probes[0], 'http probe');
    assert.equal(batchProbe.data.probes[0].status, 'probing');
    assert.equal(batchProbe.data.probes[0].kind, 'http');
    assert.equal(batchProbe.data.probes[0].host, 'ok.test');
    assert.equal(batchProbe.data.probes[0].name, 'demo.bin');
    assert.equal(batchProbe.data.probes[0].total_bytes, null);
    assertProbeShape(batchProbe.data.probes[1], 'magnet probe');
    assert.equal(batchProbe.data.probes[1].kind, 'magnet');
    assert.equal(batchProbe.data.probes[1].host, null);
    assert.equal(batchProbe.data.probes[1].name, 'Some Name');
    assert.equal(batchProbe.data.probes[1].total_bytes, 314572800);
    assert.equal(batchProbe.data.probes[1].peers, 0);

    const rejectReasons = await request(url, 'POST', '/api/probes', {
      body: {
        text: ['hello world', 'ws://example.org/socket', 'magnet:?dn=NoHash&xt=bad'].join('\n'),
      },
    });
    assert.equal(rejectReasons.status, 200);
    assert.equal(rejectReasons.data.probes.length, 0);
    assert.deepEqual(
      rejectReasons.data.rejected.map((item) => item.reason),
      ['not_a_link', 'unsupported_scheme', 'bad_magnet'],
    );

    const manyLines = Array.from(
      { length: 51 },
      (_, index) => `https://example.org/file-${index}.bin`,
    ).join('\n');
    const tooMany = await request(url, 'POST', '/api/probes', { body: { text: manyLines } });
    assertApiError(tooMany, 422, 'too_many_links');

    // Shared link validation vectors through the API.
    await request(url, 'POST', '/__mock/reset', { body: {} });
    for (const vector of LINKS_FIXTURE.line_vectors) {
      if (vector.input.trim() === '') continue;
      const response = await request(url, 'POST', '/api/probes', {
        body: { text: vector.input },
      });
      assert.equal(response.status, 200, `vector failed: ${JSON.stringify(vector.input)}`);
      if (vector.valid) {
        assert.equal(response.data.probes.length, 1, `expected valid: ${vector.input}`);
        assert.equal(response.data.rejected.length, 0);
        const probe = response.data.probes[0];
        assert.equal(probe.kind, vector.kind, `kind: ${vector.input}`);
        assert.equal(probe.host, vector.host, `host: ${vector.input}`);
        assert.equal(probe.name, vector.name, `name: ${vector.input}`);
        assert.equal(probe.total_bytes, vector.total_bytes, `total_bytes: ${vector.input}`);
      } else {
        assert.equal(response.data.probes.length, 0, `expected invalid: ${vector.input}`);
        assert.equal(response.data.rejected.length, 1, `expected rejection: ${vector.input}`);
        assert.equal(response.data.rejected[0].reason, vector.reason, `reason: ${vector.input}`);
      }
    }

    // Probe lifecycle outcomes, retry, delete, duplicate detection.
    await request(url, 'POST', '/__mock/reset', { body: {} });
    const lifecycle = await request(url, 'POST', '/api/probes', {
      body: {
        text: [
          'https://ok.test/ok.zip',
          'https://slow.test/slow.zip',
          'https://notfound.test/missing.zip',
          'https://timeout.test/late.zip',
          'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=Album',
        ].join('\n'),
      },
    });
    assert.equal(lifecycle.status, 200);
    assert.equal(lifecycle.data.probes.length, 5);
    const [okProbe, slowProbe, notFoundProbe, timeoutProbe, magnetProbe] = lifecycle.data.probes;
    assert.equal(okProbe.status, 'probing');
    assert.equal(slowProbe.status, 'probing');
    assert.equal(magnetProbe.peers, 0);
    const probeGet = await request(url, 'GET', `/api/probes/${okProbe.id}`);
    assert.equal(probeGet.status, 200);
    assertProbeShape(probeGet.data, 'GET probe');
    await sleep(250);
    const okReady = await request(url, 'GET', `/api/probes/${okProbe.id}`);
    assert.equal(okReady.status, 200);
    assert.equal(okReady.data.status, 'ready');
    assert.equal(okReady.data.total_bytes, 524288000);
    assert.equal(okReady.data.name, 'ok.zip');
    const notFoundDone = await request(url, 'GET', `/api/probes/${notFoundProbe.id}`);
    assert.equal(notFoundDone.data.status, 'failed');
    assert.equal(notFoundDone.data.error.code, 'not_found');
    assert.equal(
      notFoundDone.data.error.message,
      'The server says this file does not exist (HTTP 404).',
    );
    assert.equal(notFoundDone.data.error.aria2_code, 3);
    const timeoutDone = await request(url, 'GET', `/api/probes/${timeoutProbe.id}`);
    assert.equal(timeoutDone.data.status, 'failed');
    assert.equal(timeoutDone.data.error.code, 'probe_timeout');
    assert.equal(timeoutDone.data.error.aria2_code, null);
    const magnetMid = await request(url, 'GET', `/api/probes/${magnetProbe.id}`);
    assert.equal(magnetMid.data.status, 'probing');
    assert.equal(magnetMid.data.peers, 8);
    const slowMid = await request(url, 'GET', `/api/probes/${slowProbe.id}`);
    assert.equal(slowMid.data.status, 'probing');
    await sleep(250);
    const magnetReady = await request(url, 'GET', `/api/probes/${magnetProbe.id}`);
    assert.equal(magnetReady.data.status, 'ready');
    assert.equal(magnetReady.data.file_count, 3);
    assert.equal(magnetReady.data.files.length, 3);
    assert.ok(magnetReady.data.total_bytes > 0);
    assert.ok(
      magnetReady.data.files.reduce((sum, file) => sum + file.total_bytes, 0) ===
        magnetReady.data.total_bytes,
    );
    const slowStill = await request(url, 'GET', `/api/probes/${slowProbe.id}`);
    assert.equal(slowStill.data.status, 'probing');

    const retryNotFailed = await request(url, 'POST', `/api/probes/${okProbe.id}/retry`, {
      body: {},
    });
    assertApiError(retryNotFailed, 409, 'probe_not_failed');
    const retryMissing = await request(url, 'POST', '/api/probes/999999/retry', { body: {} });
    assertApiError(retryMissing, 404, 'probe_not_found');
    const retryFailed = await request(url, 'POST', `/api/probes/${notFoundProbe.id}/retry`, {
      body: {},
    });
    assert.equal(retryFailed.status, 200);
    assert.equal(retryFailed.data.status, 'probing');
    assert.equal(retryFailed.data.error, null);
    const deleteProbe = await request(url, 'DELETE', `/api/probes/${slowProbe.id}`);
    assert.equal(deleteProbe.status, 204);
    assert.equal(deleteProbe.text, '');
    const deleteProbeAgain = await request(url, 'DELETE', `/api/probes/${slowProbe.id}`);
    assert.equal(deleteProbeAgain.status, 204);
    const deletedProbeGet = await request(url, 'GET', `/api/probes/${slowProbe.id}`);
    assertApiError(deletedProbeGet, 404, 'probe_not_found');

    const duplicateProbe = await request(url, 'POST', '/api/probes', {
      body: { text: 'https://releases.example.org/tool-2.4.1-linux-x86_64.tar.gz' },
    });
    assert.equal(duplicateProbe.data.probes[0].duplicate_of, 42);
    const finishedDuplicateProbe = await request(url, 'POST', '/api/probes', {
      body: { text: 'https://releases.example.org/checksums.txt' },
    });
    assert.equal(finishedDuplicateProbe.data.probes[0].duplicate_of, null);

    // 3.3 Downloads: detail, start validation, start, actions, delete, paging.
    await request(url, 'POST', '/__mock/reset', { body: {} });
    const detail42 = await request(url, 'GET', '/api/downloads/42');
    assert.equal(detail42.status, 200);
    assertDownloadShape(detail42.data, 'detail 42');
    assert.equal(detail42.data.id, 42);
    assert.equal(typeof detail42.data.average_speed_bps, 'number');
    assert.ok(Array.isArray(detail42.data.files));
    assert.ok(detail42.data.files.length >= 1);
    for (const file of detail42.data.files) {
      assert.equal(typeof file.path, 'string');
      assert.equal(typeof file.total_bytes, 'number');
      assert.equal(typeof file.completed_bytes, 'number');
    }
    const missingDownload = await request(url, 'GET', '/api/downloads/999999');
    assertApiError(missingDownload, 404, 'download_not_found');

    const startProbeResponse = await request(url, 'POST', '/api/probes', {
      body: { text: 'https://ok.test/start-me.bin' },
    });
    const startProbe = startProbeResponse.data.probes[0];
    await sleep(250);
    const readyForStart = await request(url, 'GET', `/api/probes/${startProbe.id}`);
    assert.equal(readyForStart.data.status, 'ready');

    const badProbeStart = await request(url, 'POST', '/api/downloads', {
      body: { probe_id: 999999, location_id: 1, dir: null, name: null },
    });
    assertApiError(badProbeStart, 404, 'probe_not_found');
    const badLocationStart = await request(url, 'POST', '/api/downloads', {
      body: { probe_id: startProbe.id, location_id: 999, dir: null, name: null },
    });
    assertApiError(badLocationStart, 404, 'location_not_found');
    const missingDirStart = await request(url, 'POST', '/api/downloads', {
      body: { probe_id: startProbe.id, location_id: null, dir: '/mnt/missing', name: null },
    });
    assertApiError(missingDirStart, 422, 'dir_unavailable');
    const readonlyDirStart = await request(url, 'POST', '/api/downloads', {
      body: { probe_id: startProbe.id, location_id: null, dir: '/mnt/readonly', name: null },
    });
    assertApiError(readonlyDirStart, 422, 'dir_unavailable');
    for (const badName of ['', 'a/b', 'a\\b', '.', '..']) {
      const badNameStart = await request(url, 'POST', '/api/downloads', {
        body: { probe_id: startProbe.id, location_id: 1, dir: null, name: badName },
      });
      assertApiError(badNameStart, 422, 'bad_name');
    }
    const bothStart = await request(url, 'POST', '/api/downloads', {
      body: {
        probe_id: startProbe.id,
        location_id: 1,
        dir: '/home/sam/Videos',
        name: null,
      },
    });
    assertApiError(bothStart, 400, 'bad_request');
    const neitherStart = await request(url, 'POST', '/api/downloads', {
      body: { probe_id: startProbe.id, location_id: null, dir: null, name: null },
    });
    assertApiError(neitherStart, 400, 'bad_request');
    const probeStillThere = await request(url, 'GET', `/api/probes/${startProbe.id}`);
    assert.equal(probeStillThere.status, 200);

    const startedHttp = await request(url, 'POST', '/api/downloads', {
      body: {
        probe_id: startProbe.id,
        location_id: 1,
        dir: null,
        name: 'custom-name.bin',
      },
    });
    assert.equal(startedHttp.status, 201);
    assertDownloadShape(startedHttp.data, 'started http');
    assert.equal(startedHttp.data.name, 'custom-name.bin');
    assert.equal(startedHttp.data.dir, '/home/sam/Downloads');
    assert.equal(startedHttp.data.path, '/home/sam/Downloads/custom-name.bin');
    assert.equal(startedHttp.data.location_id, 1);
    assert.equal(startedHttp.data.location_name, 'Downloads');
    assert.equal(startedHttp.data.status, 'downloading');
    assert.equal(startedHttp.data.total_bytes, 524288000);
    assert.equal(startedHttp.data.error, null);
    const consumedProbe = await request(url, 'GET', `/api/probes/${startProbe.id}`);
    assertApiError(consumedProbe, 404, 'probe_not_found');
    const httpDownloadId = startedHttp.data.id;

    const magnetCreate = await request(url, 'POST', '/api/probes', {
      body: {
        text: 'magnet:?xt=urn:btih:ABCEDF0123456789ABCEDF0123456789ABCEDF01&dn=Test+Torrent&xl=62914560',
      },
    });
    const startMagnetProbe = magnetCreate.data.probes[0];
    await sleep(450);
    const magnetProbeReady = await request(url, 'GET', `/api/probes/${startMagnetProbe.id}`);
    assert.equal(magnetProbeReady.data.status, 'ready');
    const startedMagnet = await request(url, 'POST', '/api/downloads', {
      body: { probe_id: startMagnetProbe.id, location_id: 2, dir: null, name: null },
    });
    assert.equal(startedMagnet.status, 201);
    assert.equal(startedMagnet.data.kind, 'magnet');
    assert.equal(startedMagnet.data.location_id, 2);
    assert.equal(startedMagnet.data.location_name, 'Movies');
    assert.equal(startedMagnet.data.dir, '/mnt/media/Movies');
    assert.equal(startedMagnet.data.file_count, 3);
    assert.equal(startedMagnet.data.seeders, 4);
    assert.equal(startedMagnet.data.name, 'Test Torrent');
    const magnetDetail = await request(url, 'GET', `/api/downloads/${startedMagnet.data.id}`);
    assert.equal(magnetDetail.status, 200);
    assert.equal(magnetDetail.data.files.length, 3);

    const slowMagnetCreate = await request(url, 'POST', '/api/probes', {
      body: {
        text: 'magnet:?xt=urn:btih:FEDCBA9876543210FEDCBA9876543210FEDCBA98&dn=SlowMagnet',
      },
    });
    const slowMagnetProbe = slowMagnetCreate.data.probes[0];
    const slowMagnetStart = await request(url, 'POST', '/api/downloads', {
      body: {
        probe_id: slowMagnetProbe.id,
        location_id: null,
        dir: '/home/sam/Videos',
        name: null,
      },
    });
    assert.equal(slowMagnetStart.status, 201);
    assert.equal(slowMagnetStart.data.status, 'preparing');
    assert.equal(slowMagnetStart.data.location_id, null);
    assert.equal(slowMagnetStart.data.location_name, 'Videos');
    await sleep(450);
    const slowMagnetDownload = await request(
      url,
      'GET',
      `/api/downloads/${slowMagnetStart.data.id}`,
    );
    assert.equal(slowMagnetDownload.data.status, 'downloading');
    assert.ok(slowMagnetDownload.data.total_bytes > 0);
    assert.equal(slowMagnetDownload.data.path, '/home/sam/Videos/SlowMagnet');

    const pause = await request(url, 'POST', `/api/downloads/${httpDownloadId}/pause`, {
      body: {},
    });
    assert.equal(pause.status, 200);
    assert.equal(pause.data.status, 'paused');
    assert.equal(pause.data.speed_bps, 0);
    assert.equal(pause.data.eta_seconds, null);
    const pauseAgain = await request(url, 'POST', `/api/downloads/${httpDownloadId}/pause`, {
      body: {},
    });
    assertApiError(pauseAgain, 409, 'bad_status');
    const resume = await request(url, 'POST', `/api/downloads/${httpDownloadId}/resume`, {
      body: {},
    });
    assert.equal(resume.status, 200);
    assert.equal(resume.data.status, 'downloading');
    assert.ok(resume.data.speed_bps > 0);
    const resumeAgain = await request(url, 'POST', `/api/downloads/${httpDownloadId}/resume`, {
      body: {},
    });
    assertApiError(resumeAgain, 409, 'bad_status');

    const pauseAll = await request(url, 'POST', '/api/downloads/pause-all', { body: {} });
    assert.equal(pauseAll.status, 200);
    assert.equal(typeof pauseAll.data.affected, 'number');
    assert.ok(pauseAll.data.affected >= 1);
    const stateAfterPauseAll = await request(url, 'GET', '/api/state');
    for (const download of stateAfterPauseAll.data.downloads) {
      if ([httpDownloadId, startedMagnet.data.id, 42].includes(download.id)) {
        assert.equal(download.status, 'paused');
      }
    }
    const resumeAll = await request(url, 'POST', '/api/downloads/resume-all', { body: {} });
    assert.equal(resumeAll.status, 200);
    assert.ok(resumeAll.data.affected >= 1);
    const stateAfterResumeAll = await request(url, 'GET', '/api/state');
    assert.equal(
      stateAfterResumeAll.data.downloads.find((download) => download.id === 43).status,
      'downloading',
    );

    const retryFixture = await request(url, 'POST', '/api/downloads/45/retry', { body: {} });
    assert.equal(retryFixture.status, 200);
    assert.equal(retryFixture.data.id, 45);
    assert.equal(retryFixture.data.status, 'downloading');
    assert.equal(retryFixture.data.error, null);
    assert.equal(retryFixture.data.name, 'missing-file.iso');
    const retryAgain = await request(url, 'POST', '/api/downloads/45/retry', { body: {} });
    assertApiError(retryAgain, 409, 'bad_status');
    const retryQueued = await request(url, 'POST', '/api/downloads/40/retry', { body: {} });
    assertApiError(retryQueued, 409, 'bad_status');

    const deleteMissingParam = await request(url, 'DELETE', `/api/downloads/${httpDownloadId}`);
    assertApiError(deleteMissingParam, 422, 'missing_parameter');
    const deletedDownload = await request(
      url,
      'DELETE',
      `/api/downloads/${httpDownloadId}?delete_files=false`,
    );
    assert.equal(deletedDownload.status, 204);
    const deletedGet = await request(url, 'GET', `/api/downloads/${httpDownloadId}`);
    assertApiError(deletedGet, 404, 'download_not_found');
    const deletedAgain = await request(
      url,
      'DELETE',
      `/api/downloads/${httpDownloadId}?delete_files=true`,
    );
    assertApiError(deletedAgain, 404, 'download_not_found');

    await request(url, 'POST', '/__mock/reset', { body: {} });
    const clearFinished = await request(url, 'POST', '/api/downloads/clear-finished', {
      body: {},
    });
    assert.equal(clearFinished.status, 200);
    assert.equal(clearFinished.data.affected, 137);
    const stateAfterClear = await request(url, 'GET', '/api/state');
    assert.equal(stateAfterClear.data.server.completed_total, 0);
    assert.equal(stateAfterClear.data.server.failed_total, 0);
    assert.equal(
      stateAfterClear.data.downloads.some((download) =>
        ['completed', 'failed'].includes(download.status),
      ),
      false,
    );

    // Engine scenarios.
    await request(url, 'POST', '/__mock/reset', { body: { scenario: 'engine_unavailable' } });
    const unavailableHealth = await request(url, 'GET', '/api/health');
    assert.equal(unavailableHealth.status, 200);
    assert.equal(unavailableHealth.data.engine_state, 'unavailable');
    const unavailableState = await request(url, 'GET', '/api/state');
    assert.equal(unavailableState.data.server.engine.state, 'unavailable');
    assert.equal(unavailableState.data.server.engine.version, null);
    const engineDownStart = await request(url, 'POST', '/api/downloads', {
      body: { probe_id: 7, location_id: 1, dir: null, name: null },
    });
    assertApiError(engineDownStart, 503, 'engine_unavailable');
    const probeSurvives = await request(url, 'GET', '/api/probes/7');
    assert.equal(probeSurvives.status, 200);
    const engineRecover = await request(url, 'POST', '/__mock/engine', {
      body: { state: 'running' },
    });
    assert.equal(engineRecover.status, 200);
    assert.equal(engineRecover.data.state, 'running');
    const recoveredHealth = await request(url, 'GET', '/api/health');
    assert.equal(recoveredHealth.data.engine_state, 'running');

    await request(url, 'POST', '/__mock/reset', { body: { scenario: 'engine_restarting' } });
    const restartingHealth = await request(url, 'GET', '/api/health');
    assert.equal(restartingHealth.data.engine_state, 'restarting');
    const restartingState = await request(url, 'GET', '/api/state');
    assert.equal(restartingState.data.server.engine.state, 'restarting');

    // 3.4 Locations.
    await request(url, 'POST', '/__mock/reset', { body: {} });
    const locationsGet = await request(url, 'GET', '/api/locations');
    assert.equal(locationsGet.status, 200);
    assert.equal(locationsGet.data.locations.length, 2);
    locationsGet.data.locations.forEach((location, index) =>
      assertLocationShape(location, `locations[${index}]`),
    );
    assert.deepEqual(locationsGet.data.locations[0], LOCATION_FIXTURE);
    assert.ok(locationsGet.data.locations[0].position <= locationsGet.data.locations[1].position);

    const badLocationName = await request(url, 'POST', '/api/locations', {
      body: { name: '', path: '/mnt/media/music', icon: 'music', is_default: false },
    });
    assertApiError(badLocationName, 422, 'bad_name');
    const longLocationName = await request(url, 'POST', '/api/locations', {
      body: { name: 'x'.repeat(41), path: '/mnt/media/music', icon: 'music' },
    });
    assertApiError(longLocationName, 422, 'bad_name');
    const takenLocationName = await request(url, 'POST', '/api/locations', {
      body: { name: 'Downloads', path: '/mnt/media/music', icon: 'music' },
    });
    assertApiError(takenLocationName, 409, 'name_taken');
    const badLocationIcon = await request(url, 'POST', '/api/locations', {
      body: { name: 'Music', path: '/mnt/media/music', icon: 'not-an-icon' },
    });
    assertApiError(badLocationIcon, 422, 'bad_icon');
    const unavailableLocation = await request(url, 'POST', '/api/locations', {
      body: { name: 'Music', path: '/mnt/missing', icon: 'music' },
    });
    assertApiError(unavailableLocation, 422, 'dir_unavailable');
    const readonlyLocation = await request(url, 'POST', '/api/locations', {
      body: { name: 'Music', path: '/mnt/readonly', icon: 'music' },
    });
    assertApiError(readonlyLocation, 422, 'dir_unavailable');
    const relativeLocation = await request(url, 'POST', '/api/locations', {
      body: { name: 'Music', path: 'relative/path', icon: 'music' },
    });
    assertApiError(relativeLocation, 422, 'bad_path');
    const createdLocation = await request(url, 'POST', '/api/locations', {
      body: { name: 'Music', path: '/mnt/media/music', icon: 'music', is_default: false },
    });
    assert.equal(createdLocation.status, 201);
    assertLocationShape(createdLocation.data, 'created location');
    assert.equal(createdLocation.data.id, 3);
    assert.equal(createdLocation.data.name, 'Music');
    assert.equal(createdLocation.data.position, 2);
    assert.equal(createdLocation.data.available, true);

    const patchedLocation = await request(url, 'PATCH', '/api/locations/3', {
      body: { name: 'Albums', icon: 'archive' },
    });
    assert.equal(patchedLocation.status, 200);
    assert.equal(patchedLocation.data.name, 'Albums');
    assert.equal(patchedLocation.data.icon, 'archive');
    const patchTaken = await request(url, 'PATCH', '/api/locations/3', {
      body: { name: 'Downloads' },
    });
    assertApiError(patchTaken, 409, 'name_taken');
    const patchBadIcon = await request(url, 'PATCH', '/api/locations/3', {
      body: { icon: 'bogus' },
    });
    assertApiError(patchBadIcon, 422, 'bad_icon');
    const patchMissingPath = await request(url, 'PATCH', '/api/locations/3', {
      body: { path: '/mnt/missing' },
    });
    assertApiError(patchMissingPath, 422, 'dir_unavailable');
    const patchMissingLocation = await request(url, 'PATCH', '/api/locations/999', {
      body: { name: 'Nope' },
    });
    assertApiError(patchMissingLocation, 404, 'location_not_found');
    const patchDefault = await request(url, 'PATCH', '/api/locations/3', {
      body: { is_default: true },
    });
    assert.equal(patchDefault.status, 200);
    assert.equal(patchDefault.data.is_default, true);
    const afterDefaultPatch = await request(url, 'GET', '/api/locations');
    assert.equal(
      afterDefaultPatch.data.locations.find((location) => location.id === 1).is_default,
      false,
    );
    assert.equal(
      afterDefaultPatch.data.locations.find((location) => location.id === 3).is_default,
      true,
    );

    const reordered = await request(url, 'PUT', '/api/locations/order', {
      body: { ids: [2, 1, 3] },
    });
    assert.equal(reordered.status, 200);
    assert.deepEqual(
      reordered.data.locations.map((location) => location.id),
      [2, 1, 3],
    );
    assert.deepEqual(
      reordered.data.locations.map((location) => location.position),
      [0, 1, 2],
    );
    const badOrder = await request(url, 'PUT', '/api/locations/order', {
      body: { ids: [2, 2, 3] },
    });
    assertApiError(badOrder, 422, 'bad_order');
    const shortOrder = await request(url, 'PUT', '/api/locations/order', {
      body: { ids: [1, 2] },
    });
    assertApiError(shortOrder, 422, 'bad_order');

    await request(url, 'POST', '/__mock/reset', { body: {} });
    const deleteMovies = await request(url, 'DELETE', '/api/locations/2');
    assert.equal(deleteMovies.status, 204);
    const onlyOne = await request(url, 'GET', '/api/locations');
    assert.equal(onlyOne.data.locations.length, 1);
    const deleteLast = await request(url, 'DELETE', '/api/locations/1');
    assertApiError(deleteLast, 409, 'last_location');
    await request(url, 'POST', '/__mock/reset', { body: {} });
    const deleteDefault = await request(url, 'DELETE', '/api/locations/1');
    assert.equal(deleteDefault.status, 204);
    const afterDeleteDefault = await request(url, 'GET', '/api/locations');
    assert.equal(afterDeleteDefault.data.locations.length, 1);
    assert.equal(afterDeleteDefault.data.locations[0].id, 2);
    assert.equal(afterDeleteDefault.data.locations[0].is_default, true);
    assert.equal(afterDeleteDefault.data.locations[0].position, 0);
    const deleteUnknownLocation = await request(url, 'DELETE', '/api/locations/999');
    assertApiError(deleteUnknownLocation, 404, 'location_not_found');

    // Folder browser and mkdir.
    await request(url, 'POST', '/__mock/reset', { body: {} });
    const fsHome = await request(url, 'GET', '/api/fs/list');
    assert.equal(fsHome.status, 200);
    assertFsListShape(fsHome.data);
    assert.equal(fsHome.data.path, FS_LIST_FIXTURE.path);
    assert.equal(fsHome.data.parent, FS_LIST_FIXTURE.parent);
    assert.equal(fsHome.data.writable, FS_LIST_FIXTURE.writable);
    assert.deepEqual(fsHome.data.entries, FS_LIST_FIXTURE.entries);
    assert.ok(fsHome.data.shortcuts.some((shortcut) => shortcut.kind === 'home'));
    assert.ok(fsHome.data.shortcuts.some((shortcut) => shortcut.kind === 'location'));
    assert.ok(fsHome.data.shortcuts.some((shortcut) => shortcut.kind === 'volume'));
    assert.ok(
      fsHome.data.shortcuts.some(
        (shortcut) => shortcut.name === 'Home' && shortcut.path === '/home/sam',
      ),
    );
    assert.ok(
      fsHome.data.shortcuts.some(
        (shortcut) => shortcut.name === 'media' && shortcut.kind === 'volume',
      ),
    );
    const fsHidden = await request(url, 'GET', '/api/fs/list?path=/home/sam&hidden=true');
    assert.equal(fsHidden.status, 200);
    assert.ok(fsHidden.data.entries.some((entry) => entry.name === '.hidden'));
    const fsVideos = await request(url, 'GET', '/api/fs/list?path=/home/sam/Videos');
    assert.equal(fsVideos.status, 200);
    assert.equal(fsVideos.data.parent, '/home/sam');
    const fsMedia = await request(url, 'GET', '/api/fs/list?path=/mnt/media');
    assert.equal(fsMedia.status, 200);
    assert.equal(fsMedia.data.writable, true);
    assert.ok(fsMedia.data.entries.some((entry) => entry.name === 'Movies'));
    const fsReadonly = await request(url, 'GET', '/api/fs/list?path=/mnt/readonly');
    assert.equal(fsReadonly.status, 200);
    assert.equal(fsReadonly.data.writable, false);
    const fsRoot = await request(url, 'GET', '/api/fs/list?path=/root');
    assertApiError(fsRoot, 403, 'dir_not_readable');
    const fsRelative = await request(url, 'GET', '/api/fs/list?path=relative/path');
    assertApiError(fsRelative, 422, 'bad_path');
    const fsMissing = await request(url, 'GET', '/api/fs/list?path=/no/such/folder');
    assertApiError(fsMissing, 404, 'dir_not_found');

    const mkdir = await request(url, 'POST', '/api/fs/mkdir', {
      body: { parent: '/home/sam', name: 'NewFolder' },
    });
    assert.equal(mkdir.status, 201);
    assert.deepEqual(mkdir.data, { path: '/home/sam/NewFolder' });
    const fsAfterMkdir = await request(url, 'GET', '/api/fs/list?path=/home/sam');
    assert.ok(fsAfterMkdir.data.entries.some((entry) => entry.name === 'NewFolder'));
    const mkdirAgain = await request(url, 'POST', '/api/fs/mkdir', {
      body: { parent: '/home/sam', name: 'NewFolder' },
    });
    assertApiError(mkdirAgain, 409, 'already_exists');
    for (const badName of ['', 'a/b', '.', '..', 'bad\u0000name']) {
      const badMkdir = await request(url, 'POST', '/api/fs/mkdir', {
        body: { parent: '/home/sam', name: badName },
      });
      assertApiError(badMkdir, 422, 'bad_name');
    }
    const mkdirMissingParent = await request(url, 'POST', '/api/fs/mkdir', {
      body: { parent: '/no/such/parent', name: 'Thing' },
    });
    assertApiError(mkdirMissingParent, 404, 'dir_not_found');
    const mkdirReadonly = await request(url, 'POST', '/api/fs/mkdir', {
      body: { parent: '/mnt/readonly', name: 'Thing' },
    });
    assertApiError(mkdirReadonly, 403, 'dir_not_writable');
    const mkdirRelative = await request(url, 'POST', '/api/fs/mkdir', {
      body: { parent: 'relative/parent', name: 'Thing' },
    });
    assertApiError(mkdirRelative, 422, 'bad_path');

    // 3.5 Push.
    await request(url, 'POST', '/__mock/reset', { body: {} });
    const subscription = {
      endpoint: 'https://push.example.org/subscriptions/one',
      keys: { p256dh: 'p256dh-key-value', auth: 'auth-key-value' },
    };
    const subscribe = await request(url, 'POST', '/api/push/subscribe', {
      body: subscription,
    });
    assert.equal(subscribe.status, 204);
    assert.equal(subscribe.text, '');
    const subscribeAgain = await request(url, 'POST', '/api/push/subscribe', {
      body: subscription,
    });
    assert.equal(subscribeAgain.status, 204);
    const pushTest = await request(url, 'POST', '/api/push/test', {
      body: { endpoint: subscription.endpoint },
    });
    assert.equal(pushTest.status, 202);
    const pushTestUnknown = await request(url, 'POST', '/api/push/test', {
      body: { endpoint: 'https://push.example.org/subscriptions/unknown' },
    });
    assertApiError(pushTestUnknown, 404, 'subscription_not_found');
    const badSubscriptionUrl = await request(url, 'POST', '/api/push/subscribe', {
      body: {
        endpoint: 'http://push.example.org/subscriptions/one',
        keys: { p256dh: 'a', auth: 'b' },
      },
    });
    assertApiError(badSubscriptionUrl, 422, 'bad_subscription');
    const badSubscriptionKeys = await request(url, 'POST', '/api/push/subscribe', {
      body: { endpoint: 'https://push.example.org/subscriptions/two', keys: { p256dh: 'a' } },
    });
    assertApiError(badSubscriptionKeys, 422, 'bad_subscription');
    const unsubscribe = await request(url, 'POST', '/api/push/unsubscribe', {
      body: { endpoint: subscription.endpoint },
    });
    assert.equal(unsubscribe.status, 204);
    const pushTestGone = await request(url, 'POST', '/api/push/test', {
      body: { endpoint: subscription.endpoint },
    });
    assertApiError(pushTestGone, 404, 'subscription_not_found');
    const unsubscribeAgain = await request(url, 'POST', '/api/push/unsubscribe', {
      body: { endpoint: subscription.endpoint },
    });
    assert.equal(unsubscribeAgain.status, 204);

    await request(url, 'POST', '/__mock/reset', { body: { scenario: 'push_disabled' } });
    const pushDisabledState = await request(url, 'GET', '/api/state');
    assert.equal(pushDisabledState.data.server.push.enabled, false);
    assert.equal(pushDisabledState.data.server.push.public_key, null);
    const subscribeDisabled = await request(url, 'POST', '/api/push/subscribe', {
      body: subscription,
    });
    assertApiError(subscribeDisabled, 404, 'push_disabled');

    // Scenario: many_history, paging, empty.
    await request(url, 'POST', '/__mock/reset', { body: { scenario: 'many_history' } });
    const manyState = await request(url, 'GET', '/api/state');
    assert.equal(manyState.data.server.completed_total + manyState.data.server.failed_total, 2000);
    assert.ok(manyState.data.downloads.length >= 20);
    assert.ok(manyState.data.downloads.length <= 220);
    const firstPage = await request(url, 'GET', '/api/downloads?limit=100');
    assert.equal(firstPage.status, 200);
    assert.equal(firstPage.data.downloads.length, 100);
    assert.equal(firstPage.data.has_more, true);
    for (const download of firstPage.data.downloads) {
      assert.ok(['completed', 'failed'].includes(download.status));
    }
    const lastFirstPage = firstPage.data.downloads[firstPage.data.downloads.length - 1];
    const secondPage = await request(
      url,
      'GET',
      `/api/downloads?before_id=${lastFirstPage.id}&limit=50`,
    );
    assert.equal(secondPage.status, 200);
    assert.equal(secondPage.data.downloads.length, 50);
    assert.equal(secondPage.data.has_more, true);
    assert.ok(secondPage.data.downloads[0].finished_at_ms <= lastFirstPage.finished_at_ms);
    const badLimit = await request(url, 'GET', '/api/downloads?limit=0');
    assertApiError(badLimit, 400, 'bad_request');

    await request(url, 'POST', '/__mock/reset', { body: { scenario: 'empty' } });
    const emptyState = await request(url, 'GET', '/api/state');
    assert.equal(emptyState.data.downloads.length, 0);
    assert.equal(emptyState.data.probes.length, 0);
    assert.equal(emptyState.data.server.completed_total, 0);
    assert.equal(emptyState.data.server.failed_total, 0);
    assert.equal(emptyState.data.locations.length, 1);
    assert.equal(emptyState.data.locations[0].name, 'Downloads');
    assert.equal(emptyState.data.locations[0].is_default, true);
    const badScenario = await request(url, 'POST', '/__mock/reset', {
      body: { scenario: 'does-not-exist' },
    });
    assertApiError(badScenario, 400, 'bad_request');

    // Error envelope checks: 403, 404, 400, 413, 422.
    await request(url, 'POST', '/__mock/reset', { body: {} });
    const noContentType = await request(url, 'POST', '/api/downloads/pause-all', {
      noContentType: true,
    });
    assertApiError(noContentType, 403, 'bad_content_type');
    const wrongContentType = await request(url, 'POST', '/api/probes', {
      body: { text: 'https://example.org/file.bin' },
      contentType: 'text/plain',
    });
    assertApiError(wrongContentType, 403, 'bad_content_type');
    const malformedJson = await request(url, 'POST', '/api/probes', {
      body: '{not json',
      contentType: 'application/json',
    });
    assertApiError(malformedJson, 400, 'bad_json');
    const tooLargeBody = await request(url, 'POST', '/api/probes', {
      body: JSON.stringify({ text: 'a'.repeat(300 * 1024) }),
      contentType: 'application/json',
    });
    assertApiError(tooLargeBody, 413, 'body_too_large');
    const unknownApi = await request(url, 'GET', '/api/does-not-exist');
    assertApiError(unknownApi, 404, 'not_found');

    const errorStatuses = new Set(ERRORS_FIXTURE.http_errors.map((item) => item.status));
    for (const status of [400, 403, 404, 409, 413, 422, 503]) {
      assert.ok(errorStatuses.has(status));
    }

    // Live SSE event types.
    await request(url, 'POST', '/__mock/reset', { body: {} });
    const live = await openSse(url);
    const liveProbe = await request(url, 'POST', '/api/probes', {
      body: { text: 'https://ok.test/live-event.bin' },
    });
    const liveProbeId = liveProbe.data.probes[0].id;
    const probeEvent = await live.reader.waitFor(
      (event) => event.event === 'probe' && event.data.id === liveProbeId,
      3000,
    );
    assertProbeShape(probeEvent.data, 'sse probe event');
    const probeReadyEvent = await live.reader.waitFor(
      (event) =>
        event.event === 'probe' && event.data.id === liveProbeId && event.data.status === 'ready',
      3000,
    );
    assert.equal(probeReadyEvent.data.status, 'ready');
    const liveStart = await request(url, 'POST', '/api/downloads', {
      body: { probe_id: liveProbeId, location_id: 1, dir: null, name: null },
    });
    const liveDownloadId = liveStart.data.id;
    const removedProbeEvent = await live.reader.waitFor(
      (event) => event.event === 'probe_removed' && event.data.id === liveProbeId,
      3000,
    );
    assert.deepEqual(removedProbeEvent.data, { id: liveProbeId });
    const downloadAddedEvent = await live.reader.waitFor(
      (event) => event.event === 'download' && event.data.id === liveDownloadId,
      3000,
    );
    assertDownloadShape(downloadAddedEvent.data, 'sse download event');
    const serverEvent = await live.reader.waitFor(
      (event) => event.event === 'server' && typeof event.data.active_count === 'number',
      3000,
    );
    assertServerShape(serverEvent.data, 'sse server event');
    const livePause = await request(url, 'POST', `/api/downloads/${liveDownloadId}/pause`, {
      body: {},
    });
    assert.equal(livePause.status, 200);
    const pausedEvent = await live.reader.waitFor(
      (event) =>
        event.event === 'download' &&
        event.data.id === liveDownloadId &&
        event.data.status === 'paused',
      3000,
    );
    assert.equal(pausedEvent.data.status, 'paused');
    const liveDelete = await request(
      url,
      'DELETE',
      `/api/downloads/${liveDownloadId}?delete_files=false`,
    );
    assert.equal(liveDelete.status, 204);
    const removedDownloadEvent = await live.reader.waitFor(
      (event) => event.event === 'download_removed' && event.data.id === liveDownloadId,
      3000,
    );
    assert.deepEqual(removedDownloadEvent.data, { id: liveDownloadId });
    const liveLocation = await request(url, 'POST', '/api/locations', {
      body: { name: 'LiveMusic', path: '/mnt/media/music', icon: 'music' },
    });
    const liveLocationId = liveLocation.data.id;
    const locationsEvent = await live.reader.waitFor(
      (event) =>
        event.event === 'locations' &&
        event.data.locations.some((location) => location.id === liveLocationId),
      3000,
    );
    assert.ok(Array.isArray(locationsEvent.data.locations));
    const liveEngine = await request(url, 'POST', '/__mock/engine', {
      body: { state: 'restarting' },
    });
    assert.equal(liveEngine.status, 200);
    const engineEvent = await live.reader.waitFor(
      (event) => event.event === 'server' && event.data.engine.state === 'restarting',
      3000,
    );
    assert.equal(engineEvent.data.engine.state, 'restarting');
    live.reader.close();
    await request(url, 'POST', '/__mock/reset', { body: {} });

    // Direct CLI execution, listening line and clean SIGTERM shutdown.
    await testDirectCli();
  } finally {
    await mock.close();
  }
}

main()
  .then(() => {
    process.stdout.write('verify-mock: all checks passed\n');
  })
  .catch((error) => {
    process.stderr.write(`verify-mock: FAILED\n${error && error.stack ? error.stack : error}\n`);
    process.exitCode = 1;
  });
