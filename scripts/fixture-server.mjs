#!/usr/bin/env node
// Deterministic local HTTP fixture server for e2e tests (T-60).
// Zero external dependencies; see docs/api-contract.md §3 and requirements
// AT-2..AT-8 for the behaviours the fixture URLs exercise.

import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const HOST = '127.0.0.1';
const CHUNK_BYTES = 16384;
const DEFAULT_SIZE = 65536;
const MAX_SIZE = 32 * 1024 * 1024;
const SMALL_SIZE = 65536;
const MEDIUM_SIZE = 1048576;
const SLOW_SIZE = 2097152;
const MEDIUM_RATE = 262144;
const SLOW_RATE = 131072;
const MAX_BODY_BYTES = 65536;

// byte at offset i is (i * 31 + 17) & 0xff, which has period 256.
const BYTE_PATTERN = Buffer.alloc(256);
for (let i = 0; i < 256; i += 1) BYTE_PATTERN[i] = (i * 31 + 17) & 0xff;

function makeChunk(start, length) {
  const out = Buffer.allocUnsafe(length);
  let sourceOffset = start & 0xff;
  let written = 0;
  while (written < length) {
    const n = Math.min(256 - sourceOffset, length - written);
    BYTE_PATTERN.copy(out, written, sourceOffset, sourceOffset + n);
    written += n;
    sourceOffset = 0;
  }
  return out;
}

function sendText(res, status, text, extraHeaders = {}) {
  const payload = Buffer.from(text, 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': payload.length,
    ...extraHeaders,
  });
  res.end(payload);
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function parseNonNegativeInt(raw, fallback) {
  if (raw === null) return fallback;
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0) return null;
  return value;
}

function parseRange(header, total) {
  if (typeof header !== 'string') return { kind: 'none' };
  const trimmed = header.trim();
  if (!trimmed.toLowerCase().startsWith('bytes=')) return { kind: 'none' };
  const spec = trimmed.slice(6).trim();
  if (spec === '' || spec.includes(',')) return { kind: 'none' };
  const match = /^(\d*)-(\d*)$/.exec(spec);
  if (!match) return { kind: 'none' };
  const startRaw = match[1];
  const endRaw = match[2];
  if (startRaw === '' && endRaw === '') return { kind: 'none' };

  if (startRaw === '') {
    const suffix = Number(endRaw);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) {
      return { kind: 'unsatisfiable' };
    }
    if (total === 0) return { kind: 'unsatisfiable' };
    const start = Math.max(0, total - suffix);
    return { kind: 'range', start, end: total - 1 };
  }

  const start = Number(startRaw);
  if (!Number.isSafeInteger(start) || start < 0) {
    return { kind: 'none' };
  }
  let end = total - 1;
  if (endRaw !== '') {
    const parsedEnd = Number(endRaw);
    if (!Number.isSafeInteger(parsedEnd) || parsedEnd < 0) {
      return { kind: 'unsatisfiable' };
    }
    end = Math.min(parsedEnd, total - 1);
  }
  if (start >= total || end < start) return { kind: 'unsatisfiable' };
  return { kind: 'range', start, end };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        fail(new Error('too_large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8');
      if (raw.trim() === '') {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          fail(new Error('bad_json'));
          return;
        }
        resolve(parsed);
      } catch {
        fail(new Error('bad_json'));
      }
    });
    req.on('error', fail);
    req.on('aborted', () => fail(new Error('aborted')));
  });
}

function serveFile(req, res, options, activeStreams) {
  const { size, rateBps, isHead, noLength, rangeHeader } = options;
  const total = size;
  let status = 200;
  let start = 0;
  let length = total;
  const headers = {
    'Content-Type': 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  };

  if (!noLength && rangeHeader) {
    const parsed = parseRange(rangeHeader, total);
    if (parsed.kind === 'unsatisfiable') {
      sendText(res, 416, 'Range Not Satisfiable\n', {
        'Content-Range': `bytes */${total}`,
      });
      return;
    }
    if (parsed.kind === 'range') {
      status = 206;
      start = parsed.start;
      length = parsed.end - parsed.start + 1;
      headers['Content-Range'] = `bytes ${start}-${start + length - 1}/${total}`;
    }
  }

  if (!noLength) headers['Content-Length'] = String(length);

  res.writeHead(status, headers);
  if (isHead) {
    res.end();
    return;
  }

  const send = () => streamBody(req, res, { start, length, rateBps }, activeStreams);
  if (options.hold) {
    res.flushHeaders();
    options.hold.add(send);
    res.once('close', () => options.hold.delete(send));
    return;
  }
  send();
}

function streamBody(req, res, options, activeStreams) {
  const { start, length, rateBps } = options;
  if (length <= 0) {
    res.end();
    return;
  }

  if (rateBps <= 0) {
    let offset = 0;
    while (offset < length) {
      if (res.destroyed) return;
      const n = Math.min(CHUNK_BYTES, length - offset);
      res.write(makeChunk(start + offset, n));
      offset += n;
    }
    res.end();
    return;
  }

  const intervalMs = (CHUNK_BYTES * 1000) / rateBps;
  let offset = 0;
  let timer = null;
  let stopped = false;
  let waitingDrain = false;

  const onDrain = () => {
    waitingDrain = false;
    if (stopped) return;
    schedule();
  };

  const detach = () => {
    res.removeListener('close', stop);
    res.removeListener('error', stop);
    req.removeListener('aborted', stop);
    if (waitingDrain) res.removeListener('drain', onDrain);
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    detach();
    activeStreams.delete(abortStream);
  };

  const abortStream = () => {
    stop();
    if (!res.destroyed && !res.writableEnded) {
      try {
        res.destroy();
      } catch {
        // connection already gone
      }
    }
  };

  activeStreams.add(abortStream);
  res.on('close', stop);
  res.on('error', stop);
  req.on('aborted', stop);

  const schedule = () => {
    if (stopped) return;
    timer = setTimeout(() => {
      timer = null;
      sendNext();
    }, intervalMs);
  };

  const sendNext = () => {
    if (stopped) return;
    if (res.destroyed || res.writableEnded) {
      stop();
      return;
    }
    const remaining = length - offset;
    if (remaining <= 0) {
      res.end();
      stop();
      return;
    }
    const n = Math.min(CHUNK_BYTES, remaining);
    const chunk = makeChunk(start + offset, n);
    offset += n;
    let ok = false;
    try {
      ok = res.write(chunk);
    } catch {
      stop();
      return;
    }
    if (offset >= length) {
      res.end();
      stop();
      return;
    }
    if (!ok) {
      waitingDrain = true;
      res.once('drain', onDrain);
      return;
    }
    schedule();
  };

  sendNext();
}

function createFixtureServer(options = {}) {
  const requestedPort = options.port ?? 0;
  let httpServer = null;
  let boundPort = null;
  let boundUrl = null;
  const activeStreams = new Set();
  const sockets = new Set();
  const held = new Set();
  let stall = true;

  // Flaky endpoint state (reset to defaults on start and /__control/reset).
  let flakyFailRemaining = 1;
  let flakyFailInfinite = false;
  let flakyFailHead = false;

  function resetFlaky() {
    flakyFailRemaining = 1;
    flakyFailInfinite = false;
    flakyFailHead = false;
  }

  async function handleRequest(req, res) {
    const method = req.method ?? 'GET';
    const rawUrl = req.url ?? '/';
    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl, `http://${HOST}`);
    } catch {
      sendText(res, 400, 'Bad Request\n');
      return;
    }
    const pathname = parsedUrl.pathname;
    const query = parsedUrl.searchParams;

    if (pathname === '/health') {
      if (method !== 'GET' && method !== 'HEAD') {
        sendText(res, 405, 'Method Not Allowed\n');
        return;
      }
      if (method === 'HEAD') {
        const payload = JSON.stringify({ ok: true });
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        });
        res.end();
        return;
      }
      sendJson(res, 200, { ok: true });
      return;
    }

    if (pathname === '/__control/stall') {
      if (method !== 'POST') {
        sendText(res, 405, 'Method Not Allowed\n');
        return;
      }
      // Retry must open a new GET. Leave the old socket stalled until
      // aria2 cancels it, so completion cannot race the click.
      stall = false;
      if (!query.has('retry')) {
        for (const send of held) send();
        held.clear();
      }
      sendJson(res, 200, { ok: true, held: held.size });
      return;
    }

    if (pathname === '/__control/flaky' || pathname === '/__control/reset') {
      if (method !== 'POST') {
        sendText(res, 405, 'Method Not Allowed\n');
        return;
      }
      if (pathname === '/__control/reset') {
        resetFlaky();
        stall = true;
        for (const send of held) send();
        held.clear();
        sendJson(res, 200, { ok: true });
        return;
      }
      let body;
      try {
        body = await readJsonBody(req);
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        if (message === 'too_large') {
          sendText(res, 413, 'Payload Too Large\n');
        } else {
          sendText(res, 400, 'Bad Request\n');
        }
        return;
      }
      if (Object.prototype.hasOwnProperty.call(body, 'fail_next')) {
        const value = body.fail_next;
        if (
          typeof value !== 'number' ||
          !Number.isInteger(value) ||
          value < 0 ||
          !Number.isSafeInteger(value)
        ) {
          sendText(res, 400, 'Bad Request\n');
          return;
        }
        flakyFailRemaining = value;
        if (!Object.prototype.hasOwnProperty.call(body, 'fail')) {
          flakyFailInfinite = false;
        }
      }
      if (Object.prototype.hasOwnProperty.call(body, 'fail')) {
        if (typeof body.fail !== 'boolean') {
          sendText(res, 400, 'Bad Request\n');
          return;
        }
        flakyFailInfinite = body.fail;
        if (!body.fail) flakyFailRemaining = 0;
      }
      if (Object.prototype.hasOwnProperty.call(body, 'fail_head')) {
        if (typeof body.fail_head !== 'boolean') {
          sendText(res, 400, 'Bad Request\n');
          return;
        }
        flakyFailHead = body.fail_head;
      }
      sendJson(res, 200, {
        ok: true,
        fail_next: flakyFailRemaining,
        fail: flakyFailInfinite,
      });
      return;
    }

    let fileSpec = null;
    if (pathname === '/files/small.bin') {
      fileSpec = { size: SMALL_SIZE, rateBps: 0, noLength: false };
    } else if (pathname === '/files/huge-head.bin') {
      // Only the probe sees 100 TiB. Never let aria2 preallocate that size.
      const size = method === 'HEAD' ? 100 * 1024 ** 4 : SMALL_SIZE;
      fileSpec = { size, rateBps: 0, noLength: false };
    } else if (pathname === '/files/stalled.bin') {
      fileSpec = { size: SMALL_SIZE, rateBps: 0, noLength: false, hold: stall ? held : null };
    } else if (pathname === '/files/medium.bin') {
      fileSpec = { size: MEDIUM_SIZE, rateBps: MEDIUM_RATE, noLength: false };
    } else if (pathname === '/files/slow.bin') {
      fileSpec = { size: SLOW_SIZE, rateBps: SLOW_RATE, noLength: false };
    } else if (pathname.startsWith('/files/sized/')) {
      const name = pathname.slice('/files/sized/'.length);
      if (name === '') {
        sendText(res, 404, 'Not Found\n');
        return;
      }
      const sizeValue = parseNonNegativeInt(query.get('size'), DEFAULT_SIZE);
      if (sizeValue === null) {
        sendText(res, 400, 'Bad Request\n');
        return;
      }
      fileSpec = {
        size: Math.min(sizeValue, MAX_SIZE),
        rateBps: 0,
        noLength: query.get('no_length') === '1',
      };
    } else if (pathname === '/files/404.bin') {
      if (method !== 'GET' && method !== 'HEAD') {
        sendText(res, 405, 'Method Not Allowed\n');
        return;
      }
      sendText(res, 404, 'Not Found\n');
      return;
    } else if (pathname === '/files/forbidden.bin') {
      if (method !== 'GET' && method !== 'HEAD') {
        sendText(res, 405, 'Method Not Allowed\n');
        return;
      }
      sendText(res, 403, 'Forbidden\n');
      return;
    } else if (pathname === '/files/flaky.bin') {
      if (method !== 'GET' && method !== 'HEAD') {
        sendText(res, 405, 'Method Not Allowed\n');
        return;
      }
      if (method === 'HEAD') {
        if (flakyFailInfinite || flakyFailHead) {
          sendText(res, 503, 'Service Unavailable\n');
          return;
        }
        fileSpec = { size: SMALL_SIZE, rateBps: 0, noLength: false };
      } else {
        if (flakyFailInfinite || flakyFailRemaining > 0) {
          if (!flakyFailInfinite && flakyFailRemaining > 0) {
            flakyFailRemaining -= 1;
          }
          sendText(res, 503, 'Service Unavailable\n');
          return;
        }
        fileSpec = { size: SMALL_SIZE, rateBps: 0, noLength: false };
      }
    } else {
      sendText(res, 404, 'Not Found\n');
      return;
    }

    if (method !== 'GET' && method !== 'HEAD') {
      sendText(res, 405, 'Method Not Allowed\n');
      return;
    }

    const rateValue = parseNonNegativeInt(query.get('rate'), fileSpec.rateBps);
    if (rateValue === null) {
      sendText(res, 400, 'Bad Request\n');
      return;
    }

    serveFile(
      req,
      res,
      {
        size: fileSpec.size,
        rateBps: rateValue,
        isHead: method === 'HEAD',
        noLength: fileSpec.noLength,
        rangeHeader: req.headers.range,
        hold: fileSpec.hold,
      },
      activeStreams,
    );
  }

  async function start() {
    if (httpServer) return { port: boundPort, url: boundUrl };
    if (
      !Number.isInteger(requestedPort) ||
      requestedPort < 0 ||
      requestedPort > 65535
    ) {
      throw new Error(`Invalid fixture port: ${requestedPort}`);
    }
    resetFlaky();
    stall = true;
    httpServer = http.createServer((req, res) => {
      handleRequest(req, res).catch(() => {
        if (!res.headersSent) {
          sendText(res, 500, 'Internal Server Error\n');
        } else {
          try {
            res.destroy();
          } catch {
            // ignore
          }
        }
      });
    });
    httpServer.keepAliveTimeout = 5000;
    httpServer.on('connection', (socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });
    await new Promise((resolve, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(requestedPort, HOST, () => {
        httpServer.removeListener('error', reject);
        resolve();
      });
    });
    const address = httpServer.address();
    boundPort =
      typeof address === 'object' && address ? address.port : requestedPort;
    boundUrl = `http://${HOST}:${boundPort}`;
    return { port: boundPort, url: boundUrl };
  }

  async function close() {
    for (const abortStream of [...activeStreams]) {
      try {
        abortStream();
      } catch {
        // ignore
      }
    }
    activeStreams.clear();
    const serverToClose = httpServer;
    httpServer = null;
    boundPort = null;
    boundUrl = null;
    if (!serverToClose) return;
    await new Promise((resolve) => {
      serverToClose.close(() => resolve());
      for (const socket of [...sockets]) {
        try {
          socket.destroy();
        } catch {
          // ignore
        }
      }
      sockets.clear();
      if (typeof serverToClose.closeAllConnections === 'function') {
        serverToClose.closeAllConnections();
      }
    });
  }

  return {
    start,
    close,
    get url() {
      return boundUrl;
    },
    get port() {
      return boundPort;
    },
  };
}

export { createFixtureServer };

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const requestedPort = Number(process.env.FIXTURE_PORT ?? 0);
  const fixture = createFixtureServer({ port: requestedPort });
  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      await fixture.close();
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  fixture
    .start()
    .then(({ url }) => {
      process.stdout.write(`READY ${url}\n`);
    })
    .catch((error) => {
      process.stderr.write(
        `fixture-server: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      process.exit(1);
    });
}
