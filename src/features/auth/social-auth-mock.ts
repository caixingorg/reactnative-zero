import type { SocialAuthDriverMap, SocialAuthProviderId } from '@/core/auth/social-auth';

const MOCK_PROVIDERS: readonly SocialAuthProviderId[] = ['apple', 'google', 'x', 'wechat'];

// 原因：仅在非生产变体提供可点击联调的社交登录模拟驱动；APP_VARIANT=production 下由 Metro 物理替换为 social-auth-mock.prod.ts
export function createMockSocialAuthDrivers(): SocialAuthDriverMap {
  const drivers: SocialAuthDriverMap = {};
  for (const provider of MOCK_PROVIDERS) {
    drivers[provider] = {
      provider,
      isAvailable: () => true,
      authorize: async () => ({
        provider,
        authCode: `mock-${provider}-code`,
        idToken: `mock-${provider}-id-token`,
      }),
    };
  }
  return drivers;
}
