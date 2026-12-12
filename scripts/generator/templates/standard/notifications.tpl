import {Platform} from 'react-native';
import {createNotificationsCapability,sanitizeNotificationRoute,type ExpoNotificationsSdkLike} from '@/core/capabilities/notifications';
import {createPermissionCoordinator} from '@/core/permissions/permission-coordinator';
jest.mock('@/core/runtime',()=>({}));
  it('retries Android notification channel setup if an earlier channel creation attempt failed', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    let channelAttempts = 0;
    const fakeSdk: ExpoNotificationsSdkLike = {
      AndroidImportance: { HIGH: 4 },
      setNotificationHandler: () => {},
      setNotificationChannelAsync: async () => {
        channelAttempts += 1;
        if (channelAttempts === 1) {
          throw new Error('Transient NotificationManager IPC failure');
        }
        return null;
      },
      getPermissionsAsync: async () => ({ status: 'granted', granted: true }),
      requestPermissionsAsync: async () => ({ status: 'granted', granted: true }),
      scheduleNotificationAsync: jest.fn(async () => 'real-notif-id'),
      setBadgeCountAsync: async () => true,
      getDevicePushTokenAsync: async () => ({ data: 'fcm-token' }),
    };

    try {
      const runtime={permissionCoordinator:createPermissionCoordinator({requirePermissionRationale:false,getBlockedStrings:()=>({title:'Access',description:'Purpose'})}).coordinator};
      const capability = createNotificationsCapability({
        enabled: true,
        permissionCoordinator: runtime.permissionCoordinator,
        sdk: fakeSdk,
      });

      await expect(
        capability.scheduleLocalNotificationWithPermission(
          { title: '测试', body: '内容' },
          { title: '通知权限', description: '用途说明' },
        ),
      ).rejects.toThrow('Transient NotificationManager IPC failure');

      const secondAttempt = await capability.scheduleLocalNotificationWithPermission(
        { title: '测试', body: '内容', data: { route: '/settings' } },
        { title: '通知权限', description: '用途说明' },
      );
      expect(secondAttempt).toEqual({ notificationId: 'real-notif-id' });
      expect(fakeSdk.scheduleNotificationAsync).toHaveBeenCalledWith({
        content: { title: '测试', body: '内容', data: { route: '/settings' } },
        trigger: null,
      });
      expect(channelAttempts).toBe(2);
expect(await capability.setBadgeCount(2)).toBe(true);
expect(await capability.getDevicePushTokenWithPermission({title:'Access',description:'Purpose'})).toBe('fcm-token');
expect(await capability.getInitialNotificationResponse()).toBeNull();
capability.subscribeNotificationResponses(jest.fn())();
for(const route of ['//invalid','https://external','/bad route',undefined])expect(sanitizeNotificationRoute(route)).toBeNull();
expect(sanitizeNotificationRoute('/settings',{appVariant:'production'})).toBe('/settings');

    } finally {
      jest.restoreAllMocks();
    }
  });
