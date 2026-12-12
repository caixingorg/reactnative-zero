import { z } from 'zod';
import { AppApiError } from './types';

export const nonBlankString = z.string().regex(/\S/);

function invalidResponse(): AppApiError {
  // 异常与日志都不携带原始响应、令牌或 Zod 输入细节。
  return new AppApiError({
    kind: 'unknown',
    code: 'INVALID_RESPONSE',
    message: 'Invalid server response',
  });
}

export function parseResponse<T>(schema: z.ZodType<T>, payload: unknown): T {
  const parsed = schema.safeParse(payload);
  if (!parsed.success) throw invalidResponse();
  return parsed.data;
}

export function pageSchema<T>(item: z.ZodType<T>) {
  return z.object({ items: z.array(item), nextPage: z.int().positive().nullable() });
}

export function parsePage<T extends { nextPage: number | null }>(
  schema: z.ZodType<T>,
  payload: unknown,
  page: number,
): T {
  const result = parseResponse(schema, payload);
  if (result.nextPage !== null && result.nextPage <= page) throw invalidResponse();
  return result;
}

export function responseErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AppApiError && error.code === 'INVALID_RESPONSE') return fallback;
  return error instanceof Error ? error.message : fallback;
}
