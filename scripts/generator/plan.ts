import { validatePlan } from './validate';
import { integrations } from './integrations';
import { enterprise } from './enterprise';
import { readme } from './readme';
import { readSource, edit } from './source';
import { standard } from './standard';
import { capabilities } from './capabilities';
import type { InitializeAppInstanceOptions } from '../lib/init-app-core';
import type { Selection } from './catalog';
import { checkTarget } from './emit';
import { identityFiles } from './identity';
import { resolveSelection, packagesFor } from './resolve-selection';
import { lite } from './lite';
export type GenerationInput = Selection & {
  sourceRoot: string;
  output: string;
  identity: Omit<
    InitializeAppInstanceOptions,
    'projectRoot' | 'cleanStarter' | 'skipGit' | 'gitRunner'
  >;
};
export type OutputFile = { path: string; content: string | Uint8Array };
export type GenerationPlan = {
  sourceRoot: string;
  output: string;
  selected: string[];
  files: OutputFile[];
  dependencies: string[];
  devDependencies: string[];
};
export function buildPlan(input: GenerationInput): GenerationPlan {
  const { sourceRoot, output } = input;
  checkTarget(sourceRoot, output);
  const selected = resolveSelection(input);
  const dependencies = packagesFor(selected);
  const devDependencies = [
    '@react-native/jest-preset',
    '@testing-library/react-native',
    '@types/jest',
    '@types/node',
    '@types/react',
    'eslint',
    'eslint-config-expo',
    'jest',
    'jest-expo',
    'prettier',
    'react-server-dom-webpack',
    'test-renderer',
    'tsx',
    'typescript',
  ];
  const source = JSON.parse(readSource(sourceRoot, 'package.json').toString());
  function versions(keys: string[], pool: Record<string, string>) {
    return Object.fromEntries(
      keys.map((k) => {
        const spec = pool[k];
        if (!spec || !/^([~^])?\d+\.\d+\.\d+$/.test(spec)) throw Error('Unknown dependency ' + k);
        return [k, spec];
      }),
    );
  }
  const scripts = Object.fromEntries(
    [
      'start',
      'start:staging',
      'start:prod',
      'prebuild:dev',
      'prebuild:staging',
      'prebuild:prod',
      'ios',
      'android',
      'typecheck',
      'lint',
      'test',
      'test:coverage',
    ].map((name) => [name, source.scripts[name].replace('pnpm preflight && ', '')]),
  );
  Object.assign(scripts, {
    'check:cycles': 'tsx scripts/check-cycles.ts',
    'verify:variants': 'tsx scripts/verify-variants.ts',
    'format:check': source.scripts['format:check'],
  });
  const manifest = {
    name: input.identity.slug.trim(),
    version: '1.0.0',
    private: true,
    main: source.main,
    packageManager: source.packageManager,
    engines: source.engines,
    scripts,
    dependencies: versions(dependencies, source.dependencies),
    devDependencies: versions(devDependencies, source.devDependencies),
  };
  const files = [
    { path: 'README.md', content: readme(input, selected, source.version) },
    ...identityFiles(input, selected),
    { path: 'package.json', content: JSON.stringify(manifest, null, 2) + '\n' },
    ...lite(sourceRoot, selected, input.preset),
  ];
  standard(sourceRoot, selected, files);
  capabilities(sourceRoot, selected, files);
  enterprise(sourceRoot, selected, files);
  integrations(sourceRoot, selected, files);
  edit(files, 'src/core/runtime/index.ts', (value) => {
    const lines = value
      .replace("import {createNativeSecretStorage} from '../storage/native-storage';", '')
      .replace(
        'import { createNativeKeyValueStorage }',
        selected.includes('auth')
          ? 'import { createNativeKeyValueStorage,createNativeSecretStorage }'
          : 'import { createNativeKeyValueStorage }',
      )
      .split('\n');
    return [
      ...lines.filter((l) => l.startsWith('import ')),
      ...lines.filter((l) => !l.startsWith('import ')),
    ].join('\n');
  });

  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  const plan = { sourceRoot, output, files, selected, dependencies, devDependencies };
  validatePlan(plan);
  return plan;
}
