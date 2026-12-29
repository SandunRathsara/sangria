// Toast queue (design-spec §3.30, NTF-5): newest at bottom, at most 3.

export type ToastTone = 'info' | 'success' | 'danger';

export interface ToastRecord {
  id: string;
  tone: ToastTone;
  title: string;
  detail?: string;
  actionLabel?: string;
  onaction?: () => void;
  ondismiss: () => void;
}

export interface PushToastOptions {
  tone?: ToastTone;
  title: string;
  detail?: string;
  actionLabel?: string;
  onaction?: () => void;
  duration?: number;
}

interface ToastTimer {
  handle: ReturnType<typeof setTimeout> | null;
  remaining: number;
  startedAt: number;
  paused: boolean;
}

export class ToastsStore {
  toasts = $state<ToastRecord[]>([]);
  activeDetailId = $state<number | null>(null);

  private timers: Record<string, ToastTimer> = {};
  private nextId = 0;

  push(options: PushToastOptions): string {
    const id = `toast-${(this.nextId += 1)}`;
    const tone = options.tone ?? 'info';
    const duration = options.duration ?? (tone === 'danger' ? 10000 : 5000);
    const record: ToastRecord = {
      id,
      tone,
      title: options.title,
      detail: options.detail,
      actionLabel: options.actionLabel,
      onaction: options.onaction,
      ondismiss: () => this.dismiss(id),
    };

    while (this.toasts.length >= 3) {
      this.dismiss(this.toasts[0].id);
    }
    this.toasts = [...this.toasts, record];
    this.timers[id] = {
      handle: null,
      remaining: duration,
      startedAt: Date.now(),
      paused: false,
    };
    this.schedule(id);
    return id;
  }

  private schedule(id: string): void {
    const timer = this.timers[id];
    if (!timer) return;
    if (timer.remaining <= 0) {
      this.dismiss(id);
      return;
    }
    timer.startedAt = Date.now();
    timer.handle = globalThis.setTimeout(() => {
      const current = this.timers[id];
      if (current) current.handle = null;
      this.dismiss(id);
    }, timer.remaining);
  }

  dismiss(id: string): void {
    const timer = this.timers[id];
    if (timer) {
      if (timer.handle !== null) globalThis.clearTimeout(timer.handle);
      delete this.timers[id];
    }
    this.toasts = this.toasts.filter((toast) => toast.id !== id);
  }

  pauseTimer(id?: string): void {
    const ids = id === undefined ? Object.keys(this.timers) : [id];
    for (const toastId of ids) {
      const timer = this.timers[toastId];
      if (!timer || timer.paused) continue;
      if (timer.handle !== null) {
        globalThis.clearTimeout(timer.handle);
        timer.handle = null;
      }
      const elapsed = Date.now() - timer.startedAt;
      timer.remaining = Math.max(0, timer.remaining - elapsed);
      timer.paused = true;
    }
  }

  resumeTimer(id?: string): void {
    const ids = id === undefined ? Object.keys(this.timers) : [id];
    for (const toastId of ids) {
      const timer = this.timers[toastId];
      if (!timer || !timer.paused) continue;
      timer.paused = false;
      this.schedule(toastId);
    }
  }

  setActiveDetailId(id: number | null): void {
    this.activeDetailId = id;
  }

  clear(): void {
    for (const timer of Object.values(this.timers)) {
      if (timer.handle !== null) globalThis.clearTimeout(timer.handle);
    }
    this.timers = {};
    this.toasts = [];
  }
}

export const toastsStore = new ToastsStore();
