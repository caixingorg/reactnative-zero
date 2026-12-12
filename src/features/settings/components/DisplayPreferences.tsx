import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import type { SupportedLanguage } from '@/core/i18n/resources';
import { usePreferences } from '@/core/runtime';
import { useAppTheme } from '@/core/theme/theme-context';
import type { ThemePreference } from '@/core/theme/tokens';
import { AppText, HStack, VStack } from '@/core/ui';

interface PreferencePickerProps<T extends string> {
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}
function PreferencePicker<T extends string>({
  options,
  value,
  onChange,
}: PreferencePickerProps<T>): React.JSX.Element {
  const { tokens } = useAppTheme();
  return (
    <HStack
      p="xs"
      gap="xs"
      style={[
        styles.inlinePillTrack,
        { backgroundColor: tokens.colors.surfaceMuted, borderRadius: tokens.radii.md },
      ]}
    >
      {options.map((option) => {
        const active = value === option.key;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.key)}
            style={[
              styles.inlinePillItem,
              { borderRadius: tokens.radii.sm },
              active && { backgroundColor: tokens.colors.surface },
            ]}
          >
            <AppText
              variant="caption"
              tone={active ? 'primary' : 'secondary'}
              weight={active ? '600' : '400'}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </HStack>
  );
}

export function DisplayPreferences(): React.JSX.Element {
  const { t } = useTranslation();
  const { tokens, themePreference, setThemePreference } = useAppTheme();
  const language = usePreferences((state) => state.language);
  const setLanguage = usePreferences((state) => state.setLanguage);
  const themeOptions: readonly { key: ThemePreference; label: string }[] = [
    { key: 'system', label: t('settings.appearanceSystem') },
    { key: 'light', label: t('settings.appearanceLight') },
    { key: 'dark', label: t('settings.appearanceDark') },
  ];

  const languageOptions: readonly { key: SupportedLanguage; label: string }[] = [
    { key: 'zh-CN', label: t('settings.languageZh') },
    { key: 'en-US', label: t('settings.languageEn') },
  ];

  return (
    <VStack gap="xs">
      <AppText variant="caption" tone="secondary" style={styles.sectionLabel}>
        {t('settings.displayLanguage')}
      </AppText>
      <View
        style={[
          styles.groupCard,
          { backgroundColor: tokens.colors.surface, borderRadius: tokens.radii.lg },
        ]}
      >
        <HStack style={styles.inlineRow} align="center" justify="space-between" gap="sm">
          <AppText variant="bodyMd" weight="500">
            {t('settings.appearanceTitle')}
          </AppText>
          <PreferencePicker
            options={themeOptions}
            value={themePreference}
            onChange={setThemePreference}
          />
        </HStack>

        <View style={[styles.insetDivider, { backgroundColor: tokens.colors.border }]} />

        <HStack style={styles.inlineRow} align="center" justify="space-between" gap="sm">
          <HStack align="center" gap="md">
            <View
              style={[
                styles.iconBadge,
                {
                  backgroundColor: tokens.isDark ? 'rgba(56,189,248,0.18)' : '#E0F2FE',
                  borderRadius: tokens.radii.sm,
                },
              ]}
            >
              <Ionicons name="language-outline" size={16} color="#0284C7" />
            </View>
            <AppText variant="bodyMd" weight="500">
              {t('settings.languageTitle')}
            </AppText>
          </HStack>
          <PreferencePicker options={languageOptions} value={language} onChange={setLanguage} />
        </HStack>
      </View>
    </VStack>
  );
}
const styles = StyleSheet.create({
  sectionLabel: {
    paddingHorizontal: 8,
  },
  groupCard: {
    overflow: 'hidden',
  },
  inlineRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  inlinePillTrack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inlinePillItem: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  iconBadge: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insetDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
});
