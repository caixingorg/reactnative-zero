import React from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { parseResponse, responseErrorMessage } from '@/core/network/response-validation';
import { useAppRuntime, useAuthSession, useToast } from '@/core/runtime';
import { ConfirmDialog } from '@/core/ui';
import { ChangePasswordSheet } from './ChangePasswordSheet';

export type AccountDialog = 'signOut' | 'delete' | 'revoke' | 'password';
const deletedSchema = z.object({ deleted: z.literal(true) });

export function AccountDialogs({
  dialog,
  onClose,
}: {
  dialog: AccountDialog;
  onClose: () => void;
}): React.JSX.Element {
  const { httpClient, authSessionStore, privacyGateStore } = useAppRuntime();
  const { t } = useTranslation();
  const user = useAuthSession((state) => state.user);
  const toast = useToast();
  const handleDeleteAccount = async (): Promise<void> => {
    onClose();
    try {
      const body = await httpClient.delete<unknown>('/auth/account', {
        params: user?.username ? { username: user.username } : undefined,
      });
      parseResponse(deletedSchema, body);
      await authSessionStore.getState().clearSession();
      toast.show({ message: t('settings.deleted'), tone: 'success' });
    } catch (err) {
      toast.show({
        message: responseErrorMessage(err, t('settings.deleteFailed')),
        tone: 'danger',
      });
    }
  };

  if (dialog === 'password') return <ChangePasswordSheet onClose={onClose} />;
  if (dialog === 'signOut') {
    return (
      <ConfirmDialog
        visible
        title={t('settings.signOutConfirmTitle')}
        description={t('settings.signOutConfirmDescription')}
        confirmLabel={t('settings.signOutButton')}
        destructive
        onCancel={onClose}
        onConfirm={() => {
          onClose();
          void authSessionStore.getState().clearSession();
        }}
      />
    );
  }
  if (dialog === 'delete') {
    return (
      <ConfirmDialog
        visible
        title={t('settings.deleteTitle')}
        description={t('settings.deleteDescription')}
        confirmLabel={t('settings.deleteConfirm')}
        destructive
        onCancel={onClose}
        onConfirm={() => {
          void handleDeleteAccount();
        }}
      />
    );
  }
  return (
    <ConfirmDialog
      visible
      title={t('settings.revokeTitle')}
      description={t('settings.revokeDescription')}
      confirmLabel={t('settings.revokeConfirm')}
      destructive
      onCancel={onClose}
      onConfirm={() => {
        onClose();
        privacyGateStore.getState().resetPrivacyConsent();
      }}
    />
  );
}
