import { validateIdentityInputs } from '../lib/init-app-core';
import type { GenerationInput, OutputFile } from './plan';
import { resolveNativeSelection } from './native-config';
export function identityFiles(input: GenerationInput, selected: string[]): OutputFile[] {
  const { prodApiUrl, stagingApiUrl, devApiUrl, privacyUrl, termsUrl, ...brand } =
    validateIdentityInputs({ ...input.identity, projectRoot: input.sourceRoot });
  if (/[\r\n]/.test(brand.displayName)) throw Error('Invalid name');
  const identity = {
    ...brand,
    defaultLanguage: 'zh-CN',
    theme: { primaryLight: '#2058bd', primaryDark: '#88bcff', radiusBase: 12, spacingUnit: 4 },
    privacyPolicyVersion: '1.0.0',
    compliance: { requirePrivacyConsent: true, requirePermissionRationale: true },
    capabilities: resolveNativeSelection(selected).flags,
    socialAuth: {},
    selected,
  };
  const files = [
    {
      path: 'app.identity.ts',
      content:
        "import type { AppIdentity } from './src/core/config/types';\nexport const appIdentity: AppIdentity & { selected: string[] } = " +
        JSON.stringify(identity, null, 2) +
        ';\n',
    },
  ];
  for (const [variant, url] of Object.entries({
    development: devApiUrl,
    staging: stagingApiUrl,
    production: prodApiUrl,
  })) {
    for (const value of [url, privacyUrl, termsUrl]) {
      const parsed = new URL(value);
      if (parsed.username || parsed.password || parsed.search || parsed.hash || /\s/.test(value))
        throw Error('Expected a public URL without credentials, query or fragment');
    }
    files.push({
      path: 'config/env/' + variant + '.env',
      content: [
        'EXPO_PUBLIC_API_BASE_URL=' + url,
        'EXPO_PUBLIC_PRIVACY_POLICY_URL=' + privacyUrl,
        'EXPO_PUBLIC_USER_AGREEMENT_URL=' + termsUrl,
        'EXPO_PUBLIC_ENABLE_MOCK_GATEWAY=false',
        '',
      ].join('\n'),
    });
  }
  return files;
}
