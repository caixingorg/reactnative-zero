import {createConnectivityStore,createControllableNetworkMonitor} from '@/core/network/network-monitor';
import {createAppQueryClient} from '@/core/network/query-client';
import {AppApiError} from '@/core/network/types';
import {createObservabilitySuite,installGlobalErrorHandlers,type GlobalJsErrorHandler,type PromiseRejectionTrackerOptions} from '@/core/observability/observability';
import {parseRuntimeEnv,parseRuntimePublicEnv} from '@/core/config/env-schema';
import {createMemoryKeyValueStorage} from '@/core/storage/memory-storage';
import {createPrivacyGateStore} from '@/core/bootstrap/privacy-gate-store';
import {appIdentity} from '@root/app.identity';
it('tracks disconnection and reconnect only while subscribed',()=>{
 const driver=createControllableNetworkMonitor(false);
 const store=createConnectivityStore(driver);
 const stop=store.getState().startMonitoring();
 expect(store.getState().startMonitoring()).toBe(stop);
 driver.setOnline(true);
 expect(store.getState().isOnline).toBe(true);
 stop();
 driver.setOnline(false);
 expect(store.getState().isOnline).toBe(true);
});
it('only retries a temporary failure once',()=>{
 const retry=createAppQueryClient().getDefaultOptions().queries?.retry;
 if(typeof retry!=='function')throw Error('retry policy missing');
 for(const status of [401,408,429,500,600,undefined]){
 const error=new AppApiError({kind:'network',httpStatus:status,code:'HTTP',message:'network'});
 expect(retry(0,error)).toBe(status!==401&&status!==600);
 expect(retry(1,error)).toBe(false);
 }
 expect(retry(0,Error())).toBe(false);
});


it('does not report before consent or after revocation, restores the host handler',()=>{
 const reporter={initialize:jest.fn(),captureException:jest.fn(),suspend:jest.fn()};
 const analytics={initialize:jest.fn(),trackEvent:jest.fn(),suspend:jest.fn()};
 const suite=createObservabilitySuite({errorReporter:reporter,analytics});
 const storage=createMemoryKeyValueStorage();
 const revoke=jest.fn();
 const gate=createPrivacyGateStore({identity:appIdentity,keyValueStorage:storage,observability:suite,deferredInitializers:[{id:'adapter',init:()=>{throw Error('missing')},onConsentRevoked:revoke}]});
 const previous=jest.fn();
 let handler:GlobalJsErrorHandler=previous;
 let tracker:PromiseRejectionTrackerOptions={};
 const remove=installGlobalErrorHandlers({...suite,errorUtils:{getGlobalHandler:()=>handler,setGlobalHandler:fn=>{handler=fn}},hermesInternal:{enablePromiseRejectionTracker:options=>{tracker=options}}});
 handler('denied');
 suite.analytics.trackEvent('before');
 expect(reporter.captureException).not.toHaveBeenCalled();
 gate.getState().acceptPrivacyPolicy();
 gate.getState().ensurePhase2Initialized();
 handler(Error('fatal'),true);
 tracker.onUnhandled?.(1,'rejected');
 tracker.onUnhandled?.(2,Error('rejected'));
 suite.analytics.trackEvent('ready');
 expect(analytics.trackEvent).toHaveBeenCalledTimes(1);
 expect(reporter.captureException).toHaveBeenCalledTimes(3);
 expect(previous).toHaveBeenCalledTimes(2);
 expect(createPrivacyGateStore({identity:appIdentity,keyValueStorage:storage,observability:suite}).getState().phase).toBe('ready');
 gate.getState().resetPrivacyConsent();
 expect(revoke).toHaveBeenCalled();
 handler('revoked');
 expect(reporter.captureException).toHaveBeenCalledTimes(3);
 gate.getState().acceptPrivacyPolicy();
 suite.analytics.trackEvent('resumed');
 expect(analytics.initialize).toHaveBeenCalledTimes(2);
 expect(analytics.trackEvent).toHaveBeenCalledTimes(2);
 remove();
 expect(handler).toBe(previous);
 expect(suite.logger.getRecentEntries().length).toBeGreaterThan(0);
 suite.logger.clearEntries();
 expect(suite.logger.getRecentEntries()).toHaveLength(0);
});
it('blocks invalid configuration and disables development services in production',()=>{
 const url='https://app.example.com';
 const raw={APP_VARIANT:'production',EXPO_PUBLIC_API_BASE_URL:url,EXPO_PUBLIC_PRIVACY_POLICY_URL:url,EXPO_PUBLIC_USER_AGREEMENT_URL:url,EXPO_PUBLIC_ENABLE_DEVTOOLS:'true'};
 expect(parseRuntimePublicEnv(parseRuntimeEnv(raw)).enableDevTools).toBe(false);
 for(const value of ['http://app.example.com','file:///tmp','invalid']){
 expect(()=>parseRuntimeEnv({...raw,EXPO_PUBLIC_API_BASE_URL:value})).toThrow();
 expect(()=>parseRuntimePublicEnv({...parseRuntimeEnv(raw),privacyPolicyUrl:value})).toThrow();
 }
});
it('handles optional configuration and rejects invalid channel names',()=>{
 const url='https://app.example.com';
 const raw={APP_VARIANT:'staging',EXPO_PUBLIC_API_BASE_URL:url,EXPO_PUBLIC_PRIVACY_POLICY_URL:url,EXPO_PUBLIC_USER_AGREEMENT_URL:url,EXPO_PUBLIC_SENTRY_DSN:'',APP_CHANNEL:'beta'};
 expect(parseRuntimeEnv(raw).enableDevTools).toBe(true);
 expect(parseRuntimeEnv(raw).sentryDsn).toBeUndefined();
 expect(()=>parseRuntimeEnv({...raw,APP_CHANNEL:'bad/channel'})).toThrow();
 expect(parseRuntimePublicEnv({...parseRuntimeEnv(raw),enableDevTools:false}).enableDevTools).toBe(false);
});
