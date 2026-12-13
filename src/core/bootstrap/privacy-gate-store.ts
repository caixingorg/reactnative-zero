/**
 * @module core/bootstrap/privacy-gate-store
 * 职责：两阶段隐私合规门禁状态机（ADR-0004），管控用户同意状态、协议升版重签与 Phase 2 延迟 SDK 初始化/撤回钩子。
 * 边界：任何读取设备标识符或上报遥测的第三方 SDK 必须经由 `DeferredSdkInitializer` 注册，严禁在模块加载期直接初始化。
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { AppIdentity } from '../config/types';
import type { ObservabilitySuite } from '../observability/observability';
import type { KeyValueStorageDriver } from '../storage/types';

export const ACCEPTED_PRIVACY_VERSION_KEY = 'compliance.accepted_privacy_version';

export type BootstrapPhase = 'awaiting-consent' | 'ready';

export interface DeferredSdkInitializer {
  id: string;
  init: () => void | Promise<void>;
  onConsentRevoked?: () => void;
}

export interface PrivacyGateState {
  phase: BootstrapPhase;
  acceptedVersion: string | undefined;
  declinedNoticeVisible: boolean;
  phase2Initialized: boolean;
  acceptPrivacyPolicy: () => void;
  declinePrivacyPolicy: () => void;
  resetPrivacyConsent: () => void;
  ensurePhase2Initialized: () => void;
}

export type PrivacyGateStore = StoreApi<PrivacyGateState>;

export interface CreatePrivacyGateStoreOptions {
  identity: AppIdentity;
  keyValueStorage: KeyValueStorageDriver;
  observability: ObservabilitySuite;
  deferredInitializers?: DeferredSdkInitializer[];
}

export function hasGrantedCurrentPrivacyConsent(
  identity: AppIdentity,
  keyValueStorage: KeyValueStorageDriver,
): boolean {
  if (!identity.compliance.requirePrivacyConsent) {
    return true;
  }
  return keyValueStorage.getString(ACCEPTED_PRIVACY_VERSION_KEY) === identity.privacyPolicyVersion;
}

// 原因：遵循 ADR-0004，严格拦截未授权前的二阶段敏感 SDK 唤醒，满足国内应用市场审核红线并支持协议升版重签
export function createPrivacyGateStore({
  identity,
  keyValueStorage,
  observability,
  deferredInitializers = [],
}: CreatePrivacyGateStoreOptions): PrivacyGateStore {
  const storedVersion = keyValueStorage.getString(ACCEPTED_PRIVACY_VERSION_KEY);
  const initialPhase: BootstrapPhase = hasGrantedCurrentPrivacyConsent(identity, keyValueStorage)
    ? 'ready'
    : 'awaiting-consent';

  // 每次尝试独立标记，撤回前的异步失败不得影响重新授权后的新尝试。
  const attempts = new Map<string, symbol>();
  let generation = 0;
  let revoking = false;

  function runPhase2Hooks(start: number): void {
    const builtInHooks: DeferredSdkInitializer[] = [
      {
        id: 'core:error-reporter',
        init: () => observability.errorReporter.initialize(),
        onConsentRevoked: () => observability.errorReporter.suspend?.(),
      },
      {
        id: 'core:analytics',
        init: () => observability.analytics.initialize(),
        onConsentRevoked: () => observability.analytics.suspend?.(),
      },
      ...deferredInitializers,
    ];

    for (const hook of builtInHooks) {
      if (start !== generation) return;
      if (attempts.has(hook.id)) continue;
      const marker = Symbol(hook.id);
      attempts.set(hook.id, marker);
      const failed = () => {
        if (attempts.get(hook.id) !== marker) return;
        attempts.delete(hook.id);
        observability.logger.error(`Deferred SDK initializer failed [${hook.id}]`);
      };
      try {
        const result = hook.init();
        if (result) void Promise.resolve(result).catch(failed);
      } catch {
        failed();
      }
    }
  }

  function revokePhase2Hooks(): void {
    generation += 1;
    observability.revokeConsent();
    attempts.delete('core:error-reporter');
    attempts.delete('core:analytics');

    for (const hook of deferredInitializers) {
      if (hook.onConsentRevoked) {
        try {
          hook.onConsentRevoked();
        } catch (err) {
          observability.logger.error(`Deferred SDK revoke handler threw [${hook.id}]`, {
            error: err instanceof Error ? err.message : String(err),
          });
        }
        attempts.delete(hook.id);
      }
    }
  }

  return createStore<PrivacyGateState>((set, get) => ({
    phase: initialPhase,
    acceptedVersion: storedVersion,
    declinedNoticeVisible: false,
    phase2Initialized: false,
    ensurePhase2Initialized: () => {
      const current = get();
      if (revoking || current.phase !== 'ready') return;
      const start = generation;
      if (!current.phase2Initialized) set({ phase2Initialized: true });
      runPhase2Hooks(start);
    },
    acceptPrivacyPolicy: () => {
      if (revoking) return;
      keyValueStorage.setString(ACCEPTED_PRIVACY_VERSION_KEY, identity.privacyPolicyVersion);
      set({
        phase: 'ready',
        acceptedVersion: identity.privacyPolicyVersion,
        declinedNoticeVisible: false,
      });
      get().ensurePhase2Initialized();
    },
    declinePrivacyPolicy: () => {
      set({ declinedNoticeVisible: true });
    },
    resetPrivacyConsent: () => {
      if (revoking) return;
      keyValueStorage.deleteKey(ACCEPTED_PRIVACY_VERSION_KEY);
      if (identity.compliance.requirePrivacyConsent) {
        // 撤回处理器可能同步回调门禁，清理完成前禁止重新启动 SDK。
        revoking = true;
        try {
          revokePhase2Hooks();
        } finally {
          revoking = false;
          set({
            phase: 'awaiting-consent',
            acceptedVersion: undefined,
            declinedNoticeVisible: false,
            phase2Initialized: false,
          });
        }
        return;
      }
      set({
        phase: 'ready',
        acceptedVersion: undefined,
        declinedNoticeVisible: false,
      });
    },
  }));
}
