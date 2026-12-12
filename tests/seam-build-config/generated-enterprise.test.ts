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
