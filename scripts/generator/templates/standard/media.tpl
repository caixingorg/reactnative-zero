import {createMediaCapability} from '@/core/capabilities/media';
import {createPermissionCoordinator} from '@/core/permissions/permission-coordinator';
jest.mock('@/core/runtime',()=>({}));
jest.mock('expo-image-picker',()=>({launchImageLibraryAsync:async()=>({assets:[{uri:'local'}]})}));
jest.mock('expo-media-library',()=>({getPermissionsAsync:async()=>({status:'granted',granted:true}),saveToLibraryAsync:jest.fn()}));
it('previews a system picker asset and saves only on request',async()=>{
 const rationale={title:'Photos',description:'Purpose'};
 const {coordinator}=createPermissionCoordinator({requirePermissionRationale:true,getBlockedStrings:()=>rationale});
 const media=createMediaCapability({photoLibraryEnabled:true,mediaLibraryEnabled:true,permissionCoordinator:coordinator});
 expect(await media.pickImageWithPermission(rationale)).toMatchObject({uri:'local'});
 expect(await media.saveAssetWithPermission('local',rationale)).toEqual({uri:'local',saved:true});
});
