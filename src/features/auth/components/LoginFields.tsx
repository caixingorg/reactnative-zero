import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useRef, useState } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import type { LoginCredentials } from '@/core/network/types';
import { useAppTheme } from '@/core/theme/theme-context';
import { AppText, VStack } from '@/core/ui';

export function LoginFields({
  control,
  onSubmit,
}: {
  control: Control<LoginCredentials>;
  onSubmit: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { tokens } = useAppTheme();
  const passwordInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [focusedField, setFocusedField] = useState<'username' | 'password' | null>(null);
  return (
    <>
      <Controller
        control={control}
        name="username"
        render={({ field: { onChange, onBlur, value }, fieldState: { error } }) => (
          <VStack gap="xs">
            <View
              style={[
                styles.fieldRow,
                {
                  backgroundColor: tokens.colors.surfaceMuted,
                  borderColor: error
                    ? tokens.colors.danger
                    : focusedField === 'username'
                      ? tokens.colors.primary
                      : 'transparent',
                },
              ]}
            >
              <Ionicons
                name="person-outline"
                size={19}
                color={
                  focusedField === 'username' ? tokens.colors.primary : tokens.colors.textSecondary
                }
              />
              <TextInput
                accessibilityLabel={t('auth.usernameLabel')}
                placeholder={t('auth.usernamePlaceholder')}
                placeholderTextColor={tokens.colors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                value={value}
                onFocus={() => setFocusedField('username')}
                onBlur={() => {
                  setFocusedField((cur) => (cur === 'username' ? null : cur));
                  onBlur();
                }}
                onChangeText={onChange}
                onSubmitEditing={() => passwordInputRef.current?.focus()}
                style={[styles.input, { color: tokens.colors.textPrimary }]}
              />
            </View>
            {error?.message ? (
              <AppText variant="caption" tone="danger" style={styles.fieldError}>
                {error.message}
              </AppText>
            ) : null}
          </VStack>
        )}
      />

      <Controller
        control={control}
        name="password"
        render={({ field: { onChange, onBlur, value }, fieldState: { error } }) => (
          <VStack gap="xs">
            <View
              style={[
                styles.fieldRow,
                {
                  backgroundColor: tokens.colors.surfaceMuted,
                  borderColor: error
                    ? tokens.colors.danger
                    : focusedField === 'password'
                      ? tokens.colors.primary
                      : 'transparent',
                },
              ]}
            >
              <Ionicons
                name="lock-closed-outline"
                size={19}
                color={
                  focusedField === 'password' ? tokens.colors.primary : tokens.colors.textSecondary
                }
              />
              <TextInput
                ref={passwordInputRef}
                accessibilityLabel={t('auth.passwordLabel')}
                placeholder={t('auth.passwordPlaceholder')}
                placeholderTextColor={tokens.colors.textSecondary}
                secureTextEntry={!passwordVisible}
                autoCapitalize="none"
                returnKeyType="done"
                value={value}
                onFocus={() => setFocusedField('password')}
                onBlur={() => {
                  setFocusedField((cur) => (cur === 'password' ? null : cur));
                  onBlur();
                }}
                onChangeText={onChange}
                onSubmitEditing={() => {
                  void onSubmit();
                }}
                style={[styles.input, { color: tokens.colors.textPrimary }]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  passwordVisible ? t('auth.hidePassword') : t('auth.showPassword')
                }
                onPress={() => setPasswordVisible((prev) => !prev)}
                hitSlop={10}
                style={styles.eyeButton}
              >
                <Ionicons
                  name={passwordVisible ? 'eye-off-outline' : 'eye-outline'}
                  size={19}
                  color={tokens.colors.textSecondary}
                />
              </Pressable>
            </View>
            {error?.message ? (
              <AppText variant="caption" tone="danger" style={styles.fieldError}>
                {error.message}
              </AppText>
            ) : null}
          </VStack>
        )}
      />
    </>
  );
}
const styles = StyleSheet.create({
  fieldRow: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: 16,
  },
  eyeButton: {
    padding: 4,
  },
  fieldError: {
    paddingHorizontal: 4,
  },
});
