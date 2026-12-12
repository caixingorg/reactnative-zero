import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { plannedFixture } from '../helpers/generated-project';

it.each(['root', 'lite', 'standard', 'enterprise'] as const)(
  'filters local artifacts in %s without hiding public inputs',
  (preset) => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ignore-check-'));
    try {
      const rules =
        preset === 'root'
          ? fs.readFileSync('.gitignore')
          : plannedFixture(preset).files.find((f) => f.path === '.gitignore')!.content;
      fs.writeFileSync(path.join(cwd, '.gitignore'), rules);
      const git = (...args: string[]) =>
        execFileSync('git', args, {
          cwd,
          encoding: 'utf8',
          env: {
            ...process.env,
            GIT_DIR: path.join(cwd, '.git'),
            GIT_WORK_TREE: cwd,
            GIT_INDEX_FILE: path.join(cwd, '.git/index'),
          },
        });
      git('init', '--quiet');
      const hidden = [
        '.env',
        '.env.production',
        'private.env',
        'auth.p8',
        'test.jks',
        'signing.mobileprovision',
        'test.apk',
        'test.ipa',
        'test.aab',
        'device.log',
        'ios/Podfile',
        'android/app/build.gradle',
        'google-services.json',
        'GoogleService-Info.plist',
      ];
      const visible = [
        'config/env/development.env',
        'config/env/staging.env',
        'config/env/production.env',
        'modules/payment-wechat/ios/Driver.swift',
        'modules/payment-alipay/android/build.gradle',
        'pnpm-lock.yaml',
        'src/app/index.tsx',
      ];
      expect(
        git(
          '-c',
          'core.excludesFile=/dev/null',
          'check-ignore',
          '--no-index',
          '--',
          ...hidden,
          ...visible,
        )
          .trim()
          .split('\n'),
      ).toEqual(hidden);
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  },
);
