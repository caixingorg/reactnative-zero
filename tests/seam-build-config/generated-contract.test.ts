import fs from 'node:fs';
import { checkContract, legacySnapshot } from '../helpers/generated-project';
import contracts from '../fixtures/app-presets/contracts.json';

it('reports missing files and leaked paths independently', () => {
  const required = ['src/app/index.tsx', 'src/features/home/screens/HomeScreen.tsx'];
  const contract = { required, forbidden: ['src/features/payment/', 'scripts/init-app.ts'] };
  expect(checkContract(required, contract)).toEqual([]);
  expect(
    checkContract([...required, 'scripts/init-app.ts', 'src/features/payment/a.ts'], contract),
  ).toEqual(contract.forbidden);
  expect(checkContract([], contract)).toEqual(required);
});
it('preserves the legacy core and dependencies in both modes', () => {
  const full = legacySnapshot(false),
    clean = legacySnapshot(true);
  expect(clean.core).toEqual(full.core);
  expect(Object.keys(full.core).length).toBeGreaterThan(0);
  expect(clean.dependencies).toEqual(full.dependencies);
  expect(clean.files).not.toContain('src/app/checkout.tsx');
  if (fs.existsSync('src/app/checkout.tsx')) expect(full.files).toContain('src/app/checkout.tsx');
  expect(checkContract(clean.files, contracts.lite)).toContain('scripts/init-app.ts');
});
