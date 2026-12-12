import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Platform } from 'react-native';
import { appIdentity } from '@root/app.identity';
import { SocialAuthError } from '@/core/auth/social-auth';
import { AppRuntimeProvider } from '@/core/runtime';
import { LoginScreen } from '@/features/auth';
import { createMockHttpTransport } from '@/shared';
import { createTestRuntime } from '../helpers/create-test-runtime';

describe('Seam: Pluggable social login buttons (Apple / Google / X / WeChat)', () => {
  const originalPlatformOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatformOS, configurable: true });
  });

  it('blocks social sign-in until Privacy Gate consent checkbox is checked, then completes authorize -> /auth/social-login -> session', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    const googleAuthorize = jest.fn().mockResolvedValue({
      provider: 'google',
      idToken: 'real-google-id-token',
    });

    const runtime = createTestRuntime({
      overrides: {
        initialDeviceLocale: 'zh-CN',
        httpTransport: createMockHttpTransport(),
        capabilities: {
          socialAuthDrivers: {
            google: {
              provider: 'google',
              authorize: googleAuthorize,
            },
          },
        },
      },
    });

    await render(
      <AppRuntimeProvider runtime={runtime}>
        <LoginScreen />
      </AppRuntimeProvider>,
    );

    // All 4 configured providers visible on iOS in non-production
    expect(screen.getByTestId('login-social-apple')).toBeTruthy();
    expect(screen.getByTestId('login-social-google')).toBeTruthy();
    expect(screen.getByTestId('login-social-x')).toBeTruthy();
    expect(screen.getByTestId('login-social-wechat')).toBeTruthy();

    // Clicking before privacy consent must NOT call third-party driver
    await fireEvent.press(screen.getByTestId('login-social-google'));
    expect(googleAuthorize).not.toHaveBeenCalled();
    expect(screen.getByText('请先阅读并勾选同意《用户协议》与《隐私政策》')).toBeTruthy();

    // Accept privacy consent checkbox and tap Google login
    await fireEvent.press(screen.getByTestId('login-privacy-checkbox'));
    await fireEvent.press(screen.getByTestId('login-social-google'));

    await waitFor(() => {
      expect(googleAuthorize).toHaveBeenCalledTimes(1);
      expect(runtime.authSessionStore.getState().status).toBe('authenticated');
      expect(runtime.authSessionStore.getState().user?.username).toBe('google-user');
    });
  });

  it('hides Apple login button on Android and respects AppIdentity socialAuth flags', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });

    const runtime = createTestRuntime({
      identity: {
        ...appIdentity,
        socialAuth: {
          apple: true,
          google: true,
          x: true,
          wechat: false,
        },
      },
      overrides: {
        httpTransport: createMockHttpTransport(),
      },
    });

    await render(
      <AppRuntimeProvider runtime={runtime}>
        <LoginScreen />
      </AppRuntimeProvider>,
    );

    expect(screen.queryByTestId('login-social-apple')).toBeNull();
    expect(screen.queryByTestId('login-social-wechat')).toBeNull();
    expect(screen.getByTestId('login-social-google')).toBeTruthy();
    expect(screen.getByTestId('login-social-x')).toBeTruthy();
  });

  it('handles user cancellation silently without showing an error banner', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });

    const runtime = createTestRuntime({
      identity: {
        ...appIdentity,
        compliance: {
          ...appIdentity.compliance,
          requirePrivacyConsent: false,
        },
      },
      overrides: {
        httpTransport: createMockHttpTransport(),
        capabilities: {
          socialAuthDrivers: {
            x: {
              provider: 'x',
              authorize: async () => {
                throw new SocialAuthError('SOCIAL_AUTH_CANCELLED', 'x', 'User cancelled X login');
              },
            },
          },
        },
      },
    });

    await render(
      <AppRuntimeProvider runtime={runtime}>
        <LoginScreen />
      </AppRuntimeProvider>,
    );

    await fireEvent.press(screen.getByTestId('login-social-x'));

    await waitFor(() => {
      expect(runtime.authSessionStore.getState().status).not.toBe('authenticated');
      expect(screen.queryByText('User cancelled X login')).toBeNull();
    });
  });
});
