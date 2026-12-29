// Connection, engine and stale-banner state (DL-11, design-spec §3.31).
import type { EngineState } from '../api/types';

export type ConnectionStatus =
  'connecting' | 'connected' | 'reconnecting' | 'engine_restarting' | 'engine_unavailable';

export class ConnectionStore {
  status = $state<ConnectionStatus>('connecting');
  bannerVisible = $state(false);
  hasConnectedOnce = $state(false);

  disconnected = $state(false);
  engineState: EngineState | null = null;
  disconnectTimer: ReturnType<typeof setTimeout> | null = null;
  engineTimer: ReturnType<typeof setTimeout> | null = null;

  get isStale(): boolean {
    return this.bannerVisible;
  }

  clearPendingTimers(): void {
    if (this.disconnectTimer !== null) {
      globalThis.clearTimeout(this.disconnectTimer);
      this.disconnectTimer = null;
    }
    if (this.engineTimer !== null) {
      globalThis.clearTimeout(this.engineTimer);
      this.engineTimer = null;
    }
  }

  private applyEngineState(): void {
    if (this.engineTimer !== null) {
      globalThis.clearTimeout(this.engineTimer);
      this.engineTimer = null;
    }
    if (this.disconnected) return;

    if (this.engineState === 'unavailable') {
      this.status = 'engine_unavailable';
      this.bannerVisible = true;
      return;
    }
    if (this.engineState === 'starting' || this.engineState === 'restarting') {
      this.status = 'engine_restarting';
      this.bannerVisible = false;
      this.engineTimer = globalThis.setTimeout(() => {
        this.engineTimer = null;
        if (
          !this.disconnected &&
          (this.engineState === 'starting' || this.engineState === 'restarting')
        ) {
          this.bannerVisible = true;
        }
      }, 2000);
      return;
    }
    this.status = 'connected';
    this.bannerVisible = false;
  }

  markConnected(): void {
    this.disconnected = false;
    if (this.disconnectTimer !== null) {
      globalThis.clearTimeout(this.disconnectTimer);
      this.disconnectTimer = null;
    }
    this.hasConnectedOnce = true;
    this.applyEngineState();
  }

  markDisconnected(): void {
    if (this.disconnected) return;
    this.disconnected = true;
    if (this.engineTimer !== null) {
      globalThis.clearTimeout(this.engineTimer);
      this.engineTimer = null;
    }
    this.status = this.hasConnectedOnce ? 'reconnecting' : 'connecting';
    this.bannerVisible = false;
    this.disconnectTimer = globalThis.setTimeout(() => {
      this.disconnectTimer = null;
      if (!this.disconnected) return;
      this.status = 'reconnecting';
      this.bannerVisible = true;
    }, 2000);
  }

  updateEngineState(state: EngineState): void {
    this.engineState = state;
    if (this.disconnected) return;
    this.applyEngineState();
  }

  reset(): void {
    this.clearPendingTimers();
    this.disconnected = false;
    this.engineState = null;
    this.status = 'connecting';
    this.bannerVisible = false;
    this.hasConnectedOnce = false;
  }
}

export const connectionStore = new ConnectionStore();
