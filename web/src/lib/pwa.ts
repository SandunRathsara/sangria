// PWA installability, service-worker updates and navigation messages (PWA-1..3, PWA-4).

import { settingsStore } from './stores/settings.svelte';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export type InstallPlatform = 'ios' | 'android' | 'chrome' | 'mac' | 'other';

export interface InitPwaOptions {
  onNavigate?: (url: string) => void;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let activeRegistration: ServiceWorkerRegistration | null = null;
let pendingReload = false;

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  ) {
    return true;
  }
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { standalone?: boolean })
      : undefined;
  return nav?.standalone === true;
}

export function detectInstallPlatform(): InstallPlatform {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const ua = nav?.userAgent ?? '';
  const maxTouchPoints = nav?.maxTouchPoints ?? 0;
  const isIos = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  if (isIos) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  const isDesktop = !/Mobile|Mobi/i.test(ua) && /Windows|Macintosh|Mac OS X|Linux|CrOS/i.test(ua);
  const isChromium = /Chrome|Chromium|Edg\//i.test(ua);
  if (isDesktop && isChromium) return 'chrome';
  const isMac = /Macintosh|Mac OS X/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg\/|Android/i.test(ua);
  if (isMac && isSafari) return 'mac';
  return 'other';
}

export function getInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredPrompt;
}

export async function triggerInstallPrompt(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const promptEvent = deferredPrompt;
  if (!promptEvent) return 'unavailable';
  deferredPrompt = null;
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    return choice?.outcome === 'accepted' ? 'accepted' : 'dismissed';
  } catch {
    return 'unavailable';
  }
}

function normalizeNavigateUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  return value;
}

function postSkipWaiting(registration: ServiceWorkerRegistration | null | undefined): boolean {
  const waiting = registration?.waiting;
  if (!waiting) return false;
  waiting.postMessage({ type: 'SKIP_WAITING' });
  pendingReload = true;
  return true;
}

export function initPwa(options: InitPwaOptions = {}): () => void {
  const cleanups: Array<() => void> = [];
  let disposed = false;

  const onBeforeInstallPrompt = (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    cleanups.push(() => window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt));
  }

  const container =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? navigator.serviceWorker
      : undefined;

  if (container) {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; url?: unknown } | null | undefined;
      if (!data || data.type !== 'NAVIGATE') return;
      const url = normalizeNavigateUrl(data.url);
      if (url && options.onNavigate) options.onNavigate(url);
    };
    const onControllerChange = () => {
      if (!pendingReload) return;
      pendingReload = false;
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    };
    if (typeof container.addEventListener === 'function') {
      container.addEventListener('message', onMessage);
      container.addEventListener('controllerchange', onControllerChange);
      cleanups.push(() => {
        container.removeEventListener('message', onMessage);
        container.removeEventListener('controllerchange', onControllerChange);
      });
    }

    const applyRegistration = (registration: ServiceWorkerRegistration) => {
      if (disposed) return;
      activeRegistration = registration;
      if (registration.waiting) {
        settingsStore.updateAvailable = true;
      }
      if (typeof registration.addEventListener === 'function') {
        const onUpdateFound = () => {
          const installing = registration.installing;
          if (!installing || typeof installing.addEventListener !== 'function') return;
          const onStateChange = () => {
            if (installing.state === 'installed' && !disposed && container.controller) {
              settingsStore.updateAvailable = true;
            }
          };
          installing.addEventListener('statechange', onStateChange);
        };
        registration.addEventListener('updatefound', onUpdateFound);
        cleanups.push(() => registration.removeEventListener('updatefound', onUpdateFound));
      }
    };

    try {
      const registrationPromise = container.register('/sw.js');
      if (registrationPromise && typeof registrationPromise.then === 'function') {
        void registrationPromise.then(applyRegistration).catch(() => {
          /* Service workers are optional (private browsing, insecure context). */
        });
      }
    } catch {
      /* Service workers are optional. */
    }
  }

  return () => {
    disposed = true;
    activeRegistration = null;
    pendingReload = false;
    deferredPrompt = null;
    for (const cleanup of cleanups.splice(0)) cleanup();
  };
}

export function applyUpdate(): void {
  if (postSkipWaiting(activeRegistration)) return;
  if (
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !navigator.serviceWorker
  ) {
    return;
  }
  const container = navigator.serviceWorker;
  if (typeof container.getRegistration === 'function') {
    void container
      .getRegistration()
      .then((registration) => {
        if (postSkipWaiting(registration)) return undefined;
        if (container.ready && typeof container.ready.then === 'function') {
          return container.ready.then((readyRegistration) => {
            postSkipWaiting(readyRegistration);
            return undefined;
          });
        }
        return undefined;
      })
      .catch(() => {
        /* No waiting worker to activate. */
      });
    return;
  }
  if (container.ready && typeof container.ready.then === 'function') {
    void container.ready
      .then((registration) => {
        postSkipWaiting(registration);
      })
      .catch(() => {
        /* No waiting worker to activate. */
      });
  }
}

export function dismissUpdate(): void {
  settingsStore.dismissUpdate();
}
