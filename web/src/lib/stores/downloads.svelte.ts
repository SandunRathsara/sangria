// Canonical download list store (DL-1, DL-4, DL-5).
import type { Download, DownloadStatus } from '../api/types';

function isFinished(dl: Download): boolean {
  return dl.status === 'completed' || dl.status === 'failed';
}

function compareDownloads(a: Download, b: Download): number {
  const finishedA = isFinished(a);
  const finishedB = isFinished(b);
  if (finishedA !== finishedB) return finishedA ? 1 : -1;
  if (!finishedA) {
    if (a.added_at_ms !== b.added_at_ms) return b.added_at_ms - a.added_at_ms;
  } else {
    const af = a.finished_at_ms ?? 0;
    const bf = b.finished_at_ms ?? 0;
    if (af !== bf) return bf - af;
    if (a.added_at_ms !== b.added_at_ms) return b.added_at_ms - a.added_at_ms;
  }
  return b.id - a.id;
}

function copyDownload(dl: Download, previous: Download | null = null): Download {
  const copy: Download = { ...dl };
  if (copy.queue_position === undefined) {
    copy.queue_position =
      copy.status === 'queued' && previous?.status === 'queued'
        ? (previous.queue_position ?? null)
        : null;
  }
  if (copy.status !== 'queued') {
    copy.queue_position = null;
  }
  if (copy.stalled === undefined) {
    copy.stalled = previous?.stalled ?? false;
  }
  if (copy.stalled) {
    if (copy.stalled_since_ms === undefined) {
      copy.stalled_since_ms = previous?.stalled_since_ms ?? null;
    }
  } else {
    copy.stalled_since_ms = null;
  }
  return copy;
}

export class DownloadsStore {
  items = $state<Download[]>([]);
  hasLoaded = $state(false);
  hasMoreHistory = $state(false);
  justCompletedIds = $state<number[]>([]);
  highWaterPercent = $state<Record<number, number>>({});

  replaceAll(list: Download[]): void {
    const highWater: Record<number, number> = {};
    const copies = list.map((item) => {
      const copy = copyDownload(item);
      if (copy.status === 'downloading' && copy.total_bytes !== null && copy.total_bytes > 0) {
        const pct = Math.min(100, Math.max(0, (copy.completed_bytes * 100) / copy.total_bytes));
        highWater[copy.id] = pct;
      }
      return copy;
    });
    copies.sort(compareDownloads);
    this.items = copies;
    this.highWaterPercent = highWater;
    this.justCompletedIds = [];
    this.hasLoaded = true;
    this.hasMoreHistory = false;
  }

  upsert(dl: Download): DownloadStatus | null {
    const index = this.items.findIndex((item) => item.id === dl.id);
    const previous = index >= 0 ? this.items[index] : null;
    const previousStatus = previous ? previous.status : null;
    const next: Download = copyDownload(dl, previous);
    const highWater = { ...this.highWaterPercent };

    if (next.status === 'downloading' && next.total_bytes !== null && next.total_bytes > 0) {
      const total = next.total_bytes;
      const rawPercent = Math.max(0, (next.completed_bytes * 100) / total);
      const high = highWater[next.id];
      if (high !== undefined && rawPercent < high) {
        const clamped = Math.min(total, Math.ceil((high / 100) * total));
        next.completed_bytes = Math.max(next.completed_bytes, clamped);
      }
      const finalPercent = Math.min(100, Math.max(0, (next.completed_bytes * 100) / total));
      highWater[next.id] = Math.max(high ?? 0, finalPercent);
    } else {
      delete highWater[next.id];
    }

    if (next.status === 'completed' && previousStatus !== 'completed') {
      if (!this.justCompletedIds.includes(next.id)) {
        this.justCompletedIds = [...this.justCompletedIds, next.id];
      }
    }

    const nextItems = [...this.items];
    if (index >= 0) nextItems[index] = next;
    else nextItems.push(next);
    nextItems.sort(compareDownloads);
    this.items = nextItems;
    this.highWaterPercent = highWater;
    return previousStatus;
  }

  remove(id: number): void {
    this.items = this.items.filter((item) => item.id !== id);
    const highWater = { ...this.highWaterPercent };
    delete highWater[id];
    this.highWaterPercent = highWater;
    this.justCompletedIds = this.justCompletedIds.filter((itemId) => itemId !== id);
  }

  appendHistory(list: Download[], hasMore: boolean): void {
    const existingIds = this.items.map((item) => item.id);
    const nextItems = [...this.items];
    for (const item of list) {
      if (existingIds.includes(item.id)) continue;
      existingIds.push(item.id);
      nextItems.push(copyDownload(item));
    }
    nextItems.sort(compareDownloads);
    this.items = nextItems;
    this.hasMoreHistory = hasMore;
  }

  reset(): void {
    this.items = [];
    this.hasLoaded = false;
    this.hasMoreHistory = false;
    this.justCompletedIds = [];
    this.highWaterPercent = {};
  }
}

export const downloadsStore = new DownloadsStore();
