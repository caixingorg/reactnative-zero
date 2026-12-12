import {useEffect} from 'react';
import {useRouter} from 'expo-router';
import {useStore} from 'zustand';
import {env,session,storage,observability} from '@/core/runtime';
import {sanitizeNotificationRoute,useNotificationsCapability,type NotificationTapPayload} from '@/core/capabilities/notifications';
export function NotificationRouter(){
 const router=useRouter();
 const api=useNotificationsCapability();
 const status=useStore(session,s=>s.status);
 useEffect(()=>{
 if(!api.enabled||status!=='authenticated')return;
 let active=true;
 const handle=(payload:NotificationTapPayload|null)=>{
 if(!active||!payload)return;
 const route=sanitizeNotificationRoute(payload.route,{appVariant:env.appVariant});
 if(route!=='/settings'&&route!=='/profile'&&route!=='/')return;
 try{
 if(payload.notificationId&&storage.getString('lastNotification')===payload.notificationId)return;
 router.push(route);
 if(payload.notificationId)storage.setString('lastNotification',payload.notificationId);
 }catch{observability.logger.error('Notification navigation failed')}
 };
 const dispose=api.subscribeNotificationResponses(handle);
 void api.getInitialNotificationResponse().then(handle).catch(()=>undefined);
 return ()=>{active=false;dispose()};
 },[api,router,status]);
 return null;
}
