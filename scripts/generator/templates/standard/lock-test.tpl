import { render, fireEvent } from '@testing-library/react-native';
import { Text } from 'react-native';
import { gate, session, preferences } from '@/core/runtime';
import { SessionLock, LockSetting } from '@/shared/SessionLock';
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: async () => true,
  isEnrolledAsync: async () => true,
  supportedAuthenticationTypesAsync: async () => [],
  authenticateAsync: async () => ({ success: true }),
}));
it('requires device verification after lock enrollment and supports disabling it', async () => {
  gate.getState().acceptPrivacyPolicy();
  await session
    .getState()
    .establishSession({
      user: { id: 'u1', username: 'one', displayName: 'One' },
      tokens: { accessToken: 'a', refreshToken: 'b' },
    });
  const page = await render(
    <SessionLock>
      <Text>private</Text>
      <LockSetting />
    </SessionLock>,
  );
  await fireEvent.press(page.getByText('启用生物锁'));
  expect(preferences.getState().biometricLockEnabled).toBe(true);
  expect(page.queryByText('private')).toBeNull();
  await fireEvent.press(page.getByText('解锁'));
  expect(page.getByText('private')).toBeTruthy();
  await fireEvent.press(page.getByText('关闭生物锁'));
  expect(preferences.getState().biometricLockEnabled).toBe(false);
});
