import {useEffect,useState,type PropsWithChildren} from 'react';
import {AppState,Alert,Button} from 'react-native';
import {useStore} from 'zustand';
import {useBiometricsCapability} from '@/core/capabilities/biometrics';
import {session,preferences} from '@/core/runtime';
import {Page} from '@/core/ui';

export function LockSetting(){
 const api=useBiometricsCapability();
 const enabled=useStore(preferences,s=>s.biometricLockEnabled);
 async function change(){
 try{
 if(enabled){await api.clearBiometricSecret();preferences.getState().setBiometricLockEnabled(false);return}
 const id=session.getState().user?.id;
 if(!id||!(await api.authenticate('确认启用生物识别'))?.authenticated)return;
 if((await api.enrollBiometricSecret(id,'授权设备验证'))?.enrolled&&session.getState().user?.id===id)preferences.getState().setBiometricLockEnabled(true);
 else Alert.alert('当前无法启用生物识别');
 }catch{Alert.alert('设备验证不可用')}
 }
 return <Button title={enabled?'关闭生物锁':'启用生物锁'} onPress={change}/>
}
export function SessionLock({children}:PropsWithChildren){
 const enabled=useStore(preferences,s=>s.biometricLockEnabled);
 const user=useStore(session,s=>s.user);
 if(!user||!enabled)return <>{children}</>;
 return <Locked key={user.id} userId={user.id}>{children}</Locked>;
}
function Locked({children,userId}:PropsWithChildren<{userId:string}>){
 const api=useBiometricsCapability();
 const [unlocked,setUnlocked]=useState<string>();
 useEffect(()=>{
 const sub=AppState.addEventListener('change',state=>{if(state==='background')setUnlocked(undefined)});
 return ()=>sub.remove();
 },[]);
 if(unlocked===userId)return <>{children}</>;
 async function verify(){
 const result=await api.unlockBiometricSecret('解锁应用');
 if(result?.unlocked&&result.secret===userId&&result.secret)setUnlocked(result.secret);
 else Alert.alert('验证未通过');
 }
 return <Page title="应用已锁定"><Button title="解锁" onPress={verify}/><Button title="退出登录" onPress={()=>void session.getState().clearSession()}/></Page>
}
