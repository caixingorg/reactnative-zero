/**
 * @module core/network/http-client
 * 职责：封装 Axios 请求执行、自动注入鉴权头、单飞（Single-Flight）Token 刷新互斥锁与过期重放机制。
 * 边界：仅负责传输编排与并发控制；具体协议信封、业务错误码映射及刷新接口由注入的 `BackendAdapter` 实现。
 */
import {
  AxiosHeaders,
  create as createAxiosInstance,
  type AxiosAdapter,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { AuthSessionStore } from '../auth/auth-session-store';
import { sessionTokensSchema } from '../auth/session-schemas';
import type { Logger } from '../observability/observability';
import { isTerminalRefreshFailure } from './refresh-failure-policy';
import { parseResponse } from './response-validation';
import {
  AppApiError,
  type BackendAdapter,
  type HttpClient,
  type HttpMethod,
  type HttpTransportDriver,
  type AuthorizedAttemptResult,
  type RawHttpRequest,
  type RawHttpResponse,
  type RequestConfig,
} from './types';

function toAxiosAdapter(transport: HttpTransportDriver): AxiosAdapter {
  return async (config: InternalAxiosRequestConfig) => {
    const base = config.baseURL ? config.baseURL.replace(/\/$/, '') : '';
    const path = config.url ?? '';
    const fullUrl = /^https?:\/\//i.test(path)
      ? path
      : `${base}${path.startsWith('/') ? '' : '/'}${path}`;

    const plainHeaders: Record<string, string> = {};
    if (config.headers) {
      const jsonHeaders = config.headers.toJSON();
      for (const [k, v] of Object.entries(jsonHeaders)) {
        if (typeof v === 'string') {
          plainHeaders[k] = v;
        }
      }
    }

    let parsedData: unknown = config.data;
    if (typeof config.data === 'string') {
      try {
        parsedData = JSON.parse(config.data);
      } catch {
        parsedData = config.data;
      }
    }

    const rawResponse = await transport({
      url: fullUrl,
      signal: config.signal instanceof AbortSignal ? config.signal : undefined,
      method: (config.method?.toUpperCase() as HttpMethod | undefined) ?? 'GET',
      headers: plainHeaders,
      params: config.params as Record<string, unknown> | undefined,
      data: parsedData,
    });

    return {
      data: rawResponse.data,
      status: rawResponse.status,
      statusText: String(rawResponse.status),
      headers: rawResponse.headers,
      config,
    };
  };
}

export interface CreateHttpClientOptions {
  getBaseUrl: () => string;
  backendAdapter: BackendAdapter;
  authSessionStore: AuthSessionStore;
  logger: Logger;
  httpTransport?: HttpTransportDriver;
}

// 原因：内置单飞刷新互斥锁并比对请求发出时的旧凭证与当前最新凭证，彻底消除并发及晚到 401 引起的二次重复刷新竞态
export function createHttpClient({
  getBaseUrl,
  backendAdapter,
  authSessionStore,
  logger,
  httpTransport,
}: CreateHttpClientOptions): HttpClient {
  const axiosInstance: AxiosInstance = createAxiosInstance({
    timeout: 15000,
    validateStatus: () => true,
    adapter: httpTransport ? toAxiosAdapter(httpTransport) : undefined,
  });

  let inflightRefresh: { revision: number; promise: Promise<void> } | null = null;

  function assertCurrentSession(revision: number): void {
    if (authSessionStore.getState().getSessionRevision() !== revision) {
      throw new AppApiError({
        kind: 'unauthorized',
        code: 'SESSION_CHANGED',
        message: '登录状态已变更，已停止原请求',
      });
    }
  }

  async function executeRaw(req: RawHttpRequest): Promise<RawHttpResponse> {
    const response = await axiosInstance.request({
      baseURL: getBaseUrl(),
      url: req.url,
      signal: req.signal,
      method: req.method,
      headers: new AxiosHeaders(req.headers ?? {}),
      params: req.params,
      data: req.data,
    });

    const responseHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(response.headers)) {
      if (typeof v === 'string') {
        responseHeaders[k] = v;
      }
    }

    return {
      status: response.status,
      headers: responseHeaders,
      data: response.data,
    };
  }

  function refreshOnce(failedAccessToken: string | null, revision: number): Promise<void> {
    if (inflightRefresh?.revision === revision) {
      return inflightRefresh.promise;
    }

    // 只在同一会话内共用刷新任务。旧请求完成时不能写入凭证、登出或释放新会话的锁。
    const promise = (async () => {
      try {
        const [latestStoredAccess, refreshToken] = await Promise.all([
          authSessionStore.getState().getAccessToken(),
          authSessionStore.getState().getRefreshToken(),
        ]);
        assertCurrentSession(revision);

        if (
          failedAccessToken &&
          latestStoredAccess &&
          refreshToken &&
          latestStoredAccess !== failedAccessToken
        ) {
          return;
        }

        if (!refreshToken) {
          throw new AppApiError({
            kind: 'unauthorized',
            code: 'MISSING_REFRESH_TOKEN',
            message: '登录状态已失效，请重新登录',
            httpStatus: 401,
          });
        }

        const freshTokens = parseResponse(
          sessionTokensSchema,
          await backendAdapter.refreshSession(refreshToken, executeRaw),
        );
        assertCurrentSession(revision);
        await authSessionStore.getState().updateTokens(freshTokens);
        logger.info('Access token refreshed via single-flight coordinator');
      } catch (refreshError) {
        assertCurrentSession(revision);
        const normalized = backendAdapter.normalizeError(refreshError);
        const isAuthInvalid = backendAdapter.isTerminalRefreshFailure
          ? backendAdapter.isTerminalRefreshFailure(normalized)
          : isTerminalRefreshFailure(normalized);
        if (isAuthInvalid) {
          logger.warn('Refresh token rejected by server; clearing session');
          await authSessionStore.getState().clearSession();
          throw new AppApiError({
            kind: 'unauthorized',
            code: normalized.code,
            message: normalized.message,
            httpStatus: normalized.httpStatus ?? 401,
          });
        }
        logger.warn(
          'Token refresh failed due to transient network/server error; preserving session',
        );
        throw normalized;
      } finally {
        if (inflightRefresh?.revision === revision) {
          inflightRefresh = null;
        }
      }
    })();

    inflightRefresh = { revision, promise };
    return promise;
  }

  async function sendWithRetry<T>(
    method: HttpMethod,
    path: string,
    data: unknown,
    config: RequestConfig | undefined,
  ): Promise<T> {
    try {
      const send = (headers: Record<string, string>) =>
        executeRaw({
          url: path,
          method,
          headers,
          params: config?.params,
          signal: config?.signal,
          data,
        });
      const response = config?.skipAuth
        ? await send({ ...config.headers })
        : await executeAuthorized(send, config?.headers);
      return backendAdapter.unwrapEnvelope<T>(response.status, response.data);
    } catch (err) {
      throw backendAdapter.normalizeError(err);
    }
  }

  async function executeAuthorized<R extends AuthorizedAttemptResult>(
    run: (authHeaders: Record<string, string>) => Promise<R>,
    headers?: Record<string, string>,
  ): Promise<R> {
    const revision = authSessionStore.getState().getSessionRevision();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const token = await authSessionStore.getState().getAccessToken();
      assertCurrentSession(revision);
      const result = await run(
        token ? backendAdapter.attachAuthHeaders({ ...headers }, token) : { ...headers },
      );
      assertCurrentSession(revision);
      if (!backendAdapter.isAccessTokenExpired(result.status, result.data)) {
        return result;
      }
      if (attempt === 0) {
        await refreshOnce(token, revision);
        assertCurrentSession(revision);
      }
    }
    await authSessionStore.getState().clearSession();
    throw new AppApiError({
      kind: 'unauthorized',
      code: 'REPLAY_STILL_UNAUTHORIZED',
      message: '登录状态已失效，请重新登录',
      httpStatus: 401,
    });
  }

  return {
    getBaseUrl,
    executeAuthorized(run) {
      return executeAuthorized(run);
    },
    request<T>(
      method: HttpMethod,
      path: string,
      data?: unknown,
      config?: RequestConfig,
    ): Promise<T> {
      return sendWithRetry<T>(method, path, data, config);
    },
    get<T>(path: string, config?: RequestConfig): Promise<T> {
      return sendWithRetry<T>('GET', path, undefined, config);
    },
    post<T>(path: string, data?: unknown, config?: RequestConfig): Promise<T> {
      return sendWithRetry<T>('POST', path, data, config);
    },
    put<T>(path: string, data?: unknown, config?: RequestConfig): Promise<T> {
      return sendWithRetry<T>('PUT', path, data, config);
    },
    delete<T>(path: string, config?: RequestConfig): Promise<T> {
      return sendWithRetry<T>('DELETE', path, undefined, config);
    },
  };
}
