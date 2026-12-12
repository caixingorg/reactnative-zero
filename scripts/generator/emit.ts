import { format } from 'prettier';
import fs from 'node:fs';
import path from 'node:path';
import { findNonAsciiProjectPathIssue } from '../lib/env-preflight';
import { writeLockfile } from './lockfile';
import type { GenerationPlan } from './plan';
export function checkTarget(source: string, output: string) {
  const parent = path.dirname(output);
  if (
    !path.isAbsolute(output) ||
    path.resolve(output) !== output ||
    findNonAsciiProjectPathIssue(output) ||
    /[\r\n]/.test(output)
  )
    throw Error('Invalid output path');
  if (fs.lstatSync(output, { throwIfNoEntry: false })) throw Error('Output exists');
  if (fs.realpathSync(parent) !== parent || fs.realpathSync(source) !== source)
    throw Error('Symbolic link in path');
  const from = path.relative(source, output);
  if (!from.startsWith('..' + path.sep)) throw Error('Output must be outside template');
}
export function checkPaths(files: GenerationPlan['files']) {
  const seen = new Set(['pnpm-lock.yaml']);
  for (const { path: file } of files) {
    const key = file.normalize('NFC').toLowerCase();
    if (
      !file ||
      file.includes('\\') ||
      path.isAbsolute(file) ||
      key.split('/').some((s) => !s || ['.', '..', '.git', 'node_modules'].includes(s)) ||
      seen.has(key)
    )
      throw Error('Unsafe or duplicate file ' + file);
    seen.add(key);
  }
}
export async function emitApp(plan: GenerationPlan, lock = writeLockfile) {
  const { output, sourceRoot, files } = plan;
  checkTarget(sourceRoot, output);
  checkPaths(files);
  fs.mkdirSync(output, { mode: 0o700 });
  const owned = new Map<string, Buffer>();
  const dirs = new Map([[output, fs.lstatSync(output)]]);
  function ownsDirectory(dir: string) {
    const original = dirs.get(dir);
    const current = fs.lstatSync(dir, { throwIfNoEntry: false });
    return (
      !!original &&
      !!current &&
      current.isDirectory() &&
      original.dev === current.dev &&
      original.ino === current.ino &&
      fs.realpathSync(dir) === dir
    );
  }
  function write(file: string, data: string | Uint8Array) {
    if (!ownsDirectory(output)) throw Error('Output changed');
    const target = path.join(output, file);
    let parent = output;
    for (const name of file.split('/').slice(0, -1)) {
      parent = path.join(parent, name);
      if (!dirs.has(parent)) {
        fs.mkdirSync(parent);
        dirs.set(parent, fs.lstatSync(parent));
      }
      if (!ownsDirectory(parent)) throw Error('Unsafe directory');
    }
    fs.writeFileSync(target, data, { flag: 'wx' });
    owned.set(target, Buffer.from(data));
  }
  try {
    for (const entry of files) {
      const data = entry.content;
      const formatted =
        typeof data === 'string' && /\.(tsx?|js|json|md)$/.test(entry.path)
          ? await format(data, {
              filepath: entry.path,
              singleQuote: true,
              printWidth: 100,
              trailingComma: 'all',
            })
          : data;
      write(entry.path, formatted);
    }
    if (!ownsDirectory(output)) throw Error('Output changed');
    write('pnpm-lock.yaml', await lock(output, sourceRoot));
  } catch (error) {
    for (const [file, data] of owned) {
      try {
        if (
          ownsDirectory(path.dirname(file)) &&
          fs.realpathSync(file) === file &&
          fs.lstatSync(file).isFile() &&
          fs.readFileSync(file).equals(data)
        )
          fs.unlinkSync(file);
      } catch {
        /* preserve changed files */
      }
    }
    for (const dir of [...dirs.keys()].reverse()) {
      try {
        if (ownsDirectory(dir)) fs.rmdirSync(dir);
      } catch {
        /* preserve nonempty directories */
      }
    }
    throw error;
  }
}
