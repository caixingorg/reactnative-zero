import type { Preset } from '../../scripts/generator/catalog';
import { buildPlan } from '../../scripts/generator/plan';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { initializeAppInstance } from '../../scripts/lib/init-app-core';
export type OutputContract = { required: readonly string[]; forbidden: readonly string[] };
export function checkContract(files: readonly string[], contract: OutputContract) {
  const matches = (rule: string) =>
    files.some((file) => (rule.endsWith('/') ? file.startsWith(rule) : file === rule));
  return [
    ...contract.required.filter((rule) => !matches(rule)),
    ...contract.forbidden.filter(matches),
  ];
}
export function snapshotTree(root: string): string[] {
  const walk = (dir: string): string[] =>
    fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
      const file = path.posix.join(dir, entry.name);
      if (['.git', 'node_modules', 'android', 'ios'].includes(file)) return [];
      return entry.isDirectory() ? walk(file) : [file];
    });
  return walk('').sort();
}
export function legacySnapshot(cleanStarter: boolean) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-app-'));
  try {
    for (const name of ['app.identity.ts', 'package.json', 'scripts', 'src', 'tests', '.maestro']) {
      fs.cpSync(path.resolve(__dirname, '../..', name), path.join(root, name), {
        recursive: true,
        filter: (file) => !path.basename(file).startsWith('.env'),
      });
    }
    fs.mkdirSync(path.join(root, 'config/env'), { recursive: true });
    initializeAppInstance({
      projectRoot: root,
      displayName: 'Sample',
      slug: 'sample',
      iosBundleIdentifier: 'com.sample.app',
      androidPackage: 'com.sample.app',
      scheme: 'sample',
      apiBaseUrl: 'https://api.sample.test',
      cleanStarter,
      skipGit: true,
    });
    const files = snapshotTree(root);
    const core = Object.fromEntries(
      files
        .filter((f) => f.startsWith('src/core/'))
        .map((f) => [
          f,
          createHash('sha256')
            .update(fs.readFileSync(path.join(root, f)))
            .digest('hex'),
        ]),
    );
    const dependencies = Object.keys(
      JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).dependencies,
    ).sort();
    return { files, core, dependencies };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

export function plannedFixture(preset: Preset, add: string[] = [], remove: string[] = []) {
  return buildPlan({
    preset,
    add,
    remove,
    sourceRoot: path.resolve(__dirname, '../..'),
    output: path.join(fs.realpathSync(os.tmpdir()), 'preview-' + process.pid),
    identity: {
      displayName: 'Sample',
      slug: 'sample',
      scheme: 'sample',
      iosBundleIdentifier: 'com.demo.sample',
      androidPackage: 'com.demo.sample',
      apiBaseUrl: 'https://api.example.com',
    },
  });
}
