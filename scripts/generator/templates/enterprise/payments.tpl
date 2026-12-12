import {useEffect} from 'react';
import {createPaymentService,type PaymentService} from '@/core/capabilities/payment';
import {getPaymentOptions} from '@/core/capabilities/payment/integration';
import {gate,storage,observability} from '@/core/runtime';

export let payment:PaymentService|undefined;
function release(service:PaymentService){
 if(payment!==service)return;
 payment=undefined;
 service.dispose();
}
function synchronize(){
 const {phase,phase2Initialized}=gate.getState();
 if(phase!=='ready'||!phase2Initialized){
 if(payment)release(payment);
 return;
 }
 if(payment)return;
 try{
 const options=getPaymentOptions();
 if(!options)return;
 const service=createPaymentService({...options,keyValueStorage:storage});
 payment=service;
 void service.initializeDrivers().catch(()=>{
 release(service);
 observability.logger.error('Payment unavailable');
 });
 }catch{observability.logger.error('Payment unavailable')}
}
export function Payments(){
 useEffect(()=>{
 const unsubscribe=gate.subscribe((next,previous)=>{
 if(next.phase!==previous.phase||next.phase2Initialized!==previous.phase2Initialized)synchronize();
 });
 synchronize();
 return ()=>{
 unsubscribe();
 if(payment)release(payment);
 };
 },[]);
 return null;
}
