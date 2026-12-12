import { buildPlan } from '../../scripts/generator/plan';
import { checkContract } from '../helpers/generated-project';
import contracts from '../fixtures/app-presets/contracts.json';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
it('plans a standalone home without side effects', () => {
  const output = path.join(fs.realpathSync(os.tmpdir()), 'lite-' + process.pid);
  const plan = buildPlan({
    sourceRoot: process.cwd(),
    output,
    preset: 'lite',
    add: [],
    remove: [],
    identity: {
      displayName: '中文 "$',
      slug: 'sample',
      scheme: 'sample',
      androidPackage: 'com.demo.app',
      iosBundleIdentifier: 'com.demo.app',
      apiBaseUrl: 'https://api.example.com',
    },
  });
  expect(
    checkContract([...plan.files.map((f) => f.path), 'pnpm-lock.yaml'], contracts.lite),
  ).toEqual([]);
  expect(plan.dependencies.length).toBeLessThanOrEqual(39);
  for (const key of ['expo-camera', 'expo-location', 'expo-notifications', 'expo-secure-store'])
    expect(plan.dependencies).not.toContain(key);
  expect(fs.existsSync(output)).toBe(false);
});
