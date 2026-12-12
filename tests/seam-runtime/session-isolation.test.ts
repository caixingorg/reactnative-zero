import { createSocialAuthCoordinator, SocialAuthError } from '@/core/auth/social-auth';
import type { RawHttpRequest, RawHttpResponse } from '@/core/network/types';
import { createMemorySecretStorage } from '@/core/storage/memory-storage';
import { createMockHttpTransport } from '@/shared';
import { createTestRuntime } from '../helpers/create-test-runtime';

function session(id: string) {
  return {
    user: { id, username: id, displayName: id },
    tokens: { accessToken: id + '-access', refreshToken: id + '-refresh' },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const expired = { status: 401, headers: {}, data: null };
const success = { status: 200, headers: {}, data: session('refreshed').tokens };

describe('Session isolation across asynchronous operations', () => {
  it('shares an active social sign-in, then allows retry after cancellation and success', async () => {
    const runtime = createTestRuntime({ overrides: { httpTransport: createMockHttpTransport() } });
    runtime.privacyGateStore.getState().acceptPrivacyPolicy();
    const authorize = jest
      .fn()
      .mockRejectedValueOnce(new SocialAuthError('SOCIAL_AUTH_CANCELLED', 'google', 'cancelled'))
      .mockResolvedValue({ provider: 'google', authCode: 'test' });
    const coordinator = createSocialAuthCoordinator({
      drivers: { google: { provider: 'google', authorize } },
      httpClient: runtime.httpClient,
      authSessionStore: runtime.authSessionStore,
    });
    const first = coordinator.signIn('google');
    expect(coordinator.signIn('google')).toBe(first);
    await expect(first).rejects.toMatchObject({ code: 'SOCIAL_AUTH_CANCELLED' });
    await coordinator.signIn('google');
    await runtime.authSessionStore.getState().clearSession();
    await coordinator.signIn('google');
    expect(authorize).toHaveBeenCalledTimes(3);
    expect(runtime.authSessionStore.getState().status).toBe('authenticated');
  });

  it.each([success, expired])(
    'discards a late refresh (HTTP $status) without rewriting or clearing the next account',
    async (response) => {
      const started = deferred<void>();
      const refresh = deferred<RawHttpResponse>();
      const httpTransport = jest.fn(async (request: RawHttpRequest) => {
        if (request.url.endsWith('/auth/refresh')) {
          started.resolve();
          return refresh.promise;
        }
        return expired;
      });
      const { authSessionStore, httpClient } = createTestRuntime({ overrides: { httpTransport } });
      const auth = authSessionStore.getState();
      await auth.establishSession(session('first'));
      const request = httpClient.post('/orders', {});
      await started.promise;
      await auth.clearSession();
      await auth.establishSession(session('second'));
      refresh.resolve(response);
      await expect(request).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      expect(httpTransport).toHaveBeenCalledTimes(2);
      expect(await auth.getAccessToken()).toBe(session('second').tokens.accessToken);
      expect(await auth.getRefreshToken()).toBe(session('second').tokens.refreshToken);
      expect(authSessionStore.getState().user?.id).toBe('second');
    },
  );

  it('allows a new session to refresh independently while the old one is still pending', async () => {
    const started = deferred<void>();
    const oldRefresh = deferred<RawHttpResponse>();
    let refreshCount = 0;
    const httpTransport = async (request: RawHttpRequest) => {
      if (request.url.endsWith('/auth/refresh')) {
        refreshCount += 1;
        if (refreshCount === 1) {
          started.resolve();
          return oldRefresh.promise;
        }
        return success;
      }
      return request.headers?.Authorization === 'Bearer refreshed-access'
        ? { status: 200, headers: {}, data: { ok: true } }
        : expired;
    };
    const { authSessionStore, httpClient } = createTestRuntime({ overrides: { httpTransport } });
    const auth = authSessionStore.getState();
    await auth.establishSession(session('first'));
    const first = httpClient.get('/profile');
    await started.promise;
    await auth.clearSession();
    await auth.establishSession(session('second'));
    await expect(httpClient.get('/profile')).resolves.toEqual({ ok: true });
    oldRefresh.resolve(expired);
    await expect(first).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
    expect(refreshCount).toBe(2);
    expect(authSessionStore.getState().user?.id).toBe('second');
  });

  it('does not replay a delayed upload 401 using another account', async () => {
    const { authSessionStore, httpClient } = createTestRuntime();
    const auth = authSessionStore.getState();
    await auth.establishSession(session('first'));
    const upload = jest.fn(async () => {
      await auth.clearSession();
      await auth.establishSession(session('second'));
      return expired;
    });
    await expect(httpClient.executeAuthorized(upload)).rejects.toMatchObject({
      code: 'SESSION_CHANGED',
    });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(authSessionStore.getState().user?.id).toBe('second');
  });

  it('serializes sign-out after pending native token writes, even if one write fails', async () => {
    const storage = createMemorySecretStorage();
    const { authSessionStore } = createTestRuntime({ overrides: { secretStorage: storage } });
    const auth = authSessionStore.getState();
    await auth.establishSession(session('first'));
    const started = deferred<void>();
    const resume = deferred<void>();
    const write = storage.setSecret;
    storage.setSecret = async (key, value) => {
      if (key === 'auth.refresh_token') throw new Error('storage unavailable');
      started.resolve();
      await resume.promise;
      await write(key, value);
    };
    const saving = expect(auth.updateTokens(session('refreshed').tokens)).rejects.toThrow(
      'storage unavailable',
    );
    await started.promise;
    const clearing = auth.clearSession();
    resume.resolve();
    await Promise.all([saving, clearing]);
    expect(await auth.getAccessToken()).toBeNull();
    expect(await auth.getRefreshToken()).toBeNull();
  });
});
