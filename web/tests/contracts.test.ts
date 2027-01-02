import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  LOCATION_ICONS,
  type AffectedResponse,
  type ApiErrorCode,
  type ApiErrorDetail,
  type ApiErrorEnvelope,
  type CreateProbesResponse,
  type Download,
  type DownloadKind,
  type DownloadDetail,
  type DownloadError,
  type DownloadErrorCode,
  type DownloadFile,
  type DownloadPageResponse,
  type DownloadStatus,
  type EngineInfo,
  type EngineState,
  type FsEntry,
  type FsListResponse,
  type FsShortcut,
  type HealthResponse,
  type IdEventPayload,
  type LinkRejectReason,
  type Location,
  type LocationIcon,
  type LocationsResponse,
  type MkdirResponse,
  type Probe,
  type ProbeFile,
  type ProbeStatus,
  type FsShortcutKind,
  type PushInfo,
  type RejectedLink,
  type ServerInfo,
  type StateSnapshot,
} from '../src/lib/api/types';
import { STRINGS, t } from '../src/lib/strings';

const fixturesDir = path.resolve(import.meta.dirname, '..', '..', 'fixtures');

function readFixture<T>(name: string): T {
  const raw = fs.readFileSync(path.join(fixturesDir, name), 'utf8');
  return JSON.parse(raw) as T;
}

describe('contract fixtures', () => {
  it('validates health.json', () => {
    const h = readFixture<HealthResponse>('health.json');
    expect(h.ok).toBe(true);
    expect(typeof h.version).toBe('string');
    expect(['starting', 'running', 'restarting', 'unavailable']).toContain(h.engine_state);
  });

  it('validates server.json', () => {
    const s = readFixture<ServerInfo>('server.json');
    expect(s.host_name).toBe('homeserver');
    expect(s.engine.state).toBe('running');
    expect(s.push.enabled).toBe(true);
    expect(typeof s.completed_total).toBe('number');
    expect(typeof s.failed_total).toBe('number');
    expect(s.max_overall_download_limit_bps).toBe(0);
    expect(s.default_download_limit_bps).toBe(0);
  });

  it('validates location.json and icon set', () => {
    const loc = readFixture<Location>('location.json');
    expect(loc.id).toBeGreaterThan(0);
    expect(LOCATION_ICONS).toContain(loc.icon);
    expect(typeof loc.available).toBe('boolean');
  });

  it('validates fs_list.json', () => {
    const listing = readFixture<FsListResponse>('fs_list.json');
    expect(listing.path.startsWith('/')).toBe(true);
    expect(Array.isArray(listing.entries)).toBe(true);
    expect(Array.isArray(listing.shortcuts)).toBe(true);
  });

  it('validates all six download status fixtures', () => {
    const statuses = [
      'queued',
      'preparing',
      'downloading',
      'paused',
      'completed',
      'failed',
    ] as const;
    for (const status of statuses) {
      const dl = readFixture<Download>(`download.${status}.json`);
      expect(dl.status).toBe(status);
      expect(typeof dl.id).toBe('number');
      expect(['http', 'ftp', 'magnet', 'torrent']).toContain(dl.kind);
      expect(typeof dl.location_name).toBe('string');
      if (status === 'failed') {
        expect(dl.error).not.toBeNull();
      } else {
        expect(dl.error).toBeNull();
      }
    }
  });

  it('validates download_detail.torrent.json', () => {
    const detail = readFixture<DownloadDetail>('download_detail.torrent.json');
    expect(detail.kind).toBe('magnet');
    expect(typeof detail.average_speed_bps).toBe('number');
    expect(detail.files.length).toBeGreaterThan(0);
  });

  it('validates all three probe fixtures', () => {
    for (const status of ['probing', 'ready', 'failed'] as const) {
      const probe = readFixture<Probe>(`probe.${status}.json`);
      expect(probe.status).toBe(status);
      expect(typeof probe.id).toBe('number');
    }
  });

  it('validates state.json snapshot', () => {
    const snap = readFixture<StateSnapshot>('state.json');
    expect(snap.server.version).toBeTruthy();
    expect(snap.downloads.length).toBeGreaterThan(0);
    expect(snap.locations.length).toBeGreaterThan(0);
    expect(snap.probes.length).toBeGreaterThan(0);
  });

  it('validates errors.json and strings.ts error key coverage', () => {
    const errs = readFixture<{
      http_errors: Array<{ status: number; body: ApiErrorEnvelope }>;
      download_errors: DownloadError[];
    }>('errors.json');
    expect(errs.http_errors.length).toBeGreaterThanOrEqual(25);
    expect(errs.download_errors.length).toBe(11);

    for (const dlErr of errs.download_errors) {
      if (dlErr.code !== 'probe_timeout') {
        expect(STRINGS).toHaveProperty(`dlError.${dlErr.code}`);
      }
      if (dlErr.code !== 'no_space' && dlErr.code !== 'file_error') {
        expect(STRINGS).toHaveProperty(`probeError.${dlErr.code}`);
      }
    }
  });

  it('validates links.json has >= 60 vectors', () => {
    const links = readFixture<{
      line_vectors: Array<{ input: string; valid: boolean }>;
      clipboard_vectors: Array<{ name: string; text: string; accepted: boolean; count: number }>;
    }>('links.json');
    expect(links.line_vectors.length).toBeGreaterThanOrEqual(60);
    expect(links.clipboard_vectors.length).toBeGreaterThanOrEqual(5);
  });

  it('interpolates parameters in strings.ts via t()', () => {
    expect(t('app.name')).toBe('Sangria');
    expect(t('header.active', { count: 3 })).toBe('3 downloading');
    expect(t('toast.locationSaved', { name: 'Movies' })).toBe('Location “Movies” saved');
  });
});

interface SnapshotFieldSpec {
  name: string;
  type: string;
  /** The release that added this field; absent for the original v1 surface. */
  since?: string;
}

interface SnapshotTypeSpec {
  name: string;
  fields: SnapshotFieldSpec[];
}

interface SnapshotRouteSpec {
  method: string;
  path: string;
  status: number;
  response: string | null;
}

interface SnapshotSseSpec {
  event: string;
  payload: string;
}

interface SnapshotEnumSpec {
  name: string;
  values: string[];
}

interface SnapshotErrorPair {
  code: string;
  status: number;
  since?: string;
}

interface ApiSnapshot {
  schema: number;
  api_version: string;
  error_envelope: string;
  enums: SnapshotEnumSpec[];
  types: SnapshotTypeSpec[];
  routes: SnapshotRouteSpec[];
  sse_events: SnapshotSseSpec[];
  http_errors: SnapshotErrorPair[];
  download_error_codes: string[];
}

interface ReplayStepFixture {
  name: string;
  method: string;
  path: string;
  content_type: string | null;
  body: string | null;
  expected_status: number;
  response_type: string | null;
  expected_fields: string[];
}

interface V02ReplayFixture {
  schema: number;
  client_version: string;
  host: string;
  steps: ReplayStepFixture[];
}

function typedKeys<T>(keys: readonly (keyof T & string)[]): readonly string[] {
  return keys;
}

const EXPECTED_TYPE_FIELDS: Record<string, readonly string[]> = {
  HealthResponse: typedKeys<HealthResponse>(['ok', 'version', 'engine_state']),
  DownloadError: typedKeys<DownloadError>(['code', 'message', 'aria2_code']),
  Download: typedKeys<Download>([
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
  ]),
  DownloadFile: typedKeys<DownloadFile>([
    'index',
    'path',
    'total_bytes',
    'completed_bytes',
    'selected',
  ]),
  DownloadDetail: typedKeys<DownloadDetail>([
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
    'average_speed_bps',
    'files',
  ]),
  ProbeFile: typedKeys<ProbeFile>(['index', 'path', 'total_bytes']),
  Probe: typedKeys<Probe>([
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
  ]),
  Location: typedKeys<Location>([
    'id',
    'name',
    'path',
    'icon',
    'is_default',
    'position',
    'available',
  ]),
  EngineInfo: typedKeys<EngineInfo>(['state', 'version']),
  PushInfo: typedKeys<PushInfo>(['enabled', 'public_key']),
  ServerInfo: typedKeys<ServerInfo>([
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
  ]),
  StateSnapshot: typedKeys<StateSnapshot>(['server', 'downloads', 'locations', 'probes']),
  RejectedLink: typedKeys<RejectedLink>(['line', 'text', 'reason']),
  CreateProbesResponse: typedKeys<CreateProbesResponse>(['probes', 'rejected']),
  DownloadPageResponse: typedKeys<DownloadPageResponse>(['downloads', 'has_more']),
  AffectedResponse: typedKeys<AffectedResponse>(['affected']),
  LocationsResponse: typedKeys<LocationsResponse>(['locations']),
  FsEntry: typedKeys<FsEntry>(['name', 'path']),
  FsShortcut: typedKeys<FsShortcut>(['name', 'path', 'kind']),
  FsListResponse: typedKeys<FsListResponse>(['path', 'parent', 'writable', 'entries', 'shortcuts']),
  MkdirResponse: typedKeys<MkdirResponse>(['path']),
  OkResponse: ['ok'],
  IdEvent: typedKeys<IdEventPayload>(['id']),
  ApiErrorDetail: typedKeys<ApiErrorDetail>(['code', 'message']),
  ApiErrorEnvelope: typedKeys<ApiErrorEnvelope>(['error']),
  SpaceErrorDetail: typedKeys<ApiErrorDetail>([
    'code',
    'message',
    'needed_bytes',
    'available_bytes',
  ]),
  SpaceErrorEnvelope: typedKeys<ApiErrorEnvelope>(['error']),
};

const EXPECTED_API_ERROR_CODES: readonly ApiErrorCode[] = [
  'bad_json',
  'bad_request',
  'forbidden_host',
  'forbidden_origin',
  'bad_content_type',
  'dir_not_readable',
  'dir_not_writable',
  'not_found',
  'download_not_found',
  'probe_not_found',
  'location_not_found',
  'dir_not_found',
  'subscription_not_found',
  'push_disabled',
  'bad_status',
  'probe_not_failed',
  'name_taken',
  'last_location',
  'already_exists',
  'body_too_large',
  'missing_parameter',
  'too_many_links',
  'bad_name',
  'bad_icon',
  'bad_path',
  'bad_order',
  'bad_subscription',
  'dir_unavailable',
  'bad_torrent',
  'insufficient_space',
  'internal',
  'engine_unavailable',
];

const EXPECTED_DOWNLOAD_ERROR_CODES: readonly DownloadErrorCode[] = [
  'not_found',
  'timed_out',
  'network',
  'access_denied',
  'bad_response',
  'no_space',
  'file_error',
  'bad_link',
  'interrupted',
  'probe_timeout',
  'unknown',
];

const EXPECTED_ENUMS = {
  EngineState: [
    'starting',
    'running',
    'restarting',
    'unavailable',
  ] as const satisfies readonly EngineState[],
  DownloadKind: ['http', 'ftp', 'magnet', 'torrent'] as const satisfies readonly DownloadKind[],
  DownloadStatus: [
    'queued',
    'preparing',
    'downloading',
    'paused',
    'completed',
    'failed',
  ] as const satisfies readonly DownloadStatus[],
  ProbeStatus: ['probing', 'ready', 'failed'] as const satisfies readonly ProbeStatus[],
  LocationIcon: [...LOCATION_ICONS] as readonly LocationIcon[],
  LinkRejectReason: [
    'not_a_link',
    'unsupported_scheme',
    'bad_magnet',
  ] as const satisfies readonly LinkRejectReason[],
  FsShortcutKind: ['home', 'location', 'volume'] as const satisfies readonly FsShortcutKind[],
  ApiErrorCode: [...EXPECTED_API_ERROR_CODES] as readonly ApiErrorCode[],
  DownloadErrorCode: [...EXPECTED_DOWNLOAD_ERROR_CODES] as readonly DownloadErrorCode[],
} satisfies Record<string, readonly string[]>;

const EXPECTED_HTTP_ERRORS: ReadonlyArray<SnapshotErrorPair> = [
  { code: 'bad_json', status: 400 },
  { code: 'bad_request', status: 400 },
  { code: 'bad_path', status: 400 },
  { code: 'forbidden_host', status: 403 },
  { code: 'forbidden_origin', status: 403 },
  { code: 'bad_content_type', status: 403 },
  { code: 'dir_not_readable', status: 403 },
  { code: 'dir_not_writable', status: 403 },
  { code: 'not_found', status: 404 },
  { code: 'download_not_found', status: 404 },
  { code: 'probe_not_found', status: 404 },
  { code: 'location_not_found', status: 404 },
  { code: 'dir_not_found', status: 404 },
  { code: 'subscription_not_found', status: 404 },
  { code: 'push_disabled', status: 404 },
  { code: 'bad_request', status: 405 },
  { code: 'bad_status', status: 409 },
  { code: 'probe_not_failed', status: 409 },
  { code: 'name_taken', status: 409 },
  { code: 'last_location', status: 409 },
  { code: 'already_exists', status: 409 },
  { code: 'body_too_large', status: 413 },
  { code: 'missing_parameter', status: 422 },
  { code: 'too_many_links', status: 422 },
  { code: 'bad_name', status: 422 },
  { code: 'bad_icon', status: 422 },
  { code: 'bad_path', status: 422 },
  { code: 'bad_order', status: 422 },
  { code: 'bad_subscription', status: 422 },
  { code: 'dir_unavailable', status: 422 },
  { code: 'bad_request', status: 422, since: '0.4.0' },
  { code: 'bad_torrent', status: 422, since: '0.4.0' },
  { code: 'insufficient_space', status: 422, since: '0.4.0' },
  { code: 'internal', status: 500 },
  { code: 'engine_unavailable', status: 503 },
];

const EXPECTED_ROUTES: ReadonlyArray<readonly [string, string, number]> = [
  ['GET', '/api/health', 200],
  ['GET', '/api/state', 200],
  ['GET', '/api/events', 200],
  ['POST', '/api/probes', 200],
  ['GET', '/api/probes/{id}', 200],
  ['POST', '/api/probes/{id}/retry', 200],
  ['DELETE', '/api/probes/{id}', 204],
  ['POST', '/api/probes/torrent', 200],
  ['POST', '/api/downloads', 201],
  ['GET', '/api/downloads', 200],
  ['POST', '/api/downloads/pause-all', 200],
  ['POST', '/api/downloads/resume-all', 200],
  ['POST', '/api/downloads/clear-finished', 200],
  ['GET', '/api/downloads/{id}', 200],
  ['POST', '/api/downloads/{id}/pause', 200],
  ['POST', '/api/downloads/{id}/resume', 200],
  ['POST', '/api/downloads/{id}/retry', 200],
  ['POST', '/api/downloads/{id}/queue', 200],
  ['DELETE', '/api/downloads/{id}', 204],
  ['PATCH', '/api/settings', 200],
  ['GET', '/api/locations', 200],
  ['POST', '/api/locations', 201],
  ['PUT', '/api/locations/order', 200],
  ['PATCH', '/api/locations/{id}', 200],
  ['DELETE', '/api/locations/{id}', 204],
  ['GET', '/api/fs/list', 200],
  ['POST', '/api/fs/mkdir', 201],
  ['POST', '/api/push/subscribe', 204],
  ['POST', '/api/push/unsubscribe', 204],
  ['POST', '/api/push/test', 202],
];

const EXPECTED_SSE_EVENTS: Record<string, string> = {
  state: 'StateSnapshot',
  download: 'Download',
  download_removed: 'IdEvent',
  probe: 'Probe',
  probe_removed: 'IdEvent',
  locations: 'LocationsResponse',
  server: 'ServerInfo',
};

function snapshotType(snapshot: ApiSnapshot, name: string): SnapshotTypeSpec {
  const spec = snapshot.types.find((item) => item.name === name);
  if (!spec) throw new Error(`snapshot type not found: ${name}`);
  return spec;
}

function snapshotEnum(snapshot: ApiSnapshot, name: string): SnapshotEnumSpec {
  const spec = snapshot.enums.find((item) => item.name === name);
  if (!spec) throw new Error(`snapshot enum not found: ${name}`);
  return spec;
}

/**
 * The snapshot without additive fields and error pairs. Every fixture except
 * `server.json` was recorded before v0.4.0 and keeps this shape.
 */
function baselineSnapshot(snapshot: ApiSnapshot): ApiSnapshot {
  return {
    ...snapshot,
    types: snapshot.types.map((spec) => ({
      ...spec,
      fields: spec.fields.filter((field) => field.since === undefined),
    })),
    http_errors: snapshot.http_errors.filter((pair) => pair.since === undefined),
  };
}

function jsonKind(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string') return 'string';
  if (typeof value === 'object') return 'object';
  return typeof value;
}

function validateSnapshotField(
  snapshot: ApiSnapshot,
  label: string,
  desc: string,
  value: unknown,
): string | null {
  const kind = jsonKind(value);
  if (desc === 'string') {
    return kind === 'string' ? null : `${label}: expected string, got ${kind}`;
  }
  if (desc === 'number') {
    return kind === 'number' ? null : `${label}: expected number, got ${kind}`;
  }
  if (desc === 'boolean') {
    return kind === 'boolean' ? null : `${label}: expected boolean, got ${kind}`;
  }
  if (desc === 'nullable_string') {
    return kind === 'null' || kind === 'string'
      ? null
      : `${label}: expected string or null, got ${kind}`;
  }
  if (desc === 'nullable_number') {
    return kind === 'null' || kind === 'number'
      ? null
      : `${label}: expected number or null, got ${kind}`;
  }
  if (desc.startsWith('enum:')) {
    const enumName = desc.slice('enum:'.length);
    if (kind !== 'string') {
      return `${label}: expected enum:${enumName} string, got ${kind}`;
    }
    const spec = snapshotEnum(snapshot, enumName);
    if (!spec.values.includes(value as string)) {
      return `${label}: value '${String(value)}' is not in frozen enum:${enumName}`;
    }
    return null;
  }
  if (desc.startsWith('object:')) {
    const ref = desc.slice('object:'.length);
    return validateSnapshotJson(snapshot, ref, value, label);
  }
  if (desc.startsWith('array:')) {
    const ref = desc.slice('array:'.length);
    if (!Array.isArray(value)) return `${label}: expected array, got ${kind}`;
    for (let i = 0; i < value.length; i += 1) {
      const err = validateSnapshotJson(snapshot, ref, value[i], `${label}[${i}]`);
      if (err) return err;
    }
    return null;
  }
  if (desc.startsWith('nullable_object:')) {
    if (kind === 'null') return null;
    const ref = desc.slice('nullable_object:'.length);
    if (kind !== 'object') {
      return `${label}: expected object or null, got ${kind}`;
    }
    return validateSnapshotJson(snapshot, ref, value, label);
  }
  return `${label}: unknown schema type '${desc}'`;
}

function validateSnapshotJson(
  snapshot: ApiSnapshot,
  typeName: string,
  value: unknown,
  label = typeName,
): string | null {
  const spec = snapshotType(snapshot, typeName);
  const kind = jsonKind(value);
  if (kind !== 'object') {
    return `${label}: expected object, got ${kind}`;
  }
  const record = value as Record<string, unknown>;
  for (const field of spec.fields) {
    if (!Object.prototype.hasOwnProperty.call(record, field.name)) {
      return `${label}: missing required key '${field.name}'`;
    }
    const err = validateSnapshotField(
      snapshot,
      `${label}.${field.name}`,
      field.type,
      record[field.name],
    );
    if (err) return err;
  }
  return null;
}

describe('v1 API compatibility snapshot', () => {
  const snapshot = readFixture<ApiSnapshot>('v1_api_snapshot.json');
  const baseline = baselineSnapshot(snapshot);

  it('declares the complete v1 /api route surface', () => {
    expect(snapshot.schema).toBe(1);
    expect(snapshot.api_version).toBe('v1');
    expect(snapshot.error_envelope).toBe('ApiErrorEnvelope');
    expect(snapshot.routes).toHaveLength(30);

    const actualRoutes = snapshot.routes
      .map((route) => `${route.method} ${route.path} ${route.status}`)
      .sort();
    const expectedRoutes = EXPECTED_ROUTES.map(
      ([method, routePath, status]) => `${method} ${routePath} ${status}`,
    ).sort();
    expect(actualRoutes).toEqual(expectedRoutes);

    for (const route of snapshot.routes) {
      expect(route.path.startsWith('/api/')).toBe(true);
      if (route.response !== null && route.response !== 'sse') {
        expect(snapshotType(snapshot, route.response).name).toBe(route.response);
      }
      if (route.status === 204) {
        expect(route.response).toBeNull();
      } else {
        expect(route.response).not.toBeNull();
      }
    }
  });

  it('declares all v1 SSE event names and payload types', () => {
    expect(snapshot.sse_events).toHaveLength(7);
    const actual = Object.fromEntries(
      snapshot.sse_events.map((event) => [event.event, event.payload]),
    );
    expect(actual).toEqual(EXPECTED_SSE_EVENTS);
    for (const event of snapshot.sse_events) {
      expect(snapshotType(snapshot, event.payload).name).toBe(event.payload);
    }
  });

  it('matches the TypeScript contract types, enums, and error pairs', () => {
    expect(snapshot.types.map((item) => item.name).sort()).toEqual(
      Object.keys(EXPECTED_TYPE_FIELDS).sort(),
    );
    for (const [typeName, expectedFields] of Object.entries(EXPECTED_TYPE_FIELDS)) {
      const spec = snapshotType(snapshot, typeName);
      expect(spec.fields.map((field) => field.name).sort()).toEqual([...expectedFields].sort());
    }

    for (const [enumName, expectedValues] of Object.entries(EXPECTED_ENUMS)) {
      const spec = snapshotEnum(snapshot, enumName);
      for (const value of expectedValues) {
        expect(spec.values, `${enumName}.${value}`).toContain(value);
      }
    }
    for (const spec of snapshot.enums) {
      expect(spec.values.length).toBeGreaterThan(0);
      expect(new Set(spec.values).size).toBe(spec.values.length);
    }

    const fieldType = (typeName: string, fieldName: string): string | undefined =>
      snapshotType(snapshot, typeName).fields.find((field) => field.name === fieldName)?.type;
    expect(fieldType('HealthResponse', 'engine_state')).toBe('enum:EngineState');
    expect(fieldType('Download', 'kind')).toBe('enum:DownloadKind');
    expect(fieldType('Download', 'status')).toBe('enum:DownloadStatus');
    expect(fieldType('Probe', 'kind')).toBe('enum:DownloadKind');
    expect(fieldType('Probe', 'status')).toBe('enum:ProbeStatus');
    expect(fieldType('Location', 'icon')).toBe('enum:LocationIcon');
    expect(fieldType('RejectedLink', 'reason')).toBe('enum:LinkRejectReason');
    expect(fieldType('FsShortcut', 'kind')).toBe('enum:FsShortcutKind');
    expect(fieldType('EngineInfo', 'state')).toBe('enum:EngineState');
    expect(fieldType('DownloadError', 'code')).toBe('enum:DownloadErrorCode');
    expect(fieldType('ApiErrorDetail', 'code')).toBe('enum:ApiErrorCode');

    expect(snapshot.download_error_codes).toEqual([...EXPECTED_DOWNLOAD_ERROR_CODES]);
    const expectedPairs = EXPECTED_HTTP_ERRORS.map((item) => `${item.status} ${item.code}`).sort();
    const actualPairs = snapshot.http_errors.map((item) => `${item.status} ${item.code}`).sort();
    expect(actualPairs).toEqual(expectedPairs);

    const validTypes = new Set(snapshot.types.map((item) => item.name));
    const validEnums = new Set(snapshot.enums.map((item) => item.name));
    for (const spec of snapshot.types) {
      expect(spec.fields.length).toBeGreaterThan(0);
      for (const field of spec.fields) {
        const desc = field.type;
        const knownBase = ['string', 'number', 'boolean', 'nullable_string', 'nullable_number'];
        if (!knownBase.includes(desc)) {
          const match = /^(object|array|nullable_object|enum):(.+)$/.exec(desc);
          expect(match, `${spec.name}.${field.name}: ${desc}`).not.toBeNull();
          const kind = match?.[1];
          const ref = match?.[2] ?? '';
          if (kind === 'enum') {
            expect(validEnums.has(ref), `${spec.name}.${field.name}: ${desc}`).toBe(true);
          } else {
            expect(validTypes.has(ref), `${spec.name}.${field.name}: ${desc}`).toBe(true);
          }
        }
      }
    }
  });

  it('matches errors.json and existing contract fixtures', () => {
    const errors = readFixture<{
      http_errors: Array<{ status: number; body: ApiErrorEnvelope }>;
      download_errors: DownloadError[];
    }>('errors.json');
    const expectedPairs = EXPECTED_HTTP_ERRORS.filter((item) => item.since === undefined)
      .map((item) => `${item.status} ${item.code}`)
      .sort();
    const fixturePairs = errors.http_errors
      .map((item) => `${item.status} ${item.body.error.code}`)
      .sort();
    const snapshotPairs = baseline.http_errors.map((item) => `${item.status} ${item.code}`).sort();
    expect(fixturePairs).toEqual(expectedPairs);
    expect(snapshotPairs).toEqual(expectedPairs);
    expect(errors.download_errors.map((item) => item.code)).toEqual([
      ...EXPECTED_DOWNLOAD_ERROR_CODES,
    ]);
    for (const item of errors.http_errors) {
      const encoded = JSON.stringify(item.body);
      expect(validateSnapshotJson(snapshot, 'ApiErrorEnvelope', item.body), encoded).toBeNull();
    }

    const fixtures: Array<[string, string]> = [
      ['health.json', 'HealthResponse'],
      ['server.json', 'ServerInfo'],
      ['location.json', 'Location'],
      ['fs_list.json', 'FsListResponse'],
      ['download.queued.json', 'Download'],
      ['download.preparing.json', 'Download'],
      ['download.downloading.json', 'Download'],
      ['download.paused.json', 'Download'],
      ['download.completed.json', 'Download'],
      ['download.failed.json', 'Download'],
      ['download_detail.torrent.json', 'DownloadDetail'],
      ['probe.probing.json', 'Probe'],
      ['probe.ready.json', 'Probe'],
      ['probe.failed.json', 'Probe'],
      ['state.json', 'StateSnapshot'],
    ];
    for (const [file, typeName] of fixtures) {
      const value = readFixture<unknown>(file);
      const shape = file === 'server.json' ? snapshot : baseline;
      expect(validateSnapshotJson(shape, typeName, value), `${file} -> ${typeName}`).toBeNull();
    }
  });

  it('enforces additive-only changes in the snapshot validator', () => {
    const validHealth = { ok: true, version: '1.0.0', engine_state: 'running' };
    expect(validateSnapshotJson(snapshot, 'HealthResponse', validHealth)).toBeNull();
    expect(
      validateSnapshotJson(snapshot, 'HealthResponse', {
        ...validHealth,
        extra_additive_field: 'allowed',
      }),
    ).toBeNull();

    const removed = validateSnapshotJson(snapshot, 'HealthResponse', {
      ok: true,
      version: '1.0.0',
    });
    expect(removed).toContain("missing required key 'engine_state'");

    const renamed = validateSnapshotJson(snapshot, 'HealthResponse', {
      ok: true,
      ver: '1.0.0',
      engine_state: 'running',
    });
    expect(renamed).toContain("missing required key 'version'");

    const retyped = validateSnapshotJson(snapshot, 'HealthResponse', {
      ok: true,
      version: 7,
      engine_state: 'running',
    });
    expect(retyped).toContain('expected string, got number');

    const badEnum = validateSnapshotJson(snapshot, 'HealthResponse', {
      ok: true,
      version: '1.0.0',
      engine_state: 'sleeping',
    });
    expect(badEnum).toContain('not in frozen enum:EngineState');

    const state = readFixture<StateSnapshot>('state.json');
    // A current daemon must send the v0.4.0 fields; the recorded state lacks them.
    expect(validateSnapshotJson(snapshot, 'StateSnapshot', state)).toContain(
      "missing required key 'max_overall_download_limit_bps'",
    );
    const stateRecord = JSON.parse(JSON.stringify(state)) as {
      server: { engine: Record<string, unknown>; extra?: boolean };
      downloads: unknown;
      extra_top?: number;
    };
    expect(validateSnapshotJson(baseline, 'StateSnapshot', stateRecord)).toBeNull();

    delete stateRecord.server.engine.state;
    const nestedRemoved = validateSnapshotJson(baseline, 'StateSnapshot', stateRecord);
    expect(nestedRemoved).toContain("missing required key 'state'");

    const retypedState = JSON.parse(JSON.stringify(state)) as {
      server: { extra?: boolean };
      downloads: unknown;
      extra_top?: number;
    };
    retypedState.downloads = {};
    expect(validateSnapshotJson(baseline, 'StateSnapshot', retypedState)).toContain(
      'expected array',
    );

    retypedState.downloads = state.downloads;
    retypedState.server.extra = true;
    retypedState.extra_top = 1;
    expect(validateSnapshotJson(baseline, 'StateSnapshot', retypedState)).toBeNull();
  });

  it('validates the recorded v0.2.0 client replay fixture', () => {
    const replay = readFixture<V02ReplayFixture>('v02_client_replay.json');
    expect(replay.schema).toBe(1);
    expect(replay.client_version).toBe('0.2.0');
    expect(replay.host).toBe('127.0.0.1:7264');
    expect(replay.steps.length).toBeGreaterThanOrEqual(17);

    const pushEndpoint = 'https://fcm.googleapis.com/fcm/send/example-v02-token';
    const pushP256dh =
      'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
    const pushAuth = 'BTBZMqHH6r4Tts7J_aSIgg';
    const subscribeStep = replay.steps.find((step) => step.name === 'push_subscribe');
    expect(subscribeStep).toBeDefined();
    const subscribeBody = JSON.parse(subscribeStep?.body ?? '{}') as {
      endpoint: string;
      keys: { p256dh: string; auth: string };
    };
    expect(subscribeBody.endpoint).toBe(pushEndpoint);
    expect(subscribeBody.keys.p256dh).toBe(pushP256dh);
    expect(subscribeBody.keys.auth).toBe(pushAuth);
    for (const name of ['push_test', 'push_unsubscribe']) {
      const step = replay.steps.find((item) => item.name === name);
      expect(step).toBeDefined();
      const body = JSON.parse(step?.body ?? '{}') as { endpoint: string };
      expect(body.endpoint).toBe(pushEndpoint);
    }

    const requiredNames = [
      'health',
      'state',
      'probes_create',
      'probe_get',
      'download_start',
      'download_pause',
      'download_resume',
      'download_remove',
      'locations_list',
      'locations_create',
      'locations_patch',
      'locations_order',
      'locations_delete',
      'fs_list',
      'push_subscribe',
      'push_test',
      'push_unsubscribe',
    ];
    const stepNames = new Set(replay.steps.map((step) => step.name));
    for (const name of requiredNames) {
      expect(stepNames.has(name), `missing replay step ${name}`).toBe(true);
    }

    for (const step of replay.steps) {
      expect(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).toContain(step.method);
      expect(step.path.startsWith('/api/')).toBe(true);
      expect(step.expected_status).toBeGreaterThanOrEqual(200);
      expect(step.expected_status).toBeLessThan(300);
      if (step.method !== 'GET') {
        expect(step.content_type).toBe('application/json');
      }
      if (step.body !== null) {
        expect(() => JSON.parse(step.body as string)).not.toThrow();
      }
      if (step.response_type !== null) {
        const spec = snapshotType(snapshot, step.response_type);
        const fields = new Set(spec.fields.map((field) => field.name));
        for (const expectedField of step.expected_fields) {
          expect(fields.has(expectedField), `${step.name}.${expectedField}`).toBe(true);
        }
      } else {
        expect(step.expected_fields).toEqual([]);
        expect(step.expected_status).toBe(204);
      }
    }
  });
});
