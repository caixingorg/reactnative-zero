import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { emitApp } from '../../scripts/generator/emit';
const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'test-output-'));
const plan = {
  sourceRoot: process.cwd(),
  output: path.join(root, 'app'),
  files: [{ path: 'package.json', content: '{}' }],
  selected: [],
  dependencies: [],
  devDependencies: [],
};
afterAll(() => fs.rmSync(root, { force: true, recursive: true }));
it('preserves existing files and rejects unsafe output', async () => {
  const sentinel = path.join(root, 'keep.txt');
  fs.writeFileSync(sentinel, 'keep', { flag: 'wx' });
  fs.symlinkSync(root, path.join(root, 'alias'));
  for (const output of [
    root,
    plan.sourceRoot,
    path.join(plan.sourceRoot, 'nested'),
    path.join(root, 'alias', 'out'),
  ])
    await expect(emitApp({ ...plan, output })).rejects.toThrow();
  for (const file of ['../keep.txt', '/tmp/bad', 'PACKAGE.JSON', 'folder/../bad', 'pnpm-lock.yaml'])
    await expect(
      emitApp({ ...plan, files: [...plan.files, { path: file, content: '' }] }),
    ).rejects.toThrow();
  expect(fs.readFileSync(sentinel, 'utf8')).toBe('keep');
  expect(fs.existsSync(plan.output)).toBe(false);
});
it('rolls back only unchanged output after lock failure', async () => {
  await expect(
    emitApp(plan, async (dir) => {
      fs.writeFileSync(path.join(dir, 'user'), 'keep');
      throw Error('lock');
    }),
  ).rejects.toThrow(/lock/);
  expect(fs.readFileSync(path.join(plan.output, 'user'), 'utf8')).toBe('keep');
  expect(fs.existsSync(path.join(plan.output, 'package.json'))).toBe(false);
});
it('exclusively owns new output even on concurrent generation', async () => {
  const generate = () => emitApp({ ...plan, output: path.join(root, 'race') }, async () => 'ok');
  const results = await Promise.allSettled([generate(), generate()]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
});

it('keeps changed files and rolls back matching content on partial failure', async () => {
  const output = path.join(root, 'partial');
  await expect(
    emitApp({
      ...plan,
      output,
      files: [
        { path: 'doc', content: 'a' },
        { path: 'doc/nested', content: 'b' },
      ],
    }),
  ).rejects.toThrow();
  expect(fs.existsSync(output)).toBe(false);
  const second = path.join(root, 'modified');
  await expect(
    emitApp({ ...plan, output: second }, async (dir) => {
      fs.writeFileSync(path.join(dir, 'package.json'), 'modified');
      throw Error('aborted');
    }),
  ).rejects.toThrow(/aborted/);
  expect(fs.readFileSync(path.join(second, 'package.json'), 'utf8')).toBe('modified');
});

it('stops when another directory replaces the output during generation', async () => {
  const output = path.join(root, 'replaced');
  await expect(
    emitApp({ ...plan, output }, async (dir) => {
      fs.renameSync(dir, dir + '-original');
      fs.mkdirSync(dir);
      fs.copyFileSync(path.join(dir + '-original', 'package.json'), path.join(dir, 'package.json'));
      return 'lock';
    }),
  ).rejects.toThrow(/Output changed/);
  expect(fs.readdirSync(output)).toEqual(['package.json']);
});
