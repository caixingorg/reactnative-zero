import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { parseResponse, responseErrorMessage } from '@/core/network/response-validation';
import { useAppRuntime, useToast } from '@/core/runtime';
import { AppText, BottomSheetModal, Button, TextField, VStack } from '@/core/ui';

const resetSchema = z.object({ reset: z.literal(true) });

export function ResetPasswordSheet({
  onClose,
  onReset,
}: {
  onClose: () => void;
  onReset: (username: string) => void;
}): React.JSX.Element {
  const { httpClient } = useAppRuntime();
  const { t } = useTranslation();
  const toast = useToast();
  const [resetUsername, setResetUsername] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSubmitting, setResetSubmitting] = useState(false);

  const handleResetPassword = async (): Promise<void> => {
    const cleanUser = resetUsername.trim();
    const cleanPass = resetNewPassword.trim();
    if (cleanUser.length < 3) {
      setResetError(t('auth.usernameMinError'));
      return;
    }
    if (cleanPass.length < 6) {
      setResetError(t('auth.resetNewPasswordMinError'));
      return;
    }
    setResetError(null);
    setResetSubmitting(true);
    try {
      const body = await httpClient.post<unknown>(
        '/auth/reset-password',
        { username: cleanUser, newPassword: cleanPass },
        { skipAuth: true },
      );
      parseResponse(resetSchema, body);
      onReset(cleanUser);
      toast.show({ message: t('auth.resetSuccess'), tone: 'success' });
    } catch (err) {
      setResetError(responseErrorMessage(err, t('auth.resetFailed')));
    } finally {
      setResetSubmitting(false);
    }
  };

  return (
    <BottomSheetModal visible title={t('auth.resetTitle')} onClose={onClose}>
      <VStack gap="md">
        {resetError ? (
          <AppText variant="caption" tone="danger">
            {resetError}
          </AppText>
        ) : null}
        <TextField
          testID="reset-username-input"
          label={t('auth.usernameLabel')}
          placeholder={t('auth.resetUsernamePlaceholder')}
          autoCapitalize="none"
          value={resetUsername}
          onChangeText={setResetUsername}
        />
        <TextField
          testID="reset-password-input"
          label={t('auth.resetNewPasswordLabel')}
          placeholder={t('auth.resetNewPasswordPlaceholder')}
          secureTextEntry
          value={resetNewPassword}
          onChangeText={setResetNewPassword}
        />
        <Button
          testID="reset-password-submit"
          label={t('auth.resetSubmitButton')}
          loading={resetSubmitting}
          onPress={() => {
            void handleResetPassword();
          }}
        />
      </VStack>
    </BottomSheetModal>
  );
}
