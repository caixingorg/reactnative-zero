import {createPaymentService,createExpoIapBillingDriver} from '@/core/capabilities/payment';
import {createMemoryKeyValueStorage} from '@/core/storage/memory-storage';
function createFakeAppState() {
  let state: 'active' | 'background' | 'inactive' = 'active';
  const listeners = new Set<(next: 'active' | 'background' | 'inactive') => void>();
  return {
    getCurrentState: () => state,
    subscribe: (listener: (next: 'active' | 'background' | 'inactive') => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit: (next: 'active' | 'background' | 'inactive') => {
      state = next;
      for (const listener of listeners) {
        listener(next);
      }
    },
  };
}

  it('expo-iap billing driver supports subscription, lifetime non-consumable purchase, cancellation, restore, and finishTransaction', async () => {
    const storage = createMemoryKeyValueStorage();
    const appState = createFakeAppState();
    const finishedTransactions: string[] = [];
    let shouldCancelNext = false;

    const expoIapDriver = createExpoIapBillingDriver({
      platform: 'ios',
      sdk: {
        initConnection: async () => true,
        fetchProducts: async ({ skus, type }) =>
          skus.map((sku) => ({
            id: sku,
            title: type === 'subs' ? 'Pro 月度订阅' : 'Pro 永久买断',
            description: 'Tool Pro',
            displayPrice: type === 'subs' ? '¥30.00' : '¥198.00',
            currency: 'CNY',
          })),
        requestPurchase: async ({ request }) => {
          if (shouldCancelNext) {
            throw { code: 'E_USER_CANCELLED', message: 'User cancelled IAP' };
          }
          const sku = request.apple?.sku ?? 'unknown';
          return {
            transactionId: `tx-${sku}`,
            productId: sku,
            jwsRepresentationIOS: `jws-${sku}`,
          };
        },
        getAvailablePurchases: async () => [
          {
            transactionId: 'tx-pro_lifetime-restored',
            productId: 'pro_lifetime',
            jwsRepresentationIOS: 'jws-lifetime-restored',
          },
        ],
        finishTransaction: async ({ purchase }) => {
          finishedTransactions.push(purchase.transactionId ?? purchase.productId);
        },
      },
    });

    const payment = createPaymentService({
      keyValueStorage: storage,
      appStateWatcher: appState,
      billingDriver: expoIapDriver,
      verifier: {
        verifyCheckoutOrder: async () => ({ status: 'paid' }),
        verifyStoreTransaction: async (tx) => ({
          verified: true,
          shouldFinishTransaction: true,
          orderId: `ORD-${tx.transactionId}`,
        }),
      },
    });

    await payment.initializeDrivers();
    const subs = await payment.billing.fetchProducts(['pro_monthly'], 'subscription');
    const lifetime = await payment.billing.fetchProducts(['pro_lifetime'], 'non_consumable');
    expect(subs[0]?.type).toBe('subscription');
    expect(lifetime[0]?.type).toBe('non_consumable');

    // Subscription + lifetime purchase both verify and call finishTransaction
    const subOutcome = await payment.billing.purchase('pro_monthly');
    const lifetimeOutcome = await payment.billing.purchase('pro_lifetime');
    expect(subOutcome.status).toBe('succeeded');
    expect(lifetimeOutcome.status).toBe('succeeded');
    expect(finishedTransactions).toEqual(['tx-pro_monthly', 'tx-pro_lifetime']);

    // User cancellation maps cleanly to CANCELLED
    shouldCancelNext = true;
    const cancelOutcome = await payment.billing.purchase('pro_lifetime');
    expect(cancelOutcome.status).toBe('cancelled');
    expect(cancelOutcome.errorCode).toBe('CANCELLED');

    // Restore purchases verifies & unlocks lifetime entitlement
    const restored = await payment.billing.restorePurchases();
    expect(restored).toHaveLength(1);
    expect(restored[0]?.status).toBe('succeeded');
    payment.dispose();
  });
