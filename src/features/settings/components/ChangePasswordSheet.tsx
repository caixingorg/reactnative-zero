import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { parseResponse, responseErrorMessage } from '@/core/network/response-validation';
import { useAppRuntime, useAuthSession, useToast } from '@/core/runtime';
import { AppText, BottomSheetModal, Button, TextField, VStack } from '@/core/ui';

const updatedSchema = z.object({ updated: z.literal(true) });
export function ChangePasswordSheet({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { httpClient } = useAppRuntime();
  const { t } = useTranslation();
  const user = useAuthSession((state) => state.user);
  const toast = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changePwdError, setChangePwdError] = useState<string | null>(null);
  const [changePwdSubmitting, setChangePwdSubmitting] = useState(false);

  const handleChangePassword = async (): Promise<void> => {
    if (!currentPassword.trim()) {
      setChangePwdError(t('settings.passwordRequired'));
      return;
    }
    if (newPassword.trim().length < 6) {
      setChangePwdError(t('auth.resetNewPasswordMinError'));
      return;
    }
    setChangePwdError(null);
    setChangePwdSubmitting(true);
    try {
      const body = await httpClient.post<unknown>('/auth/change-password', {
        username: user?.username,
        currentPassword,
        newPassword: newPassword.trim(),
      });
      parseResponse(updatedSchema, body);
      onClose();
      toast.show({ message: t('settings.passwordSuccess'), tone: 'success' });
    } catch (err) {
      setChangePwdError(responseErrorMessage(err, t('settings.passwordFailed')));
    } finally {
      setChangePwdSubmitting(false);
    }
  };

  return (
    <BottomSheetModal visible title={t('settings.changePasswordTitle')} onClose={onClose}>
      <VStack gap="md">
        {changePwdError ? (
          <AppText variant="caption" tone="danger">
            {changePwdError}
          </AppText>
        ) : null}
        <TextField
          testID="settings-current-password-input"
          label={t('settings.currentPassword')}
          placeholder={t('settings.passwordRequired')}
          secureTextEntry
          value={currentPassword}
          onChangeText={setCurrentPassword}
        />
        <TextField
          testID="settings-new-password-input"
          label={t('auth.resetNewPasswordLabel')}
          placeholder={t('auth.resetNewPasswordPlaceholder')}
          secureTextEntry
          value={newPassword}
          onChangeText={setNewPassword}
        />
        <Button
          testID="settings-change-password-submit"
          label={t('settings.savePassword')}
          loading={changePwdSubmitting}
          onPress={() => {
            void handleChangePassword();
          }}
        />
      </VStack>
    </BottomSheetModal>
  );
}
