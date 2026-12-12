import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { buildPlan } from '../../scripts/generator/plan';
import { parseCreateArgs, resolveAnswers } from '../../scripts/generator/cli';
it('accepts frozen inputs and rejects ambiguous legacy options', async () => {
  const args = parseCreateArgs(
    Object.freeze(['--preset', 'lite', '--add', 'media,upload,iap', '--dry-run']),
  );
  expect(args.add).toEqual(['media', 'upload', 'iap']);
  expect(args.dryRun).toBe(true);
  expect(() => parseCreateArgs(['--clean-starter'])).toThrow(/clean-starter/);
  expect(() => parseCreateArgs(['--preset', 'lite', '--preset', 'standard'])).toThrow();
  await expect(resolveAnswers(args)).rejects.toThrow(/output/);
  await expect(
    resolveAnswers(args, async () => {
      throw Error('EOF');
    }),
  ).rejects.toThrow(/EOF/);
});

it('preserves quoted display names and public parameters without serializing them in previews', async () => {
  const args = parseCreateArgs([
    '--preset',
    'lite',
    '--name',
    '中文 "$&"',
    '--slug',
    'demo-app',
    '--bundle-id',
    'com.demo.app',
    '--output',
    '../demo app',
    '--api-url',
    'https://api.fixture.invalid',
    '--privacy-url',
    'https://legal.fixture.invalid/privacy',
    '--terms-url',
    'https://legal.fixture.invalid/terms',
    '--dry-run',
  ]);
  const input = await resolveAnswers(args);
  expect(input.identity.displayName).toBe('中文 "$&"');
  expect(input.output.endsWith('demo app')).toBe(true);
  const plan = buildPlan({
    ...input,
    output: path.join(fs.realpathSync(os.tmpdir()), 'cli test ' + process.pid),
  });
  const identity = plan.files.find((file) => file.path === 'app.identity.ts')!.content.toString();
  expect(identity).toContain(JSON.stringify(input.identity.displayName));
  expect(
    plan.files.find((file) => file.path === 'config/env/production.env')?.content.toString(),
  ).toContain(input.identity.apiBaseUrl);
  expect(plan.files.map((file) => file.path).join(',')).not.toContain('fixture.invalid');
  expect(() =>
    buildPlan({
      ...input,
      output: plan.output,
      identity: { ...input.identity, apiBaseUrl: 'https://private@api.fixture.invalid' },
    }),
  ).toThrow();
});
