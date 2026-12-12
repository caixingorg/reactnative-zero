import {useEffect,type PropsWithChildren} from 'react';
import {Button,Linking} from 'react-native';
import {useStore} from 'zustand';
import {versionPolicy} from '../runtime';
export function AppVersionGate({children}:PropsWithChildren){
 const state=useStore(versionPolicy);
 useEffect(()=>{void versionPolicy.getState().check()},[]);
 if(state.status==='update-required'&&state.updateUrl){
 const url=state.updateUrl;
 return <Button title="更新应用" onPress={()=>void Linking.openURL(url)}/>;
 }
 return <>{children}</>
}
