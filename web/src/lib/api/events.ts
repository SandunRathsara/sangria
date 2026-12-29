// Event stream client with reconnect back-off and polling fallback (§4, DL-4, REL-6).
import { formatBytes } from '../format';
import { connectionStore, type ConnectionStore } from '../stores/connection.svelte';
import { downloadsStore, type DownloadsStore } from '../stores/downloads.svelte';
import { locationsStore, type LocationsStore } from '../stores/locations.svelte';
import { probesStore, type ProbesStore } from '../stores/probes.svelte';
import { serverStore, type ServerStore } from '../stores/server.svelte';
import { toastsStore, type ToastsStore } from '../stores/toasts.svelte';
import { t } from '../strings';
import type {
  Download,
  IdEventPayload,
  LocationsResponse,
  Probe,
  ServerInfo,
  StateSnapshot,
} from './types';

export interface EventSourceLike {
  onerror: ((event: Event) => void) | null;
  addEventListener(type: string, listener: (event: MessageEvent) => void): void;
  close(): void;
}

export type EventSourceConstructor = new (url: string) => EventSourceLike;

export interface EventsClientOptions {
  eventSource?: EventSourceConstructor;
  url?: string;
  fetch?: typeof fetch;
  setTimeout?: (callback: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
  connection?: ConnectionStore;
  downloads?: DownloadsStore;
  probes?: ProbesStore;
  locations?: LocationsStore;
  server?: ServerStore;
  toasts?: ToastsStore;
}

export function reconnectDelayMs(consecutiveFailures: number): number {
  const attempt = Math.max(1, Math.floor(consecutiveFailures));
  return Math.min(1000 * 2 ** (attempt - 1), 15000);
}

const SSE_EVENTS = [
  'state',
  'download',
  'download_removed',
  'probe',
  'probe_removed',
  'locations',
  'server',
] as const;

type SseEventName = (typeof SSE_EVENTS)[number];

function navigateTo(path: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  } catch {
    // Ignore navigation failures in restricted environments.
  }
}

export class EventsClient {
  private readonly eventSourceCtor?: EventSourceConstructor;
  private readonly url: string;
  private readonly fetcher?: typeof fetch;
  private readonly setTimeoutFn?: (callback: () => void, ms: number) => unknown;
  private readonly clearTimeoutFn?: (handle: unknown) => void;
  private readonly connection: ConnectionStore;
  private readonly downloads: DownloadsStore;
  private readonly probes: ProbesStore;
  private readonly locations: LocationsStore;
  private readonly server: ServerStore;
  private readonly toasts: ToastsStore;

  private running = false;
  private source: EventSourceLike | null = null;
  private reconnectTimer: unknown = null;
  private pollTimer: unknown = null;
  private polling = false;
  private consecutiveFailures = 0;
  private hadDisconnect = false;

  constructor(options: EventsClientOptions = {}) {
    this.eventSourceCtor = options.eventSource;
    this.url = options.url ?? '/api/events';
    this.fetcher = options.fetch;
    this.setTimeoutFn = options.setTimeout;
    this.clearTimeoutFn = options.clearTimeout;
    this.connection = options.connection ?? connectionStore;
    this.downloads = options.downloads ?? downloadsStore;
    this.probes = options.probes ?? probesStore;
    this.locations = options.locations ?? locationsStore;
    this.server = options.server ?? serverStore;
    this.toasts = options.toasts ?? toastsStore;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.consecutiveFailures = 0;
    this.hadDisconnect = false;
    this.connect();
  }

  stop(): void {
    this.running = false;
    this.closeSource();
    this.clearReconnectTimer();
    this.stopPolling();
    this.connection.clearPendingTimers();
    this.consecutiveFailures = 0;
    this.hadDisconnect = false;
  }

  get failureCount(): number {
    return this.consecutiveFailures;
  }

  get isPolling(): boolean {
    return this.polling;
  }

  private scheduleTimeout(callback: () => void, ms: number): unknown {
    if (this.setTimeoutFn) return this.setTimeoutFn(callback, ms);
    return globalThis.setTimeout(callback, ms);
  }

  private cancelTimeout(handle: unknown): void {
    if (handle === null || handle === undefined) return;
    if (this.clearTimeoutFn) {
      this.clearTimeoutFn(handle);
      return;
    }
    globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      this.cancelTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSource(): void {
    if (!this.source) return;
    const source = this.source;
    this.source = null;
    source.onerror = null;
    try {
      source.close();
    } catch {
      // A fake or shutting-down EventSource may throw on close.
    }
  }

  private connect(): void {
    if (!this.running) return;
    this.closeSource();
    const globalCtor = (globalThis as unknown as { EventSource?: EventSourceConstructor })
      .EventSource;
    const Ctor = this.eventSourceCtor ?? globalCtor;
    if (typeof Ctor !== 'function') {
      this.onSseFailure();
      return;
    }
    let source: EventSourceLike;
    try {
      source = new Ctor(this.url);
    } catch {
      this.onSseFailure();
      return;
    }
    this.source = source;
    source.onerror = () => {
      if (source === this.source) this.onSseFailure();
    };
    for (const eventName of SSE_EVENTS) {
      source.addEventListener(eventName, (event: MessageEvent) => {
        if (source !== this.source) return;
        this.dispatch(eventName, event.data);
      });
    }
  }

  private dispatch(eventName: SseEventName, data: unknown): void {
    if (!this.running) return;
    let payload: unknown = data;
    if (typeof data === 'string') {
      try {
        payload = JSON.parse(data);
      } catch {
        return;
      }
    }
    if (payload === null || typeof payload !== 'object') return;

    switch (eventName) {
      case 'state':
        this.applyState(payload as StateSnapshot, false);
        break;
      case 'download':
        this.handleDownload(payload as Download);
        break;
      case 'download_removed': {
        const { id } = payload as IdEventPayload;
        if (typeof id === 'number') this.downloads.remove(id);
        break;
      }
      case 'probe':
        this.probes.upsert(payload as Probe);
        break;
      case 'probe_removed': {
        const { id } = payload as IdEventPayload;
        if (typeof id === 'number') this.probes.remove(id);
        break;
      }
      case 'locations':
        this.locations.replaceAll((payload as LocationsResponse).locations);
        break;
      case 'server':
        this.handleServer(payload as ServerInfo);
        break;
      default:
        break;
    }
  }

  private applyState(snapshot: StateSnapshot, fromPoll: boolean): void {
    if (!snapshot || typeof snapshot !== 'object') return;
    if (!fromPoll) {
      this.consecutiveFailures = 0;
      this.clearReconnectTimer();
      this.stopPolling();
    }

    const recovering = this.hadDisconnect && this.connection.hasConnectedOnce;
    this.server.replace(snapshot.server);
    this.downloads.replaceAll(snapshot.downloads);
    const finishedInSnapshot = snapshot.downloads.filter(
      (dl) => dl.status === 'completed' || dl.status === 'failed',
    ).length;
    this.downloads.hasMoreHistory =
      finishedInSnapshot < snapshot.server.completed_total + snapshot.server.failed_total;
    this.probes.replaceAll(snapshot.probes);
    this.locations.replaceAll(snapshot.locations);
    this.connection.markConnected();
    this.connection.updateEngineState(snapshot.server.engine.state);
    this.hadDisconnect = false;
    if (recovering) {
      this.toasts.push({ tone: 'info', title: t('conn.restored') });
    }
  }

  private handleDownload(download: Download): void {
    const previousStatus = this.downloads.upsert(download);
    if (previousStatus === null || previousStatus === download.status) return;
    if (download.status !== 'completed' && download.status !== 'failed') return;
    if (this.toasts.activeDetailId === download.id) return;

    const completed = download.status === 'completed';
    const detailValue = completed
      ? formatBytes(download.total_bytes ?? download.completed_bytes)
      : (download.error?.message ?? t('common.unknown'));
    this.toasts.push({
      tone: completed ? 'success' : 'danger',
      title: completed ? t('toast.completed') : t('toast.failed'),
      detail: t('toast.nameAndDetail', { name: download.name, detail: detailValue }),
      actionLabel: t('toast.view'),
      onaction: () => navigateTo(`/downloads/${download.id}`),
    });
  }

  private handleServer(server: ServerInfo): void {
    this.server.replace(server);
    this.connection.updateEngineState(server.engine.state);
  }

  private onSseFailure(): void {
    if (!this.running) return;
    this.closeSource();
    this.consecutiveFailures += 1;
    this.hadDisconnect = true;
    this.connection.markDisconnected();

    if (this.consecutiveFailures >= 3) {
      this.startPolling();
      this.clearReconnectTimer();
      this.reconnectTimer = this.scheduleTimeout(() => {
        this.reconnectTimer = null;
        this.connect();
      }, 30000);
    } else {
      this.clearReconnectTimer();
      const delay = reconnectDelayMs(this.consecutiveFailures);
      this.reconnectTimer = this.scheduleTimeout(() => {
        this.reconnectTimer = null;
        this.connect();
      }, delay);
    }
  }

  private startPolling(): void {
    if (this.polling) return;
    this.polling = true;
    this.schedulePoll();
  }

  private schedulePoll(): void {
    if (!this.running || !this.polling) return;
    this.pollTimer = this.scheduleTimeout(() => {
      this.pollTimer = null;
      void this.pollOnce().finally(() => {
        if (this.running && this.polling && this.pollTimer === null) {
          this.schedulePoll();
        }
      });
    }, 2000);
  }

  private stopPolling(): void {
    this.polling = false;
    if (this.pollTimer !== null) {
      this.cancelTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async pollOnce(): Promise<void> {
    const fetcher = this.fetcher ?? globalThis.fetch;
    if (typeof fetcher !== 'function') return;
    try {
      const response = await fetcher('/api/state', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        if (this.running) {
          this.hadDisconnect = true;
          this.connection.markDisconnected();
        }
        return;
      }
      const snapshot = (await response.json()) as StateSnapshot;
      if (!this.running || !this.polling) return;
      this.applyState(snapshot, true);
    } catch {
      if (this.running) {
        this.hadDisconnect = true;
        this.connection.markDisconnected();
      }
    }
  }
}

export function createEventsClient(options: EventsClientOptions = {}): EventsClient {
  return new EventsClient(options);
}

export const eventsClient = new EventsClient();
