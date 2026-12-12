import {createLocationCapability} from '@/core/capabilities/location';
import {createPermissionCoordinator} from '@/core/permissions/permission-coordinator';
jest.mock('@/core/runtime',()=>({}));
jest.mock('expo-location',()=>({Accuracy:{Balanced:1},getForegroundPermissionsAsync:async()=>({status:'undetermined',granted:false}),requestForegroundPermissionsAsync:async()=>({status:'granted',granted:true}),getCurrentPositionAsync:async()=>({coords:{latitude:1,longitude:2}})}));
it('only reads foreground location after authorization',async()=>{
 const rationale={title:'Location',description:'Purpose'};
 const {coordinator}=createPermissionCoordinator({requirePermissionRationale:false,getBlockedStrings:()=>rationale});
 const api=createLocationCapability({enabled:true,permissionCoordinator:coordinator});
 expect(await api.getCurrentPositionWithPermission(rationale)).toMatchObject({latitude:1,longitude:2});
});
