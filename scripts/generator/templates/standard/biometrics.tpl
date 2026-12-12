import {createBiometricsCapability} from '@/core/capabilities/biometrics';
import {createMemorySecretStorage} from '@/core/storage/memory-storage';
jest.mock('@/core/runtime',()=>({}));
jest.mock('expo-local-authentication',()=>({AuthenticationType:{FACIAL_RECOGNITION:1,IRIS:2},hasHardwareAsync:async()=>true,isEnrolledAsync:async()=>true,supportedAuthenticationTypesAsync:async()=>[1,2,3],authenticateAsync:async()=>({success:true})}));
it('enrolls and clears a device protected secret, fails closed without a key store',async()=>{
 const api=createBiometricsCapability({enabled:true,secretStorage:createMemorySecretStorage()});
 expect((await api.checkSupport()).biometricTypes).toHaveLength(3);
 expect(await api.authenticate('verify')).toEqual({authenticated:true});
 expect(await api.enrollBiometricSecret('local','verify')).toEqual({enrolled:true});
 expect((await api.unlockBiometricSecret('verify'))?.secret).toBe('local');
 await api.clearBiometricSecret();
 expect((await api.unlockBiometricSecret('verify'))?.unlocked).toBe(false);
 for(const enabled of [true,false]){
 const unavailable=createBiometricsCapability({enabled});
 expect((await unavailable.enrollBiometricSecret('local','verify'))?.enrolled).toBeFalsy();
 expect((await unavailable.unlockBiometricSecret('verify'))?.unlocked).toBeFalsy();
 }
});
