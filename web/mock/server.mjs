import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(MODULE_DIR, '..', '..', 'fixtures');
const MAX_BODY_BYTES = 256 * 1024;
const DEFAULT_PORT = 7264;
const VERSION = '0.1.0';
const HOST_NAME = 'homeserver';
const HOME_DIR = '/home/sam';
const DEFAULT_ENGINE_VERSION = '1.37.0';
const DEFAULT_PUSH_KEY =
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';

const LOCATION_ICONS = new Set([
  'folder',
  'download',
  'film',
  'tv',
  'music',
  'image',
  'book',
  'document',
  'package',
  'game',
  'archive',
  'drive',
]);

const ENGINE_STATES = new Set(['starting', 'running', 'restarting', 'unavailable']);
const SCENARIOS = new Set([
  'populated',
  'empty',
  'engine_restarting',
  'engine_unavailable',
  'push_disabled',
  'many_history',
]);

const ERROR_DEFS = {
  bad_json: { status: 400, message: 'Request body is not valid JSON.' },
  bad_request: { status: 400, message: 'Invalid request.' },
  forbidden_host: { status: 403, message: 'Host header is not allowed.' },
  forbidden_origin: { status: 403, message: 'Cross-origin request is not allowed.' },
  bad_content_type: { status: 403, message: 'Content-Type must be application/json.' },
  dir_not_readable: { status: 403, message: 'The folder cannot be read.' },
  dir_not_writable: { status: 403, message: 'The folder is not writable.' },
  not_found: { status: 404, message: 'Resource not found.' },
  download_not_found: { status: 404, message: 'Download not found.' },
  probe_not_found: { status: 404, message: 'Preview not found.' },
  location_not_found: { status: 404, message: 'Location not found.' },
  dir_not_found: { status: 404, message: 'Folder does not exist.' },
  subscription_not_found: { status: 404, message: 'Push subscription not found.' },
  push_disabled: { status: 404, message: 'Push notifications are disabled.' },
  bad_status: { status: 409, message: 'Action is not allowed in the current download status.' },
  probe_not_failed: { status: 409, message: 'Only failed previews can be retried.' },
  name_taken: { status: 409, message: 'Another location already uses this name.' },
  last_location: { status: 409, message: 'The last remaining location cannot be deleted.' },
  already_exists: { status: 409, message: 'A folder with that name already exists.' },
  body_too_large: { status: 413, message: 'Request body exceeds 256 KiB.' },
  missing_parameter: { status: 422, message: 'Required query parameter is missing.' },
  too_many_links: { status: 422, message: 'At most 50 links can be added at once.' },
  bad_name: { status: 422, message: 'The name is not valid.' },
  bad_icon: { status: 422, message: 'Unknown location icon.' },
  bad_path: { status: 422, message: 'Path must be absolute and valid.' },
  bad_order: { status: 422, message: 'Order must list every location ID exactly once.' },
  bad_subscription: { status: 422, message: 'Push subscription is not valid.' },
  dir_unavailable: { status: 422, message: 'The folder /mnt/media is not writable.' },
  internal: { status: 500, message: 'An unexpected server error occurred.' },
  engine_unavailable: { status: 503, message: 'The download engine is unavailable.' },
};

const DOWNLOAD_ERRORS = {
  not_found: {
    code: 'not_found',
    message: 'The server says this file does not exist (HTTP 404).',
    aria2_code: 3,
  },
  timed_out: { code: 'timed_out', message: 'The server timed out.', aria2_code: 2 },
  network: { code: 'network', message: 'Could not reach the host.', aria2_code: 19 },
  access_denied: { code: 'access_denied', message: 'Access denied by the server.', aria2_code: 24 },
  bad_response: {
    code: 'bad_response',
    message: 'Unexpected server response.',
    aria2_code: 22,
  },
  no_space: { code: 'no_space', message: 'Not enough disk space.', aria2_code: 9 },
  file_error: { code: 'file_error', message: 'Could not write the file.', aria2_code: 16 },
  bad_link: {
    code: 'bad_link',
    message: 'Invalid link or torrent metadata.',
    aria2_code: 25,
  },
  interrupted: { code: 'interrupted', message: 'Download was interrupted.', aria2_code: 7 },
  probe_timeout: {
    code: 'probe_timeout',
    message: 'Preview timed out after 20 seconds.',
    aria2_code: null,
  },
  unknown: { code: 'unknown', message: 'Unknown error.', aria2_code: 1 },
};

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8'));
}

function trimAscii(value) {
  return value.replace(/^[\t\n\v\f\r ]+|[\t\n\v\f\r ]+$/g, '');
}

function hasWhitespaceOrControl(value) {
  for (const char of value) {
    const code = char.codePointAt(0);
    if (code !== undefined && (code <= 0x1f || code === 0x7f || /\s/.test(char))) {
      return true;
    }
  }
  return false;
}

function percentDecodeSegment(segment) {
  return segment.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run;
    }
  });
}

function validateLink(raw) {
  const input = trimAscii(raw);
  const invalid = (reason) => ({
    valid: false,
    kind: null,
    host: null,
    name: null,
    total_bytes: null,
    reason,
  });

  if (input === '') return invalid('not_a_link');
  if (Buffer.byteLength(input, 'utf8') > 8192) return invalid('not_a_link');

  if (/^magnet:\?/i.test(input)) {
    if (hasWhitespaceOrControl(input)) return invalid('bad_magnet');
    const query = input.slice(input.indexOf('?') + 1);
    let params;
    try {
      params = new URLSearchParams(query);
    } catch {
      return invalid('bad_magnet');
    }
    let hash = null;
    let dn = null;
    let xlRaw = null;
    for (const [key, value] of params.entries()) {
      const lower = key.toLowerCase();
      if (lower === 'xt') {
        const match = /^urn:btih:([0-9a-f]{40}|[a-z2-7]{32})$/i.exec(value);
        if (match) hash = match[1];
      } else if (lower === 'dn') {
        dn = value;
      } else if (lower === 'xl') {
        xlRaw = value;
      }
    }
    if (!hash) return invalid('bad_magnet');
    let totalBytes = null;
    if (xlRaw !== null && /^\d+$/.test(xlRaw)) {
      const parsed = Number(xlRaw);
      if (Number.isSafeInteger(parsed)) totalBytes = parsed;
    }
    const name = dn && dn.length > 0 ? dn : `Magnet ${hash.slice(0, 8)}`;
    return {
      valid: true,
      kind: 'magnet',
      host: null,
      name,
      total_bytes: totalBytes,
      reason: null,
    };
  }

  if (hasWhitespaceOrControl(input)) return invalid('not_a_link');

  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):\/\//.exec(input);
  if (!schemeMatch) return invalid('not_a_link');
  const scheme = schemeMatch[1].toLowerCase();
  if (!['http', 'https', 'ftp', 'sftp'].includes(scheme)) return invalid('unsupported_scheme');

  const rest = input.slice(schemeMatch[0].length);
  const endCandidates = [rest.indexOf('/'), rest.indexOf('?'), rest.indexOf('#')].filter(
    (index) => index >= 0,
  );
  const authorityEnd = endCandidates.length > 0 ? Math.min(...endCandidates) : rest.length;
  const authority = rest.slice(0, authorityEnd);
  const afterAuthority = rest.slice(authorityEnd);
  if (authority === '') return invalid('not_a_link');

  const atIndex = authority.lastIndexOf('@');
  const hostPort = atIndex >= 0 ? authority.slice(atIndex + 1) : authority;
  if (hostPort === '') return invalid('not_a_link');

  let host;
  let portPart = null;
  if (hostPort.startsWith('[')) {
    const closeIndex = hostPort.indexOf(']');
    if (closeIndex < 0) return invalid('not_a_link');
    const inner = hostPort.slice(1, closeIndex);
    if (inner === '' || !/^[0-9A-Fa-f:.]+$/.test(inner) || !inner.includes(':')) {
      return invalid('not_a_link');
    }
    host = `[${inner.toLowerCase()}]`;
    const remainder = hostPort.slice(closeIndex + 1);
    if (remainder !== '') {
      if (!remainder.startsWith(':')) return invalid('not_a_link');
      portPart = remainder.slice(1);
    }
  } else {
    const colonIndex = hostPort.indexOf(':');
    if (colonIndex >= 0) {
      if (hostPort.indexOf(':', colonIndex + 1) >= 0) return invalid('not_a_link');
      host = hostPort.slice(0, colonIndex);
      portPart = hostPort.slice(colonIndex + 1);
    } else {
      host = hostPort;
    }
    if (host === '' || !/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$/.test(host)) {
      return invalid('not_a_link');
    }
    host = host.toLowerCase();
  }

  if (portPart !== null) {
    if (!/^\d+$/.test(portPart)) return invalid('not_a_link');
    const portNumber = Number(portPart);
    if (!Number.isSafeInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
      return invalid('not_a_link');
    }
  }

  let pathPart = afterAuthority;
  const queryIndex = pathPart.indexOf('?');
  if (queryIndex >= 0) pathPart = pathPart.slice(0, queryIndex);
  const hashIndex = pathPart.indexOf('#');
  if (hashIndex >= 0) pathPart = pathPart.slice(0, hashIndex);
  const segments = pathPart.split('/');
  const lastSegment = segments.length > 0 ? segments[segments.length - 1] : '';
  const decoded = lastSegment === '' ? '' : percentDecodeSegment(lastSegment);
  const name = decoded === '' ? host : decoded;
  const kind = scheme === 'http' || scheme === 'https' ? 'http' : 'ftp';
  return { valid: true, kind, host, name, total_bytes: null, reason: null };
}

function magnetDn(source) {
  const queryIndex = source.indexOf('?');
  if (queryIndex < 0) return null;
  const params = new URLSearchParams(source.slice(queryIndex + 1));
  for (const [key, value] of params.entries()) {
    if (key.toLowerCase() === 'dn') return value;
  }
  return null;
}

function normalizeFsPath(raw) {
  if (typeof raw !== 'string' || raw === '' || raw.includes('\0')) return null;
  if (!raw.startsWith('/')) return null;
  if (raw.split('/').some((segment) => segment === '..')) return null;
  let normalized = path.posix.normalize(raw);
  if (!normalized.startsWith('/')) return null;
  if (normalized.length > 1 && normalized.endsWith('/')) normalized = normalized.slice(0, -1);
  return normalized;
}

function parsePositiveId(segment) {
  if (!/^\d+$/.test(segment)) return null;
  const value = Number(segment);
  if (!Number.isSafeInteger(value) || value <= 0) return null;
  return value;
}

function isSafeFileName(name) {
  if (typeof name !== 'string') return false;
  const byteLength = Buffer.byteLength(name, 'utf8');
  if (byteLength < 1 || byteLength > 255) return false;
  if (name.includes('/') || name.includes('\\') || name.includes('\0')) return false;
  if (name === '.' || name === '..') return false;
  return true;
}

function errorObject(code, message) {
  const def = ERROR_DEFS[code] || ERROR_DEFS.internal;
  return { code, message: message || def.message };
}

class ApiError extends Error {
  constructor(status, code, message) {
    super(message || (ERROR_DEFS[code] || ERROR_DEFS.internal).message);
    this.status = status;
    this.code = code;
  }
}

function sendJson(res, status, body) {
  if (status === 204) {
    res.writeHead(204);
    res.end();
    return;
  }
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function sendError(res, error) {
  sendJson(res, error.status, { error: errorObject(error.code, error.message) });
}

function baseFsDirs() {
  return new Set([
    '/',
    '/home',
    '/home/sam',
    '/home/sam/Downloads',
    '/home/sam/Videos',
    '/home/sam/.hidden',
    '/home/sam/.hidden/cache',
    '/mnt',
    '/mnt/media',
    '/mnt/media/Movies',
    '/mnt/media/archive',
    '/mnt/media/music',
    '/mnt/readonly',
    '/root',
  ]);
}

function createSeedLocations(includeMovies) {
  const list = [
    {
      id: 1,
      name: 'Downloads',
      path: '/home/sam/Downloads',
      icon: 'download',
      is_default: true,
      position: 0,
    },
  ];
  if (includeMovies) {
    list.push({
      id: 2,
      name: 'Movies',
      path: '/mnt/media/Movies',
      icon: 'film',
      is_default: false,
      position: 1,
    });
  }
  return list;
}

function makeFilesForSingle(download) {
  const total = download.total_bytes ?? download.completed_bytes;
  return [
    {
      path: download.name,
      total_bytes: total,
      completed_bytes: Math.min(download.completed_bytes, total),
    },
  ];
}

function makeMagnetFiles(name, totalBytes, completedBytes) {
  const total = totalBytes > 0 ? totalBytes : 524288000;
  const first = Math.floor(total / 2);
  const second = Math.floor(total / 4);
  const third = total - first - second;
  const files = [
    { path: `${name}/01 - First.bin`, total_bytes: first, completed_bytes: 0 },
    { path: `${name}/02 - Second.bin`, total_bytes: second, completed_bytes: 0 },
    { path: `${name}/03 - Third.bin`, total_bytes: third, completed_bytes: 0 },
  ];
  let remaining = Math.max(0, Math.min(completedBytes, total));
  for (const file of files) {
    const part = Math.min(file.total_bytes, remaining);
    file.completed_bytes = part;
    remaining -= part;
  }
  return files;
}

function updateFilesProgress(files, completedBytes, totalBytes) {
  if (!Array.isArray(files) || files.length === 0) return;
  if (!totalBytes || totalBytes <= 0) return;
  const clamped = Math.max(0, Math.min(completedBytes, totalBytes));
  let remaining = clamped;
  for (const file of files) {
    const part = Math.min(file.total_bytes, remaining);
    file.completed_bytes = part;
    remaining -= part;
  }
}

export function createMockServer(options = {}) {
  const host = options.host || '127.0.0.1';
  const envPort =
    process.env.MOCK_PORT !== undefined && process.env.MOCK_PORT !== ''
      ? Number(process.env.MOCK_PORT)
      : DEFAULT_PORT;
  const requestedPort = options.port !== undefined ? Number(options.port) : envPort;
  const tickMsOption = options.tickMs !== undefined ? Number(options.tickMs) : 500;
  const tickMs =
    Number.isFinite(tickMsOption) && tickMsOption >= 20 ? Math.floor(tickMsOption) : 500;
  const keepAliveMs =
    Number.isFinite(Number(options.keepAliveMs)) && Number(options.keepAliveMs) > 0
      ? Number(options.keepAliveMs)
      : 15000;

  let downloads = new Map();
  let downloadExtras = new Map();
  let probes = new Map();
  let probeMeta = new Map();
  let locations = [];
  let subscriptions = [];
  let fsDirs = baseFsDirs();
  let engineState = 'running';
  let pushEnabled = true;
  let pushPublicKey = DEFAULT_PUSH_KEY;
  let nextDownloadId = 1;
  let nextProbeId = 1;
  let nextLocationId = 1;
  let tickTimer = null;
  let listening = false;

  const sseClients = new Set();
  const entityTimers = new Map();
  const lastDownloadEmit = new Map();
  let lastServerEmit = 0;

  let httpServer = null;
  let boundPort = null;
  let boundUrl = null;

  function dirReadable(dirPath) {
    return !(dirPath === '/root' || dirPath.startsWith('/root/'));
  }

  function dirWritable(dirPath) {
    if (dirPath === '/') return false;
    return !(dirPath === '/mnt/readonly' || dirPath.startsWith('/mnt/readonly/'));
  }

  function dirAvailable(dirPath) {
    const normalized = normalizeFsPath(dirPath);
    if (!normalized) return false;
    return fsDirs.has(normalized) && dirReadable(normalized) && dirWritable(normalized);
  }

  function locationView(location) {
    return {
      id: location.id,
      name: location.name,
      path: location.path,
      icon: location.icon,
      is_default: location.is_default,
      position: location.position,
      available: dirAvailable(location.path),
    };
  }

  function orderedLocations() {
    return [...locations].sort((a, b) => a.position - b.position || a.id - b.id).map(locationView);
  }

  function normalizePositions() {
    const ordered = [...locations].sort((a, b) => a.position - b.position || a.id - b.id);
    ordered.forEach((location, index) => {
      location.position = index;
    });
  }

  function serverInfo() {
    let speed = 0;
    let active = 0;
    let completed = 0;
    let failed = 0;
    for (const download of downloads.values()) {
      if (download.status === 'completed') completed += 1;
      if (download.status === 'failed') failed += 1;
      if (download.status === 'downloading') {
        active += 1;
        speed += download.speed_bps;
      }
    }
    return {
      version: VERSION,
      host_name: HOST_NAME,
      engine: {
        state: engineState,
        version: engineState === 'unavailable' ? null : DEFAULT_ENGINE_VERSION,
      },
      push: {
        enabled: pushEnabled,
        public_key: pushEnabled ? pushPublicKey : null,
      },
      home_dir: HOME_DIR,
      speed_bps: speed,
      active_count: active,
      completed_total: completed,
      failed_total: failed,
    };
  }

  function publicDownload(download) {
    return {
      id: download.id,
      kind: download.kind,
      source: download.source,
      name: download.name,
      dir: download.dir,
      path: download.path,
      location_id: download.location_id,
      location_name: download.location_name,
      status: download.status,
      total_bytes: download.total_bytes,
      completed_bytes: download.completed_bytes,
      speed_bps: download.speed_bps,
      eta_seconds: download.eta_seconds,
      connections: download.connections,
      seeders: download.seeders,
      file_count: download.file_count,
      error: download.error ? { ...download.error } : null,
      added_at_ms: download.added_at_ms,
      started_at_ms: download.started_at_ms,
      finished_at_ms: download.finished_at_ms,
    };
  }

  function publicProbe(probe) {
    return {
      id: probe.id,
      status: probe.status,
      kind: probe.kind,
      source: probe.source,
      host: probe.host,
      name: probe.name,
      total_bytes: probe.total_bytes,
      file_count: probe.file_count,
      files: probe.files.map((file) => ({ ...file })),
      peers: probe.peers,
      started_at_ms: probe.started_at_ms,
      error: probe.error ? { ...probe.error } : null,
      duplicate_of: probe.duplicate_of,
    };
  }

  function downloadDetail(download) {
    const extras = downloadExtras.get(download.id) || {
      average_speed_bps: download.speed_bps,
      files: [],
    };
    return {
      ...publicDownload(download),
      average_speed_bps: extras.average_speed_bps,
      files: extras.files.map((file) => ({ ...file })),
    };
  }

  function stateSnapshot() {
    const allDownloads = [...downloads.values()];
    const unfinished = allDownloads
      .filter((download) => download.status !== 'completed' && download.status !== 'failed')
      .sort((a, b) => b.added_at_ms - a.added_at_ms || b.id - a.id);
    const finished = allDownloads
      .filter((download) => download.status === 'completed' || download.status === 'failed')
      .sort((a, b) => (b.finished_at_ms ?? 0) - (a.finished_at_ms ?? 0) || b.id - a.id);
    const snapshotDownloads = [
      ...unfinished.map(publicDownload),
      ...finished.slice(0, 200).map(publicDownload),
    ];
    return {
      server: serverInfo(),
      downloads: snapshotDownloads,
      locations: orderedLocations(),
      probes: [...probes.values()].sort((a, b) => a.id - b.id).map(publicProbe),
    };
  }

  function writeSse(client, eventName, data) {
    if (client.closed) return;
    try {
      client.res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      removeSseClient(client);
    }
  }

  function broadcast(eventName, data) {
    for (const client of [...sseClients]) {
      writeSse(client, eventName, data);
    }
  }

  function removeSseClient(client) {
    if (client.closed) return;
    client.closed = true;
    if (client.keepAliveTimer) clearInterval(client.keepAliveTimer);
    sseClients.delete(client);
  }

  function emitDownload(download, immediate) {
    const now = Date.now();
    if (!immediate) {
      const last = lastDownloadEmit.get(download.id) || 0;
      if (now - last < 1000) return;
    }
    lastDownloadEmit.set(download.id, now);
    broadcast('download', publicDownload(download));
  }

  function emitServer(immediate) {
    const now = Date.now();
    if (!immediate && now - lastServerEmit < 1000) return;
    lastServerEmit = now;
    broadcast('server', serverInfo());
  }

  function emitLocations() {
    broadcast('locations', { locations: orderedLocations() });
  }

  function emitProbe(probe) {
    broadcast('probe', publicProbe(probe));
  }

  function scheduleFor(entityKey, callback, delayMs) {
    let timers = entityTimers.get(entityKey);
    if (!timers) {
      timers = new Set();
      entityTimers.set(entityKey, timers);
    }
    const handle = setTimeout(() => {
      timers.delete(handle);
      if (timers.size === 0) entityTimers.delete(entityKey);
      callback();
    }, delayMs);
    if (typeof handle.unref === 'function') handle.unref();
    timers.add(handle);
    return handle;
  }

  function clearTimersFor(entityKey) {
    const timers = entityTimers.get(entityKey);
    if (!timers) return;
    for (const handle of timers) clearTimeout(handle);
    entityTimers.delete(entityKey);
  }

  function clearAllEntityTimers() {
    for (const timers of entityTimers.values()) {
      for (const handle of timers) clearTimeout(handle);
    }
    entityTimers.clear();
  }

  function findUnfinishedDuplicate(source) {
    for (const download of downloads.values()) {
      if (
        download.source === source &&
        download.status !== 'completed' &&
        download.status !== 'failed'
      ) {
        return download.id;
      }
    }
    return null;
  }

  function scheduleProbeResolution(probeId) {
    clearTimersFor(`probe:${probeId}`);
    const probe = probes.get(probeId);
    if (!probe) return;
    const meta = probeMeta.get(probeId) || { mode: 'ok' };
    const resolveReady = (totalBytes) => {
      const current = probes.get(probeId);
      if (!current || current.status !== 'probing') return;
      current.status = 'ready';
      current.total_bytes = totalBytes;
      current.peers = current.kind === 'magnet' ? 14 : null;
      current.error = null;
      if (current.kind === 'magnet') {
        current.file_count = 3;
        current.files = makeMagnetFiles(current.name, totalBytes, 0).map((file) => ({
          path: file.path,
          total_bytes: file.total_bytes,
        }));
      } else {
        current.file_count = 1;
        current.files = [];
      }
      emitProbe(current);
    };
    const resolveFailed = (error) => {
      const current = probes.get(probeId);
      if (!current || current.status !== 'probing') return;
      current.status = 'failed';
      current.error = { ...error };
      current.peers = current.kind === 'magnet' ? 0 : null;
      emitProbe(current);
    };

    if (meta.mode === 'magnet' || meta.mode === 'slowmagnet') {
      const readyDelay = meta.mode === 'slowmagnet' ? 3000 : 350;
      const peerCount = meta.mode === 'slowmagnet' ? 3 : 8;
      scheduleFor(
        `probe:${probeId}`,
        () => {
          const current = probes.get(probeId);
          if (!current || current.status !== 'probing') return;
          current.peers = peerCount;
          emitProbe(current);
        },
        150,
      );
      scheduleFor(
        `probe:${probeId}`,
        () => {
          const current = probes.get(probeId);
          if (!current || current.status !== 'probing') return;
          const total =
            typeof current.total_bytes === 'number' && current.total_bytes > 0
              ? current.total_bytes
              : 524288000;
          resolveReady(total);
        },
        readyDelay,
      );
      return;
    }

    if (meta.mode === 'slow') {
      scheduleFor(`probe:${probeId}`, () => resolveReady(524288000), 2500);
      return;
    }
    if (meta.mode === 'notfound') {
      scheduleFor(`probe:${probeId}`, () => resolveFailed(DOWNLOAD_ERRORS.not_found), 150);
      return;
    }
    if (meta.mode === 'timeout') {
      scheduleFor(`probe:${probeId}`, () => resolveFailed(DOWNLOAD_ERRORS.probe_timeout), 200);
      return;
    }
    const total = meta.mode === 'fast' ? 1048576 : 524288000;
    scheduleFor(`probe:${probeId}`, () => resolveReady(total), 150);
  }

  function probeMetaFor(source, host) {
    if (source.toLowerCase().startsWith('magnet:')) {
      const dn = magnetDn(source);
      if (dn && dn.toLowerCase() === 'slowmagnet') return { mode: 'slowmagnet' };
      return { mode: 'magnet' };
    }
    if (host === 'slow.test') return { mode: 'slow' };
    if (host === 'notfound.test') return { mode: 'notfound' };
    if (host === 'timeout.test') return { mode: 'timeout' };
    if (host === 'fast.test') return { mode: 'fast' };
    return { mode: 'ok' };
  }

  function createProbe(link, now) {
    const id = nextProbeId;
    nextProbeId += 1;
    const probe = {
      id,
      status: 'probing',
      kind: link.kind,
      source: link.source,
      host: link.host,
      name: link.name,
      total_bytes: link.total_bytes,
      file_count: link.kind === 'magnet' ? 0 : 1,
      files: [],
      peers: link.kind === 'magnet' ? 0 : null,
      started_at_ms: now,
      error: null,
      duplicate_of: findUnfinishedDuplicate(link.source),
    };
    probes.set(id, probe);
    probeMeta.set(id, probeMetaFor(link.source, link.host));
    emitProbe(probe);
    scheduleProbeResolution(id);
    return probe;
  }

  function clearDownloadTransition(downloadId) {
    clearTimersFor(`download:${downloadId}`);
  }

  function seedHistoryEntry(id, status, index, finishedAt) {
    const dir = '/home/sam/Downloads';
    const ext = index % 3 === 0 ? 'tar.gz' : index % 3 === 1 ? 'zip' : 'iso';
    const name = `history-${String(index + 1).padStart(4, '0')}.${ext}`;
    const total = 10485760 + (index % 7) * 1048576;
    const download = {
      id,
      kind: index % 11 === 0 ? 'ftp' : 'http',
      source: `https://history.example.org/files/${name}`,
      name,
      dir,
      path: `${dir}/${name}`,
      location_id: 1,
      location_name: 'Downloads',
      status,
      total_bytes: total,
      completed_bytes: status === 'completed' ? total : Math.floor(total / 3),
      speed_bps: 0,
      eta_seconds: null,
      connections: 0,
      seeders: null,
      file_count: 1,
      error: status === 'failed' ? { ...DOWNLOAD_ERRORS.not_found } : null,
      added_at_ms: finishedAt - 5000,
      started_at_ms: finishedAt - 4000,
      finished_at_ms: finishedAt,
    };
    downloads.set(id, download);
    downloadExtras.set(id, {
      average_speed_bps: 4194304,
      files: [
        {
          path: name,
          total_bytes: total,
          completed_bytes: status === 'completed' ? total : download.completed_bytes,
        },
      ],
    });
    return download;
  }

  function seedDownloadsFromFixtures() {
    const names = [
      'download.queued.json',
      'download.preparing.json',
      'download.downloading.json',
      'download.paused.json',
      'download.completed.json',
      'download.failed.json',
    ];
    for (const fixtureName of names) {
      const fixture = cloneJson(readFixture(fixtureName));
      downloads.set(fixture.id, fixture);
      if (fixture.status === 'failed') {
        downloadExtras.set(fixture.id, { average_speed_bps: 0, files: [] });
      } else {
        downloadExtras.set(fixture.id, {
          average_speed_bps: fixture.speed_bps > 0 ? 4980736 : 4194304,
          files: makeFilesForSingle(fixture),
        });
      }
    }
    let historyFinished = 1798500000000;
    let completedAdded = 0;
    for (let index = 0; index < 135; index += 1) {
      const id = 1000 + index;
      const status = completedAdded < 130 ? 'completed' : 'failed';
      if (status === 'completed') completedAdded += 1;
      seedHistoryEntry(id, status, index, historyFinished);
      historyFinished -= 3600000;
    }
    nextDownloadId = 1135;
  }

  function seedLocations(includeMovies) {
    locations = createSeedLocations(includeMovies);
    nextLocationId = includeMovies ? 3 : 2;
  }

  function resetState(scenario = 'populated') {
    const chosen = SCENARIOS.has(scenario) ? scenario : 'populated';
    clearAllEntityTimers();
    downloads = new Map();
    downloadExtras = new Map();
    probes = new Map();
    probeMeta = new Map();
    fsDirs = baseFsDirs();
    subscriptions = [];
    lastDownloadEmit.clear();
    lastServerEmit = 0;
    engineState = 'running';
    pushEnabled = true;
    pushPublicKey = DEFAULT_PUSH_KEY;
    nextDownloadId = 1;
    nextProbeId = 1;

    if (chosen === 'empty') {
      seedLocations(false);
      nextProbeId = 1;
    } else if (chosen === 'many_history') {
      seedLocations(true);
      const totalFinished = 2000;
      const completedCount = 1990;
      let finishedAt = 1798000000000;
      for (let index = 0; index < totalFinished; index += 1) {
        const id = 1000 + index;
        const status = index < completedCount ? 'completed' : 'failed';
        seedHistoryEntry(id, status, index, finishedAt);
        finishedAt -= 300000;
      }
      const now = Date.now();
      for (let index = 0; index < 20; index += 1) {
        const id = 3000 + index;
        const name = `active-${String(index + 1).padStart(2, '0')}.bin`;
        const total = 524288000;
        const completed = 1000000 * (index + 1);
        const speed = 1048576 + (index % 5) * 524288;
        const download = {
          id,
          kind: 'http',
          source: `https://active.example.org/files/${name}`,
          name,
          dir: '/home/sam/Downloads',
          path: `/home/sam/Downloads/${name}`,
          location_id: 1,
          location_name: 'Downloads',
          status: 'downloading',
          total_bytes: total,
          completed_bytes: completed,
          speed_bps: speed,
          eta_seconds: Math.max(1, Math.ceil((total - completed) / speed)),
          connections: 4,
          seeders: null,
          file_count: 1,
          error: null,
          added_at_ms: now + index,
          started_at_ms: now + index,
          finished_at_ms: null,
        };
        downloads.set(id, download);
        downloadExtras.set(id, {
          average_speed_bps: speed,
          files: [
            {
              path: name,
              total_bytes: total,
              completed_bytes: completed,
            },
          ],
        });
      }
      nextDownloadId = 3020;
      nextProbeId = 1;
    } else {
      seedLocations(true);
      seedDownloadsFromFixtures();
      const readyProbe = cloneJson(readFixture('probe.ready.json'));
      readyProbe.duplicate_of = findUnfinishedDuplicate(readyProbe.source);
      probes.set(readyProbe.id, readyProbe);
      probeMeta.set(readyProbe.id, { mode: 'magnet' });
      nextProbeId = 8;
    }

    if (chosen === 'engine_restarting') engineState = 'restarting';
    if (chosen === 'engine_unavailable') engineState = 'unavailable';
    if (chosen === 'push_disabled') {
      pushEnabled = false;
      pushPublicKey = null;
    }
  }

  function tick() {
    const now = Date.now();
    const deltaSeconds = tickMs / 1000;
    let progressChanged = false;
    let totalsChanged = false;

    for (const download of downloads.values()) {
      if (download.status !== 'downloading') continue;
      const previousCompleted = download.completed_bytes;
      const increment = Math.max(1, Math.floor(download.speed_bps * deltaSeconds));
      let nextCompleted;
      if (download.total_bytes === null) {
        nextCompleted = previousCompleted + increment;
      } else {
        nextCompleted = Math.min(download.total_bytes, previousCompleted + increment);
      }
      if (nextCompleted === previousCompleted && download.total_bytes !== null) {
        if (download.completed_bytes < download.total_bytes) continue;
      }
      download.completed_bytes = nextCompleted;
      const extras = downloadExtras.get(download.id);
      if (extras) {
        extras.average_speed_bps = download.speed_bps;
        updateFilesProgress(extras.files, download.completed_bytes, download.total_bytes);
      }
      if (download.total_bytes !== null && download.completed_bytes >= download.total_bytes) {
        download.status = 'completed';
        download.completed_bytes = download.total_bytes;
        download.speed_bps = 0;
        download.eta_seconds = null;
        download.connections = 0;
        download.finished_at_ms = now;
        download.error = null;
        if (download.path === null) {
          download.path = `${download.dir}/${download.name}`;
        }
        if (extras) {
          updateFilesProgress(extras.files, download.completed_bytes, download.total_bytes);
          for (const file of extras.files) file.completed_bytes = file.total_bytes;
          extras.average_speed_bps = extras.average_speed_bps || 4194304;
        }
        emitDownload(download, true);
        totalsChanged = true;
      } else {
        if (download.total_bytes !== null && download.speed_bps > 0) {
          download.eta_seconds = Math.max(
            1,
            Math.ceil((download.total_bytes - download.completed_bytes) / download.speed_bps),
          );
        } else {
          download.eta_seconds = null;
        }
        emitDownload(download, false);
        progressChanged = true;
      }
    }

    if (totalsChanged) emitServer(true);
    else if (progressChanged) emitServer(false);
  }

  function startTickTimer() {
    if (tickTimer) return;
    tickTimer = setInterval(tick, tickMs);
    if (typeof tickTimer.unref === 'function') tickTimer.unref();
  }

  function stopTickTimer() {
    if (!tickTimer) return;
    clearInterval(tickTimer);
    tickTimer = null;
  }

  async function readJsonBody(req, { allowEmpty = true, requireObject = true } = {}) {
    const declaredLength = Number(req.headers['content-length'] || 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      throw new ApiError(413, 'body_too_large');
    }
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        throw new ApiError(413, 'body_too_large');
      }
      chunks.push(chunk);
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    if (raw === '') {
      if (allowEmpty) return {};
      throw new ApiError(400, 'bad_json');
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new ApiError(400, 'bad_json');
    }
    if (requireObject && (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))) {
      throw new ApiError(400, 'bad_request');
    }
    return parsed;
  }

  function parseProbeLines(text) {
    const lines = text.split('\n');
    const nonBlank = [];
    for (let index = 0; index < lines.length; index += 1) {
      const trimmed = trimAscii(lines[index]);
      if (trimmed === '') continue;
      nonBlank.push({ line: index + 1, text: trimmed });
    }
    return nonBlank;
  }

  function handleCreateProbes(body) {
    if (typeof body.text !== 'string') {
      throw new ApiError(400, 'bad_request');
    }
    const entries = parseProbeLines(body.text);
    if (entries.length > 50) {
      throw new ApiError(422, 'too_many_links');
    }
    const now = Date.now();
    const seen = new Set();
    const created = [];
    const rejected = [];
    for (const entry of entries) {
      if (seen.has(entry.text)) continue;
      seen.add(entry.text);
      const result = validateLink(entry.text);
      if (!result.valid) {
        rejected.push({ line: entry.line, text: entry.text, reason: result.reason });
        continue;
      }
      const probe = createProbe(
        {
          kind: result.kind,
          source: entry.text,
          host: result.host,
          name: result.name,
          total_bytes: result.total_bytes,
        },
        now,
      );
      created.push(publicProbe(probe));
    }
    return { probes: created, rejected };
  }

  function findLocation(locationId) {
    return locations.find((location) => location.id === locationId) || null;
  }

  function validateLocationName(rawName, excludeId = null) {
    if (typeof rawName !== 'string') throw new ApiError(422, 'bad_name');
    const name = rawName.trim();
    if (name.length < 1 || name.length > 40) throw new ApiError(422, 'bad_name');
    const duplicate = locations.find(
      (location) => location.id !== excludeId && location.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) throw new ApiError(409, 'name_taken');
    return name;
  }

  function validateLocationPath(rawPath) {
    const normalized = normalizeFsPath(rawPath);
    if (!normalized) throw new ApiError(422, 'bad_path');
    if (!dirAvailable(normalized)) {
      throw new ApiError(422, 'dir_unavailable', `The folder ${normalized} is not writable.`);
    }
    return normalized;
  }

  function validateLocationIcon(rawIcon) {
    if (typeof rawIcon !== 'string' || !LOCATION_ICONS.has(rawIcon)) {
      throw new ApiError(422, 'bad_icon');
    }
    return rawIcon;
  }

  function handleStartDownload(body) {
    const probeId = body.probe_id;
    if (!Number.isSafeInteger(probeId) || probeId <= 0) {
      throw new ApiError(404, 'probe_not_found');
    }
    const probe = probes.get(probeId);
    if (!probe) throw new ApiError(404, 'probe_not_found');

    const locationId = body.location_id === undefined ? null : body.location_id;
    const dir = body.dir === undefined ? null : body.dir;
    if ((locationId === null) === (dir === null)) {
      throw new ApiError(400, 'bad_request');
    }
    if (engineState === 'unavailable') {
      throw new ApiError(503, 'engine_unavailable');
    }

    let chosenDir;
    let chosenLocationId = null;
    let chosenLocationName;
    if (locationId !== null) {
      if (!Number.isSafeInteger(locationId) || locationId <= 0) {
        throw new ApiError(404, 'location_not_found');
      }
      const location = findLocation(locationId);
      if (!location) throw new ApiError(404, 'location_not_found');
      if (!dirAvailable(location.path)) {
        throw new ApiError(422, 'dir_unavailable', `The folder ${location.path} is not writable.`);
      }
      chosenDir = location.path;
      chosenLocationId = location.id;
      chosenLocationName = location.name;
    } else {
      if (typeof dir !== 'string') throw new ApiError(422, 'dir_unavailable');
      const normalized = normalizeFsPath(dir);
      if (!normalized) throw new ApiError(422, 'bad_path');
      if (!dirAvailable(normalized)) {
        throw new ApiError(422, 'dir_unavailable', `The folder ${normalized} is not writable.`);
      }
      chosenDir = normalized;
      chosenLocationId = null;
      chosenLocationName = path.posix.basename(normalized) || normalized;
    }

    let overrideName = null;
    if (body.name !== undefined && body.name !== null) {
      if (typeof body.name !== 'string') throw new ApiError(422, 'bad_name');
      if (
        body.name.length === 0 ||
        body.name.includes('/') ||
        body.name.includes('\\') ||
        body.name.includes('\0') ||
        body.name === '.' ||
        body.name === '..'
      ) {
        throw new ApiError(422, 'bad_name');
      }
      overrideName = body.name;
    }

    clearTimersFor(`probe:${probe.id}`);
    probes.delete(probe.id);
    probeMeta.delete(probe.id);
    broadcast('probe_removed', { id: probe.id });

    const now = Date.now();
    const id = nextDownloadId;
    nextDownloadId += 1;
    const name = probe.kind === 'magnet' ? probe.name : (overrideName ?? probe.name);
    const magic = probeMetaFor(probe.source, probe.host);
    const failedMagic = magic.mode === 'notfound' || magic.mode === 'timeout';
    const preparingMagnet = probe.kind === 'magnet' && probe.status !== 'ready';
    let status = 'downloading';
    if (failedMagic && probe.status === 'failed') status = 'downloading';
    if (preparingMagnet) status = 'preparing';

    let totalBytes = probe.total_bytes;
    if (probe.kind !== 'magnet') totalBytes = totalBytes ?? 524288000;
    let pathValue = null;
    let fileCount = probe.file_count;
    let files = [];
    if (probe.kind === 'magnet') {
      if (totalBytes === null && status === 'downloading') totalBytes = 524288000;
      if (status === 'downloading') {
        pathValue = `${chosenDir}/${name}`;
        if (probe.files.length > 0) {
          files = probe.files.map((file) => ({
            path: file.path,
            total_bytes: file.total_bytes,
            completed_bytes: 0,
          }));
          if (!fileCount || fileCount < files.length) fileCount = files.length;
        } else {
          files = makeMagnetFiles(name, totalBytes ?? 524288000, 0);
          fileCount = files.length;
        }
        if (!totalBytes) {
          totalBytes = files.reduce((sum, file) => sum + file.total_bytes, 0);
        }
      } else {
        files = [];
        if (!fileCount) fileCount = 3;
      }
    } else {
      pathValue = `${chosenDir}/${name}`;
      files = [
        {
          path: name,
          total_bytes: totalBytes,
          completed_bytes: 0,
        },
      ];
      fileCount = 1;
    }

    const speed = status === 'downloading' ? 5242880 : 0;
    const download = {
      id,
      kind: probe.kind,
      source: probe.source,
      name,
      dir: chosenDir,
      path: pathValue,
      location_id: chosenLocationId,
      location_name: chosenLocationName,
      status,
      total_bytes: totalBytes,
      completed_bytes: 0,
      speed_bps: speed,
      eta_seconds:
        status === 'downloading' && totalBytes !== null && speed > 0
          ? Math.ceil(totalBytes / speed)
          : null,
      connections: status === 'downloading' ? 8 : probe.kind === 'magnet' ? 6 : 0,
      seeders: probe.kind === 'magnet' ? (status === 'downloading' ? 4 : 0) : null,
      file_count: fileCount,
      error: null,
      added_at_ms: now,
      started_at_ms: now,
      finished_at_ms: null,
    };
    downloads.set(id, download);
    downloadExtras.set(id, {
      average_speed_bps: speed,
      files,
    });

    if (preparingMagnet) {
      scheduleFor(
        `download:${id}`,
        () => {
          const current = downloads.get(id);
          if (!current || current.status !== 'preparing') return;
          const finalTotal =
            current.total_bytes && current.total_bytes > 0 ? current.total_bytes : 524288000;
          const extras = downloadExtras.get(id);
          let nextFiles = extras && extras.files.length > 0 ? extras.files : [];
          if (nextFiles.length === 0) {
            nextFiles = makeMagnetFiles(current.name, finalTotal, 0);
          }
          current.status = 'downloading';
          current.total_bytes = finalTotal;
          current.path = `${current.dir}/${current.name}`;
          current.speed_bps = 5242880;
          current.connections = 8;
          current.seeders = 4;
          current.file_count = Math.max(current.file_count || 0, nextFiles.length);
          current.eta_seconds = Math.ceil(finalTotal / current.speed_bps);
          current.started_at_ms = Date.now();
          if (extras) {
            extras.files = nextFiles;
            extras.average_speed_bps = current.speed_bps;
          }
          emitDownload(current, true);
          emitServer(true);
        },
        300,
      );
    }

    if (magic.mode === 'notfound') {
      scheduleFor(
        `download:${id}`,
        () => {
          const current = downloads.get(id);
          if (!current) return;
          if (current.status === 'completed' || current.status === 'failed') return;
          current.status = 'failed';
          current.error = { ...DOWNLOAD_ERRORS.not_found };
          current.path = null;
          current.speed_bps = 0;
          current.eta_seconds = null;
          current.connections = 0;
          current.seeders = null;
          current.finished_at_ms = Date.now();
          emitDownload(current, true);
          emitServer(true);
        },
        180,
      );
    } else if (magic.mode === 'timeout') {
      scheduleFor(
        `download:${id}`,
        () => {
          const current = downloads.get(id);
          if (!current) return;
          if (current.status === 'completed' || current.status === 'failed') return;
          current.status = 'failed';
          current.error = { ...DOWNLOAD_ERRORS.timed_out };
          current.speed_bps = 0;
          current.eta_seconds = null;
          current.connections = 0;
          current.seeders = null;
          current.finished_at_ms = Date.now();
          emitDownload(current, true);
          emitServer(true);
        },
        180,
      );
    }

    emitDownload(download, true);
    emitServer(true);
    return publicDownload(download);
  }

  function handlePauseDownload(download) {
    if (!['queued', 'preparing', 'downloading'].includes(download.status)) {
      throw new ApiError(409, 'bad_status');
    }
    clearDownloadTransition(download.id);
    download.status = 'paused';
    download.speed_bps = 0;
    download.eta_seconds = null;
    download.connections = 0;
    if (download.seeders !== null) download.seeders = 0;
    emitDownload(download, true);
    emitServer(true);
    return publicDownload(download);
  }

  function handleResumeDownload(download) {
    if (download.status !== 'paused') throw new ApiError(409, 'bad_status');
    if (engineState === 'unavailable') throw new ApiError(503, 'engine_unavailable');
    if (download.total_bytes === null) download.total_bytes = 524288000;
    download.status = 'downloading';
    download.speed_bps = 5242880;
    download.connections = 8;
    if (download.kind === 'magnet') download.seeders = 4;
    if (download.path === null) download.path = `${download.dir}/${download.name}`;
    download.started_at_ms = download.started_at_ms ?? Date.now();
    download.eta_seconds = Math.max(
      1,
      Math.ceil((download.total_bytes - download.completed_bytes) / download.speed_bps),
    );
    download.error = null;
    const extras = downloadExtras.get(download.id);
    if (extras) extras.average_speed_bps = download.speed_bps;
    emitDownload(download, true);
    emitServer(true);
    return publicDownload(download);
  }

  function handleRetryDownload(download) {
    if (download.status !== 'failed') throw new ApiError(409, 'bad_status');
    if (engineState === 'unavailable') throw new ApiError(503, 'engine_unavailable');
    if (download.total_bytes === null) download.total_bytes = 524288000;
    download.status = 'downloading';
    download.error = null;
    download.finished_at_ms = null;
    download.speed_bps = 5242880;
    download.connections = 8;
    if (download.kind === 'magnet') download.seeders = 4;
    if (download.path === null) download.path = `${download.dir}/${download.name}`;
    download.started_at_ms = download.started_at_ms ?? Date.now();
    download.eta_seconds = Math.max(
      1,
      Math.ceil((download.total_bytes - download.completed_bytes) / download.speed_bps),
    );
    const extras = downloadExtras.get(download.id);
    if (extras) {
      extras.average_speed_bps = download.speed_bps;
      if (extras.files.length === 0) {
        extras.files = makeFilesForSingle(download);
      }
    }
    emitDownload(download, true);
    emitServer(true);
    return publicDownload(download);
  }

  function frameworkList(pathValue, includeHidden) {
    const entries = [];
    for (const dirPath of fsDirs) {
      if (dirPath === pathValue) continue;
      if (path.posix.dirname(dirPath) !== pathValue) continue;
      const name = path.posix.basename(dirPath);
      if (!includeHidden && name.startsWith('.')) continue;
      entries.push({ name, path: dirPath });
    }
    entries.sort((a, b) => {
      const lowerA = a.name.toLowerCase();
      const lowerB = b.name.toLowerCase();
      if (lowerA < lowerB) return -1;
      if (lowerA > lowerB) return 1;
      if (a.name < b.name) return -1;
      if (a.name > b.name) return 1;
      return 0;
    });
    return entries.slice(0, 2000);
  }

  function buildShortcuts() {
    const shortcuts = [{ name: 'Home', path: HOME_DIR, kind: 'home' }];
    for (const location of [...locations].sort((a, b) => a.position - b.position)) {
      shortcuts.push({ name: location.name, path: location.path, kind: 'location' });
    }
    shortcuts.push({ name: 'media', path: '/mnt/media', kind: 'volume' });
    return shortcuts;
  }

  function handleFsList(searchParams) {
    const rawPath = searchParams.get('path');
    const includeHidden = searchParams.get('hidden') === 'true';
    let targetPath;
    if (rawPath === null || rawPath === '') {
      targetPath = HOME_DIR;
    } else {
      targetPath = normalizeFsPath(rawPath);
      if (!targetPath) throw new ApiError(422, 'bad_path');
    }
    if (!dirReadable(targetPath)) throw new ApiError(403, 'dir_not_readable');
    if (!fsDirs.has(targetPath)) throw new ApiError(404, 'dir_not_found');
    const parent = targetPath === '/' ? null : path.posix.dirname(targetPath);
    return {
      path: targetPath,
      parent,
      writable: dirWritable(targetPath),
      entries: frameworkList(targetPath, includeHidden),
      shortcuts: buildShortcuts(),
    };
  }

  function handleMkdir(body) {
    const parent = normalizeFsPath(body.parent);
    if (!parent) throw new ApiError(422, 'bad_path');
    if (!isSafeFileName(body.name)) throw new ApiError(422, 'bad_name');
    if (!dirReadable(parent)) throw new ApiError(403, 'dir_not_readable');
    if (!fsDirs.has(parent)) throw new ApiError(404, 'dir_not_found');
    if (!dirWritable(parent)) throw new ApiError(403, 'dir_not_writable');
    const child = parent === '/' ? `/${body.name}` : `${parent}/${body.name}`;
    if (fsDirs.has(child)) throw new ApiError(409, 'already_exists');
    fsDirs.add(child);
    return { path: child };
  }

  function handlePushSubscribe(body) {
    if (!pushEnabled) throw new ApiError(404, 'push_disabled');
    let endpoint = null;
    if (typeof body.endpoint === 'string') {
      try {
        const parsed = new URL(body.endpoint);
        if (parsed.protocol === 'https:') endpoint = body.endpoint;
      } catch {
        endpoint = null;
      }
    }
    const keys = body.keys;
    const validKeys =
      keys !== null &&
      typeof keys === 'object' &&
      !Array.isArray(keys) &&
      typeof keys.p256dh === 'string' &&
      keys.p256dh.length > 0 &&
      typeof keys.auth === 'string' &&
      keys.auth.length > 0;
    if (!endpoint || !validKeys) throw new ApiError(422, 'bad_subscription');
    const existing = subscriptions.find((item) => item.endpoint === endpoint);
    if (existing) {
      existing.keys = { p256dh: keys.p256dh, auth: keys.auth };
    } else {
      subscriptions.push({
        endpoint,
        keys: { p256dh: keys.p256dh, auth: keys.auth },
        added_at_ms: Date.now(),
      });
      while (subscriptions.length > 50) subscriptions.shift();
    }
  }

  function handlePushUnsubscribe(body) {
    if (typeof body.endpoint !== 'string') throw new ApiError(422, 'bad_subscription');
    subscriptions = subscriptions.filter((item) => item.endpoint !== body.endpoint);
  }

  function handlePushTest(body) {
    if (typeof body.endpoint !== 'string') throw new ApiError(422, 'bad_subscription');
    const found = subscriptions.find((item) => item.endpoint === body.endpoint);
    if (!found) throw new ApiError(404, 'subscription_not_found');
  }

  function handleLocationsCreate(body) {
    const name = validateLocationName(body.name);
    const icon = validateLocationIcon(body.icon);
    const locationPath = validateLocationPath(body.path);
    const makeDefault = body.is_default === true;
    if (makeDefault) {
      for (const location of locations) location.is_default = false;
    }
    const position =
      locations.length === 0 ? 0 : Math.max(...locations.map((location) => location.position)) + 1;
    const location = {
      id: nextLocationId,
      name,
      path: locationPath,
      icon,
      is_default: makeDefault || locations.length === 0,
      position,
    };
    nextLocationId += 1;
    locations.push(location);
    normalizePositions();
    emitLocations();
    return locationView(location);
  }

  function handleLocationPatch(location, body) {
    let nextName = location.name;
    let nextPath = location.path;
    let nextIcon = location.icon;
    if (Object.prototype.hasOwnProperty.call(body, 'name')) {
      nextName = validateLocationName(body.name, location.id);
    }
    if (Object.prototype.hasOwnProperty.call(body, 'path')) {
      nextPath = validateLocationPath(body.path, location.id);
    }
    if (Object.prototype.hasOwnProperty.call(body, 'icon')) {
      nextIcon = validateLocationIcon(body.icon);
    }
    location.name = nextName;
    location.path = nextPath;
    location.icon = nextIcon;
    if (body.is_default === true) {
      for (const item of locations) item.is_default = item.id === location.id;
    }
    emitLocations();
    return locationView(location);
  }

  function handleLocationDelete(location) {
    if (locations.length <= 1) throw new ApiError(409, 'last_location');
    const wasDefault = location.is_default;
    locations = locations.filter((item) => item.id !== location.id);
    normalizePositions();
    if (wasDefault && locations.length > 0) {
      const ordered = [...locations].sort((a, b) => a.position - b.position || a.id - b.id);
      for (const item of locations) item.is_default = item.id === ordered[0].id;
    }
    emitLocations();
  }

  function handleLocationsOrder(body) {
    const ids = body.ids;
    if (!Array.isArray(ids)) throw new ApiError(422, 'bad_order');
    const currentIds = locations.map((location) => location.id).sort((a, b) => a - b);
    if (ids.length !== currentIds.length) throw new ApiError(422, 'bad_order');
    const seen = new Set();
    for (const id of ids) {
      if (!Number.isSafeInteger(id) || seen.has(id)) throw new ApiError(422, 'bad_order');
      seen.add(id);
    }
    for (const id of currentIds) {
      if (!seen.has(id)) throw new ApiError(422, 'bad_order');
    }
    ids.forEach((id, index) => {
      const location = findLocation(id);
      if (location) location.position = index;
    });
    emitLocations();
    return { locations: orderedLocations() };
  }

  function handleDownloadList(searchParams) {
    const finished = [...downloads.values()]
      .filter((download) => download.status === 'completed' || download.status === 'failed')
      .sort((a, b) => (b.finished_at_ms ?? 0) - (a.finished_at_ms ?? 0) || b.id - a.id);
    let limit = 100;
    const limitParam = searchParams.get('limit');
    if (limitParam !== null && limitParam !== '') {
      if (!/^\d+$/.test(limitParam)) throw new ApiError(400, 'bad_request');
      limit = Number(limitParam);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200) {
        throw new ApiError(400, 'bad_request');
      }
    }
    let candidates = finished;
    const beforeIdParam = searchParams.get('before_id');
    if (beforeIdParam !== null && beforeIdParam !== '') {
      const beforeId = parsePositiveId(beforeIdParam);
      if (!beforeId) throw new ApiError(400, 'bad_request');
      const anchor = downloads.get(beforeId);
      if (!anchor || (anchor.status !== 'completed' && anchor.status !== 'failed')) {
        throw new ApiError(404, 'download_not_found');
      }
      const anchorTime = anchor.finished_at_ms ?? 0;
      candidates = finished.filter(
        (download) =>
          (download.finished_at_ms ?? 0) < anchorTime ||
          ((download.finished_at_ms ?? 0) === anchorTime && download.id < anchor.id),
      );
    }
    const page = candidates.slice(0, limit);
    return {
      downloads: page.map(publicDownload),
      has_more: candidates.length > limit,
    };
  }

  async function handleRequest(req, res) {
    const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = parsedUrl.pathname;
    const method = (req.method || 'GET').toUpperCase();
    const searchParams = parsedUrl.searchParams;

    res.on('close', () => {
      for (const client of [...sseClients]) {
        if (client.res === res) removeSseClient(client);
      }
    });

    if (pathname === '/__mock/reset' && method === 'POST') {
      const hasBody =
        Number(req.headers['content-length'] || 0) > 0 ||
        req.headers['transfer-encoding'] !== undefined;
      let body = {};
      if (hasBody) {
        const contentType = String(req.headers['content-type'] || '').toLowerCase();
        if (contentType.includes('application/json')) {
          body = await readJsonBody(req);
        } else {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const raw = Buffer.concat(chunks).toString('utf8').trim();
          if (raw !== '') {
            try {
              const parsed = JSON.parse(raw);
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) body = parsed;
            } catch {
              throw new ApiError(400, 'bad_json');
            }
          }
        }
      }
      const scenario = body.scenario === undefined ? 'populated' : body.scenario;
      if (typeof scenario !== 'string' || !SCENARIOS.has(scenario)) {
        throw new ApiError(400, 'bad_request');
      }
      resetState(scenario);
      if (sseClients.size > 0) broadcast('state', stateSnapshot());
      sendJson(res, 200, { ok: true, scenario });
      return;
    }

    if (pathname === '/__mock/engine' && method === 'POST') {
      const body = await readJsonBody(req);
      if (typeof body.state !== 'string' || !ENGINE_STATES.has(body.state)) {
        throw new ApiError(400, 'bad_request');
      }
      engineState = body.state;
      emitServer(true);
      sendJson(res, 200, { ok: true, state: engineState, server: serverInfo() });
      return;
    }

    if (pathname.startsWith('/api/') && method !== 'GET' && method !== 'HEAD') {
      const mediaType = String(req.headers['content-type'] || '')
        .toLowerCase()
        .split(';')[0]
        .trim();
      if (mediaType !== 'application/json') {
        throw new ApiError(403, 'bad_content_type');
      }
    }

    if (pathname === '/api/health' && method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        version: VERSION,
        engine_state: engineState,
      });
      return;
    }

    if (pathname === '/api/state' && method === 'GET') {
      sendJson(res, 200, stateSnapshot());
      return;
    }

    if (pathname === '/api/events' && method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      const client = { res, closed: false, keepAliveTimer: null };
      sseClients.add(client);
      writeSse(client, 'state', stateSnapshot());
      client.keepAliveTimer = setInterval(() => {
        if (client.closed) return;
        try {
          res.write(': keep-alive\n\n');
        } catch {
          removeSseClient(client);
        }
      }, keepAliveMs);
      if (typeof client.keepAliveTimer.unref === 'function') client.keepAliveTimer.unref();
      req.on('close', () => removeSseClient(client));
      return;
    }

    if (pathname === '/api/probes' && method === 'POST') {
      const body = await readJsonBody(req);
      sendJson(res, 200, handleCreateProbes(body));
      return;
    }

    if (pathname.startsWith('/api/probes/')) {
      const rest = pathname.slice('/api/probes/'.length);
      const parts = rest.split('/');
      const probeId = parsePositiveId(parts[0]);
      if (parts.length === 1 && method === 'GET') {
        if (!probeId) throw new ApiError(404, 'probe_not_found');
        const probe = probes.get(probeId);
        if (!probe) throw new ApiError(404, 'probe_not_found');
        sendJson(res, 200, publicProbe(probe));
        return;
      }
      if (parts.length === 2 && parts[1] === 'retry' && method === 'POST') {
        if (!probeId) throw new ApiError(404, 'probe_not_found');
        const probe = probes.get(probeId);
        if (!probe) throw new ApiError(404, 'probe_not_found');
        if (probe.status !== 'failed') throw new ApiError(409, 'probe_not_failed');
        probe.status = 'probing';
        probe.error = null;
        probe.started_at_ms = Date.now();
        probe.peers = probe.kind === 'magnet' ? 0 : null;
        probe.file_count = probe.kind === 'magnet' ? 0 : 1;
        probe.files = [];
        probe.duplicate_of = findUnfinishedDuplicate(probe.source);
        emitProbe(probe);
        scheduleProbeResolution(probe.id);
        sendJson(res, 200, publicProbe(probe));
        return;
      }
      if (parts.length === 1 && method === 'DELETE') {
        if (probeId) {
          const probe = probes.get(probeId);
          if (probe) {
            clearTimersFor(`probe:${probeId}`);
            probes.delete(probeId);
            probeMeta.delete(probeId);
            broadcast('probe_removed', { id: probeId });
          }
        }
        sendJson(res, 204);
        return;
      }
    }

    if (pathname === '/api/downloads' && method === 'POST') {
      const body = await readJsonBody(req);
      sendJson(res, 201, handleStartDownload(body));
      return;
    }

    if (pathname === '/api/downloads' && method === 'GET') {
      sendJson(res, 200, handleDownloadList(searchParams));
      return;
    }

    if (pathname === '/api/downloads/pause-all' && method === 'POST') {
      let affected = 0;
      for (const download of downloads.values()) {
        if (['queued', 'preparing', 'downloading'].includes(download.status)) {
          handlePauseDownload(download);
          affected += 1;
        }
      }
      sendJson(res, 200, { affected });
      return;
    }

    if (pathname === '/api/downloads/resume-all' && method === 'POST') {
      let affected = 0;
      for (const download of downloads.values()) {
        if (download.status === 'paused') {
          handleResumeDownload(download);
          affected += 1;
        }
      }
      sendJson(res, 200, { affected });
      return;
    }

    if (pathname === '/api/downloads/clear-finished' && method === 'POST') {
      let affected = 0;
      for (const download of [...downloads.values()]) {
        if (download.status === 'completed' || download.status === 'failed') {
          clearDownloadTransition(download.id);
          downloads.delete(download.id);
          downloadExtras.delete(download.id);
          lastDownloadEmit.delete(download.id);
          broadcast('download_removed', { id: download.id });
          affected += 1;
        }
      }
      emitServer(true);
      sendJson(res, 200, { affected });
      return;
    }

    if (pathname.startsWith('/api/downloads/')) {
      const rest = pathname.slice('/api/downloads/'.length);
      const parts = rest.split('/');
      const downloadId = parsePositiveId(parts[0]);
      if (parts.length === 1 && method === 'GET') {
        if (!downloadId) throw new ApiError(404, 'download_not_found');
        const download = downloads.get(downloadId);
        if (!download) throw new ApiError(404, 'download_not_found');
        sendJson(res, 200, downloadDetail(download));
        return;
      }
      if (parts.length === 2 && parts[1] === 'pause' && method === 'POST') {
        if (!downloadId) throw new ApiError(404, 'download_not_found');
        const download = downloads.get(downloadId);
        if (!download) throw new ApiError(404, 'download_not_found');
        sendJson(res, 200, handlePauseDownload(download));
        return;
      }
      if (parts.length === 2 && parts[1] === 'resume' && method === 'POST') {
        if (!downloadId) throw new ApiError(404, 'download_not_found');
        const download = downloads.get(downloadId);
        if (!download) throw new ApiError(404, 'download_not_found');
        sendJson(res, 200, handleResumeDownload(download));
        return;
      }
      if (parts.length === 2 && parts[1] === 'retry' && method === 'POST') {
        if (!downloadId) throw new ApiError(404, 'download_not_found');
        const download = downloads.get(downloadId);
        if (!download) throw new ApiError(404, 'download_not_found');
        sendJson(res, 200, handleRetryDownload(download));
        return;
      }
      if (parts.length === 1 && method === 'DELETE') {
        if (!downloadId) throw new ApiError(404, 'download_not_found');
        const deleteFiles = searchParams.get('delete_files');
        if (deleteFiles === null) throw new ApiError(422, 'missing_parameter');
        if (deleteFiles !== 'true' && deleteFiles !== 'false') {
          throw new ApiError(400, 'bad_request');
        }
        const download = downloads.get(downloadId);
        if (!download) throw new ApiError(404, 'download_not_found');
        clearDownloadTransition(download.id);
        downloads.delete(download.id);
        downloadExtras.delete(download.id);
        lastDownloadEmit.delete(download.id);
        broadcast('download_removed', { id: download.id });
        emitServer(true);
        sendJson(res, 204);
        return;
      }
    }

    if (pathname === '/api/locations' && method === 'GET') {
      sendJson(res, 200, { locations: orderedLocations() });
      return;
    }

    if (pathname === '/api/locations' && method === 'POST') {
      const body = await readJsonBody(req);
      sendJson(res, 201, handleLocationsCreate(body));
      return;
    }

    if (pathname === '/api/locations/order' && method === 'PUT') {
      const body = await readJsonBody(req);
      sendJson(res, 200, handleLocationsOrder(body));
      return;
    }

    if (pathname.startsWith('/api/locations/')) {
      const rest = pathname.slice('/api/locations/'.length);
      const locationId = parsePositiveId(rest);
      if (locationId && method === 'PATCH') {
        const location = findLocation(locationId);
        if (!location) throw new ApiError(404, 'location_not_found');
        const body = await readJsonBody(req);
        sendJson(res, 200, handleLocationPatch(location, body));
        return;
      }
      if (locationId && method === 'DELETE') {
        const location = findLocation(locationId);
        if (!location) throw new ApiError(404, 'location_not_found');
        handleLocationDelete(location);
        sendJson(res, 204);
        return;
      }
    }

    if (pathname === '/api/fs/list' && method === 'GET') {
      sendJson(res, 200, handleFsList(searchParams));
      return;
    }

    if (pathname === '/api/fs/mkdir' && method === 'POST') {
      const body = await readJsonBody(req);
      sendJson(res, 201, handleMkdir(body));
      return;
    }

    if (pathname === '/api/push/subscribe' && method === 'POST') {
      const body = await readJsonBody(req);
      handlePushSubscribe(body);
      sendJson(res, 204);
      return;
    }

    if (pathname === '/api/push/unsubscribe' && method === 'POST') {
      const body = await readJsonBody(req);
      handlePushUnsubscribe(body);
      sendJson(res, 204);
      return;
    }

    if (pathname === '/api/push/test' && method === 'POST') {
      const body = await readJsonBody(req);
      handlePushTest(body);
      sendJson(res, 202, { ok: true });
      return;
    }

    throw new ApiError(404, 'not_found');
  }

  resetState(options.scenario || 'populated');

  async function start() {
    if (listening && httpServer) return { port: boundPort, url: boundUrl };
    if (!Number.isInteger(requestedPort) || requestedPort < 0 || requestedPort > 65535) {
      throw new Error(`Invalid mock port: ${requestedPort}`);
    }
    httpServer = http.createServer((req, res) => {
      handleRequest(req, res).catch((error) => {
        if (res.headersSent) {
          res.end();
          return;
        }
        if (error instanceof ApiError) {
          sendError(res, error);
          return;
        }
        sendError(res, new ApiError(500, 'internal'));
      });
    });
    httpServer.keepAliveTimeout = 5000;
    await new Promise((resolve, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(requestedPort, host, () => {
        httpServer.removeListener('error', reject);
        resolve();
      });
    });
    const address = httpServer.address();
    boundPort = typeof address === 'object' && address ? address.port : requestedPort;
    boundUrl = `http://${host}:${boundPort}`;
    listening = true;
    startTickTimer();
    return { port: boundPort, url: boundUrl };
  }

  async function close() {
    stopTickTimer();
    clearAllEntityTimers();
    for (const client of [...sseClients]) {
      removeSseClient(client);
      try {
        client.res.end();
      } catch {
        // ignore closed connections
      }
    }
    sseClients.clear();
    const serverToClose = httpServer;
    httpServer = null;
    listening = false;
    boundPort = null;
    boundUrl = null;
    if (!serverToClose) return;
    await new Promise((resolve) => {
      serverToClose.close(() => resolve());
      if (typeof serverToClose.closeAllConnections === 'function') {
        serverToClose.closeAllConnections();
      }
    });
  }

  return {
    start,
    listen: start,
    close,
    reset: () => resetState(options.scenario || 'populated'),
    get port() {
      return boundPort;
    },
    get url() {
      return boundUrl;
    },
    get httpServer() {
      return httpServer;
    },
  };
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const mock = createMockServer();
  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      await mock.close();
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  mock
    .start()
    .then(({ url }) => {
      process.stdout.write(`MOCK_LISTENING ${url}\n`);
    })
    .catch((error) => {
      process.stderr.write(
        `MOCK_ERROR ${error instanceof Error ? error.message : String(error)}\n`,
      );
      process.exit(1);
    });
}
