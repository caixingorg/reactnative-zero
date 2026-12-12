import {useEffect} from 'react';
import {Alert,Linking} from 'react-native';
import {Stack} from 'expo-router';
import {QueryClientProvider} from '@tanstack/react-query';
import {useStore} from 'zustand';
import {activate,env,gate,queryClient} from '@/core/runtime';
import {PageButton as Button,Page,usePalette} from '@/core/ui';
import {Boundary} from '@/core/observability/Boundary';
import {useAppCopy} from '@/shared/i18n/app-resources';

function open(url:string,message:string){
 void Linking.openURL(url).catch(()=>Alert.alert(message));
}
function Content(){
 const copy=useAppCopy();
 const {dark}=usePalette();
 const options={headerShown:false,statusBarStyle:dark?'light':'dark'} as const;
 const state=useStore(gate);
 useEffect(()=>{if(state.phase==='ready')return activate()},[state.phase]);
 if(state.phase!=='ready')return <Page title={state.declinedNoticeVisible?copy.notice:copy.privacy}>
 <Button title={copy.privacy} onPress={()=>open(env.privacyPolicyUrl,copy.linkError)}/>
 <Button title={copy.terms} onPress={()=>open(env.userAgreementUrl,copy.linkError)}/>
 <Button primary title={copy.accept} onPress={state.acceptPrivacyPolicy}/>
 <Button title={copy.decline} onPress={state.declinePrivacyPolicy}/>
 </Page>;
 return <QueryClientProvider client={queryClient}><Stack screenOptions={options}/></QueryClientProvider>;
}
export default function Layout(){return <Boundary><Content/></Boundary>}
