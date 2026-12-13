import type { KeyValueStorageDriver } from './types';

// v1 未记录账号归属，不能迁移给升级后第一个登录的用户。
export const LEGACY_TUS_URL_STORAGE_KEY = 'upload.tus_urls_v1';
export const TUS_URL_STORAGE_KEY = 'upload.tus_urls_v2';

export function clearUploadCheckpoints(storage: KeyValueStorageDriver): void {
  storage.deleteKey(LEGACY_TUS_URL_STORAGE_KEY);
  storage.deleteKey(TUS_URL_STORAGE_KEY);
}
