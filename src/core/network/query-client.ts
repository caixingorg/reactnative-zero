import { QueryClient } from '@tanstack/react-query';
import { AppApiError } from './types';

// 仅补偿一次短暂的传输失败。鉴权重放由 HttpClient 负责，不能再次触发刷新。
function isTransientQueryError(error: unknown): boolean {
  if (
    !(error instanceof AppApiError) ||
    error.kind === 'unauthorized' ||
    error.code === 'ERR_CANCELED'
  ) {
    return false;
  }
  const status = error.httpStatus;
  if (status === undefined) return error.kind === 'network';
  return status === 408 || status === 429 || (status >= 500 && status < 600);
}

export interface CreateAppQueryClientOptions {
  staleTimeMs?: number;
  gcTimeMs?: number;
  retry?: boolean | number;
}

// 原因：每次创建运行时均生成独立 QueryClient；缓存周期与重试次数通过显式参数注入，生产代码零测试环境嗅探分支
export function createAppQueryClient(options: CreateAppQueryClientOptions = {}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: options.staleTimeMs ?? 30_000,
        gcTime: options.gcTimeMs ?? 5 * 60_000,
        networkMode: 'online',
        refetchOnReconnect: ({ state }) =>
          state.error === null || isTransientQueryError(state.error),
        retry: options.retry ?? ((count, error) => count === 0 && isTransientQueryError(error)),
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}
