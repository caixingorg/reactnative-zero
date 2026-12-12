import { plannedFixture, checkContract } from '../helpers/generated-project';
import contracts from '../fixtures/app-presets/contracts.json';
it('ships two tabs and account routes with no demo screens', () => {
  const plan = plannedFixture('standard');
  const files = plan.files.map((f) => f.path);
  expect(checkContract([...files, 'pnpm-lock.yaml'], contracts.standard)).toEqual([]);
  expect(files.filter((f) => f.startsWith('src/app/(tabs)/'))).toEqual([
    'src/app/(tabs)/_layout.tsx',
    'src/app/(tabs)/index.tsx',
    'src/app/(tabs)/profile.tsx',
  ]);
  expect(files).not.toContain('src/app/index.tsx');
});

it.each(['standard', 'enterprise'] as const)(
  'mounts notifications alongside navigation after %s gates',
  (preset) => {
    const layout = plannedFixture(preset)
      .files.find((f) => f.path === 'src/app/_layout.tsx')!
      .content.toString();
    expect(layout).toMatch(
      /<SessionLock>.*<HydrationGate>.*<Stack [^>]+\/><NotificationRouter\/>.*<\/HydrationGate>.*<\/SessionLock>/s,
    );
    if (preset === 'enterprise')
      expect(layout).toMatch(/<AppVersionGate>.*<NotificationRouter\/>.*<\/AppVersionGate>/s);
  },
);
