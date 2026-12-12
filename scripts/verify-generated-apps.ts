import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import matrix from '../tests/fixtures/app-presets/matrix.json';
import { buildPlan } from './generator/plan';
import { emitApp } from './generator/emit';
import type { Preset } from './generator/catalog';
const sourceRoot = path.resolve(__dirname, '..');
const production = {
  EXPO_PUBLIC_API_BASE_URL: 'https://api.fixture.invalid',
  EXPO_PUBLIC_PRIVACY_POLICY_URL: 'https://legal.fixture.invalid/privacy',
  EXPO_PUBLIC_USER_AGREEMENT_URL: 'https://legal.fixture.invalid/terms',
};
export async function verifyGeneratedApp(dir: string, mode = 'full') {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    EXPO_NO_TELEMETRY: '1',
    CI: '1',
    EXPO_OFFLINE: '1',
  };
  // pnpm/action-setup installs the CLI in its own node_modules/.bin.
  // Nested variant checks also need that directory, never the template's binaries.
  const home = env.PNPM_HOME;
  const externalHome =
    home &&
    path.isAbsolute(home) &&
    fs.existsSync(path.join(home, 'pnpm')) &&
    !fs.realpathSync(home).startsWith(sourceRoot + path.sep)
      ? home
      : undefined;
  env.PATH = env.PATH?.split(path.delimiter)
    .filter(
      (entry: string) => entry === externalHome || !entry.split(path.sep).includes('node_modules'),
    )
    .join(path.delimiter);
  for (const key of Object.keys(env))
    if (
      key.startsWith('EXPO_PUBLIC_') ||
      ['NODE_PATH', 'NODE_OPTIONS', 'INIT_CWD', 'APP_VARIANT', 'APP_CHANNEL'].includes(key)
    )
      Reflect.deleteProperty(env, key);
  for (let parent = path.dirname(dir); ; parent = path.dirname(parent)) {
    if (fs.existsSync(path.join(parent, 'node_modules'))) throw Error('Ancestor node_modules');
    if (parent === path.dirname(parent)) break;
  }
  const run = (command: string, values: Record<string, string> = {}, expectFailure = false) => {
    const start = Date.now();
    const proc = spawnSync('pnpm', command.split(' '), {
      cwd: dir,
      env: { ...env, ...values },
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      timeout: 900000,
    });
    if (proc.error) throw Error(command + ' failed: ' + proc.error.message);
    if (proc.status === null || (expectFailure ? proc.status === 0 : proc.status !== 0)) {
      const excerpt = (proc.stdout + '\n' + proc.stderr)
        .replace(/https?:\/\/\S+/g, '[url]')
        .slice(-2200);
      throw Error(command + ' failed\n' + excerpt);
    }
    console.log(path.basename(dir), command, Date.now() - start, 'ms');
    return proc.stdout;
  };
  const read = (file: string) => fs.readFileSync(path.join(dir, file), 'utf8');
  const lock = read('pnpm-lock.yaml');
  run('install --frozen-lockfile --ignore-workspace');
  if (lock !== read('pnpm-lock.yaml')) throw Error('Frozen lockfile changed');
  const pkg = JSON.parse(read('package.json'));
  const local = createRequire(path.join(dir, 'package.json'));
  for (const key of Object.keys(pkg.dependencies)) {
    const resolved = fs.realpathSync(local.resolve(key));
    if (!resolved.startsWith(dir + path.sep)) throw Error('External dependency ' + key);
  }
  for (const cmd of [
    'typecheck',
    'lint',
    'format:check',
    'check:cycles --strict',
    'exec jest --ci --runInBand --coverage',
  ])
    run(cmd);
  if (pkg.scripts['verify:maestro']) run('verify:maestro');
  const config = 'exec expo config --type public --json';
  run(config, { APP_VARIANT: 'production' }, true);
  run('verify:variants', production);
  const parsed = JSON.parse(run(config, { APP_VARIANT: 'production', ...production }));
  const installed = parsed.extra.appIdentity.capabilities;
  const coverage = JSON.parse(read('coverage/coverage-summary.json')).total;
  console.log(
    JSON.stringify({
      direct: Object.keys(pkg.dependencies).length,
      source: fs
        .readdirSync(path.join(dir, 'src'), { recursive: true })
        .filter((f) => /\.tsx?$/.test(String(f))).length,
      lines: coverage.lines.pct,
      branches: coverage.branches.pct,
    }),
  );
  if (mode === 'quick') return;
  for (const variant of ['staging', 'production']) {
    const out = 'dist/' + variant;
    run('exec expo export --platform ios --platform android --max-workers 2 --output-dir ' + out, {
      APP_VARIANT: variant,
      ...(variant === 'production' ? production : {}),
    });
    for (const platform of ['android', 'ios']) {
      const folder = path.join(dir, out, '_expo/static/js', platform);
      const bundles = fs.readdirSync(folder).filter((f) => f.endsWith('.hbc'));
      if (!bundles.length) throw Error('Missing ' + platform + ' bundle');
      console.log(
        variant,
        platform,
        bundles.reduce((n, f) => n + fs.statSync(path.join(folder, f)).size, 0),
        'bytes',
      );
    }
  }
  run('exec expo prebuild --no-install', { APP_VARIANT: 'staging' });
  const android = read('android/app/src/main/AndroidManifest.xml');
  const ios = fs
    .readdirSync(path.join(dir, 'ios'))
    .find((f) => fs.existsSync(path.join(dir, 'ios', f, 'Info.plist')));
  if (!ios) throw Error('Missing Info.plist');
  const plist = read('ios/' + ios + '/Info.plist');
  const permissions = Array.from(android.matchAll(/<uses-permission\b[^>]*>/g), (m) => m[0]).filter(
    (tag) => !tag.includes('tools:node="remove"'),
  );
  for (const [key, permission, description] of [
    ['camera', 'CAMERA', 'NSCameraUsageDescription'],
    ['location', 'ACCESS_FINE_LOCATION', 'NSLocationWhenInUseUsageDescription'],
    ['audioVideo', 'RECORD_AUDIO', 'NSMicrophoneUsageDescription'],
    ['biometrics', 'USE_BIOMETRIC', 'NSFaceIDUsageDescription'],
  ] as const) {
    if (
      permissions.some((tag) => tag.includes('android.permission.' + permission + '"')) !==
        installed[key] ||
      plist.includes('<key>' + description + '</key>') !== installed[key]
    )
      throw Error('Unexpected native permission ' + key);
  }
  if (mode === 'android' || mode === 'ios') {
    const binary = mode === 'android' ? './gradlew' : 'xcodebuild';
    const args =
      mode === 'android'
        ? [
            ':app:assembleDebug',
            '--no-daemon',
            '--max-workers',
            '3',
            '-PreactNativeArchitectures=' + (process.arch === 'arm64' ? 'arm64-v8a' : 'x86_64'),
          ]
        : [
            '-workspace',
            ios + '.xcworkspace',
            '-scheme',
            ios,
            '-derivedDataPath',
            path.join(dir, 'ios-build'),
            '-jobs',
            '3',
            '-configuration',
            'Debug',
            '-sdk',
            'iphonesimulator',
            '-destination',
            'generic/platform=iOS Simulator',
            'CODE_SIGNING_ALLOWED=NO',
            'ONLY_ACTIVE_ARCH=YES',
            'ARCHS=' + (process.arch === 'arm64' ? 'arm64' : 'x86_64'),
            'build',
          ];
    const cwd = path.join(dir, mode);
    const build = (command: string, argv: string[]) => {
      const result = spawnSync(command, argv, {
        cwd,
        env: { ...env, APP_VARIANT: 'staging' },
        stdio: 'inherit',
      });
      if (result.status !== 0) throw Error(mode + ' build failed');
    };
    if (mode === 'ios') build('pod', ['install']);
    build(binary, args);
    if (mode === 'android') {
      const merged = read(
        'android/app/build/intermediates/merged_manifests/debug/processDebugManifest/AndroidManifest.xml',
      );
      for (const [key, permission] of [
        ['camera', 'CAMERA'],
        ['location', 'ACCESS_FINE_LOCATION'],
        ['audioVideo', 'RECORD_AUDIO'],
        ['biometrics', 'USE_BIOMETRIC'],
        ['notifications', 'POST_NOTIFICATIONS'],
      ] as const) {
        if (merged.includes('android.permission.' + permission + '"') !== installed[key])
          throw Error('Unexpected merged permission ' + permission);
      }
    }
  }
}
async function main() {
  const [target = 'all', mode = 'full'] = process.argv.slice(2);
  const cases = matrix.filter((row) => target === 'all' || target === row.id);
  if (!cases.length || !['full', 'quick', 'android', 'ios'].includes(mode))
    throw Error('Unknown matrix target or mode');
  let failures = 0;
  for (const row of cases) {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'preset-check-')));
    try {
      const plan = buildPlan({
        ...row,
        preset: row.preset as Preset,
        sourceRoot,
        output: path.join(root, 'new'),
        identity: {
          displayName: 'Sample',
          slug: 'sample',
          scheme: 'sample',
          iosBundleIdentifier: 'com.demo.sample',
          androidPackage: 'com.demo.sample',
          apiBaseUrl: 'https://api.example.com',
        },
      });
      await emitApp(plan);
      const moved = path.join(root, row.id);
      fs.renameSync(plan.output, moved);
      await verifyGeneratedApp(moved, mode);
      console.log('PASS', row.id, mode);
    } catch (e) {
      failures++;
      console.error('FAIL', row.id, e instanceof Error ? e.message : 'unknown');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
  if (failures) process.exitCode = 1;
}
if (require.main === module) void main();
