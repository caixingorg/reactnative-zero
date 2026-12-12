import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { appIdentity } from '@root/app.identity';
import { createDefaultBackendAdapter } from '@/core/network/default-backend-adapter';
import { AppRuntimeProvider } from '@/core/runtime';
import { LoginScreen } from '@/features/auth';
import { SettingsScreen } from '@/features/settings';
import { createTestRuntime } from '../helpers/create-test-runtime';

const identity = {
  ...appIdentity,
  compliance: { ...appIdentity.compliance, requirePrivacyConsent: false },
};
const session = {
  tokens: { accessToken: 'old', refreshToken: 'original' },
  user: { id: '1', username: 'alice', displayName: 'Alice' },
};
const respond = (data: unknown) => ({ headers: {}, status: 200, data: { code: 0, data } });

describe('Account response contracts', () => {
  it('does not accept a success envelope over a failed transport', () => {
    expect(() =>
      createDefaultBackendAdapter().unwrapEnvelope(503, { code: 0, data: {} }),
    ).toThrow();
  });
  it.each(['password', 'google'])(
    'rejects incomplete %s sessions without persisting them',
    async (method) => {
      const runtime = createTestRuntime({
        identity,
        overrides: {
          initialDeviceLocale: 'zh-CN',
          httpTransport: async () =>
            respond({ ...session, tokens: { accessToken: 'invalid', refreshToken: '  ' } }),
        },
      });
      await render(
        <AppRuntimeProvider runtime={runtime}>
          <LoginScreen />
        </AppRuntimeProvider>,
      );
      if (method === 'password') {
        await fireEvent.press(screen.getByTestId('login-test-autofill'));
        await fireEvent.press(screen.getByRole('button', { name: '登录' }));
      } else {
        await fireEvent.press(screen.getByTestId('login-social-google'));
      }
      expect(await screen.findByText('登录信息异常，请稍后重试')).toBeTruthy();
      expect(await runtime.authSessionStore.getState().getAccessToken()).toBeNull();
      expect(runtime.authSessionStore.getState().getSessionRevision()).toBe(0);
    },
  );
  it('preserves existing credentials on malformed refresh', async () => {
    const runtime = createTestRuntime({
      identity,
      overrides: {
        httpTransport: async (req) =>
          req.url.endsWith('/auth/refresh')
            ? respond({ accessToken: 'partial' })
            : { headers: {}, status: 401, data: null },
      },
    });
    const auth = runtime.authSessionStore.getState();
    await auth.establishSession(session);
    await expect(runtime.httpClient.get('/private')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
    expect(await auth.getAccessToken()).toBe('old');
    expect(await auth.getRefreshToken()).toBe('original');
  });
  it('does not sign out on an unconfirmed deletion', async () => {
    const runtime = createTestRuntime({
      identity,
      overrides: {
        initialDeviceLocale: 'zh-CN',
        httpTransport: async () => respond({ deleted: false }),
      },
    });
    await runtime.authSessionStore.getState().establishSession(session);
    await render(
      <AppRuntimeProvider runtime={runtime}>
        <SettingsScreen />
      </AppRuntimeProvider>,
    );
    await fireEvent.press(screen.getByTestId('settings-delete-account-btn'));
    await fireEvent.press(screen.getByText('确认注销'));
    await waitFor(() => expect(screen.getByText('注销失败，请稍后重试')).toBeTruthy());
    expect(runtime.authSessionStore.getState().status).toBe('authenticated');
    expect(await runtime.authSessionStore.getState().getAccessToken()).toBe('old');
  });
});

it('serializes social sign-in with password submission from the keyboard', async () => {
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  const httpTransport = jest.fn(async () => {
    await waiting;
    return respond(session);
  });
  const runtime = createTestRuntime({
    identity,
    overrides: { initialDeviceLocale: 'zh-CN', httpTransport },
  });
  await render(
    <AppRuntimeProvider runtime={runtime}>
      <LoginScreen />
    </AppRuntimeProvider>,
  );
  await fireEvent.press(screen.getByTestId('login-test-autofill'));
  await fireEvent.press(screen.getByTestId('login-social-google'));
  await waitFor(() => expect(httpTransport).toHaveBeenCalledTimes(1));
  await fireEvent(screen.getByPlaceholderText('请输入密码'), 'submitEditing');
  await act(async () => release());
  await waitFor(() => expect(runtime.authSessionStore.getState().status).toBe('authenticated'));
  expect(httpTransport).toHaveBeenCalledTimes(1);
  expect(runtime.authSessionStore.getState().getSessionRevision()).toBe(1);
});

it('keeps English settings and login prompts available in the full and cleaned template', async () => {
  const runtime = createTestRuntime({
    identity,
    overrides: {
      initialDeviceLocale: 'en-US',
      httpTransport: async () => respond({ user: {}, tokens: session.tokens }),
    },
  });
  await render(
    <AppRuntimeProvider runtime={runtime}>
      <LoginScreen />
    </AppRuntimeProvider>,
  );
  await fireEvent.press(screen.getByTestId('login-social-google'));
  expect(await screen.findByText('Invalid sign-in response. Please try again later.')).toBeTruthy();
  expect(runtime.i18n.t('settings.displayLanguage')).toBe('Display and language');
  expect(runtime.i18n.t('settings.deleteConfirm')).toBe('Delete account');
  expect(await runtime.authSessionStore.getState().getAccessToken()).toBeNull();
});
