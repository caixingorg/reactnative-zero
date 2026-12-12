import { deriveDefaultAndroidPackage, deriveDefaultScheme } from '../lib/init-app-core';
import path from 'node:path';
import type { GenerationInput } from './plan';
import type { Preset } from './catalog';
export type Ask = (field: string, fallback: string) => Promise<string>;
const fields = [
  'preset',
  'output',
  'name',
  'slug',
  'bundle-id',
  'android-package',
  'scheme',
  'api-url',
  'privacy-url',
  'terms-url',
  'add',
  'remove',
];
export function parseCreateArgs(argv: readonly string[]) {
  const values = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const key = arg.slice(2);
    if (!arg.startsWith('--') || ![...fields, 'dry-run', 'help'].includes(key) || values.has(key))
      throw Error('Unknown or duplicate flag ' + arg);
    const value = ['dry-run', 'help'].includes(key) ? 'true' : argv[++i];
    if (!value?.trim() || value.startsWith('--')) throw Error('Missing value for ' + arg);
    values.set(key, value.trim());
  }
  const list = (name: string) =>
    values
      .get(name)
      ?.split(',')
      .map((s) => s.trim()) ?? [];
  return {
    values,
    add: list('add'),
    remove: list('remove'),
    dryRun: values.has('dry-run'),
    help: values.has('help'),
  };
}
export type CreateArgs = ReturnType<typeof parseCreateArgs>;
export async function resolveAnswers(args: CreateArgs, ask?: Ask): Promise<GenerationInput> {
  const values = new Map(args.values);
  const missing = fields.slice(0, 5).filter((key) => !values.has(key));
  if (!ask && missing.length) throw Error('Missing flags: --' + missing.join(', --'));
  if (ask)
    for (const key of missing) {
      const answer = await ask(key, key === 'preset' ? 'lite' : '');
      if (!answer) throw Error('Missing ' + key);
      values.set(key, answer);
    }
  if (ask)
    for (const key of ['add', 'remove', 'api-url', 'privacy-url', 'terms-url']) {
      if (!values.has(key)) {
        const answer = await ask(key, '');
        if (answer) values.set(key, answer);
      }
    }
  const get = (key: string) => values.get(key)!;
  const slug = get('slug');
  return {
    sourceRoot: path.resolve(__dirname, '../..'),
    output: path.resolve(get('output')),
    add:
      values
        .get('add')
        ?.split(',')
        .map((v) => v.trim()) ?? [],
    remove:
      values
        .get('remove')
        ?.split(',')
        .map((v) => v.trim()) ?? [],
    preset: get('preset') as Preset,
    identity: {
      slug,
      displayName: get('name'),
      androidPackage: get('android-package') ?? deriveDefaultAndroidPackage(get('bundle-id')),
      iosBundleIdentifier: get('bundle-id'),
      scheme: get('scheme') ?? deriveDefaultScheme(slug),
      apiBaseUrl: get('api-url') ?? 'https://api.example.com',
      privacyPolicyUrl: get('privacy-url'),
      userAgreementUrl: get('terms-url'),
    },
  };
}
