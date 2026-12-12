import type { SocialAuthDriverMap } from '@/core/auth/social-auth';

// 原因：生产构建物理空桩，确保生产包绝不携带任何模拟社交登录驱动（仅使用派生应用真实注入的驱动）
export function createMockSocialAuthDrivers(): SocialAuthDriverMap {
  return {};
}
