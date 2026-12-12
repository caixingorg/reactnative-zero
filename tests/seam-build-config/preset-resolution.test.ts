import { resolveSelection, packagesFor } from '../../scripts/generator/resolve-selection';
import { catalog, type Preset } from '../../scripts/generator/catalog';
const select = (preset: Preset, add: string[] = [], remove: string[] = []) =>
  resolveSelection({ preset, add, remove });
it('resolves cumulative presets and deterministic custom selections', () => {
  expect(select('standard')).toEqual(expect.arrayContaining(select('lite')));
  expect(select('enterprise')).toEqual(expect.arrayContaining(select('standard')));
  const custom = select('lite', ['media', 'upload', 'iap', 'iap']);
  expect(custom).toEqual(select('lite', ['iap', 'upload', 'media']));
  expect(custom.filter((id) => id === 'payment')).toHaveLength(1);
  expect(custom).not.toContain('auth');
  expect(select('standard', [], ['media'])).not.toContain('media');
  const removed = ['location', 'music', 'audio-video'];
  expect(select('enterprise', [], removed).filter((id) => removed.includes(id))).toEqual([]);
});
it('rejects unknowns, conflicts, cycles and broken chains', () => {
  expect(() => select('lite', ['iap'], ['payment'])).toThrow(/iap.*payment/);
  expect(() => select('lite', ['telepathy'])).toThrow(/telepathy/);
  expect(() => select('lite', [], ['constructor'])).toThrow(/constructor/);
  expect(() => select('lite', ['media'], ['media'])).toThrow(/media/);
  expect(() => select('lite', [], ['base'])).toThrow(/base/);
  expect(() =>
    resolveSelection(
      { preset: 'lite', add: [], remove: [] },
      { ...catalog, base: { ...catalog.base, requires: ['base'] } },
    ),
  ).toThrow(/base.*base/);
});
it.each([
  ['expo-audio', 'music', 'audio-video'],
  ['expo-file-system', 'files', 'upload'],
])('keeps %s while either owner remains', (pkg, a, b) => {
  for (const id of [a, b]) expect(packagesFor(select('lite', [id]))).toContain(pkg);
  expect(packagesFor(select('lite'))).not.toContain(pkg);
});
