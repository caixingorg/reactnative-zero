import {renderHook} from '@testing-library/react-native';
import {useDeviceFeedbackCapability} from '@/core/capabilities/device-feedback';
jest.mock('@/core/runtime',()=>({useAppRuntime:()=>({})}));
jest.mock('expo-clipboard',()=>({setStringAsync:jest.fn(),getStringAsync:async()=>'test'}));
jest.mock('expo-haptics',()=>({ImpactFeedbackStyle:{Light:1},impactAsync:jest.fn()}));
jest.mock('expo-device',()=>({}));
jest.mock('expo-application',()=>({}));
it('uses native feedback adapters and handles unavailable device fields',async()=>{
 const hook=await renderHook(()=>useDeviceFeedbackCapability());
 const api=hook.result.current;
 await api.copyToClipboard('test');
 expect(await api.readFromClipboard()).toBe('test');
 await api.triggerImpact();
 expect(api.getDeviceSummary().brand).toBe('Unknown');
});
