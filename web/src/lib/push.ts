// Web Push support detection and subscription helpers (NTF-1, NTF-3, NTF-4).
import { ApiError, api } from './api/client';
import { detectInstallPlatform, isStandalone } from './pwa';

export type PushSupportState =
  'disabled' | 'ios_not_installed' | 'unsupported' | 'denied' | 'ready';

export type EnablePushResult =
  | { status: 'subscribed'; endpoint: string }
  | { status: 'denied' }
  | { status: 'dismissed' }
  | { status: 'error' };

interface SubscriptionJson {
  endpoint?: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
}

export function urlBase64ToUint8Array(base64Url: string): Uint8Array {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function hasNotificationApi(): boolean {
  return typeof Notification !== 'undefined';
}

function hasPushManagerApi(): boolean {
  return typeof PushManager !== 'undefined';
}

function hasServiceWorkerApi(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.serviceWorker);
}

export function detectPushSupport(pushEnabled: boolean): PushSupportState {
  if (!pushEnabled) return 'disabled';
  if (detectInstallPlatform() === 'ios' && !isStandalone()) return 'ios_not_installed';
  if (!hasNotificationApi() || !hasPushManagerApi() || !hasServiceWorkerApi()) {
    return 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  return 'ready';
}

export async function getCurrentSubscription(): Promise<PushSubscription | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker) return null;
    const ready = navigator.serviceWorker.ready;
    if (!ready || typeof ready.then !== 'function') return null;
    const registration = await ready;
    const pushManager = registration?.pushManager;
    if (!pushManager || typeof pushManager.getSubscription !== 'function') return null;
    const subscription = await pushManager.getSubscription();
    return subscription ?? null;
  } catch {
    return null;
  }
}

function extractSubscriptionKeys(subscription: PushSubscription): {
  endpoint: string;
  p256dh: string;
  auth: string;
} {
  let json: SubscriptionJson = {};
  if (typeof subscription.toJSON === 'function') {
    json = subscription.toJSON() as SubscriptionJson;
  }
  const endpoint = subscription.endpoint || json.endpoint || '';
  if (!endpoint) throw new Error('Push subscription has no endpoint');

  let p256dh = json.keys?.p256dh ?? '';
  let auth = json.keys?.auth ?? '';

  if (!p256dh && typeof subscription.getKey === 'function') {
    const key = subscription.getKey('p256dh');
    if (key) p256dh = arrayBufferToBase64Url(key);
  }
  if (!auth && typeof subscription.getKey === 'function') {
    const key = subscription.getKey('auth');
    if (key) auth = arrayBufferToBase64Url(key);
  }

  if (!p256dh || !auth) throw new Error('Push subscription has no encryption keys');
  return { endpoint, p256dh, auth };
}

// The daemon refused this subscription for good, so retrying it cannot succeed.
function isDefinitiveRefusal(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('status' in error)) return false;
  const { status } = error as { status?: unknown };
  return status === 400 || status === 403 || status === 422;
}

export async function enablePushNotifications(publicKey: string): Promise<EnablePushResult> {
  try {
    if (typeof Notification === 'undefined') return { status: 'error' };
    let permission: NotificationPermission = Notification.permission;
    if (permission !== 'granted') {
      if (typeof Notification.requestPermission !== 'function') return { status: 'error' };
      permission = await Notification.requestPermission();
    }
    if (permission === 'denied') return { status: 'denied' };
    if (permission !== 'granted') return { status: 'dismissed' };

    if (typeof navigator === 'undefined' || !navigator.serviceWorker) {
      return { status: 'error' };
    }
    const registration = await navigator.serviceWorker.ready;
    const pushManager = registration?.pushManager;
    if (!pushManager) return { status: 'error' };

    let subscription = await pushManager.getSubscription();
    const createdLocally = !subscription;
    if (!subscription) {
      const applicationServerKey = urlBase64ToUint8Array(publicKey);
      subscription = await pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as BufferSource,
      });
    }
    if (!subscription) return { status: 'error' };

    const keys = extractSubscriptionKeys(subscription);
    try {
      await api.subscribePush({
        endpoint: keys.endpoint,
        keys: { p256dh: keys.p256dh, auth: keys.auth },
      });
    } catch (error) {
      // Otherwise the browser would look subscribed while the daemon has no record.
      if (createdLocally && isDefinitiveRefusal(error)) {
        await subscription.unsubscribe().catch(() => false);
      }
      return { status: 'error' };
    }
    return { status: 'subscribed', endpoint: keys.endpoint };
  } catch {
    return { status: 'error' };
  }
}

function isNotFoundError(error: unknown): boolean {
  if (error instanceof ApiError) return error.status === 404;
  if (typeof error === 'object' && error !== null && 'status' in error) {
    return (error as { status?: unknown }).status === 404;
  }
  return false;
}

export async function disablePushNotifications(): Promise<boolean> {
  try {
    const subscription = await getCurrentSubscription();
    if (!subscription) return true;
    try {
      await api.unsubscribePush({ endpoint: subscription.endpoint });
    } catch (error) {
      if (!isNotFoundError(error)) return false;
    }
    if (typeof subscription.unsubscribe === 'function') {
      await subscription.unsubscribe();
    }
    return true;
  } catch {
    return false;
  }
}

export async function sendTestNotification(): Promise<boolean> {
  try {
    const subscription = await getCurrentSubscription();
    if (!subscription) return false;
    await api.sendTestPush({ endpoint: subscription.endpoint });
    return true;
  } catch {
    return false;
  }
}
