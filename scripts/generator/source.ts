import path from 'node:path';
import fs from 'node:fs';
import type { OutputFile } from './plan';
export function readSource(root: string, file: string) {
  const target = path.resolve(root, file);
  if (
    !target.startsWith(root + path.sep) ||
    fs.realpathSync(target) !== target ||
    !fs.statSync(target).isFile()
  )
    throw Error('Invalid source ' + file);
  return fs.readFileSync(target);
}
export function edit(files: OutputFile[], file: string, apply: (value: string) => string) {
  const entry = files.find((f) => f.path === file);
  if (!entry) throw Error('Missing file ' + file);
  entry.content = apply(entry.content.toString());
}
export function copyCore(root: string, files: OutputFile[], names: string[]) {
  for (const name of names) {
    const file = 'src/core/' + name;
    files.push({ path: file, content: readSource(root, file) });
  }
}
