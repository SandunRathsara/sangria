// Live probe store.
import type { Probe } from '../api/types';

export class ProbesStore {
  items = $state<Probe[]>([]);

  replaceAll(list: Probe[]): void {
    this.items = list.map((probe) => ({ ...probe }));
  }

  upsert(probe: Probe): void {
    const next = { ...probe };
    const index = this.items.findIndex((item) => item.id === probe.id);
    if (index >= 0) {
      const items = [...this.items];
      items[index] = next;
      this.items = items;
    } else {
      this.items = [...this.items, next];
    }
  }

  get(id: number): Probe | undefined {
    return this.items.find((item) => item.id === id);
  }

  /**
   * Apply an API response. `before` is the stored probe when the request was sent.
   * If a live event replaced it meanwhile, that event is newer, so it is kept.
   */
  applyResponse(probe: Probe, before?: Probe): void {
    if (this.get(probe.id) === before) this.upsert(probe);
  }

  remove(id: number): void {
    this.items = this.items.filter((item) => item.id !== id);
  }

  reset(): void {
    this.items = [];
  }
}

export const probesStore = new ProbesStore();
