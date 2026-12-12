import {createSocialAuthCoordinator,resolveAvailableSocialProviders} from '@/core/auth/social-auth';
import {createTestRuntime} from './transport';
import {createMemorySecretStorage} from '@/core/storage/memory-storage';
it('hides unavailable providers and validates the backend exchange before login',async()=>{
 const drivers={apple:{provider:'apple' as const,authorize:async()=>({provider:'apple' as const,authCode:'test-only'})}};
 const flags={apple:true,google:true};
 expect(resolveAvailableSocialProviders({drivers,flags,platformOS:'android'})).toEqual([]);
 expect(resolveAvailableSocialProviders({drivers,flags,platformOS:'ios'})).toEqual(['apple']);
 const runtime=createTestRuntime({overrides:{secretStorage:createMemorySecretStorage(),httpTransport:async()=>({status:200,data:{},headers:{}})}});
 const social=createSocialAuthCoordinator({...runtime,drivers});
 await expect(social.signIn('google')).rejects.toThrow();
 const request=social.signIn('apple');
 expect(social.signIn('apple')).toBe(request);
 await expect(request).rejects.toThrow();
 expect(runtime.authSessionStore.getState().user).toBeNull();
});
