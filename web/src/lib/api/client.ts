// Typed API client for docs/api-contract.md §3–§5.
import type {
  AffectedResponse,
  ApiErrorDetail,
  ApiErrorEnvelope,
  CreateLocationRequest,
  CreateProbesRequest,
  CreateProbesResponse,
  CreateTorrentProbeRequest,
  Download,
  DownloadDetail,
  DownloadPageResponse,
  FsListResponse,
  HealthResponse,
  LocationsResponse,
  Location,
  MkdirRequest,
  MkdirResponse,
  Probe,
  PushEndpointRequest,
  PushSubscribeRequest,
  QueueAction,
  ReorderLocationsRequest,
  ServerInfo,
  StartDownloadRequest,
  StateSnapshot,
  UpdateLocationRequest,
  UpdateSettingsRequest,
} from './types';

export interface ApiErrorDetails {
  needed_bytes?: number;
  available_bytes?: number;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly apiMessage: string;
  readonly needed_bytes?: number;
  readonly available_bytes?: number;

  constructor(status: number, code: string, apiMessage: string, details: ApiErrorDetails = {}) {
    super(apiMessage);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.apiMessage = apiMessage;
    if (typeof details.needed_bytes === 'number') this.needed_bytes = details.needed_bytes;
    if (typeof details.available_bytes === 'number') this.available_bytes = details.available_bytes;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: URLSearchParams;
}

function buildUrl(path: string, query?: URLSearchParams): string {
  if (!query) return `/api${path}`;
  const qs = query.toString();
  return qs.length > 0 ? `/api${path}?${qs}` : `/api${path}`;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};
  const init: RequestInit = { method, headers };
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    init.body = options.body === undefined ? '{}' : JSON.stringify(options.body);
  }

  const response = await fetch(buildUrl(path, options.query), init);
  const ok =
    typeof response.ok === 'boolean'
      ? response.ok
      : response.status >= 200 && response.status < 300;
  const text = await response.text();

  if (!ok) {
    let code = 'internal';
    let apiMessage = text || response.statusText || 'Request failed';
    const details: ApiErrorDetails = {};
    if (text.length > 0) {
      try {
        const envelope = JSON.parse(text) as Partial<ApiErrorEnvelope>;
        const error = envelope.error as Partial<ApiErrorDetail> | undefined;
        if (error && typeof error.code === 'string') {
          code = error.code;
        }
        if (error && typeof error.message === 'string') {
          apiMessage = error.message;
        }
        if (error && typeof error.needed_bytes === 'number') {
          details.needed_bytes = error.needed_bytes;
        }
        if (error && typeof error.available_bytes === 'number') {
          details.available_bytes = error.available_bytes;
        }
      } catch {
        // Keep the plain-text fallback for a non-JSON error body.
      }
    }
    throw new ApiError(response.status, code, apiMessage, details);
  }

  if (response.status === 204 || text.length === 0) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

function queryFrom(
  params: Record<string, string | number | boolean | undefined | null>,
): URLSearchParams {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    query.set(key, String(value));
  }
  return query;
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/health');
}

export function getState(): Promise<StateSnapshot> {
  return request<StateSnapshot>('/state');
}

export function createProbes(body: CreateProbesRequest): Promise<CreateProbesResponse> {
  return request<CreateProbesResponse>('/probes', { method: 'POST', body });
}

export function createTorrentProbe(body: CreateTorrentProbeRequest): Promise<Probe> {
  return request<Probe>('/probes/torrent', { method: 'POST', body });
}

export function getProbe(id: number): Promise<Probe> {
  return request<Probe>(`/probes/${id}`);
}

export function retryProbe(id: number): Promise<Probe> {
  return request<Probe>(`/probes/${id}/retry`, { method: 'POST' });
}

export function deleteProbe(id: number): Promise<void> {
  return request<void>(`/probes/${id}`, { method: 'DELETE' });
}

export function startDownload(body: StartDownloadRequest): Promise<Download> {
  return request<Download>('/downloads', { method: 'POST', body });
}

export function listDownloadHistory(
  params: {
    before_id?: number;
    limit?: number;
  } = {},
): Promise<DownloadPageResponse> {
  return request<DownloadPageResponse>('/downloads', {
    query: queryFrom(params),
  });
}

export function getDownloadDetail(id: number): Promise<DownloadDetail> {
  return request<DownloadDetail>(`/downloads/${id}`);
}

export function pauseDownload(id: number): Promise<Download> {
  return request<Download>(`/downloads/${id}/pause`, { method: 'POST' });
}

export function resumeDownload(id: number): Promise<Download> {
  return request<Download>(`/downloads/${id}/resume`, { method: 'POST' });
}

export function retryDownload(id: number): Promise<Download> {
  return request<Download>(`/downloads/${id}/retry`, { method: 'POST' });
}

export function reorderQueue(id: number, action: QueueAction): Promise<Download> {
  return request<Download>(`/downloads/${id}/queue`, { method: 'POST', body: { action } });
}

export function deleteDownload(id: number, deleteFiles: boolean): Promise<void> {
  return request<void>(`/downloads/${id}`, {
    method: 'DELETE',
    query: queryFrom({ delete_files: deleteFiles }),
  });
}

export function pauseAllDownloads(): Promise<AffectedResponse> {
  return request<AffectedResponse>('/downloads/pause-all', { method: 'POST' });
}

export function resumeAllDownloads(): Promise<AffectedResponse> {
  return request<AffectedResponse>('/downloads/resume-all', { method: 'POST' });
}

export function clearFinishedDownloads(): Promise<AffectedResponse> {
  return request<AffectedResponse>('/downloads/clear-finished', { method: 'POST' });
}

export function getLocations(): Promise<LocationsResponse> {
  return request<LocationsResponse>('/locations');
}

export function createLocation(body: CreateLocationRequest): Promise<Location> {
  return request<Location>('/locations', { method: 'POST', body });
}

export function updateLocation(id: number, body: UpdateLocationRequest): Promise<Location> {
  return request<Location>(`/locations/${id}`, { method: 'PATCH', body });
}

export function deleteLocation(id: number): Promise<void> {
  return request<void>(`/locations/${id}`, { method: 'DELETE' });
}

export function reorderLocations(body: ReorderLocationsRequest): Promise<LocationsResponse> {
  return request<LocationsResponse>('/locations/order', { method: 'PUT', body });
}

export function listFs(params: { path?: string; hidden?: boolean } = {}): Promise<FsListResponse> {
  return request<FsListResponse>('/fs/list', {
    query: queryFrom({ path: params.path, hidden: params.hidden }),
  });
}

export function mkdirFs(body: MkdirRequest): Promise<MkdirResponse> {
  return request<MkdirResponse>('/fs/mkdir', { method: 'POST', body });
}

export function subscribePush(body: PushSubscribeRequest): Promise<void> {
  return request<void>('/push/subscribe', { method: 'POST', body });
}

export function unsubscribePush(body: PushEndpointRequest): Promise<void> {
  return request<void>('/push/unsubscribe', { method: 'POST', body });
}

export function sendTestPush(body: PushEndpointRequest): Promise<void> {
  return request<void>('/push/test', { method: 'POST', body });
}

export function updateSettings(body: UpdateSettingsRequest): Promise<ServerInfo> {
  return request<ServerInfo>('/settings', { method: 'PATCH', body });
}

export const api = {
  getHealth,
  getState,
  createProbes,
  createTorrentProbe,
  getProbe,
  retryProbe,
  deleteProbe,
  startDownload,
  listDownloadHistory,
  getDownloadDetail,
  pauseDownload,
  resumeDownload,
  retryDownload,
  reorderQueue,
  deleteDownload,
  pauseAllDownloads,
  resumeAllDownloads,
  clearFinishedDownloads,
  getLocations,
  createLocation,
  updateLocation,
  deleteLocation,
  reorderLocations,
  listFs,
  mkdirFs,
  subscribePush,
  unsubscribePush,
  sendTestPush,
  updateSettings,
};
