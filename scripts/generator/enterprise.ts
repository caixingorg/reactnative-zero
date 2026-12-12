import type { OutputFile } from './plan';
import { readSource, edit, copyCore } from './source';
export function enterprise(root: string, ids: string[], files: OutputFile[]) {
  const has = (id: string) => ids.includes(id);
  const add = (path: string, content: string) => files.push({ path, content });
  const copy = (path: string) => files.push({ path, content: readSource(root, path) });
  const core = (...paths: string[]) => copyCore(root, files, paths);
  for (const feature of ['monitoring', 'payment']) {
    if (!has(feature)) continue;
    const setup = files
      .find((file) => file.path === 'tests/home.test.tsx')!
      .content.toString()
      .split('\n')
      .filter((line) => line.startsWith('jest.mock('))
      .join('\n');
    add(
      'tests/' + feature + '-consent.test.tsx',
      textTemplate(root, feature + '-consent') + '\n' + setup,
    );
  }
  if (has('monitoring')) add('tests/monitoring.test.ts', textTemplate(root, 'monitoring'));
  if (has('version-policy')) add('tests/version.test.ts', textTemplate(root, 'version'));
  if (has('iap')) add('tests/iap.test.ts', textTemplate(root, 'iap'));
  if (has('payment')) {
    const base = 'capabilities/payment/';
    const modules = [
      'payment-service',
      'pending-session-store',
      'types',
      'checkout-coordinator',
      'billing-coordinator',
      'drivers/zero-amount-driver',
    ];
    for (const [id, driver] of Object.entries({
      iap: 'expo-iap',
      'wechat-pay': 'wechat',
      alipay: 'alipay',
    })) {
      if (!has(id)) continue;
      modules.push('drivers/' + driver + '-driver');
      if (id === 'iap') continue;
      const brand = id === 'alipay' ? 'Alipay' : 'Wechat';
      const dir = 'modules/payment-' + driver;
      const java = 'android/src/main/java/expo/modules/payment' + driver + '/';
      for (const file of [
        'expo-module.config.json',
        'package.json',
        'app.plugin.js',
        'src/index.ts',
        'ios/' + brand + 'AppDelegateSubscriber.swift',
        'ios/Payment' + brand + 'Module.swift',
        'ios/Payment' + brand + '.podspec',
        'android/build.gradle',
        'android/src/main/AndroidManifest.xml',
        java + 'Payment' + brand + 'Module.kt',
        ...(id === 'wechat-pay' ? [java + 'WechatPayCallbackRegistry.kt'] : []),
      ])
        copy(dir + '/' + file);
      edit(files, dir + '/src/index.ts', (v) =>
        v.replace("from 'expo-modules-core'", "from 'expo'"),
      );
      edit(files, 'app.config.ts', (v) =>
        v.replace(
          'return result;',
          `result.plugins?.push(['./${dir}/app.plugin.js', {appId:process.env.${brand.toUpperCase()}_APP_ID}]);\n  return result;`,
        ),
      );
    }
    core(...modules.map((name) => base + name + '.ts'));
    add(
      'src/core/' + base + 'index.ts',
      modules.map((name) => "export * from './" + name + "';").join('\n'),
    );
    add(
      'docs/PAYMENT.md',
      '支付接入\n========\n\n在 src/core/capabilities/payment/integration.ts 的 getPaymentOptions 中提供服务端验单器和所选驱动。src/shared/Payments.tsx 在隐私同意后初始化驱动，卸载时释放资源。支付结果以服务端为准。未配置驱动时渠道不可用。\n\n已选渠道 ' +
        ids.filter((id) => ['iap', 'wechat-pay', 'alipay'].includes(id)).join(', ') +
        '\n',
    );
    const test = textTemplate(root, 'payment');
    add('tests/payment.test.ts', test);
    add(
      'tests/payment-drivers.ts',
      readSource(root, 'src/core/' + base + 'drivers/mock-drivers.ts')
        .toString()
        .replace("from '../types'", "from '@/core/capabilities/payment/types'"),
    );
  }
  if (has('vendors'))
    add(
      'src/core/vendors/index.ts',
      `export type {DeferredSdkInitializer} from '../bootstrap/privacy-gate-store';
${has('monitoring') ? "export * from './sentry-error-reporter';" : ''}`,
    );
  if (has('monitoring')) core('vendors/sentry-error-reporter.ts');
  if (has('social-auth')) {
    core('auth/social-auth.ts');
    add(
      'src/core/runtime/runtime-types.ts',
      'export interface CapabilityOverrideMap { [name:string]:unknown }',
    );
  }
  if (has('version-policy')) core('version-policy/version-policy.ts');
  if (!has('delivery')) return;
  copy('Gemfile');
  copy('Gemfile.lock');
  add('.github/workflows/mobile.yml', textTemplate(root, 'ci'));
  add('fastlane/Fastfile', textTemplate(root, 'Fastfile'));
  add(
    '.maestro/smoke.yaml',
    `appId: \${APP_ID}
---
- launchApp:
    clearState: true
- tapOn:
    text: "同意并继续"
    optional: true
- assertVisible: "切换主题"
`,
  );
  add(
    'scripts/verify-maestro.ts',
    `import {readFileSync} from 'node:fs';
const flow=readFileSync('.maestro/smoke.yaml','utf8');
if(!flow.includes('launchApp')||!flow.includes('assertVisible')||!flow.includes('APP_ID'))throw Error('Invalid smoke flow');
`,
  );
  edit(files, 'package.json', (v) => {
    const pkg = JSON.parse(v);
    Object.assign(pkg.scripts, {
      'verify:maestro': 'tsx scripts/verify-maestro.ts',
      'e2e:smoke': 'maestro test .maestro/smoke.yaml',
      'distribute:dry-run': 'bundle exec fastlane preview',
    });
    return JSON.stringify(pkg, null, 2);
  });
  add(
    'docs/RELEASE.md',
    '本地发布准备\n============\n\n设置 APP_CHANNEL，配置公开生产地址，运行 bundle install 和 pnpm distribute:dry-run。签名材料由发布环境单独管理。APP_ID 应与已安装的测试变体一致，再执行 pnpm e2e:smoke。CI 只导出预发布包，未开启 OTA 或自动分发。\n',
  );
}
function textTemplate(root: string, name: string) {
  return readSource(root, 'scripts/generator/templates/enterprise/' + name + '.tpl').toString();
}
