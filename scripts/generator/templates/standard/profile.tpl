
import {useRouter} from 'expo-router';
import {useTranslation} from 'react-i18next';
import {useStore} from 'zustand';
import {session} from '@/core/runtime';
import {PageButton as Button,Page} from '@/core/ui';
export function ProfileScreen(){
 const {t}=useTranslation();
 const user=useStore(session,s=>s.user);
 const router=useRouter();
 return <Page title={user?.displayName||t('account.profile')}>
 {!user&&<Button primary title={t('account.login')} onPress={()=>router.push('/(auth)/login')}/>}
 <Button title={t('account.settings')} onPress={()=>router.push('/settings')}/>
 </Page>;
}
