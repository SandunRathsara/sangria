// Server information store.
import type { ServerInfo } from '../api/types';

function limitOrDefault(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

export class ServerStore {
  info = $state<ServerInfo | null>(null);

  get max_overall_download_limit_bps(): number {
    return limitOrDefault(this.info?.max_overall_download_limit_bps);
  }

  get default_download_limit_bps(): number {
    return limitOrDefault(this.info?.default_download_limit_bps);
  }

  get maxOverallDownloadLimitBps(): number {
    return this.max_overall_download_limit_bps;
  }

  get defaultDownloadLimitBps(): number {
    return this.default_download_limit_bps;
  }

  replace(server: ServerInfo): void {
    this.info = {
      ...server,
      max_overall_download_limit_bps: limitOrDefault(server.max_overall_download_limit_bps),
      default_download_limit_bps: limitOrDefault(server.default_download_limit_bps),
    };
  }

  reset(): void {
    this.info = null;
  }
}

export const serverStore = new ServerStore();
