let stopRecovery: (()=>void) | undefined;
function watchRecovery(service: PaymentService) {
  if (payment !== service) return;
  let last: {userId:string;revision:number} | undefined;
  function recover() {
    const {status,user,getSessionRevision}=session.getState();
    const revision=getSessionRevision();
    if(status!=='authenticated'||!user?.id)return;
    if(last?.revision===revision && last.userId===user.id)return;
    const isCurrent=()=>{
      const current=session.getState();
      return payment===service && gate.getState().phase==='ready' &&
        current.status==='authenticated' && revision===current.getSessionRevision() && current.user?.id===user.id;
    };
    if(!isCurrent())return;
    last={userId:user.id,revision};
    void service.checkout.recoverPendingSessions({userId:user.id,isCurrent}).catch(()=>{
      if(isCurrent())observability.logger.error('Payment recovery unavailable');
    });
  }
  stopRecovery=session.subscribe(recover);
  recover();
}
