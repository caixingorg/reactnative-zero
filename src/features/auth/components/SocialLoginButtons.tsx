import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  createSocialAuthCoordinator,
  resolveAvailableSocialProviders,
  type SocialAuthDriverMap,
  type SocialAuthProviderId,
} from '@/core/auth/social-auth';
import { useAppRuntime } from '@/core/runtime';
import { useAppTheme } from '@/core/theme/theme-context';
import { AppText, HStack, VStack } from '@/core/ui';
import { createMockSocialAuthDrivers } from '../social-auth-mock';

interface SocialLoginButtonsProps {
  pending: SocialAuthProviderId | 'password' | null;
  onSignIn: (provider: SocialAuthProviderId, run: () => Promise<unknown>) => Promise<void>;
}

export function SocialLoginButtons({
  pending,
  onSignIn,
}: SocialLoginButtonsProps): React.JSX.Element | null {
  const { identity, env, httpClient, authSessionStore, capabilityOverrides } = useAppRuntime();
  const { t } = useTranslation();
  const { tokens } = useAppTheme();
  const socialDrivers = useMemo<SocialAuthDriverMap>(() => {
    const mockDrivers = env.appVariant !== 'production' ? createMockSocialAuthDrivers() : {};
    return {
      ...mockDrivers,
      ...(capabilityOverrides?.socialAuthDrivers ?? {}),
    };
  }, [capabilityOverrides?.socialAuthDrivers, env.appVariant]);

  const availableSocialProviders = useMemo(
    () =>
      resolveAvailableSocialProviders({
        flags: identity.socialAuth,
        drivers: socialDrivers,
        platformOS: Platform.OS,
      }),
    [identity.socialAuth, socialDrivers],
  );

  const socialCoordinator = useMemo(
    () =>
      createSocialAuthCoordinator({
        drivers: socialDrivers,
        httpClient,
        authSessionStore,
      }),
    [authSessionStore, httpClient, socialDrivers],
  );

  if (!availableSocialProviders.length) return null;
  return (
    <VStack gap="md" style={styles.socialSection}>
      <HStack align="center" gap="sm">
        <View style={[styles.dividerLine, { backgroundColor: tokens.colors.border }]} />
        <AppText variant="caption" tone="secondary">
          {t('auth.socialDivider')}
        </AppText>
        <View style={[styles.dividerLine, { backgroundColor: tokens.colors.border }]} />
      </HStack>

      <HStack justify="center" gap="md" style={styles.socialRow}>
        {availableSocialProviders.map((provider) => {
          const isBusy = pending === provider;
          const labelKey =
            provider === 'apple'
              ? 'auth.socialApple'
              : provider === 'google'
                ? 'auth.socialGoogle'
                : provider === 'x'
                  ? 'auth.socialX'
                  : 'auth.socialWechat';
          const isApple = provider === 'apple';
          const iconColor = isApple
            ? tokens.colors.textInverse
            : provider === 'wechat'
              ? '#07C160'
              : provider === 'google'
                ? '#DB4437'
                : tokens.colors.textPrimary;

          return (
            <Pressable
              key={provider}
              testID={`login-social-${provider}`}
              accessibilityRole="button"
              accessibilityLabel={t(labelKey)}
              disabled={pending !== null}
              onPress={() => {
                void onSignIn(provider, () => socialCoordinator.signIn(provider));
              }}
              style={({ pressed }) => [
                styles.socialBtn,
                {
                  backgroundColor: isApple ? tokens.colors.textPrimary : tokens.colors.surfaceMuted,
                  borderColor: tokens.colors.border,
                },
                pressed && styles.pressed,
              ]}
            >
              {isBusy ? (
                <ActivityIndicator size="small" color={iconColor} />
              ) : provider === 'x' ? (
                <AppText variant="titleMd" weight="700" style={{ color: iconColor }}>
                  𝕏
                </AppText>
              ) : (
                <Ionicons
                  name={
                    provider === 'apple'
                      ? 'logo-apple'
                      : provider === 'google'
                        ? 'logo-google'
                        : 'logo-wechat'
                  }
                  size={20}
                  color={iconColor}
                />
              )}
            </Pressable>
          );
        })}
      </HStack>
    </VStack>
  );
}
const styles = StyleSheet.create({
  socialSection: {
    marginTop: 12,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  socialRow: {
    flexWrap: 'wrap',
  },
  socialBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.65,
  },
});
