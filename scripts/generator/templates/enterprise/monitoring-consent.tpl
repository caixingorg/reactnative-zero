import {gate,env,observability} from '@/core/runtime';
import {getClient} from '@/core/vendors/client';
jest.mock('@/core/vendors/client',()=>({getClient:jest.fn()}));

const importCalls=jest.mocked(getClient).mock.calls.length;
it('defers the monitoring factory until configured and approved, and closes on withdrawal',()=>{
 const client={init:jest.fn(),captureException:jest.fn(),close:jest.fn()};
 expect(importCalls).toBe(0);
 const factory=jest.mocked(getClient).mockReturnValue(client);
 expect(factory).not.toHaveBeenCalled();
 gate.getState().acceptPrivacyPolicy();
 expect(factory).not.toHaveBeenCalled();
 gate.getState().resetPrivacyConsent();
 env.sentryDsn='https://example.invalid/1';
 gate.getState().acceptPrivacyPolicy();
 expect(client.init).toHaveBeenCalledTimes(1);
 gate.getState().resetPrivacyConsent();
 expect(client.close).toHaveBeenCalledTimes(1);
 observability.errorReporter.captureException(new Error('after withdrawal'));
 expect(client.captureException).not.toHaveBeenCalled();
 gate.getState().acceptPrivacyPolicy();
 expect(factory).toHaveBeenCalledTimes(2);
 expect(client.init).toHaveBeenCalledTimes(2);
 gate.getState().resetPrivacyConsent();
});
