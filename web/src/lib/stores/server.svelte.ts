// Server information store.
import type { ServerInfo } from '../api/types';

export class ServerStore {
  info = $state<ServerInfo | null>(null);

  replace(server: ServerInfo): void {
    this.info = { ...server };
  }

  reset(): void {
    this.info = null;
  }
}

export const serverStore = new ServerStore();
