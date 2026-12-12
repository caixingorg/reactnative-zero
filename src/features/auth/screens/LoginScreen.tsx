import Ionicons from '@expo/vector-icons/Ionicons';
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { z } from 'zod';
import { loginResultSchema } from '@/core/auth/session-schemas';
import { SocialAuthError, type SocialAuthProviderId } from '@/core/auth/social-auth';
import { parseResponse, responseErrorMessage } from '@/core/network/response-validation';
import type { LoginCredentials } from '@/core/network/types';
import { appPerformanceMarks } from '@/core/observability/performance-marks';
import { useAppRuntime, usePrivacyGate } from '@/core/runtime';
import { useAppTheme } from '@/core/theme/theme-context';
import { AppText, Button, HStack, Screen, VStack } from '@/core/ui';
import { LoginFields } from '../components/LoginFields';
import { ResetPasswordSheet } from '../components/ResetPasswordSheet';
import { SocialLoginButtons } from '../components/SocialLoginButtons';
import { getDemoLoginCredentials } from '../demo-credentials';

export interface LoginScreenProps {
  onOpenRegister?: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenUserAgreement?: () => void;
}

export function LoginScreen({
  onOpenRegister,
  onOpenPrivacyPolicy,
  onOpenUserAgreement,
}: LoginScreenProps = {}): React.JSX.Element {
  const { t } = useTranslation();
  const { identity, env, httpClient, authSessionStore, privacyGateStore } = useAppRuntime();
  const isPrivacyAccepted = usePrivacyGate((state) => state.phase === 'ready');
  const { tokens } = useAppTheme();
  const [serverError, setServerError] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(isPrivacyAccepted);
  const inFlight = useRef(false);
  const [pending, setPending] = useState<'password' | SocialAuthProviderId | null>(null);
  const [resetVisible, setResetVisible] = useState(false);

  useEffect(() => {
    appPerformanceMarks.mark('login-mounted');
  }, []);

  const loginSchema = useMemo(
    () =>
      z.object({
        username: z.string().trim().min(3, t('auth.usernameMinError')),
        password: z.string().min(6, t('auth.passwordMinError')),
      }),
    [t],
  );

  // 原因：开启 mode: 'onChange' 提供输入期即时格式校验反馈，无需等到首次点击提交才提示格式不合法
  const { control, handleSubmit, setValue } = useForm<LoginCredentials>({
    resolver: zodResolver(loginSchema),
    mode: 'onChange',
    defaultValues: {
      username: '',
      password: '',
    },
  });

  const requireConsent = identity.compliance.requirePrivacyConsent;
  const effectiveConsent = !requireConsent || consentChecked;

  // 原因：勾选框只切换本地意图，允许用户在点登录前自由勾选或取消；真正点击登录时再落盘隐私同意
  const handleToggleConsent = (): void => {
    setConsentChecked((prev) => {
      const next = !prev;
      if (next) {
        setServerError(null);
      }
      return next;
    });
  };

  // 密码提交、键盘回车和第三方授权共用同步锁，避免同一帧产生两次会话写入。
  async function runLogin(
    method: 'password' | SocialAuthProviderId,
    run: () => Promise<unknown>,
  ): Promise<void> {
    if (inFlight.current) return;
    if (!effectiveConsent) {
      setServerError(t('auth.consentRequiredError'));
      return;
    }
    inFlight.current = true;
    setPending(method);
    setServerError(null);
    try {
      if (privacyGateStore.getState().phase !== 'ready') {
        privacyGateStore.getState().acceptPrivacyPolicy();
      }
      await run();
    } catch (err) {
      if (err instanceof SocialAuthError && err.code === 'SOCIAL_AUTH_CANCELLED') return;
      setServerError(responseErrorMessage(err, t('auth.loginFailed')));
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  const onSubmit = () =>
    handleSubmit((values) =>
      runLogin('password', async () => {
        const body = await httpClient.post<unknown>('/auth/login', values, { skipAuth: true });
        await authSessionStore.getState().establishSession(parseResponse(loginResultSchema, body));
      }),
    )();

  const demoCredentials = getDemoLoginCredentials();

  const handleFillTestAccount = (): void => {
    if (!demoCredentials) {
      return;
    }
    setValue('username', demoCredentials.username, { shouldValidate: true });
    setValue('password', demoCredentials.password, { shouldValidate: true });
  };

  return (
    <Screen scrollable backgroundColor={tokens.colors.surface}>
      <VStack flex={1} justify="space-between" style={styles.root}>
        <VStack gap="xl" style={styles.main}>
          {/* 极简品牌头：无卡片、无杂乱徽章，靠大字号与留白建立原生质感 */}
          <VStack gap="sm" style={styles.header}>
            <View style={[styles.brandBar, { backgroundColor: tokens.colors.primary }]} />
            <AppText variant="caption" tone="secondary" weight="600" style={styles.kicker}>
              {identity.displayName}
            </AppText>
            <AppText variant="titleLg" style={styles.headline}>
              {t('auth.title')}
            </AppText>
            <AppText variant="bodySm" tone="secondary">
              {t('auth.welcomeSubtitle')}
            </AppText>
          </VStack>

          {/* 无外框卡片的原生填充输入框组 */}
          <VStack gap="md">
            {serverError ? (
              <HStack
                align="center"
                gap="xs"
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: tokens.colors.primarySoft,
                    borderRadius: tokens.radii.md,
                  },
                ]}
              >
                <Ionicons name="alert-circle-outline" size={16} color={tokens.colors.danger} />
                <AppText variant="bodySm" tone="danger" style={styles.flex}>
                  {serverError}
                </AppText>
              </HStack>
            ) : null}

            <LoginFields control={control} onSubmit={onSubmit} />

            <View style={styles.submitWrap}>
              <Button
                label={t('auth.submitButton')}
                loading={pending === 'password'}
                disabled={pending !== null}
                onPress={() => {
                  void onSubmit();
                }}
              />
            </View>

            {/* 轻量级辅助操作行：去除厚重灰底胶囊，左右自然对齐 */}
            <HStack justify="space-between" align="center" style={styles.auxRow}>
              <HStack gap="md" align="center">
                {env.appVariant !== 'production' && demoCredentials !== null ? (
                  <Pressable
                    testID="login-test-autofill"
                    accessibilityRole="button"
                    onPress={handleFillTestAccount}
                    hitSlop={8}
                    style={({ pressed }) => [pressed && styles.pressed]}
                  >
                    <AppText variant="caption" tone="secondary" weight="600">
                      {t('auth.fillTestAccount')}
                    </AppText>
                  </Pressable>
                ) : null}
                <Pressable
                  testID="login-forgot-password"
                  accessibilityRole="button"
                  onPress={() => {
                    setResetVisible(true);
                  }}
                  hitSlop={8}
                  style={({ pressed }) => [pressed && styles.pressed]}
                >
                  <AppText variant="caption" tone="secondary" weight="600">
                    {t('auth.forgotPassword')}
                  </AppText>
                </Pressable>
              </HStack>

              {onOpenRegister ? (
                <Pressable
                  testID="login-open-register"
                  accessibilityRole="button"
                  onPress={onOpenRegister}
                  hitSlop={8}
                  style={({ pressed }) => [pressed && styles.pressed]}
                >
                  <AppText variant="caption" tone="brand" weight="700">
                    {t('auth.registerLink')}
                  </AppText>
                </Pressable>
              ) : null}
            </HStack>

            <SocialLoginButtons pending={pending} onSignIn={runLogin} />
          </VStack>
        </VStack>

        <HStack align="center" justify="center" gap="xs" style={styles.footerNote}>
          <Pressable
            testID="login-privacy-checkbox"
            accessibilityRole="checkbox"
            accessibilityLabel={t('auth.consentCheckboxLabel')}
            accessibilityState={{ checked: effectiveConsent }}
            onPress={handleToggleConsent}
            hitSlop={10}
            style={styles.checkboxHit}
          >
            <Ionicons
              name={effectiveConsent ? 'checkbox' : 'square-outline'}
              size={18}
              color={effectiveConsent ? tokens.colors.primary : tokens.colors.textSecondary}
            />
          </Pressable>
          <AppText variant="caption" tone="secondary" style={styles.consentText}>
            {t('auth.consentPrefix')}{' '}
            <AppText
              variant="caption"
              tone="brand"
              weight="600"
              onPress={onOpenUserAgreement ?? onOpenPrivacyPolicy}
            >
              {t('auth.userAgreementBook')}
            </AppText>{' '}
            {t('auth.consentAnd')}{' '}
            <AppText variant="caption" tone="brand" weight="600" onPress={onOpenPrivacyPolicy}>
              {t('auth.privacyPolicyBook')}
            </AppText>
          </AppText>
        </HStack>
      </VStack>

      {resetVisible ? (
        <ResetPasswordSheet
          onClose={() => setResetVisible(false)}
          onReset={(username) => {
            setValue('username', username, { shouldValidate: true });
            setResetVisible(false);
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingTop: 56,
    paddingBottom: 24,
    paddingHorizontal: 8,
  },
  main: {
    gap: 32,
  },
  flex: {
    flex: 1,
  },
  header: {
    gap: 6,
  },
  brandBar: {
    width: 28,
    height: 4,
    borderRadius: 99,
    marginBottom: 8,
  },
  kicker: {
    letterSpacing: 0.5,
  },
  headline: {
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '700',
  },
  errorBanner: {
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  submitWrap: {
    marginTop: 8,
  },
  auxRow: {
    paddingHorizontal: 2,
    marginTop: 2,
  },
  footerNote: {
    marginTop: 40,
  },
  checkboxHit: {
    padding: 2,
  },
  consentText: {
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.65,
  },
});
