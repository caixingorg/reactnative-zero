import type { OutputFile } from './plan';
import { readSource } from './source';
import { composeRuntime } from './compose-runtime';
import { packagesFor } from './resolve-selection';
const labels: Record<keyof typeof import('./catalog').catalog, [string, string]> = {
  base: ['路由、网络、状态与主题', 'Routing, network, state and themes'],
  permissions: ['权限管理', 'Permissions'],
  auth: ['身份认证', 'Authentication'],
  account: ['账号与设置', 'Account and settings'],
  'offline-cache': ['离线缓存', 'Offline cache'],
  i18n: ['多语言', 'Localization'],
  devtools: ['调试工具', 'Dev tools'],
  camera: ['相机', 'Camera'],
  media: ['媒体库', 'Media library'],
  files: ['文件', 'Files'],
  upload: ['上传', 'Uploads'],
  notifications: ['通知', 'Notifications'],
  biometrics: ['生物识别', 'Biometrics'],
  location: ['定位', 'Location'],
  webview: ['内嵌网页', 'Web views'],
  'audio-video': ['音视频', 'Audio and video'],
  music: ['音乐', 'Music'],
  backgroundAudio: ['后台音频', 'Background audio'],
  'device-feedback': ['设备反馈', 'Device feedback'],
  payment: ['支付接口', 'Payment interfaces'],
  iap: ['应用内购买', 'In-app purchases'],
  'wechat-pay': ['微信支付', 'WeChat Pay'],
  alipay: ['支付宝', 'Alipay'],
  vendors: ['第三方服务', 'Vendor integrations'],
  'social-auth': ['第三方登录', 'Social login'],
  monitoring: ['监控接口', 'Monitoring interfaces'],
  'version-policy': ['版本策略', 'Version policy'],
  delivery: ['多渠道交付', 'Distribution'],
};
export function lite(
  root: string,
  ids: string[],
  preset: import('./catalog').Preset,
): OutputFile[] {
  const shared = [
    'LICENSE',
    '.prettierrc',
    'scripts/lib/cycle-core.ts',
    'scripts/check-cycles.ts',
    'app.config.ts',
    'tsconfig.json',
    'babel.config.js',
    'config/app-version.ts',
    'config/resolve-active-variant.js',
    'config/with-release-variant.ts',
    'config/babel-plugin-strip-console.js',
    'config/capability-permission-matrix.ts',
    'config/with-android-release-signing.ts',
    'config/with-capability-manifest-sanitizer.ts',
    'config/with-china-build-mirrors.ts',
    'config/expo-config-resolver.ts',
    ...['dev', 'stg', 'prod'].map((id) => 'assets/icons/icon-' + id + '.png'),
    ...[
      'config/types.ts',
      'config/env-schema.ts',
      'bootstrap/privacy-gate-store.ts',
      'observability/observability.ts',
      'network/network-monitor.ts',
      'network/query-client.ts',
      'network/types.ts',
      'storage/types.ts',
      'storage/memory-storage.ts',
      'theme/tokens.ts',
    ].map((file) => 'src/core/' + file),
  ];
  const files: OutputFile[] = shared.map((path) => ({ path, content: readSource(root, path) }));
  const text = (path: string) => readSource(root, path).toString();
  files.push(
    {
      path: 'assets/coast.jpg',
      content: readSource(root, 'scripts/generator/templates/lite/coast.jpg'),
    },
    {
      path: 'src/features/home/edition.ts',
      content:
        'export const edition = ' +
        JSON.stringify(preset) +
        ';\nexport const modules = ' +
        JSON.stringify(ids.map((id) => ({ id, labels: labels[id as keyof typeof labels] }))) +
        ';',
    },
  );
  const storage = text('src/core/storage/native-storage.ts');
  const split = storage.indexOf('export interface NativeKeyValueStorageOptions');
  if (split < 0) throw Error('Storage adapter changed');
  files.push({
    path: 'src/core/storage/native-storage.ts',
    content: ids.includes('auth')
      ? storage
      : "import type { createMMKV as CreateMMKVFn } from 'react-native-mmkv';\nimport { createMemoryKeyValueStorage } from './memory-storage';\nimport type { KeyValueStorageDriver } from './types';\n" +
        storage.slice(split),
  });
  const config = files.find((f) => f.path === 'app.config.ts')!;
  const marker = 'return resolveExpoConfig(appIdentity, mergedEnv);';
  const body = text(config.path);
  if (!body.includes(marker)) throw Error('Expo configuration changed');
  config.content = body.replace(
    marker,
    `const result = resolveExpoConfig(appIdentity, { ...mergedEnv, STRICT_PRODUCTION_ENV: 'true' });
  const installed = new Set(${JSON.stringify(packagesFor(ids, 'plugins'))});
  result.plugins = result.plugins?.filter(plugin => {
    const name = typeof plugin === 'string' ? plugin : plugin[0];
    return typeof name === 'string' && (name.startsWith('./config/') || installed.has(name));
  });
  return result;`,
  );
  const jest = text('jest.config.js');
  files.push(
    {
      path: 'jest.config.js',
      content:
        "module.exports = {\n preset:'jest-expo',\n" +
        jest.slice(jest.indexOf('  testMatch:'), jest.indexOf('  // 原因：覆盖率')) +
        " collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts'],\n" +
        jest.slice(jest.indexOf('  coverageReporters:'), jest.indexOf('  // 原因：阈值')) +
        jest.slice(jest.indexOf('  coverageThreshold:')),
    },
    { path: 'eslint.config.js', content: text('eslint.config.js') },
    {
      path: '.prettierignore',
      content: 'node_modules/\ncoverage/\nios/\nandroid/\n.expo/\ndist/\n',
    },
    {
      path: 'metro.config.js',
      content: `const variant = require('./config/resolve-active-variant').resolveActiveVariant(process.env);
const config = require('expo/metro-config').getDefaultConfig(__dirname);
config.cacheVersion = 'variant-' + variant;
module.exports = config;
`,
    },
    { path: '.npmrc', content: 'node-linker=hoisted\n' },
    {
      path: '.gitignore',
      content: `node_modules/
.expo/
/ios/
/android/
modules/*/android/build/
modules/*/ios/build/
dist/
coverage/
.DS_Store
*.tsbuildinfo
*.keystore
*.jks
*.p8
*.p12
*.key
*.pem
*.mobileprovision
.env*
!.env.example
*.env
!/config/env/development.env
!/config/env/staging.env
!/config/env/production.env
*.pfx
*.provisionprofile
*.cer
*.der
*.private-key
local.properties
key.properties
keystore.properties
google-services.json
GoogleService-Info.plist
sentry.properties

# Device builds, debug artifacts and local tooling
*.apk
*.aab
*.ipa
*.app/
*.xcarchive/
*.dSYM/
*.dSYM.zip
*.hprof
*.trace/
*.log
*.jsbundle
*.jsbundle.map
*.xcuserstate
xcuserdata/
DerivedData/
.gradle/
.cxx/
`,
    },
    {
      path: 'src/features/home/index.ts',
      content: "export { HomeScreen } from './screens/HomeScreen';\n",
    },
    {
      path: ids.includes('account') ? 'src/app/(tabs)/index.tsx' : 'src/app/index.tsx',
      content: "export { HomeScreen as default } from '@/features/home';\n",
    },
  );
  for (const [key, path] of Object.entries({
    storage: 'tests/storage.test.ts',
    check: 'scripts/verify-variants.ts',
    panels: 'src/features/home/screens/Panels.tsx',
    home: 'src/features/home/screens/HomeScreen.tsx',
    layout: 'src/app/_layout.tsx',
    resources: 'src/shared/i18n/app-resources.ts',
    ui: 'src/core/ui/index.tsx',
    test: 'tests/home.test.tsx',
    network: 'tests/network.test.ts',
    boundary: 'src/core/observability/Boundary.tsx',
  })) {
    let content = text('scripts/generator/templates/lite/' + key + '.tpl');
    if (key === 'resources')
      content = ids.includes('i18n')
        ? "import {useTranslation} from 'react-i18next';\n" +
          content +
          text('scripts/generator/templates/standard/app-language.tpl')
        : content + 'export function useAppCopy(){return copy}';
    files.push({ path, content });
  }
  return [...files, ...composeRuntime(ids)];
}
