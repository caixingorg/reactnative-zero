import type { OutputFile } from './plan';
export function composeRuntime(ids: string[]): OutputFile[] {
  const cache = ids.includes('offline-cache');
  return [
    {
      path: 'src/core/runtime/index.ts',
      content: `
import Constants from 'expo-constants';
import { onlineManager } from '@tanstack/react-query';
import { create } from 'zustand';
import type {AppIdentity} from '../config/types';
import { createPrivacyGateStore } from '../bootstrap/privacy-gate-store';
import { parseRuntimePublicEnv } from '../config/env-schema';
import { createConnectivityStore,createNativeNetworkMonitor } from '../network/network-monitor';
import { createAppQueryClient } from '../network/query-client';
import { createObservabilitySuite,installGlobalErrorHandlers } from '../observability/observability';
import { createNativeKeyValueStorage } from '../storage/native-storage';
${cache ? "import {attachOptInQueryPersistence} from '../network/query-persistence';" : ''}
export const appIdentity:AppIdentity & {selected:string[]}=Constants.expoConfig?.extra?.appIdentity;
export const env=parseRuntimePublicEnv(Constants.expoConfig?.extra?.runtimeEnv);
export const storage=createNativeKeyValueStorage(appIdentity.slug);
export const observability=createObservabilitySuite();
export const queryClient=createAppQueryClient();
export const connectivity=createConnectivityStore(createNativeNetworkMonitor());
export const gate=createPrivacyGateStore({identity:appIdentity,keyValueStorage:storage,observability});
export const useAppearance=create<{dark:boolean;toggle:()=>void}>(set=>({
 dark:storage.getBoolean('dark')??false,
 toggle:()=>set(state=>{storage.setBoolean('dark',!state.dark);return {dark:!state.dark}})
}));
export function activate(){
 gate.getState().ensurePhase2Initialized();
 if(!gate.getState().phase2Initialized)throw Error('Consent required');
 const sync=()=>onlineManager.setOnline(connectivity.getState().isOnline);
 const restore=installGlobalErrorHandlers(observability);
 const unsubscribe=connectivity.subscribe(sync);
 const stop=connectivity.getState().startMonitoring();
 sync();
 ${cache ? 'const offline=attachOptInQueryPersistence(queryClient,storage,{buster:Constants.expoConfig?.version});' : ''}
 return ()=>{stop();restore();unsubscribe();${cache ? 'offline.unsubscribe();' : ''}queryClient.clear()};
}
`,
    },
    ...(!ids.includes('auth')
      ? [
          {
            path: 'src/core/network/http-client.ts',
            content: `
import axios,{isAxiosError} from 'axios';
import {AppApiError} from './types';
import {gate,env} from '../runtime';
export async function request(path:string,options:{public:boolean;signal?:AbortSignal}){
 if(!options.public||gate.getState().phase!=='ready')throw new AppApiError({kind:'unauthorized',code:'DENIED',message:'Access denied'});
 if(!/^\\/(?!\\/)/.test(path)||path.includes('\\\\'))throw Error('Expected relative API path');
 try{return (await axios.get<unknown>(path,{baseURL:env.apiBaseUrl,timeout:15000,signal:options.signal})).data}
 catch(error){if(!isAxiosError(error))throw error;
 throw new AppApiError({kind:'network',code:error.code??'HTTP',httpStatus:error.response?.status,message:'Request failed'})}
}
`,
          },
        ]
      : []),
  ];
}
