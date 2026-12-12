/**
 * @module core/auth/social-auth
 * 职责：第三方社交登录的可插拔契约与编排器（支持 Apple / Google / X / 微信），统一处理单飞并发锁、平台过滤与后端换票。
 * 边界：零闭源商业 SDK 依赖；所有驱动仅在用户点击登录且通过隐私合规门禁（ADR-0004）后惰性触发。
 */
import type { SocialAuthFlags, SocialAuthProviderId } from '../config/types';
import { parseResponse } from '../network/response-validation';
import type { HttpClient, LoginResult } from '../network/types';
import type { AuthSessionStore } from './auth-session-store';
import { loginResultSchema } from './session-schemas';

export type { SocialAuthFlags, SocialAuthProviderId } from '../config/types';

export interface SocialAuthCredential {
  readonly provider: SocialAuthProviderId;
  readonly authCode?: string;
  readonly idToken?: string;
  readonly nonce?: string;
  readonly state?: string;
}

export interface SocialAuthDriver {
  readonly provider: SocialAuthProviderId;
  isAvailable?: () => boolean;
  authorize(): Promise<SocialAuthCredential>;
}

export type SocialAuthDriverMap = Partial<Record<SocialAuthProviderId, SocialAuthDriver>>;

declare module '../runtime/runtime-types' {
  interface CapabilityOverrideMap {
    socialAuthDrivers?: SocialAuthDriverMap;
  }
}

export class SocialAuthError extends Error {
  public readonly code: 'SOCIAL_AUTH_CANCELLED' | 'SOCIAL_AUTH_UNAVAILABLE' | 'SOCIAL_AUTH_FAILED';
  public readonly provider: SocialAuthProviderId;

  constructor(
    code: 'SOCIAL_AUTH_CANCELLED' | 'SOCIAL_AUTH_UNAVAILABLE' | 'SOCIAL_AUTH_FAILED',
    provider: SocialAuthProviderId,
    message: string,
  ) {
    super(message);
    this.name = 'SocialAuthError';
    this.code = code;
    this.provider = provider;
  }
}

const PROVIDER_DISPLAY_ORDER: readonly SocialAuthProviderId[] = ['apple', 'google', 'x', 'wechat'];

// 原因：遵循 App Store 4.8，Apple 登录仅在 iOS 展示且排在首位；其余渠道仅在配置开启且已注入可用驱动时展示
export function resolveAvailableSocialProviders(options: {
  flags?: SocialAuthFlags;
  drivers: SocialAuthDriverMap;
  platformOS: string;
}): SocialAuthProviderId[] {
  const { flags, drivers, platformOS } = options;
  if (!flags) {
    return [];
  }

  return PROVIDER_DISPLAY_ORDER.filter((provider) => {
    if (!flags[provider]) {
      return false;
    }
    if (provider === 'apple' && platformOS !== 'ios') {
      return false;
    }
    const driver = drivers[provider];
    if (!driver) {
      return false;
    }
    return driver.isAvailable ? driver.isAvailable() : true;
  });
}

export interface SocialAuthCoordinator {
  signIn(provider: SocialAuthProviderId): Promise<LoginResult>;
}

export function createSocialAuthCoordinator(options: {
  drivers: SocialAuthDriverMap;
  httpClient: HttpClient;
  authSessionStore: AuthSessionStore;
  endpoint?: string;
}): SocialAuthCoordinator {
  let activeSignIn: Promise<LoginResult> | null = null;
  const endpoint = options.endpoint ?? '/auth/social-login';

  return {
    signIn(provider: SocialAuthProviderId): Promise<LoginResult> {
      if (activeSignIn) {
        return activeSignIn;
      }

      const driver = options.drivers[provider];
      if (!driver || (driver.isAvailable && !driver.isAvailable())) {
        return Promise.reject(
          new SocialAuthError(
            'SOCIAL_AUTH_UNAVAILABLE',
            provider,
            `Social auth driver "${provider}" is not available.`,
          ),
        );
      }

      const run = (async (): Promise<LoginResult> => {
        const credential = await driver.authorize();
        const body = await options.httpClient.post<unknown>(
          endpoint,
          {
            provider: credential.provider,
            authCode: credential.authCode,
            idToken: credential.idToken,
            nonce: credential.nonce,
          },
          { skipAuth: true },
        );
        const result = parseResponse(loginResultSchema, body);
        await options.authSessionStore.getState().establishSession(result);
        return result;
      })();

      activeSignIn = run.finally(() => {
        activeSignIn = null;
      });

      return activeSignIn;
    },
  };
}
