import {useState} from 'react';
import {Alert,Text,TextInput} from 'react-native';
import {useRouter} from 'expo-router';
import {useTranslation} from 'react-i18next';
import {z} from 'zod';
import {PageButton as Button,Page} from '@/core/ui';
import {session,httpClient,env,gate} from '@/core/runtime';
import {parseResponse} from '@/core/network/response-validation';
import {authUserSchema,loginResultSchema} from '@/core/auth/session-schemas';

const schema=z.object({username:z.string().trim().min(1),password:z.string().min(8)});
function Form({register=false}:{register?:boolean}){
 const [username,setName]=useState('');
 const [password,setPassword]=useState('');
 const [busy,setBusy]=useState(false);
 const {t}=useTranslation();
 const router=useRouter();
 const title=t(register?'account.register':'account.login');
 async function submit(){
 const checked=schema.safeParse({username,password});
 if(!checked.success){Alert.alert(t('account.invalid'));return}
 const revision=session.getState().getSessionRevision();
 setBusy(true);
 try{
 const result=await httpClient.post<unknown>(register?'/auth/register':'/auth/login',register?{...checked.data,displayName:checked.data.username}:checked.data,{skipAuth:true});
 if(gate.getState().phase!=='ready'||revision!==session.getState().getSessionRevision())return;
 if(register){parseResponse(authUserSchema,result);router.replace('/(auth)/login')}
 else {await session.getState().establishSession(parseResponse(loginResultSchema,result));router.replace('/')}
 }catch{Alert.alert(t('account.failure'))}finally{setBusy(false)}
 }
 const unconfigured=/(^|\.)example\.com$/i.test(new URL(env.apiBaseUrl).hostname);
 return <Page title={title}>
 {unconfigured?<Text style={{color:'#b45309'}}>{t('account.configure')}</Text>:<>
 <TextInput style={{backgroundColor:'white',color:'black',padding:12}} placeholder={t('account.username')} autoCapitalize="none" value={username} onChangeText={setName}/>
 <TextInput style={{backgroundColor:'white',color:'black',padding:12}} placeholder={t('account.password')} secureTextEntry value={password} onChangeText={setPassword}/>
 <Button primary title={title} disabled={busy} onPress={submit}/>
 </>}
 {!register&&<Button title={t('account.register')} onPress={()=>router.push('/(auth)/register')}/>}
 <Button title={t('account.home')} onPress={()=>router.replace('/')}/>
 </Page>
}
export function LoginScreen(){return <Form/>}
export function RegisterScreen(){return <Form register/>}
