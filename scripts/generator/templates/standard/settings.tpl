import {Alert} from 'react-native';
import {useRouter} from 'expo-router';
import {useTranslation} from 'react-i18next';
import {useStore} from 'zustand';
import {session,preferences,httpClient} from '@/core/runtime';
import {PageButton as Button,Page} from '@/core/ui';
export function SettingsScreen(){
 const router=useRouter();
 const {t,i18n}=useTranslation();
 const user=useStore(session,s=>s.user);
 async function logout(){
 const revision=session.getState().getSessionRevision();
 try{
 const result=await httpClient.post<unknown>('/auth/logout');
 if(result!==true)throw Error('Logout rejected');
 if(revision!==session.getState().getSessionRevision())return;
 await session.getState().clearSession();
 router.replace('/');
 }catch{Alert.alert(t('account.failure'))}
 }
 return <Page title={t('account.settings')}>
 <Button title="中文 / English" onPress={()=>preferences.getState().setLanguage(i18n.language==='zh-CN'?'en-US':'zh-CN')}/>
 {user&&<Button title={t('account.logout')} onPress={logout}/>}
 <Button title={t('account.home')} onPress={()=>router.replace('/')}/>
 </Page>
}
