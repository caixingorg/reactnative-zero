import { validatePlan } from '../../scripts/generator/validate';
import { plannedFixture } from '../helpers/generated-project';
import matrix from '../fixtures/app-presets/matrix.json';
import type { Preset } from '../../scripts/generator/catalog';
import { validateLock } from '../../scripts/generator/lockfile';
it.each(matrix)('plans deterministic $id outputs', ({ preset, add, remove }) => {
  const plan = plannedFixture(preset as Preset, add, remove);
  const names = plan.files.map((f) => f.path);
  expect(new Set(names).size).toBe(names.length);
  expect(names).not.toContain('scripts/create-app.ts');
  expect(
    names.some((f) => /^(node_modules|scripts\/generator|\.git|\.scratch|android|ios)\//.test(f)),
  ).toBe(false);
  for (const item of remove)
    expect(names.some((name) => name.includes('/capabilities/' + item + '/'))).toBe(false);
  expect(plan.files.map((f) => f.content.toString())).toEqual(
    plannedFixture(preset as Preset, add, remove).files.map((f) => f.content.toString()),
  );
});
it.each(['link:../a', 'file:/tmp/app', 'workspace:*', 'https://untrusted.invalid', '/tmp/app'])(
  'rejects lock dependency %s',
  (source) => {
    expect(() => validateLock("lockfileVersion: '9.0'\n  version: " + source)).toThrow();
  },
);

it('rejects missing imports, deleted dependencies and conflicting routes before writing', () => {
  const plan = plannedFixture('lite');
  expect(() =>
    validatePlan({ ...plan, dependencies: plan.dependencies.filter((name) => name !== 'axios') }),
  ).toThrow(/axios/);
  expect(() =>
    validatePlan({
      ...plan,
      files: [...plan.files, { path: 'src/app/(other)/index.tsx', content: '' }],
    }),
  ).toThrow(/Duplicate route/);
  expect(() =>
    validatePlan({ ...plan, files: plan.files.filter((f) => f.path !== 'src/core/ui/index.tsx') }),
  ).toThrow(/core\/ui/);
});

it.each([true, false])(
  'includes avatar preview on both account screens only with media (%s)',
  (enabled) => {
    const files = plannedFixture('standard', [], enabled ? [] : ['media']).files;
    expect(files.some((f) => f.path === 'src/shared/Avatar.tsx')).toBe(enabled);
    for (const feature of ['auth', 'profile']) {
      const screen = files.find((f) => f.path === 'src/features/' + feature + '/index.tsx');
      expect(screen).toBeDefined();
      expect(screen?.content.toString().includes('<Avatar')).toBe(enabled);
    }
  },
);
