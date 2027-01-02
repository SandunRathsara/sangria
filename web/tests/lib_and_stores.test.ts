import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  api,
  createTorrentProbe,
  deleteDownload,
  deleteProbe,
  getState,
  listDownloadHistory,
  listFs,
  pauseDownload,
  reorderQueue,
  startDownload,
  updateLocation,
  updateSettings,
} from '../src/lib/api/client';
import {
  EventsClient,
  reconnectDelayMs,
  type EventSourceConstructor,
  type EventSourceLike,
} from '../src/lib/api/events';
import type { Download, Location, Probe, ServerInfo, StateSnapshot } from '../src/lib/api/types';
import {
  formatBytes,
  formatDayHeading,
  formatDetailDateTime,
  formatDuration,
  formatElapsed,
  formatFinishTime,
  formatPercent,
  formatSpeed,
  formatTimeLeft,
} from '../src/lib/format';
import { parseClipboardLinks, parseLinkBatch, percentDecode, validateLink } from '../src/lib/links';
import { ConnectionStore } from '../src/lib/stores/connection.svelte';
import { DownloadsStore } from '../src/lib/stores/downloads.svelte';
import { LocationsStore } from '../src/lib/stores/locations.svelte';
import { ProbesStore } from '../src/lib/stores/probes.svelte';
import { ServerStore } from '../src/lib/stores/server.svelte';
import { ToastsStore } from '../src/lib/stores/toasts.svelte';

const fixturesDir = path.resolve(import.meta.dirname, '..', '..', 'fixtures');

function readFixture<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(fixturesDir, name), 'utf8')) as T;
}

function makeDownload(overrides: Partial<Download> & Pick<Download, 'id'>): Download {
  return {
    kind: 'http',
    source: 'https://example.org/file.bin',
    name: 'file.bin',
    dir: '/home/sam/Downloads',
    path: null,
    location_id: 1,
    location_name: 'Downloads',
    status: 'downloading',
    total_bytes: 1000,
    completed_bytes: 0,
    speed_bps: 0,
    eta_seconds: null,
    connections: 1,
    seeders: null,
    file_count: 1,
    error: null,
    added_at_ms: 1000,
    started_at_ms: 1500,
    finished_at_ms: null,
    ...overrides,
  };
}

function makeServer(overrides: Partial<ServerInfo> = {}): ServerInfo {
  return {
    version: '1.0.0',
    host_name: 'homeserver',
    engine: { state: 'running', version: '1.37.0' },
    push: { enabled: true, public_key: null },
    home_dir: '/home/sam',
    speed_bps: 0,
    active_count: 0,
    completed_total: 0,
    failed_total: 0,
    ...overrides,
  };
}

function makeLocation(overrides: Partial<Location> & Pick<Location, 'id'>): Location {
  return {
    name: 'Downloads',
    path: '/home/sam/Downloads',
    icon: 'download',
    is_default: true,
    position: 0,
    available: true,
    ...overrides,
  };
}

function makeState(overrides: Partial<StateSnapshot> = {}): StateSnapshot {
  return {
    server: makeServer(),
    downloads: [],
    locations: [makeLocation({ id: 1 })],
    probes: [],
    ...overrides,
  };
}

function makeResponse(status: number, body?: unknown): Response {
  const text = body === undefined ? '' : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    text: async () => text,
    json: async () => JSON.parse(text),
  } as unknown as Response;
}

class FakeEventSource implements EventSourceLike {
  static instances: FakeEventSource[] = [];
  readonly url: string;
  onerror: ((event: Event) => void) | null = null;
  closed = false;
  private listeners = new Map<string, Array<(event: MessageEvent) => void>>();

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  close(): void {
    this.closed = true;
  }

  emit(type: string, payload: unknown): void {
    const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const event = { data } as MessageEvent;
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  fail(): void {
    this.onerror?.(new Event('error'));
  }
}

describe('links_all_fixture_vectors', () => {
  interface LineVector {
    input: string;
    valid: boolean;
    kind: string | null;
    host: string | null;
    name: string | null;
    total_bytes: number | null;
    reason: string | null;
  }
  interface ClipboardVector {
    name: string;
    text: string;
    accepted: boolean;
    count: number;
  }
  const fixture = readFixture<{
    line_vectors: LineVector[];
    clipboard_vectors: ClipboardVector[];
  }>('links.json');

  it('matches every line vector in fixtures/links.json', () => {
    expect(fixture.line_vectors.length).toBeGreaterThanOrEqual(60);
    for (const vector of fixture.line_vectors) {
      const result = validateLink(vector.input);
      if (vector.valid) {
        expect(result.valid, vector.input).toBe(true);
        if (result.valid) {
          expect(result.kind, vector.input).toBe(vector.kind);
          expect(result.host, vector.input).toBe(vector.host);
          expect(result.name, vector.input).toBe(vector.name);
          expect(result.total_bytes, vector.input).toBe(vector.total_bytes);
          expect(result.source, vector.input).toBe(vector.input.trim());
        }
      } else {
        expect(result.valid, vector.input).toBe(false);
        if (!result.valid) {
          expect(result.reason, vector.input).toBe(vector.reason);
        }
      }
    }
  });

  it('matches every clipboard vector in fixtures/links.json', () => {
    for (const vector of fixture.clipboard_vectors) {
      const result = parseClipboardLinks(vector.text);
      if (vector.accepted) {
        expect(result, vector.name).not.toBeNull();
        const count = (result ?? '').split('\n').filter((line) => line.trim().length > 0).length;
        expect(count, vector.name).toBe(vector.count);
      } else {
        expect(result, vector.name).toBeNull();
      }
    }
  });

  it('parses batches with dedupe, line numbers and the 50-line limit', () => {
    const batch = parseLinkBatch(
      'https://example.org/a.zip\n\nnot a link\nhttps://example.org/a.zip\n',
    );
    expect(batch.tooMany).toBe(false);
    expect(batch.valid).toHaveLength(1);
    expect(batch.rejected).toEqual([{ line: 3, text: 'not a link', reason: 'not_a_link' }]);

    const tooManyText = Array.from(
      { length: 51 },
      (_, i) => `https://example.org/file-${i}.bin`,
    ).join('\n');
    const tooMany = parseLinkBatch(tooManyText);
    expect(tooMany.tooMany).toBe(true);
    expect(tooMany.valid).toHaveLength(50);
  });

  it('percent-decodes safely with plus handling', () => {
    expect(percentDecode('My%20Album%20%28FLAC%29')).toBe('My Album (FLAC)');
    expect(percentDecode('Linux+Live+ISO', true)).toBe('Linux Live ISO');
    expect(percentDecode('a+b')).toBe('a+b');
    expect(percentDecode('bad%ZZescape')).toBe('bad%ZZescape');
    expect(percentDecode('%2B')).toBe('+');
    expect(percentDecode('%C3%A9')).toBe('é');
  });
});

describe('formatters_cover_all_spec_rules', () => {
  const NBSP = '\u00A0';

  it('formats binary sizes and speeds with no-break spaces', () => {
    expect(formatBytes(512)).toBe(`512${NBSP}B`);
    expect(formatBytes(4.2 * 1024)).toBe(`4.2${NBSP}KiB`);
    expect(formatBytes(412.6 * 1024 * 1024)).toBe(`412.6${NBSP}MiB`);
    expect(formatBytes(1.4 * 1024 * 1024 * 1024)).toBe(`1.4${NBSP}GiB`);
    expect(formatBytes(2 * 1024 ** 4)).toBe(`2.0${NBSP}TiB`);
    expect(formatBytes(0)).toBe(`0${NBSP}B`);
    expect(formatSpeed(0)).toBe(`0${NBSP}B/s`);
    expect(formatSpeed(18.4 * 1024 * 1024)).toBe(`18.4${NBSP}MiB/s`);
  });

  it('rounds percent down and only shows 100% when completed', () => {
    expect(formatPercent(642, 1000, 'downloading')).toBe('64%');
    expect(formatPercent(642, 1000, 'downloading', true)).toBe('64.2%');
    expect(formatPercent(1000, 1000, 'downloading')).toBe('99%');
    expect(formatPercent(1000, 1000, 'downloading', true)).toBe('99.9%');
    expect(formatPercent(1000, 1000, 'completed')).toBe('100%');
    expect(formatPercent(1000, 1000, 'completed', true)).toBe('100%');
    expect(formatPercent(0, null, 'downloading')).toBe('0%');
    expect(formatPercent(0, null, 'completed')).toBe('100%');
  });

  it('formats durations and time left across all ranges', () => {
    expect(formatDuration(9.2)).toBe(`10${NBSP}s`);
    expect(formatDuration(59.1)).toBe(`60${NBSP}s`);
    expect(formatTimeLeft(9)).toBe(`9${NBSP}s left`);
    expect(formatDuration(60)).toBe(`1${NBSP}min`);
    expect(formatTimeLeft(180)).toBe(`3${NBSP}min left`);
    expect(formatDuration(4320)).toBe(`1${NBSP}h 12${NBSP}min`);
    expect(formatTimeLeft(4320)).toBe(`1${NBSP}h 12${NBSP}min left`);
    expect(formatDuration(7200)).toBe(`2${NBSP}h`);
    expect(formatTimeLeft(7200)).toBe(`2${NBSP}h left`);
    expect(formatDuration(2 * 86400 + 4 * 3600)).toBe(`2${NBSP}d 4${NBSP}h`);
    expect(formatTimeLeft(2 * 86400 + 4 * 3600)).toBe(`2${NBSP}d 4${NBSP}h left`);
    expect(formatDuration(2 * 86400)).toBe(`2${NBSP}d`);
    expect(formatDuration(7 * 86400)).toBe('More than a week');
    expect(formatTimeLeft(7 * 86400)).toBe('More than a week');
    expect(formatTimeLeft(7 * 86400)).not.toContain('left');
  });

  it('formats elapsed time and localised dates/times', () => {
    expect(formatElapsed(34_000)).toBe('0:34');
    expect(formatElapsed(3_727_000)).toBe('1:02:07');
    expect(formatElapsed(0)).toBe('0:00');

    const now = new Date(2026, 11, 29, 18, 0, 0).getTime();
    const today = new Date(2026, 11, 29, 14, 31, 0).getTime();
    const yesterday = new Date(2026, 11, 28, 21, 5, 0).getTime();
    const earlier = new Date(2026, 6, 5, 16, 12, 0).getTime();
    const lastYear = new Date(2025, 11, 27, 16, 12, 0).getTime();

    expect(formatDayHeading(today, now)).toBe('Today');
    expect(formatDayHeading(yesterday, now)).toBe('Yesterday');
    const earlierHeading = new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date(earlier));
    expect(formatDayHeading(earlier, now)).toBe(earlierHeading);
    const lastYearHeading = new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(lastYear));
    expect(formatDayHeading(lastYear, now)).toBe(lastYearHeading);

    const timeFormatter = new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    expect(formatFinishTime(today)).toBe(timeFormatter.format(new Date(today)));
    expect(formatDetailDateTime(today, now)).toBe(
      `Today, ${timeFormatter.format(new Date(today))}`,
    );
    expect(formatDetailDateTime(yesterday, now)).toBe(
      `Yesterday, ${timeFormatter.format(new Date(yesterday))}`,
    );
    const earlierDetail = new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(earlier));
    expect(formatDetailDateTime(earlier, now)).toBe(earlierDetail);
  });
});

describe('api_client_sends_json_headers_and_parses_errors', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends JSON content type and {} body on every non-GET request', async () => {
    const fetchMock = vi.fn(async () => makeResponse(200, makeDownload({ id: 42 })));
    vi.stubGlobal('fetch', fetchMock);

    await pauseDownload(42);
    expect(fetchMock).toHaveBeenCalledWith('/api/downloads/42/pause', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    fetchMock.mockResolvedValueOnce(makeResponse(204));
    await deleteProbe(7);
    expect(fetchMock).toHaveBeenLastCalledWith('/api/probes/7', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    fetchMock.mockResolvedValueOnce(makeResponse(204));
    await deleteDownload(42, true);
    expect(fetchMock).toHaveBeenLastCalledWith('/api/downloads/42?delete_files=true', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    fetchMock.mockResolvedValueOnce(makeResponse(200, makeLocation({ id: 3 })));
    await updateLocation(3, { name: 'Movies' });
    expect(fetchMock).toHaveBeenLastCalledWith('/api/locations/3', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Movies' }),
    });

    fetchMock.mockResolvedValueOnce(makeResponse(201, makeDownload({ id: 9 })));
    await startDownload({ probe_id: 7, location_id: 1, dir: null, name: null });
    expect(fetchMock).toHaveBeenLastCalledWith('/api/downloads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ probe_id: 7, location_id: 1, dir: null, name: null }),
    });

    fetchMock.mockResolvedValueOnce(makeResponse(200, makeState()));
    await getState();
    expect(fetchMock).toHaveBeenLastCalledWith('/api/state', {
      method: 'GET',
      headers: {},
    });

    fetchMock.mockResolvedValueOnce(makeResponse(200, { downloads: [], has_more: false }));
    await listDownloadHistory({ before_id: 10, limit: 50 });
    expect(fetchMock).toHaveBeenLastCalledWith('/api/downloads?before_id=10&limit=50', {
      method: 'GET',
      headers: {},
    });

    fetchMock.mockResolvedValueOnce(makeResponse(200, readFixture('fs_list.json')));
    await listFs({ path: '/home/sam', hidden: true });
    expect(fetchMock).toHaveBeenLastCalledWith('/api/fs/list?path=%2Fhome%2Fsam&hidden=true', {
      method: 'GET',
      headers: {},
    });
  });

  it('parses ApiError envelopes and exposes the api object', async () => {
    const fetchMock = vi.fn(async () =>
      makeResponse(422, {
        error: {
          code: 'dir_unavailable',
          message: 'The folder /mnt/media is not writable.',
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    expect(typeof api.startDownload).toBe('function');
    let caught: unknown;
    try {
      await pauseDownload(5);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiError);
    const apiError = caught as ApiError;
    expect(apiError.status).toBe(422);
    expect(apiError.code).toBe('dir_unavailable');
    expect(apiError.apiMessage).toBe('The folder /mnt/media is not writable.');
    expect(apiError.message).toBe('The folder /mnt/media is not writable.');
  });

  it('covers torrent probes, queue reordering, settings and start options', async () => {
    const fetchMock = vi.fn(async () =>
      makeResponse(200, {
        id: 9,
        status: 'ready',
        kind: 'torrent',
        source: 'ubuntu.torrent',
        host: null,
        name: 'ubuntu',
        total_bytes: 1024,
        file_count: 2,
        files: [
          { index: 1, path: 'ubuntu/one.bin', total_bytes: 512 },
          { index: 2, path: 'ubuntu/two.bin', total_bytes: 512 },
        ],
        peers: null,
        started_at_ms: 1000,
        error: null,
        duplicate_of: null,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const torrentRequest = { filename: 'ubuntu.torrent', torrent_base64: 'ZA==' };
    const probe = await createTorrentProbe(torrentRequest);
    expect(probe.kind).toBe('torrent');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/probes/torrent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(torrentRequest),
    });
    expect(typeof api.createTorrentProbe).toBe('function');

    fetchMock.mockResolvedValueOnce(
      makeResponse(200, makeDownload({ id: 40, status: 'queued', queue_position: 0 })),
    );
    const queued = await reorderQueue(40, 'top');
    expect(queued.queue_position).toBe(0);
    expect(fetchMock).toHaveBeenLastCalledWith('/api/downloads/40/queue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'top' }),
    });
    expect(typeof api.reorderQueue).toBe('function');

    fetchMock.mockResolvedValueOnce(
      makeResponse(
        200,
        makeServer({
          max_overall_download_limit_bps: 2097152,
          default_download_limit_bps: 0,
        }),
      ),
    );
    const updated = await updateSettings({ max_overall_download_limit_bps: 2097152 });
    expect(updated.max_overall_download_limit_bps).toBe(2097152);
    expect(fetchMock).toHaveBeenLastCalledWith('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ max_overall_download_limit_bps: 2097152 }),
    });
    expect(typeof api.updateSettings).toBe('function');

    fetchMock.mockResolvedValueOnce(makeResponse(201, makeDownload({ id: 50 })));
    await startDownload({
      probe_id: 7,
      location_id: 1,
      dir: null,
      name: null,
      select_files: [1, 3],
      ignore_space_check: true,
    });
    expect(fetchMock).toHaveBeenLastCalledWith('/api/downloads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        probe_id: 7,
        location_id: 1,
        dir: null,
        name: null,
        select_files: [1, 3],
        ignore_space_check: true,
      }),
    });
  });

  it('preserves insufficient_space detail bytes on ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        makeResponse(422, {
          error: {
            code: 'insufficient_space',
            message: 'Not enough free disk space in the target folder.',
            needed_bytes: 5368709120,
            available_bytes: 1073741824,
          },
        }),
      ),
    );
    let caught: unknown;
    try {
      await startDownload({ probe_id: 7, location_id: 1, dir: null, name: null });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiError);
    const apiError = caught as ApiError;
    expect(apiError.status).toBe(422);
    expect(apiError.code).toBe('insufficient_space');
    expect(apiError.needed_bytes).toBe(5368709120);
    expect(apiError.available_bytes).toBe(1073741824);
  });
});

describe('downloads_store_ordering_upsert_and_monotonic_progress', () => {
  it('orders unfinished newest added first, then finished newest finished first', () => {
    const store = new DownloadsStore();
    store.replaceAll([
      makeDownload({ id: 2, status: 'completed', added_at_ms: 200, finished_at_ms: 500 }),
      makeDownload({ id: 1, status: 'queued', added_at_ms: 100 }),
      makeDownload({ id: 4, status: 'failed', added_at_ms: 400, finished_at_ms: 700 }),
      makeDownload({ id: 3, status: 'downloading', added_at_ms: 300 }),
    ]);
    expect(store.hasLoaded).toBe(true);
    expect(store.items.map((dl) => dl.id)).toEqual([3, 1, 4, 2]);

    const previous = store.upsert(
      makeDownload({ id: 3, status: 'downloading', added_at_ms: 300, completed_bytes: 400 }),
    );
    expect(previous).toBe('downloading');
    expect(store.items.map((dl) => dl.id)).toEqual([3, 1, 4, 2]);

    const newId = store.upsert(makeDownload({ id: 5, status: 'preparing', added_at_ms: 250 }));
    expect(newId).toBeNull();
    expect(store.items.map((dl) => dl.id)).toEqual([3, 5, 1, 4, 2]);

    store.remove(5);
    expect(store.items.map((dl) => dl.id)).toEqual([3, 1, 4, 2]);

    store.appendHistory(
      [makeDownload({ id: 6, status: 'completed', added_at_ms: 50, finished_at_ms: 400 })],
      true,
    );
    expect(store.hasMoreHistory).toBe(true);
    expect(store.items.map((dl) => dl.id)).toEqual([3, 1, 4, 2, 6]);

    store.reset();
    expect(store.items).toEqual([]);
    expect(store.hasLoaded).toBe(false);
  });

  it('clamps completed_bytes while downloading so progress never moves backwards', () => {
    const store = new DownloadsStore();
    store.replaceAll([]);
    store.upsert(
      makeDownload({ id: 10, status: 'downloading', total_bytes: 1000, completed_bytes: 400 }),
    );
    expect(store.highWaterPercent[10]).toBe(40);

    const previous = store.upsert(
      makeDownload({ id: 10, status: 'downloading', total_bytes: 1000, completed_bytes: 300 }),
    );
    expect(previous).toBe('downloading');
    expect(store.items[0].completed_bytes).toBeGreaterThanOrEqual(400);
    expect(store.highWaterPercent[10]).toBeGreaterThanOrEqual(40);

    store.upsert(
      makeDownload({ id: 10, status: 'downloading', total_bytes: 1000, completed_bytes: 450 }),
    );
    expect(store.items[0].completed_bytes).toBe(450);
    expect(store.highWaterPercent[10]).toBe(45);

    const prevComplete = store.upsert(
      makeDownload({
        id: 10,
        status: 'completed',
        total_bytes: 1000,
        completed_bytes: 1000,
        finished_at_ms: 2000,
      }),
    );
    expect(prevComplete).toBe('downloading');
    expect(store.justCompletedIds).toContain(10);
  });

  it('preserves queue_position, stalled and stalled_since_ms', () => {
    const store = new DownloadsStore();
    store.replaceAll([
      makeDownload({ id: 1, status: 'queued', queue_position: 0 }),
      makeDownload({ id: 2, status: 'queued', queue_position: 1 }),
      makeDownload({
        id: 3,
        status: 'downloading',
        stalled: true,
        stalled_since_ms: 1234,
      }),
    ]);
    expect(store.items.find((dl) => dl.id === 1)?.queue_position).toBe(0);
    expect(store.items.find((dl) => dl.id === 2)?.queue_position).toBe(1);
    expect(store.items.find((dl) => dl.id === 3)?.stalled).toBe(true);
    expect(store.items.find((dl) => dl.id === 3)?.stalled_since_ms).toBe(1234);

    store.upsert(makeDownload({ id: 2, status: 'queued', queue_position: 0 }));
    expect(store.items.find((dl) => dl.id === 2)?.queue_position).toBe(0);

    store.upsert({ ...makeDownload({ id: 3, status: 'downloading' }), stalled: false });
    expect(store.items.find((dl) => dl.id === 3)?.stalled).toBe(false);
    expect(store.items.find((dl) => dl.id === 3)?.stalled_since_ms).toBeNull();

    store.upsert(
      makeDownload({
        id: 3,
        status: 'downloading',
        stalled: true,
        stalled_since_ms: 1500,
      }),
    );
    expect(store.items.find((dl) => dl.id === 3)?.stalled).toBe(true);
    expect(store.items.find((dl) => dl.id === 3)?.stalled_since_ms).toBe(1500);

    store.upsert(makeDownload({ id: 1, status: 'paused' }));
    expect(store.items.find((dl) => dl.id === 1)?.queue_position).toBeNull();
  });
});

describe('server_and_probe_store_v040_fields', () => {
  it('exposes speed limit fields defaulting to zero', () => {
    const store = new ServerStore();
    expect(store.max_overall_download_limit_bps).toBe(0);
    expect(store.default_download_limit_bps).toBe(0);

    store.replace(makeServer());
    expect(store.info?.max_overall_download_limit_bps).toBe(0);
    expect(store.info?.default_download_limit_bps).toBe(0);
    expect(store.max_overall_download_limit_bps).toBe(0);
    expect(store.default_download_limit_bps).toBe(0);

    store.replace(
      makeServer({
        max_overall_download_limit_bps: 2097152,
        default_download_limit_bps: 524288,
      }),
    );
    expect(store.max_overall_download_limit_bps).toBe(2097152);
    expect(store.default_download_limit_bps).toBe(524288);
    expect(store.maxOverallDownloadLimitBps).toBe(2097152);
    expect(store.defaultDownloadLimitBps).toBe(524288);

    store.replace(
      makeServer({
        max_overall_download_limit_bps: 0,
        default_download_limit_bps: 0,
      }),
    );
    expect(store.max_overall_download_limit_bps).toBe(0);

    store.reset();
    expect(store.info).toBeNull();
    expect(store.max_overall_download_limit_bps).toBe(0);
    expect(store.default_download_limit_bps).toBe(0);
  });

  it('upserts a single probe response in place or appends when new', () => {
    const store = new ProbesStore();
    const probing: Probe = {
      id: 3,
      status: 'probing',
      kind: 'magnet',
      source: 'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567',
      host: null,
      name: 'Album',
      total_bytes: null,
      file_count: 0,
      files: [],
      peers: 0,
      started_at_ms: 1000,
      error: null,
      duplicate_of: null,
    };
    store.replaceAll([probing]);
    const torrent: Probe = {
      id: 9,
      status: 'ready',
      kind: 'torrent',
      source: 'ubuntu.torrent',
      host: null,
      name: 'ubuntu',
      total_bytes: 1024,
      file_count: 2,
      files: [
        { index: 1, path: 'ubuntu/one.bin', total_bytes: 512 },
        { index: 2, path: 'ubuntu/two.bin', total_bytes: 512 },
      ],
      peers: null,
      started_at_ms: 2000,
      error: null,
      duplicate_of: null,
    };
    store.upsert(torrent);
    expect(store.items.map((probe) => probe.id)).toEqual([3, 9]);
    expect(store.get(9)?.kind).toBe('torrent');
    expect(store.get(9)?.files).toHaveLength(2);

    const updated: Probe = { ...torrent, status: 'failed', error: null };
    store.upsert(updated);
    expect(store.items.map((probe) => probe.id)).toEqual([3, 9]);
    expect(store.get(9)?.status).toBe('failed');

    store.remove(3);
    expect(store.items.map((probe) => probe.id)).toEqual([9]);
  });
});

describe('events_sse_lifecycle_toasts_and_polling_fallback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeEventSource.instances = [];
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('applies state, toasts transitions, backs off and falls back to polling', async () => {
    expect([
      reconnectDelayMs(1),
      reconnectDelayMs(2),
      reconnectDelayMs(3),
      reconnectDelayMs(4),
      reconnectDelayMs(5),
      reconnectDelayMs(6),
    ]).toEqual([1000, 2000, 4000, 8000, 15000, 15000]);

    const connection = new ConnectionStore();
    const downloads = new DownloadsStore();
    const probes = new ProbesStore();
    const locations = new LocationsStore();
    const server = new ServerStore();
    const toasts = new ToastsStore();
    const pollState = makeState({
      server: makeServer({ version: 'polled' }),
      downloads: [makeDownload({ id: 1, status: 'downloading', completed_bytes: 100 })],
    });
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      if (input !== '/api/state' || init?.method !== 'GET') {
        return makeResponse(400, {
          error: { code: 'bad_request', message: 'unexpected poll request' },
        });
      }
      return makeResponse(200, pollState);
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new EventsClient({
      eventSource: FakeEventSource as unknown as EventSourceConstructor,
      fetch: fetchMock as unknown as typeof fetch,
      setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
      clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
      connection,
      downloads,
      probes,
      locations,
      server,
      toasts,
    });

    client.start();
    expect(FakeEventSource.instances).toHaveLength(1);
    const first = FakeEventSource.instances[0];
    expect(first.url).toBe('/api/events');

    const probe: Probe = {
      id: 7,
      status: 'ready',
      kind: 'magnet',
      source: 'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567',
      host: null,
      name: 'Some Name',
      total_bytes: 1000,
      file_count: 1,
      files: [],
      peers: 3,
      started_at_ms: 1000,
      error: null,
      duplicate_of: null,
    };

    first.emit(
      'state',
      makeState({
        server: makeServer({ completed_total: 5 }),
        downloads: [
          makeDownload({
            id: 1,
            name: 'one.bin',
            status: 'downloading',
            completed_bytes: 100,
          }),
          makeDownload({
            id: 2,
            name: 'two.bin',
            status: 'downloading',
            completed_bytes: 50,
          }),
          makeDownload({
            id: 3,
            name: 'three.bin',
            status: 'downloading',
            completed_bytes: 10,
          }),
        ],
        probes: [probe],
        locations: [makeLocation({ id: 1 })],
      }),
    );
    expect(server.info?.version).toBe('1.0.0');
    expect(downloads.items).toHaveLength(3);
    expect(downloads.hasMoreHistory).toBe(true);
    expect(probes.items).toHaveLength(1);
    expect(locations.items).toHaveLength(1);
    expect(connection.status).toBe('connected');
    expect(connection.hasConnectedOnce).toBe(true);
    expect(toasts.toasts).toHaveLength(0);

    first.emit('unknown_event', { anything: true });
    first.emit('download', makeDownload({ id: 1, name: 'one.bin', completed_bytes: 200 }));
    expect(downloads.items.find((dl) => dl.id === 1)?.completed_bytes).toBe(200);
    expect(toasts.toasts).toHaveLength(0);

    first.emit(
      'download',
      makeDownload({
        id: 1,
        name: 'one.bin',
        status: 'completed',
        completed_bytes: 1000,
        finished_at_ms: 5000,
      }),
    );
    expect(toasts.toasts).toHaveLength(1);
    expect(toasts.toasts[0].tone).toBe('success');
    expect(toasts.toasts[0].title).toBe('Download complete');
    expect(toasts.toasts[0].detail).toContain('one.bin');

    first.emit(
      'download',
      makeDownload({
        id: 2,
        name: 'two.bin',
        status: 'failed',
        error: { code: 'network', message: 'Could not reach the server.', aria2_code: 6 },
        finished_at_ms: 6000,
      }),
    );
    expect(toasts.toasts).toHaveLength(2);
    expect(toasts.toasts[1].tone).toBe('danger');
    expect(toasts.toasts[1].title).toBe('Download failed');

    toasts.setActiveDetailId(3);
    first.emit(
      'download',
      makeDownload({
        id: 3,
        name: 'three.bin',
        status: 'completed',
        completed_bytes: 1000,
        finished_at_ms: 7000,
      }),
    );
    expect(toasts.toasts).toHaveLength(2);
    toasts.setActiveDetailId(null);
    toasts.clear();

    first.fail();
    expect(first.closed).toBe(true);
    expect(connection.status).toBe('reconnecting');
    await vi.advanceTimersByTimeAsync(999);
    expect(FakeEventSource.instances).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeEventSource.instances).toHaveLength(2);

    const second = FakeEventSource.instances[1];
    second.fail();
    await vi.advanceTimersByTimeAsync(1999);
    expect(FakeEventSource.instances).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeEventSource.instances).toHaveLength(3);

    const third = FakeEventSource.instances[2];
    third.fail();
    expect(client.isPolling).toBe(true);
    expect(client.failureCount).toBe(3);

    await vi.advanceTimersByTimeAsync(2000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/state');
    expect(server.info?.version).toBe('polled');
    expect(toasts.toasts.some((toast) => toast.title === 'Connected again')).toBe(true);

    await vi.advanceTimersByTimeAsync(2000);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(26000);
    expect(FakeEventSource.instances).toHaveLength(4);
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(10);

    const fourth = FakeEventSource.instances[3];
    fourth.emit(
      'state',
      makeState({
        server: makeServer({ version: 'recovered' }),
        downloads: [makeDownload({ id: 42, status: 'downloading' })],
      }),
    );
    expect(client.isPolling).toBe(false);
    expect(client.failureCount).toBe(0);
    expect(connection.status).toBe('connected');
    expect(server.info?.version).toBe('recovered');

    const fetchCountAfterRecovery = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchMock.mock.calls.length).toBe(fetchCountAfterRecovery);
    expect(FakeEventSource.instances).toHaveLength(4);

    client.stop();
    expect(fourth.closed).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeEventSource.instances).toHaveLength(4);
    expect(fetchMock.mock.calls.length).toBe(fetchCountAfterRecovery);
  });
});

describe('connection_banner_delay_and_toasts_cap_3', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits 2 seconds before showing the disconnect or engine banner', () => {
    const connection = new ConnectionStore();
    expect(connection.status).toBe('connecting');
    expect(connection.bannerVisible).toBe(false);
    expect(connection.isStale).toBe(false);

    connection.markDisconnected();
    expect(connection.bannerVisible).toBe(false);
    expect(connection.isStale).toBe(false);
    vi.advanceTimersByTime(1999);
    expect(connection.bannerVisible).toBe(false);
    vi.advanceTimersByTime(1);
    expect(connection.bannerVisible).toBe(true);
    expect(connection.isStale).toBe(true);
    expect(connection.status).toBe('reconnecting');

    connection.reset();
    connection.markConnected();
    expect(connection.status).toBe('connected');
    expect(connection.hasConnectedOnce).toBe(true);
    connection.markDisconnected();
    expect(connection.status).toBe('reconnecting');
    expect(connection.bannerVisible).toBe(false);
    vi.advanceTimersByTime(1000);
    connection.markConnected();
    expect(connection.status).toBe('connected');
    expect(connection.bannerVisible).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(connection.bannerVisible).toBe(false);

    connection.updateEngineState('restarting');
    expect(connection.status).toBe('engine_restarting');
    expect(connection.bannerVisible).toBe(false);
    vi.advanceTimersByTime(1999);
    expect(connection.bannerVisible).toBe(false);
    vi.advanceTimersByTime(1);
    expect(connection.bannerVisible).toBe(true);

    connection.updateEngineState('running');
    expect(connection.status).toBe('connected');
    expect(connection.bannerVisible).toBe(false);

    connection.updateEngineState('starting');
    expect(connection.status).toBe('engine_restarting');
    connection.updateEngineState('running');
    vi.advanceTimersByTime(5000);
    expect(connection.bannerVisible).toBe(false);

    connection.updateEngineState('unavailable');
    expect(connection.status).toBe('engine_unavailable');
    expect(connection.bannerVisible).toBe(true);
    expect(connection.isStale).toBe(true);

    connection.markDisconnected();
    expect(connection.bannerVisible).toBe(false);
    vi.advanceTimersByTime(1999);
    expect(connection.bannerVisible).toBe(false);
    vi.advanceTimersByTime(1);
    expect(connection.bannerVisible).toBe(true);
    expect(connection.status).toBe('reconnecting');

    connection.reset();
    expect(connection.status).toBe('connecting');
    expect(connection.bannerVisible).toBe(false);
    expect(connection.hasConnectedOnce).toBe(false);
  });

  it('caps the toast queue at 3 and applies 5s/10s durations with pause/resume', () => {
    const toasts = new ToastsStore();
    toasts.push({ title: 'one' });
    toasts.push({ title: 'two' });
    toasts.push({ title: 'three' });
    expect(toasts.toasts.map((toast) => toast.title)).toEqual(['one', 'two', 'three']);
    toasts.push({ title: 'four' });
    expect(toasts.toasts.map((toast) => toast.title)).toEqual(['two', 'three', 'four']);

    vi.advanceTimersByTime(4999);
    expect(toasts.toasts).toHaveLength(3);
    vi.advanceTimersByTime(1);
    expect(toasts.toasts).toHaveLength(0);

    toasts.push({ tone: 'danger', title: 'danger' });
    vi.advanceTimersByTime(9999);
    expect(toasts.toasts).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toasts.toasts).toHaveLength(0);

    toasts.push({ title: 'paused' });
    vi.advanceTimersByTime(2000);
    toasts.pauseTimer();
    vi.advanceTimersByTime(20_000);
    expect(toasts.toasts).toHaveLength(1);
    toasts.resumeTimer();
    vi.advanceTimersByTime(2999);
    expect(toasts.toasts).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toasts.toasts).toHaveLength(0);

    const id = toasts.push({ title: 'manual' });
    toasts.dismiss(id);
    expect(toasts.toasts).toHaveLength(0);
  });
});
