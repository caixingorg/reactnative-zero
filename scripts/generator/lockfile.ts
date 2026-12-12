import { readSource } from './source';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
export function validateLock(text: string) {
  if (
    !text.startsWith("lockfileVersion: '9.0'") ||
    /(?:^|[\s"'@])(?:file|workspace|link|git|https?):|tarball:|:\s*['"]?\//m.test(
      text.replace(/^ +deprecated:.*$/gm, ''),
    )
  )
    throw Error('Unsupported lockfile source');
}
export async function writeLockfile(root: string, source: string) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'app-lock-'));
  try {
    const seed = readSource(source, 'pnpm-lock.yaml').toString();
    validateLock(seed);
    fs.writeFileSync(path.join(scratch, 'pnpm-lock.yaml'), seed);
    fs.copyFileSync(path.join(root, 'package.json'), path.join(scratch, 'package.json'));
    const run = (args: string[]) =>
      execFileSync('pnpm', args, {
        cwd: scratch,
        encoding: 'utf8',
        stdio: 'pipe',
        env: {
          NODE_ENV: 'development',
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          npm_config_userconfig: '/dev/null',
          npm_config_registry: 'https://registry.npmmirror.com/',
        },
      }).trim();
    if (run(['--version']) !== '9.15.9') throw Error('Requires pnpm 9.15.9');
    run([
      'install',
      '--lockfile-only',
      '--ignore-workspace',
      '--ignore-scripts',
      '--no-frozen-lockfile',
      '--prefer-offline',
    ]);
    const result = fs.readFileSync(path.join(scratch, 'pnpm-lock.yaml'), 'utf8');
    validateLock(result);
    // pnpm 9 can re-resolve peers when removing a dependency. Never silently upgrade the underlying package.
    const packages = (lock: string) =>
      new Set(
        lock
          .split('\npackages:\n')[1]
          ?.split('\nsnapshots:\n')[0]
          ?.split('\n')
          .filter((line) => /^  [^ ]/.test(line)),
      );
    const approved = packages(seed);
    const resolved = packages(result);
    if (!resolved.size || [...resolved].some((spec) => !approved.has(spec)))
      throw Error('Dependency outside approved lockfile');

    return result;
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
