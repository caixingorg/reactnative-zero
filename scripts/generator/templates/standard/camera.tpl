import {createCameraCapability} from '@/core/capabilities/camera';
import {createPermissionCoordinator} from '@/core/permissions/permission-coordinator';
import {waitFor} from '@testing-library/react-native';
jest.mock('@/core/runtime',()=>({}));
jest.mock('@/core/ui',()=>({}));
jest.mock('expo-camera',()=>({getCameraPermissionsAsync:async()=>({status:'granted',granted:true}),Camera:{getCameraPermissionsAsync:async()=>({status:'granted',granted:true})}}));
it('closes pending photo sessions on unmount',async()=>{
 const rationale={title:'Camera',description:'Purpose'};
 const {coordinator}=createPermissionCoordinator({requirePermissionRationale:true,getBlockedStrings:()=>rationale});
 const camera=createCameraCapability({enabled:true,permissionCoordinator:coordinator});
 expect(await camera.requestScannerAccess(rationale)).toBe(true);
 const store=camera.captureSessionStore;
 store.getState().setMountedHost(true);
 const pending=camera.capturePhotoWithPermission(rationale);
 await waitFor(()=>expect(store.getState().activeSession).not.toBeNull());
 store.getState().setMountedHost(false);
 expect(await pending).toBeNull();
});
