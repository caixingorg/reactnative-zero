import {Alert,Button,Platform} from 'react-native';
import {useRouter} from 'expo-router';
import {appIdentity,social,socialDrivers} from '@/core/runtime';
import {resolveAvailableSocialProviders} from '@/core/auth/social-auth';
export function SocialButtons(){
 const router=useRouter();
 const providers=resolveAvailableSocialProviders({platformOS:Platform.OS,flags:appIdentity.socialAuth,drivers:socialDrivers});
 return <>{providers.map(id=><Button key={id} title={id} onPress={()=>void social.signIn(id).then(()=>router.replace('/')).catch(()=>Alert.alert('登录失败'))}/>)}</>
}
