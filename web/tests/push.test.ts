import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../src/lib/api/client';
import { enablePushNotifications } from '../src/lib/push';

const PUBLIC_KEY =
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const ENDPOINT = 'https://push.example.com/subscriptions/abc';

const unsubscribe = vi.fn<() => Promise<boolean>>();
const subscribe = vi.fn<() => Promise<PushSubscription>>();
const getSubscription = vi.fn<() => Promise<PushSubscription | null>>();

const subscription = {
  endpoint: ENDPOINT,
  toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'p256dh-key', auth: 'auth-key' } }),
  unsubscribe,
} as unknown as PushSubscription;

function refuseWith(error: unknown): void {
  vi.spyOn(api, 'subscribePush').mockRejectedValue(error);
}

describe('enablePushNotifications cleanup', () => {
  beforeEach(() => {
    unsubscribe.mockReset().mockResolvedValue(true);
    subscribe.mockReset().mockResolvedValue(subscription);
    getSubscription.mockReset().mockResolvedValue(null);
    vi.stubGlobal('Notification', { permission: 'granted' });
    vi.stubGlobal('navigator', {
      serviceWorker: { ready: Promise.resolve({ pushManager: { getSubscription, subscribe } }) },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    ['ApiError 400', new ApiError(400, 'bad_request', 'refused')],
    ['ApiError 403', new ApiError(403, 'forbidden_origin', 'refused')],
    ['ApiError 422', new ApiError(422, 'bad_subscription', 'refused')],
    ['status object 422', { status: 422 }],
  ])('unsubscribes a new subscription on %s', async (_name, error) => {
    refuseWith(error);
    expect(await enablePushNotifications(PUBLIC_KEY)).toEqual({ status: 'error' });
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('still reports an error when the cleanup itself fails', async () => {
    refuseWith(new ApiError(422, 'bad_subscription', 'refused'));
    unsubscribe.mockRejectedValue(new Error('unsubscribe failed'));
    expect(await enablePushNotifications(PUBLIC_KEY)).toEqual({ status: 'error' });
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ApiError 503', new ApiError(503, 'engine_unavailable', 'unavailable')],
    ['a network error', new TypeError('Failed to fetch')],
  ])('keeps a new subscription on %s', async (_name, error) => {
    refuseWith(error);
    expect(await enablePushNotifications(PUBLIC_KEY)).toEqual({ status: 'error' });
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(unsubscribe).not.toHaveBeenCalled();
  });

  it('keeps a subscription that existed before the call on 422', async () => {
    getSubscription.mockResolvedValue(subscription);
    refuseWith(new ApiError(422, 'bad_subscription', 'refused'));
    expect(await enablePushNotifications(PUBLIC_KEY)).toEqual({ status: 'error' });
    expect(subscribe).not.toHaveBeenCalled();
    expect(unsubscribe).not.toHaveBeenCalled();
  });

  it('keeps a new subscription the daemon accepts', async () => {
    vi.spyOn(api, 'subscribePush').mockResolvedValue(undefined);
    expect(await enablePushNotifications(PUBLIC_KEY)).toEqual({
      status: 'subscribed',
      endpoint: ENDPOINT,
    });
    expect(unsubscribe).not.toHaveBeenCalled();
  });
});
