import { plannedFixture } from '../helpers/generated-project';
import { resolveNativeSelection } from '../../scripts/generator/native-config';
it('keeps music without microphone and removes hardware entry points', () => {
  const plan = plannedFixture(
    'standard',
    [],
    ['media', 'webview', 'biometrics', 'camera', 'location', 'audio-video'],
  );
  const native = resolveNativeSelection(plan.selected);
  expect(native.plugins).not.toContain('expo-location');
  expect(native.dependencies).toContain('expo-audio');
  expect(native.flags.audioVideo).toBe(false);
  expect(plan.files.some((f) => f.path.includes('capabilities/music/'))).toBe(true);
  expect(
    plan.files.some((f) => /capabilities\/(media|biometrics|location|webview)\//.test(f.path)),
  ).toBe(false);
});
