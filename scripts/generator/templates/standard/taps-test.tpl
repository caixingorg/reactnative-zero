import { render, act } from '@testing-library/react-native';
import { gate, session } from '@/core/runtime';
import { NotificationRouter } from '@/shared/NotificationRouter';
import type { NotificationTapPayload } from '@/core/capabilities/notifications';
const mockRouter = { push: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
let mockHandle: (payload: NotificationTapPayload) => void;
const mockStop = jest.fn();
const mockApi = {
  enabled: true,
  subscribeNotificationResponses: jest.fn((handle: typeof mockHandle) => {
    mockHandle = handle;
    return mockStop;
  }),
  getInitialNotificationResponse: async () => ({
    notificationId: 'first',
    route: '/settings',
    data: {},
  }),
};
jest.mock('@/core/capabilities/notifications', () => ({
  ...jest.requireActual('@/core/capabilities/notifications'),
  useNotificationsCapability: () => mockApi,
}));
it('waits for sign-in, routes once and ignores stale or untrusted notifications', async () => {
  gate.getState().acceptPrivacyPolicy();
  const view = await render(<NotificationRouter />);
  expect(mockApi.subscribeNotificationResponses).not.toHaveBeenCalled();
  await act(async () =>
    session
      .getState()
      .establishSession({
        user: { id: '1', username: 'one', displayName: 'One' },
        tokens: { accessToken: 'a', refreshToken: 'b' },
      }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith('/settings');
  mockHandle({ notificationId: 'first', route: '/settings', data: {} });
  mockHandle({ route: 'https://external.invalid', data: {} });
  expect(mockRouter.push).toHaveBeenCalledTimes(1);
  mockHandle({ route: '/profile', data: {} });
  expect(mockRouter.push).toHaveBeenCalledWith('/profile');
  expect(mockRouter.push).toHaveBeenCalledTimes(2);
  const retry={notificationId:'retry',route:'/settings',data:{}};
  mockRouter.push.mockImplementationOnce(()=>{throw Error('not mounted')});
  expect(()=>mockHandle(retry)).not.toThrow();
  mockHandle(retry);
  mockHandle(retry);
  expect(mockRouter.push).toHaveBeenCalledTimes(4);
  mockRouter.push.mockClear();
  await view.unmount();
  expect(mockStop).toHaveBeenCalled();
  mockHandle({ route: '/', data: {} });
  expect(mockRouter.push).not.toHaveBeenCalled();
});
