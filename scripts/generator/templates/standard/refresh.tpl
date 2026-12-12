import {createTestRuntime} from './transport';
import type { RawHttpRequest, RawHttpResponse } from '@/core/network/types';
import {
  createMemoryKeyValueStorage,
  createMemorySecretStorage,
} from '@/core/storage/memory-storage';
import {waitFor} from '@testing-library/react-native';
  it('executes token refresh ONLY ONCE across 4 concurrent 401s AND a late-arriving stale-token 401', async () => {
    const secretStorage = createMemorySecretStorage();
    const keyValueStorage = createMemoryKeyValueStorage();
    await secretStorage.setSecret('auth.access_token', 'expired-access-token');
    await secretStorage.setSecret('auth.refresh_token', 'valid-refresh-token');

    let refreshCallCount = 0;

    const httpTransport = jest.fn(async (req: RawHttpRequest): Promise<RawHttpResponse> => {
      if (req.url.endsWith('/auth/refresh')) {
        refreshCallCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 15));
        return {
          status: 200,
          headers: {},
          data: {
            code: 0,
            message: 'ok',
            data: {
              accessToken: 'fresh-access-token-v2',
              refreshToken: 'fresh-refresh-token-v2',
            },
          },
        };
      }

      // Simulate slow request #5 returning 401 AFTER refresh has already completed
      if (
        req.url.endsWith('/orders/slow-5') &&
        req.headers?.Authorization === 'Bearer expired-access-token'
      ) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      const authHeader = req.headers?.Authorization ?? req.headers?.authorization;
      if (authHeader !== 'Bearer fresh-access-token-v2') {
        return {
          status: 401,
          headers: {},
          data: {
            code: 40101,
            message: 'Access token expired',
            data: null,
          },
        };
      }

      const itemId = req.url.split('/').pop();
      return {
        status: 200,
        headers: {},
        data: {
          code: 0,
          message: 'ok',
          data: { itemId, verifiedWith: authHeader },
        },
      };
    });

    const runtime = createTestRuntime({
      overrides: {
        secretStorage,
        keyValueStorage,
        httpTransport,
      },
    });
    await runtime.authSessionStore.getState().hydrateSession();

    const results = await Promise.all([
      runtime.httpClient.get<{ itemId: string; verifiedWith: string }>('/orders/1'),
      runtime.httpClient.get<{ itemId: string; verifiedWith: string }>('/orders/2'),
      runtime.httpClient.get<{ itemId: string; verifiedWith: string }>('/orders/3'),
      runtime.httpClient.get<{ itemId: string; verifiedWith: string }>('/orders/4'),
      runtime.httpClient.get<{ itemId: string; verifiedWith: string }>('/orders/slow-5'),
    ]);

    expect(refreshCallCount).toBe(1);
    expect(results.map((r) => r.itemId)).toEqual(['1', '2', '3', '4', 'slow-5']);
    expect(results.every((r) => r.verifiedWith === 'Bearer fresh-access-token-v2')).toBe(true);
    expect(await secretStorage.getSecret('auth.access_token')).toBe('fresh-access-token-v2');
    expect(keyValueStorage.getString('auth.access_token')).toBeUndefined();
  });

  it('atomically clears hardware credentials and transitions session to unauthenticated when token refresh fails', async () => {
    const secretStorage = createMemorySecretStorage();
    const keyValueStorage = createMemoryKeyValueStorage();
    await secretStorage.setSecret('auth.access_token', 'expired-access');
    await secretStorage.setSecret('auth.refresh_token', 'revoked-refresh');

    const httpTransport = jest.fn(async (req: RawHttpRequest): Promise<RawHttpResponse> => {
      if (req.url.endsWith('/auth/refresh')) {
        return {
          status: 401,
          headers: {},
          data: { code: 40102, message: 'Refresh token revoked', data: null },
        };
      }
      return {
        status: 401,
        headers: {},
        data: { code: 40101, message: 'Access token expired', data: null },
      };
    });

    const runtime = createTestRuntime({
      overrides: {
        secretStorage,
        keyValueStorage,
        httpTransport,
      },
    });
    await runtime.authSessionStore.getState().hydrateSession();
    expect(runtime.authSessionStore.getState().status).toBe('authenticated');

    await expect(runtime.httpClient.get('/profile')).rejects.toMatchObject({
      kind: 'unauthorized',
    });

    await waitFor(async () => {
      expect(runtime.authSessionStore.getState().status).toBe('unauthenticated');
      expect(await secretStorage.getSecret('auth.access_token')).toBeNull();
      expect(await secretStorage.getSecret('auth.refresh_token')).toBeNull();
    });
  });

  async function setupRefreshScenario(refreshResponse: RawHttpResponse) {
    const secretStorage = createMemorySecretStorage();
    await secretStorage.setSecret('auth.access_token', 'expired-access');
    await secretStorage.setSecret('auth.refresh_token', 'some-refresh-token');
    let refreshCalls = 0;
    const runtime = createTestRuntime({
      overrides: {
        secretStorage,
        keyValueStorage: createMemoryKeyValueStorage(),
        httpTransport: async (req) => {
          if (req.url.endsWith('/auth/refresh')) {
            refreshCalls += 1;
            return refreshResponse;
          }
          return {
            status: 401,
            headers: {},
            data: { code: 40101, message: 'Token expired', data: null },
          };
        },
      },
    });
    await runtime.authSessionStore.getState().hydrateSession();
    expect(runtime.authSessionStore.getState().status).toBe('authenticated');
    return { runtime, secretStorage, getRefreshCalls: () => refreshCalls };
  }

  it.each([
    [
      'HTTP 400 invalid_grant',
      { status: 400, headers: {}, data: { error: 'invalid_grant' } } satisfies RawHttpResponse,
    ],
    [
      'HTTP 200 business error envelope',
      {
        status: 200,
        headers: {},
        data: { code: 40102, message: 'Refresh token revoked', data: null },
      } satisfies RawHttpResponse,
    ],
    [
      'HTTP 403 envelope',
      {
        status: 403,
        headers: {},
        data: { code: 40300, message: 'Forbidden', data: null },
      } satisfies RawHttpResponse,
    ],
  ])(
    'clears the session once and rejects all concurrent waiters as unauthorized when refresh returns %s',
    async (_label, refreshResponse) => {
      const { runtime, secretStorage, getRefreshCalls } =
        await setupRefreshScenario(refreshResponse);

      const results = await Promise.allSettled([
        runtime.httpClient.get('/a'),
        runtime.httpClient.get('/b'),
        runtime.httpClient.get('/c'),
      ]);

      expect(getRefreshCalls()).toBe(1);
      for (const result of results) {
        expect(result.status).toBe('rejected');
        expect((result as PromiseRejectedResult).reason).toMatchObject({ kind: 'unauthorized' });
      }
      expect(runtime.authSessionStore.getState().status).toBe('unauthenticated');
      expect(await secretStorage.getSecret('auth.access_token')).toBeNull();
      expect(await secretStorage.getSecret('auth.refresh_token')).toBeNull();
    },
  );

  it.each<[string, RawHttpResponse, string]>([
    ['HTTP 503', { status: 503, headers: {}, data: 'Service Unavailable' }, 'network'],
    [
      'HTTP 429',
      { status: 429, headers: {}, data: { code: 42900, message: 'Too many requests', data: null } },
      'business',
    ],
    ['HTTP 408', { status: 408, headers: {}, data: 'Request Timeout' }, 'network'],
    [
      'HTTP 404 from a misrouted gateway',
      { status: 404, headers: {}, data: { code: 40400, message: 'Not Found', data: null } },
      'business',
    ],
    ['HTTP 422', { status: 422, headers: {}, data: 'Unprocessable' }, 'network'],
    [
      'HTTP 200 wrapping a server fault envelope (50000)',
      {
        status: 200,
        headers: {},
        data: { code: 50000, message: 'Redis cluster temporarily busy', data: null },
      },
      'business',
    ],
    [
      'HTTP 200 wrapping a rate-limit envelope (42900)',
      {
        status: 200,
        headers: {},
        data: { code: 42900, message: 'Refresh rate limited', data: null },
      },
      'business',
    ],
  ])(
    'preserves the session and refresh token when refresh returns transient %s',
    async (_label, refreshResponse, expectedKind) => {
      const { runtime, secretStorage, getRefreshCalls } =
        await setupRefreshScenario(refreshResponse);

      await expect(runtime.httpClient.get('/orders')).rejects.toMatchObject({
        kind: expectedKind,
      });

      expect(getRefreshCalls()).toBe(1);
      expect(runtime.authSessionStore.getState().status).toBe('authenticated');
      expect(await secretStorage.getSecret('auth.refresh_token')).toBe('some-refresh-token');
    },
  );

  it('preserves the session when the refresh request gets no response at all', async () => {
    const secretStorage = createMemorySecretStorage();
    await secretStorage.setSecret('auth.access_token', 'expired-access');
    await secretStorage.setSecret('auth.refresh_token', 'some-refresh-token');
    const runtime = createTestRuntime({
      overrides: {
        secretStorage,
        keyValueStorage: createMemoryKeyValueStorage(),
        httpTransport: async (req) => {
          if (req.url.endsWith('/auth/refresh')) {
            throw new Error('Network request failed');
          }
          return {
            status: 401,
            headers: {},
            data: { code: 40101, message: 'Token expired', data: null },
          };
        },
      },
    });
    await runtime.authSessionStore.getState().hydrateSession();

    await expect(runtime.httpClient.get('/orders')).rejects.not.toMatchObject({
      kind: 'unauthorized',
    });
    expect(runtime.authSessionStore.getState().status).toBe('authenticated');
    expect(await secretStorage.getSecret('auth.refresh_token')).toBe('some-refresh-token');
  });
