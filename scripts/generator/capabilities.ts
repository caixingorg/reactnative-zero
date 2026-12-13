import { copyCore, edit, readSource } from './source';
import type { OutputFile } from './plan';
const native = [
  'audio-video',
  'biometrics',
  'camera',
  'device-feedback',
  'files',
  'location',
  'media',
  'music',
  'notifications',
  'upload',
  'webview',
];
export function capabilities(root: string, ids: string[], files: OutputFile[]) {
  const has = (name: string) => ids.includes(name);
  if (!native.some(has) && !has('permissions')) return;
  const core = (...names: string[]) => copyCore(root, files, names);
  const add = (path: string, content: string) => files.push({ path, content });
  const runtime = 'src/core/runtime/index.ts';
  const layout = 'src/app/_layout.tsx';
  add(
    'src/core/runtime/app-runtime.ts',
    'export interface CapabilityOverrideMap { [name:string]:unknown }\n',
  );
  for (const id of native.filter(has)) {
    core(
      'capabilities/' +
        id +
        '/index.' +
        (['camera', 'webview', 'audio-video'].includes(id) ? 'tsx' : 'ts'),
    );
  }
  if (has('permissions')) {
    core('permissions/permission-coordinator.ts', 'permissions/types.ts');
    edit(
      files,
      runtime,
      (v) =>
        v +
        `
import {createPermissionCoordinator} from '../permissions/permission-coordinator';
export const permissions=createPermissionCoordinator({requirePermissionRationale:appIdentity.compliance.requirePermissionRationale,getBlockedStrings:()=>({title:'权限已关闭',description:'请在系统设置中允许访问'})});`,
    );
    add(
      'src/core/permissions/Prompt.tsx',
      `import {useEffect} from 'react';
import {Modal,Button,Text,View} from 'react-native';
import {useStore} from 'zustand';
import {permissions} from '../runtime';
export function Prompt(){
 const {activePrompt,confirmPrompt,cancelPrompt}=useStore(permissions.promptStore);
 useEffect(()=>()=>permissions.promptStore.getState().cancelPrompt(),[]);
 if(!activePrompt)return null;
 return <Modal transparent onRequestClose={cancelPrompt}><View style={{backgroundColor:'white',padding:24,marginTop:100}}><Text>{activePrompt.title}</Text><Text>{activePrompt.description}</Text><Button title="继续" onPress={confirmPrompt}/><Button title="取消" onPress={cancelPrompt}/></View></Modal>
}`,
    );
    edit(
      files,
      layout,
      (v) =>
        "import {Prompt} from '@/core/permissions/Prompt';\n" +
        v.replace('<Stack screenOptions', '<Prompt/><Stack screenOptions'),
    );
  }
  if (has('upload')) {
    core('storage/upload-checkpoints.ts');
    for (const file of [
      'image-compression',
      'media-compression',
      'tus-upload-driver',
      'upload-queue-store',
      'upload-service',
    ])
      core('capabilities/upload/' + file + '.ts');
    if (!has('auth'))
      edit(
        files,
        runtime,
        (v) =>
          v +
          `
import {AppApiError,type HttpClient} from '../network/types';
async function denied():Promise<never>{throw new AppApiError({kind:'unauthorized',code:'AUTH_REQUIRED',message:'Use a presigned URL'})}
const httpClient:HttpClient={getBaseUrl:()=>env.apiBaseUrl,executeAuthorized:denied,get:denied,request:denied,post:denied,put:denied,delete:denied};`,
      );
  }
  if (has('music')) {
    core('capabilities/music/music-player.ts');
    edit(files, 'src/core/capabilities/music/index.ts', (v) =>
      v.replace('identity.capabilities.audioVideo', "identity.selected.includes('music')"),
    );
    for (const test of ['music-player', 'music-native-driver'])
      add(
        'tests/' + test + '.test.ts',
        readSource(root, 'tests/seam-runtime/' + test + '.test.ts')
          .toString()
          .replace(
            "from '@/core/capabilities/music'",
            "from '@/core/capabilities/music/music-player'",
          ),
      );
  }
  if (has('webview')) core('capabilities/webview/bridge.ts');
  if (has('camera') || has('webview') || has('audio-video')) {
    add(
      'src/core/theme/theme-context.ts',
      `import {appIdentity,useAppearance} from '../runtime';
import {buildDesignTokens} from './tokens';
export function useAppTheme(){
 const dark=useAppearance(s=>s.dark);
 return {tokens:buildDesignTokens(dark?'dark':'light',appIdentity.theme)};
}`,
    );
  }
  if (has('camera') || has('webview')) {
    const components = [
      'AppText',
      'Box',
      'Stack',
      'Button',
      ...(has('camera') ? ['BottomSheetModal'] : []),
      ...(has('webview') ? ['Screen', 'EmptyState'] : []),
    ];
    for (const name of components) core('ui/' + name + '.tsx');
    edit(
      files,
      'src/core/ui/index.tsx',
      (v) => v + components.map((name) => "export * from './" + name + "';\n").join(''),
    );
  }
  if (has('camera'))
    edit(
      files,
      layout,
      (v) =>
        "import {GestureHandlerRootView} from 'react-native-gesture-handler';\nimport {BottomSheetModalProvider} from '@/core/ui/BottomSheetModal';\n" +
        v.replace(
          '<Content/>',
          '<GestureHandlerRootView style={{flex:1}}><BottomSheetModalProvider><Content/></BottomSheetModalProvider></GestureHandlerRootView>',
        ),
    );
  edit(
    files,
    runtime,
    (v) =>
      v +
      `
import type {CapabilityOverrideMap} from './app-runtime';
const capabilityOverrides:CapabilityOverrideMap={};
export function useAppRuntime(){
 if(gate.getState().phase!=='ready')throw Error('Consent required');
 return {identity:appIdentity,env,logger:observability.logger,keyValueStorage:storage,capabilityOverrides,${has('permissions') ? 'permissionCoordinator:permissions.coordinator,' : ''}${has('auth') ? 'secretStorage,' : ''}${has('upload') ? (has('auth') ? 'httpClient, authSessionStore:session,' : 'httpClient, authSessionStore:undefined,') : ''}};
}`,
  );
  if (has('media') && has('account')) {
    add(
      'src/shared/Avatar.tsx',
      `import {Alert,Button,Image} from 'react-native';
import {useState} from 'react';
import {useMediaCapability} from '@/core/capabilities/media';
export function Avatar(){
 const media=useMediaCapability();
 const [uri,setUri]=useState<string>();
 async function pick(){
 try{const image=await media.pickImageWithPermission({title:'选择头像',description:'仅预览所选图片'});if(image)setUri(image.uri)}
 catch{Alert.alert('无法选择照片')}
 }
 return <>{uri&&<Image style={{width:64,height:64}} source={{uri}}/>}<Button title="预览头像" onPress={pick}/></>;
}`,
    );
    edit(
      files,
      'src/features/auth/index.tsx',
      (v) =>
        "import {Avatar} from '@/shared/Avatar';\n" +
        v.replace('{unconfigured?', '{register&&<Avatar/>}{unconfigured?'),
    );
    edit(
      files,
      'src/features/profile/index.tsx',
      (v) =>
        "import {Avatar} from '@/shared/Avatar';\n" +
        v.replace('{!user&&', '{user&&<Avatar/>}{!user&&'),
    );
  }
}
