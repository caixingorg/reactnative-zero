import {waitFor} from '@testing-library/react-native';
import {createPermissionCoordinator} from '@/core/permissions/permission-coordinator';
import {mapExpoPermissionResponse} from '@/core/permissions/types';
const rationale={title:'Access',description:'Continue?'};
it('requires consent, supports cancellation and opens settings only by confirmation',async()=>{
 const openSystemSettings=jest.fn();
 const requestOsPermission=jest.fn().mockResolvedValue('granted');
 const getStatus=jest.fn().mockResolvedValue('undetermined');
 const {coordinator,promptStore}=createPermissionCoordinator({requirePermissionRationale:true,getBlockedStrings:()=>rationale,overrideDriver:{getStatus,openSystemSettings,requestOsPermission}});
 const spec={kind:'camera' as const,rationale};
 const confirm=async(accept:boolean)=>{
 await waitFor(()=>expect(promptStore.getState().activePrompt).not.toBeNull());
 if(accept)promptStore.getState().confirmPrompt();else promptStore.getState().cancelPrompt();
 };
 const first=coordinator.requestPermissionWithRationale(spec);
 await confirm(false);
 expect((await first).granted).toBe(false);
 expect(requestOsPermission).not.toHaveBeenCalled();
 const second=coordinator.requestPermissionWithRationale(spec);
 await confirm(true);
 expect((await second).granted).toBe(true);
 getStatus.mockResolvedValue('denied_blocked');
 const third=coordinator.requestPermissionWithRationale(spec);
 await confirm(true);
 expect((await third).granted).toBe(false);
 expect(openSystemSettings).toHaveBeenCalledTimes(1);
 expect(await coordinator.runIfPermitted({...spec,enabled:false},async()=>true)).toBeNull();
 for(const [status,expected] of [['undetermined','undetermined'],['denied','denied_ask_again']] as const)
 expect(mapExpoPermissionResponse({granted:false,status})).toBe(expected);
 expect(mapExpoPermissionResponse({granted:false,status:'denied',canAskAgain:false})).toBe('denied_blocked');
});
