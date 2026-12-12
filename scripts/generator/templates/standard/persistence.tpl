import {waitFor} from '@testing-library/react-native';
import { QueryClient } from '@tanstack/react-query';
import {
  attachOptInQueryPersistence,
  OFFLINE_QUERY_SNAPSHOT_KEY,
} from '@/core/network/query-persistence';
import { createMemoryKeyValueStorage } from '@/core/storage/memory-storage';
  it('bounds persisted offline query snapshots to maxTotalBytes on write and discards oversized snapshots on cold-start restore', async () => {
    const storage = createMemoryKeyValueStorage();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: 0 } },
    });

    const handle = attachOptInQueryPersistence(queryClient, storage, {
      buster: '1.0.0',
      throttleTime: 0,
      maxTotalBytes: 1200,
    });

    await queryClient.fetchQuery({
      queryKey: ['older-feed'],
      queryFn: async () => ({ text: 'a'.repeat(500) }),
      meta: { persistOffline: true },
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    await queryClient.fetchQuery({
      queryKey: ['newer-feed'],
      queryFn: async () => ({ text: 'b'.repeat(500) }),
      meta: { persistOffline: true },
    });

    await waitFor(() => {
      const saved = storage.getString(OFFLINE_QUERY_SNAPSHOT_KEY);
      expect(saved).toBeDefined();
      expect(Buffer.byteLength(saved!, 'utf8')).toBeLessThanOrEqual(1200);
      expect(saved).toContain('newer-feed');
      expect(saved).not.toContain('older-feed');
    });

    handle.unsubscribe();
    queryClient.clear();

    // Oversized pre-existing snapshot is cleared and skipped during cold-start restore
    storage.setString(OFFLINE_QUERY_SNAPSHOT_KEY, JSON.stringify({ huge: 'x'.repeat(5000) }));
    const coldClient = new QueryClient({
      defaultOptions: { queries: { gcTime: 0 } },
    });
    const coldHandle = attachOptInQueryPersistence(coldClient, storage, {
      buster: '1.0.0',
      throttleTime: 0,
      maxTotalBytes: 1200,
    });

    expect(storage.getString(OFFLINE_QUERY_SNAPSHOT_KEY)).toBeUndefined();
    expect(coldClient.getQueryCache().getAll()).toHaveLength(0);
    coldHandle.unsubscribe();
    coldClient.clear();
  });
