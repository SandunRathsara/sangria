// Contract types mirroring docs/api-contract.md (§2–§5, §7).
// Orchestrator-owned; workers must not edit this file.

export type DownloadKind = 'http' | 'ftp' | 'magnet';

export type DownloadStatus =
  'queued' | 'preparing' | 'downloading' | 'paused' | 'completed' | 'failed';

export type ProbeStatus = 'probing' | 'ready' | 'failed';

export type EngineState = 'starting' | 'running' | 'restarting' | 'unavailable';

export type LocationIcon =
  | 'folder'
  | 'download'
  | 'film'
  | 'tv'
  | 'music'
  | 'image'
  | 'book'
  | 'document'
  | 'package'
  | 'game'
  | 'archive'
  | 'drive';

export const LOCATION_ICONS: readonly LocationIcon[] = [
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
] as const;

export type LinkRejectReason = 'not_a_link' | 'unsupported_scheme' | 'bad_magnet';

export type DownloadErrorCode =
  | 'not_found'
  | 'timed_out'
  | 'network'
  | 'access_denied'
  | 'bad_response'
  | 'no_space'
  | 'file_error'
  | 'bad_link'
  | 'interrupted'
  | 'probe_timeout'
  | 'unknown';

export type ApiErrorCode =
  | 'bad_json'
  | 'bad_request'
  | 'forbidden_host'
  | 'forbidden_origin'
  | 'bad_content_type'
  | 'dir_not_readable'
  | 'dir_not_writable'
  | 'not_found'
  | 'download_not_found'
  | 'probe_not_found'
  | 'location_not_found'
  | 'dir_not_found'
  | 'subscription_not_found'
  | 'push_disabled'
  | 'bad_status'
  | 'probe_not_failed'
  | 'name_taken'
  | 'last_location'
  | 'already_exists'
  | 'body_too_large'
  | 'missing_parameter'
  | 'too_many_links'
  | 'bad_name'
  | 'bad_icon'
  | 'bad_path'
  | 'bad_order'
  | 'bad_subscription'
  | 'dir_unavailable'
  | 'internal'
  | 'engine_unavailable';

export interface ApiErrorDetail {
  code: ApiErrorCode | string;
  message: string;
}

export interface ApiErrorEnvelope {
  error: ApiErrorDetail;
}

export interface DownloadError {
  code: DownloadErrorCode | string;
  message: string;
  aria2_code: number | null;
}

export interface Download {
  id: number;
  kind: DownloadKind;
  source: string;
  name: string;
  dir: string;
  path: string | null;
  location_id: number | null;
  location_name: string;
  status: DownloadStatus;
  total_bytes: number | null;
  completed_bytes: number;
  speed_bps: number;
  eta_seconds: number | null;
  connections: number;
  seeders: number | null;
  file_count: number;
  error: DownloadError | null;
  added_at_ms: number;
  started_at_ms: number | null;
  finished_at_ms: number | null;
}

export interface DownloadFile {
  path: string;
  total_bytes: number;
  completed_bytes: number;
}

export interface DownloadDetail extends Download {
  average_speed_bps: number;
  files: DownloadFile[];
}

export interface ProbeFile {
  path: string;
  total_bytes: number;
}

export interface Probe {
  id: number;
  status: ProbeStatus;
  kind: DownloadKind;
  source: string;
  host: string | null;
  name: string;
  total_bytes: number | null;
  file_count: number;
  files: ProbeFile[];
  peers: number | null;
  started_at_ms: number;
  error: DownloadError | null;
  duplicate_of: number | null;
}

export interface Location {
  id: number;
  name: string;
  path: string;
  icon: LocationIcon;
  is_default: boolean;
  position: number;
  available: boolean;
}

export interface EngineInfo {
  state: EngineState;
  version: string | null;
}

export interface PushInfo {
  enabled: boolean;
  public_key: string | null;
}

export interface ServerInfo {
  version: string;
  host_name: string;
  engine: EngineInfo;
  push: PushInfo;
  home_dir: string;
  speed_bps: number;
  active_count: number;
  completed_total: number;
  failed_total: number;
}

export interface StateSnapshot {
  server: ServerInfo;
  downloads: Download[];
  locations: Location[];
  probes: Probe[];
}

export interface HealthResponse {
  ok: boolean;
  version: string;
  engine_state: EngineState;
}

export interface RejectedLink {
  line: number;
  text: string;
  reason: LinkRejectReason;
}

export interface CreateProbesRequest {
  text: string;
}

export interface CreateProbesResponse {
  probes: Probe[];
  rejected: RejectedLink[];
}

export interface StartDownloadRequest {
  probe_id: number;
  location_id: number | null;
  dir: string | null;
  name: string | null;
}

export interface DownloadPageResponse {
  downloads: Download[];
  has_more: boolean;
}

export interface AffectedResponse {
  affected: number;
}

export interface LocationsResponse {
  locations: Location[];
}

export interface CreateLocationRequest {
  name: string;
  path: string;
  icon: LocationIcon;
  is_default?: boolean;
}

export interface UpdateLocationRequest {
  name?: string;
  path?: string;
  icon?: LocationIcon;
  is_default?: boolean;
}

export interface ReorderLocationsRequest {
  ids: number[];
}

export interface FsEntry {
  name: string;
  path: string;
}

export type FsShortcutKind = 'home' | 'location' | 'volume';

export interface FsShortcut {
  name: string;
  path: string;
  kind: FsShortcutKind;
}

export interface FsListResponse {
  path: string;
  parent: string | null;
  writable: boolean;
  entries: FsEntry[];
  shortcuts: FsShortcut[];
}

export interface MkdirRequest {
  parent: string;
  name: string;
}

export interface MkdirResponse {
  path: string;
}

export interface PushSubscribeRequest {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface PushEndpointRequest {
  endpoint: string;
}

export interface IdEventPayload {
  id: number;
}

export interface PushMessagePayload {
  type: 'download_completed' | 'download_failed' | 'test';
  download_id: number | null;
  title: string;
  body: string;
  url: string;
}
