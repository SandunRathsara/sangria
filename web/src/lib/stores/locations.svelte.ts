// Saved download locations store.
import type { Location } from '../api/types';

export class LocationsStore {
  items = $state<Location[]>([]);

  get defaultLocation(): Location | null {
    return this.items.find((location) => location.is_default) ?? this.items[0] ?? null;
  }

  replaceAll(list: Location[]): void {
    this.items = list
      .map((location) => ({ ...location }))
      .sort((a, b) => a.position - b.position || a.id - b.id);
  }

  reset(): void {
    this.items = [];
  }
}

export const locationsStore = new LocationsStore();
