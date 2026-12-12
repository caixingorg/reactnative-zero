import { z } from 'zod';
import {
  nonBlankString,
  pageSchema,
  parsePage,
  parseResponse,
} from '@/core/network/response-validation';
import type { HttpClient } from '@/core/network/types';
import type { FeedDetailItem, PaginatedFeedResponse } from '../types';

const summarySchema = z.object({
  id: nonBlankString,
  title: z.string(),
  summary: z.string(),
  category: z.string(),
  status: z.enum(['published', 'review', 'draft']),
  coverUrl: z.string(),
  publishedAt: z.string(),
});
const feedPageSchema = pageSchema(summarySchema);
const detailSchema = summarySchema.extend({ content: z.string() });

export async function fetchFeedPage(
  httpClient: HttpClient,
  page: number,
  signal?: AbortSignal,
): Promise<PaginatedFeedResponse> {
  const body = await httpClient.get<unknown>('/feed', { params: { page }, signal });
  return parsePage(feedPageSchema, body, page);
}

export async function fetchFeedDetail(
  httpClient: HttpClient,
  itemId: string,
  signal?: AbortSignal,
): Promise<FeedDetailItem> {
  const body = await httpClient.get<unknown>(`/feed/${encodeURIComponent(itemId)}`, { signal });
  return parseResponse(
    detailSchema.refine((detail) => detail.id === itemId),
    body,
  );
}
