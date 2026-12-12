import { onlineManager, useQuery } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { appIdentity } from '@root/app.identity';
import { createControllableNetworkMonitor } from '@/core/network/network-monitor';
import { createAppQueryClient } from '@/core/network/query-client';
import { AppApiError } from '@/core/network/types';
import { AppRuntimeProvider } from '@/core/runtime';
import { createTestRuntime } from '../helpers/create-test-runtime';

const key = ['connectivity-test'];
function Probe({ fetcher }: { fetcher: () => Promise<string> }) {
  useQuery({ queryKey: key, queryFn: fetcher });
  return null;
}

describe('Query connectivity policy', () => {
  it('pauses the initial query offline and only refetches stale active queries on reconnect', async () => {
    const monitor = createControllableNetworkMonitor(false);
    const runtime = createTestRuntime({
      identity: {
        ...appIdentity,
        compliance: { ...appIdentity.compliance, requirePrivacyConsent: false },
      },
      overrides: { networkMonitor: monitor, queryClientOptions: { gcTimeMs: 0 } },
    });
    const fetcher = jest.fn(async () => 'fresh');
    const view = await render(
      <AppRuntimeProvider runtime={runtime}>
        <Probe fetcher={fetcher} />
      </AppRuntimeProvider>,
    );
    expect(fetcher).not.toHaveBeenCalled();
    expect(runtime.queryClient.getQueryState(key)?.fetchStatus).toBe('paused');
    await act(async () => monitor.setOnline(true));
    await waitFor(() => expect(runtime.queryClient.getQueryData(key)).toBe('fresh'));
    await act(async () => {
      monitor.setOnline(false);
      monitor.setOnline(true);
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    await act(async () => {
      monitor.setOnline(false);
      await runtime.queryClient.invalidateQueries({ queryKey: key, refetchType: 'none' });
      monitor.setOnline(true);
      monitor.setOnline(true);
    });
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    await act(async () => monitor.setOnline(false));
    await view.unmount();
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('only subscribes after consent, stops on revocation and resamples after consent', async () => {
    const monitor = createControllableNetworkMonitor(true);
    const subscribe = jest.spyOn(monitor, 'subscribe');
    const runtime = createTestRuntime({
      identity: {
        ...appIdentity,
        compliance: { ...appIdentity.compliance, requirePrivacyConsent: true },
      },
      overrides: { networkMonitor: monitor },
    });
    const gate = runtime.privacyGateStore.getState();
    const view = await render(<AppRuntimeProvider runtime={runtime}>{null}</AppRuntimeProvider>);
    expect(subscribe).not.toHaveBeenCalled();
    monitor.setOnline(false);
    await act(async () => gate.acceptPrivacyPolicy());
    expect(onlineManager.isOnline()).toBe(false);
    expect(subscribe).toHaveBeenCalledTimes(1);
    await act(async () => gate.resetPrivacyConsent());
    monitor.setOnline(true);
    expect(runtime.connectivityStore.getState().isOnline).toBe(false);
    await act(async () => gate.acceptPrivacyPolicy());
    expect(runtime.connectivityStore.getState().isOnline).toBe(true);
    await view.unmount();
  });

  it.each([
    ['network', undefined, 'NETWORK_ERROR', 2],
    ['network', 408, 'HTTP_408', 2],
    ['network', 429, 'HTTP_429', 2],
    ['business', 503, '50300', 2],
    ['network', 404, 'HTTP_404', 1],
    ['business', 200, '40001', 1],
    ['unauthorized', 401, '40101', 1],
    ['network', undefined, 'ERR_CANCELED', 1],
    ['unknown', undefined, 'INVALID_RESPONSE', 1],
  ] as const)('handles %s %s %s', async (kind, httpStatus, code, calls) => {
    const client = createAppQueryClient({ gcTimeMs: 0 });
    const error = new AppApiError({ kind, code, httpStatus, message: 'test' });
    const queryFn = jest.fn().mockRejectedValue(error);
    await expect(client.fetchQuery({ queryKey: key, queryFn, retryDelay: 0 })).rejects.toBe(error);
    expect(queryFn).toHaveBeenCalledTimes(calls);
    client.clear();
  });
});

it('does not revive a paused query when privacy consent is revoked offline', async () => {
  const monitor = createControllableNetworkMonitor(false);
  const runtime = createTestRuntime({
    identity: {
      ...appIdentity,
      compliance: { ...appIdentity.compliance, requirePrivacyConsent: true },
    },
    overrides: { networkMonitor: monitor },
  });
  const gate = runtime.privacyGateStore.getState();
  gate.acceptPrivacyPolicy();
  const fetcher = jest.fn(async () => 'result');
  const view = await render(
    <AppRuntimeProvider runtime={runtime}>
      <Probe fetcher={fetcher} />
    </AppRuntimeProvider>,
  );
  expect(runtime.queryClient.getQueryState(key)?.fetchStatus).toBe('paused');
  await act(async () => gate.resetPrivacyConsent());
  await act(async () => monitor.setOnline(true));
  expect(fetcher).not.toHaveBeenCalled();
  await view.unmount();
  expect(onlineManager.isOnline()).toBe(true);
});

it('does not replay an invalid response merely because the network reconnects', async () => {
  const monitor = createControllableNetworkMonitor(true);
  const runtime = createTestRuntime({
    identity: {
      ...appIdentity,
      compliance: { ...appIdentity.compliance, requirePrivacyConsent: false },
    },
    overrides: { networkMonitor: monitor, queryClientOptions: { gcTimeMs: 0 } },
  });
  const error = new AppApiError({ kind: 'unknown', code: 'INVALID_RESPONSE', message: 'invalid' });
  const fetcher = jest.fn().mockRejectedValue(error);
  const view = await render(
    <AppRuntimeProvider runtime={runtime}>
      <Probe fetcher={fetcher} />
    </AppRuntimeProvider>,
  );
  await waitFor(() => expect(runtime.queryClient.getQueryState(key)?.error).toBe(error));
  await act(async () => {
    monitor.setOnline(false);
    monitor.setOnline(true);
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  await view.unmount();
});
