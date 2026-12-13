import { plannedFixture, checkContract } from '../helpers/generated-project';
import contracts from '../fixtures/app-presets/contracts.json';
it('separates payment orchestration, optional SDKs and delivery tooling', () => {
  const files = plannedFixture('enterprise').files.map((f) => f.path);
  expect(checkContract([...files, 'pnpm-lock.yaml'], contracts.enterprise)).toEqual([]);
  const custom = plannedFixture('lite', ['media', 'upload', 'iap']).files.map((f) => f.path);
  expect(custom).toContain('src/core/capabilities/payment/drivers/expo-iap-driver.ts');
  expect(custom).not.toContain('src/app/(auth)/login.tsx');
  expect(custom).not.toContain('Gemfile');
});

it('keeps native payment sources under version control while ignoring generated projects', () => {
  const files = plannedFixture('enterprise', ['wechat-pay', 'alipay']).files;
  const rules = files
    .find((file) => file.path === '.gitignore')!
    .content.toString()
    .split('\n');
  for (const platform of ['ios', 'android']) {
    expect(rules).toContain('/' + platform + '/');
    expect(rules).not.toContain(platform + '/');
    for (const driver of ['wechat', 'alipay'])
      expect(
        files.some((f) => f.path.startsWith('modules/payment-' + driver + '/' + platform + '/')),
      ).toBe(true);
  }
});

it('wires recovery after driver activation only for authenticated WeChat projects', () => {
  const payments = (drivers: string[]) =>
    plannedFixture('enterprise', drivers)
      .files.find((f) => f.path === 'src/shared/Payments.tsx')
      ?.content.toString();
  expect(payments(['wechat-pay'])).toContain('recoverPendingSessions');
  expect(payments([])).not.toContain('recoverPendingSessions');
  const { files } = plannedFixture('enterprise', ['wechat-pay']);
  const gradle = files.find((f) => f.path === 'modules/payment-wechat/android/build.gradle');
  expect(gradle?.content.toString()).toContain("api 'com.tencent.mm.opensdk:wechat-sdk-android:");
  const kotlin = files
    .find((f) => f.path === 'modules/payment-wechat/app.plugin.js')!
    .content.toString();
  expect(kotlin.match(/dispatchOrFinish\(intent\)/g)).toHaveLength(2);
  expect(kotlin).toContain('handleIntent(intent, this) != true');
});
