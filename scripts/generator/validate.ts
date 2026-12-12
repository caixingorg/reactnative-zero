import path from 'node:path';
import { isBuiltin } from 'node:module';
import ts from 'typescript';
import type { GenerationPlan } from './plan';
import { checkPaths } from './emit';

export function validatePlan(plan: GenerationPlan) {
  const { files, dependencies, devDependencies } = plan;
  checkPaths(files);
  const names = new Set(files.map((f) => f.path));
  const packages = new Set([...dependencies, ...devDependencies]);
  for (const required of [
    'src/app/_layout.tsx',
    'src/features/home/screens/HomeScreen.tsx',
    'app.identity.ts',
    'app.config.ts',
    'package.json',
    'README.md',
    'LICENSE',
  ]) {
    if (!names.has(required)) throw Error('Missing output ' + required);
  }
  const routes = new Set<string>();
  for (const file of files) {
    const name = file.path;
    if (/^src\/app\/.*\.tsx$/.test(name) && !name.endsWith('/_layout.tsx')) {
      const route = name
        .replace(/\([^/]+\)\//g, '')
        .replace(/\.tsx$/, '')
        .replace(/\/index$/, '');
      if (routes.has(route)) throw Error('Duplicate route ' + route);
      routes.add(route);
    }
    if (!/\.[cm]?[jt]sx?$/.test(name)) continue;
    const imports = ts.preProcessFile(file.content.toString(), true, true).importedFiles;
    for (const { fileName } of imports) {
      if (isBuiltin(fileName)) continue;
      const relative = fileName.startsWith('.')
        ? path.posix.join(path.posix.dirname(name), fileName)
        : fileName.startsWith('@/')
          ? 'src/' + fileName.slice(2)
          : fileName.startsWith('@root/')
            ? fileName.slice(6)
            : null;
      if (relative !== null) {
        if (
          ['', '.ts', '.tsx', '.js', '.json', '/index.ts', '/index.tsx', '/index.js'].some((ext) =>
            names.has(relative + ext),
          )
        )
          continue;
      } else {
        const pkg = fileName
          .split('/')
          .slice(0, fileName.startsWith('@') ? 2 : 1)
          .join('/');
        if (packages.has(pkg)) continue;
      }
      throw Error('Unresolved import: ' + name + ' -> ' + fileName);
    }
  }
}
