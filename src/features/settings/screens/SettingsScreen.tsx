import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useBiometricsCapability } from '@/core/capabilities/biometrics';
import type { LegalDocumentTarget } from '@/core/config/types';
import {
  useAppRuntime,
  useAuthSession,
  useDevTools,
  usePreferences,
  useToast,
} from '@/core/runtime';
import { useAppTheme } from '@/core/theme/theme-context';
import {
  AppHeader,
  AppText,
  HStack,
  Screen,
  SettingsList,
  VStack,
  type SettingsListItem,
  type SettingsSection,
} from '@/core/ui';
import { AccountDialogs, type AccountDialog } from '../components/AccountDialogs';
import { DisplayPreferences } from '../components/DisplayPreferences';

export interface SettingsScreenProps {
  onBack?: () => void;
  onOpenLegalDocument?: (doc: LegalDocumentTarget) => void;
  onOpenDevTools?: () => void;
  onOpenDeveloperLab?: () => void;
  onReplayWelcome?: () => void;
}

export function SettingsScreen({
  onBack,
  onOpenLegalDocument,
  onOpenDevTools,
  onOpenDeveloperLab,
  onReplayWelcome,
}: SettingsScreenProps = {}): React.JSX.Element {
  const { t } = useTranslation();
  const { identity, env, devToolsStore } = useAppRuntime();
  const { tokens } = useAppTheme();
  const authStatus = useAuthSession((state) => state.status);
  const user = useAuthSession((state) => state.user);
  const effectiveApiBaseUrl = useDevTools((state) => state.effectiveApiBaseUrl);
  const biometricLockEnabled = usePreferences((state) => state.biometricLockEnabled);
  const setBiometricLockEnabled = usePreferences((state) => state.setBiometricLockEnabled);
  const biometrics = useBiometricsCapability();
  const toast = useToast();
  const [dialog, setDialog] = useState<AccountDialog | null>(null);
  const openDevToolsHandler =
    env.appVariant !== 'production' && devToolsStore.getState().enabled
      ? (onOpenDevTools ?? (() => devToolsStore.getState().openDrawer()))
      : undefined;

  const handleToggleBiometricLock = async (nextValue: boolean): Promise<void> => {
    if (!nextValue) {
      await biometrics.clearBiometricSecret();
      setBiometricLockEnabled(false);
      return;
    }
    const result = await biometrics.authenticate(t('settings.biometricVerify'));
    if (result?.authenticated) {
      setBiometricLockEnabled(true);
      toast.show({ message: t('settings.biometricEnabled'), tone: 'success' });
    } else {
      toast.show({ message: t('settings.biometricFailed'), tone: 'warning' });
    }
  };

  const securityItems: SettingsListItem[] = [];
  if (biometrics.enabled) {
    securityItems.push({
      key: 'biometric-lock',
      kind: 'switch',
      label: t('settings.biometricLock'),
      description: t('settings.biometricHint'),
      icon: 'shield-checkmark-outline',
      iconColor: '#16A34A',
      iconBg: tokens.isDark ? 'rgba(34,197,94,0.18)' : '#DCFCE7',
      value: biometricLockEnabled,
      onValueChange: (next) => {
        void handleToggleBiometricLock(next);
      },
      testID: 'settings-biometrics-switch',
    });
  }

  if (onOpenLegalDocument) {
    securityItems.push(
      {
        key: 'privacy',
        kind: 'link',
        label: t('settings.privacyPolicyLink'),
        icon: 'document-text-outline',
        iconColor: '#D97706',
        iconBg: tokens.isDark ? 'rgba(245,158,11,0.18)' : '#FEF3C7',
        onPress: () =>
          onOpenLegalDocument({
            url: env.privacyPolicyUrl,
            title: t('settings.privacyPolicyLink'),
          }),
      },
      {
        key: 'agreement',
        kind: 'link',
        label: t('settings.userAgreementLink'),
        icon: 'reader-outline',
        iconColor: '#EA580C',
        iconBg: tokens.isDark ? 'rgba(234,88,12,0.18)' : '#FFEDD5',
        onPress: () =>
          onOpenLegalDocument({
            url: env.userAgreementUrl,
            title: t('settings.userAgreementLink'),
          }),
      },
    );
  }

  if (onReplayWelcome) {
    securityItems.push({
      key: 'welcome',
      kind: 'link',
      label: t('settings.welcomeReplay'),
      icon: 'sparkles-outline',
      iconColor: '#7C3AED',
      iconBg: tokens.isDark ? 'rgba(139,92,246,0.18)' : '#EDE9FE',
      onPress: onReplayWelcome,
      testID: 'settings-replay-welcome-btn',
    });
  }
  if (identity.compliance.requirePrivacyConsent) {
    securityItems.push({
      key: 'revoke-privacy',
      kind: 'link',
      label: t('settings.revokePrivacy'),
      icon: 'hand-left-outline',
      iconColor: tokens.colors.danger,
      iconBg: tokens.colors.primarySoft,
      onPress: () => setDialog('revoke'),
      testID: 'settings-revoke-privacy-btn',
    });
  }
  if (authStatus === 'authenticated') {
    securityItems.push(
      {
        key: 'change-password',
        kind: 'link',
        label: t('settings.changePassword'),
        icon: 'key-outline',
        iconColor: '#0284C7',
        iconBg: tokens.isDark ? 'rgba(14,165,233,0.18)' : '#E0F2FE',
        onPress: () => {
          setDialog('password');
        },
        testID: 'settings-change-password-btn',
      },
      {
        key: 'delete-account',
        kind: 'link',
        label: t('settings.deleteAccount'),
        icon: 'trash-outline',
        iconColor: tokens.colors.danger,
        iconBg: tokens.colors.primarySoft,
        onPress: () => setDialog('delete'),
        testID: 'settings-delete-account-btn',
      },
    );
  }

  const developerItems: SettingsListItem[] = [];
  if (onOpenDeveloperLab) {
    developerItems.push({
      key: 'developer-lab',
      kind: 'link',
      label: t('settings.developerLabButton'),
      icon: 'flask-outline',
      iconColor: '#7C3AED',
      iconBg: tokens.isDark ? 'rgba(139,92,246,0.18)' : '#EDE9FE',
      onPress: onOpenDeveloperLab,
      testID: 'settings-developer-lab-btn',
    });
  }
  if (openDevToolsHandler) {
    developerItems.push({
      key: 'devtools',
      kind: 'link',
      label: t('settings.openDevToolsButton'),
      icon: 'code-slash-outline',
      iconColor: '#475569',
      iconBg: tokens.isDark ? 'rgba(148,163,184,0.18)' : '#F1F5F9',
      onPress: openDevToolsHandler,
    });
  }

  const appInfoItems: SettingsListItem[] = [
    {
      key: 'name',
      kind: 'info',
      label: t('settings.appName'),
      value: identity.displayName,
      icon: 'apps-outline',
      iconColor: tokens.colors.primary,
      iconBg: tokens.colors.primarySoft,
    },
    {
      key: 'variant',
      kind: 'info',
      label: t('settings.variantLabel'),
      value: env.appVariant.toUpperCase(),
      icon: 'layers-outline',
      iconColor: '#0284C7',
      iconBg: tokens.isDark ? 'rgba(14,165,233,0.18)' : '#E0F2FE',
    },
    {
      key: 'api',
      kind: 'info',
      label: t('settings.apiAddress'),
      value: effectiveApiBaseUrl,
      icon: 'server-outline',
      iconColor: '#64748B',
      iconBg: tokens.isDark ? 'rgba(148,163,184,0.18)' : '#F1F5F9',
    },
  ];

  const sections: SettingsSection[] = [];
  if (securityItems.length > 0) {
    sections.push({ key: 'security', title: t('settings.security'), items: securityItems });
  }
  if (developerItems.length > 0) {
    sections.push({ key: 'developer', title: t('settings.developer'), items: developerItems });
  }
  sections.push({ key: 'app-info', title: t('settings.appInfoTitle'), items: appInfoItems });

  return (
    <Screen
      edges={['top', 'bottom', 'left', 'right']}
      statusBarBackgroundColor={tokens.colors.surface}
    >
      {onBack ? (
        <AppHeader title={t('settings.title')} showBack onBack={onBack} />
      ) : (
        <AppHeader title={t('settings.title')} />
      )}

      <Screen scrollable edges={[]}>
        <VStack gap="lg">
          {/* Top Account Profile Card */}
          <HStack
            p="md"
            gap="md"
            align="center"
            style={[
              styles.profileCard,
              {
                backgroundColor: tokens.colors.surface,
                borderRadius: tokens.radii.lg,
              },
            ]}
          >
            <View
              style={[
                styles.avatar,
                { backgroundColor: tokens.colors.primary, borderRadius: tokens.radii.full },
              ]}
            >
              <AppText variant="titleMd" tone="inverse" weight="700">
                {(user?.displayName ?? t('settings.guest')).slice(0, 1).toUpperCase()}
              </AppText>
            </View>
            <VStack flex={1} gap="xs">
              <AppText variant="titleMd">{user?.displayName ?? t('settings.guest')}</AppText>
              <AppText variant="caption" tone="secondary">
                {authStatus === 'authenticated' ? t('settings.signedIn') : t('settings.signedOut')}
              </AppText>
            </VStack>
            <Ionicons name="chevron-forward" size={16} color={tokens.colors.textSecondary} />
          </HStack>

          <DisplayPreferences />

          <SettingsList sections={sections} />

          {authStatus === 'authenticated' ? (
            <View
              style={[
                styles.signOutCard,
                {
                  backgroundColor: tokens.colors.surface,
                  borderRadius: tokens.radii.lg,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('settings.signOutButton')}
                onPress={() => setDialog('signOut')}
                style={({ pressed }) => [
                  styles.signOutRow,
                  pressed && { backgroundColor: tokens.colors.surfaceMuted },
                ]}
              >
                <AppText variant="bodyMd" tone="brand" weight="600" align="center">
                  {t('settings.signOutButton')}
                </AppText>
              </Pressable>
            </View>
          ) : null}
        </VStack>

        {dialog ? <AccountDialogs dialog={dialog} onClose={() => setDialog(null)} /> : null}
      </Screen>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    width: '100%',
  },
  avatar: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutCard: {
    overflow: 'hidden',
  },
  signOutRow: {
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
