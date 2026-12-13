it.each([true,false])('recovers only the signed-in user, hydrated first: %s', async (early)=>{
  const verifyCheckoutOrder=jest.fn(async()=>({status:'paid' as const}));
  jest.mocked(getPaymentOptions).mockReturnValue({verifier:{verifyCheckoutOrder}});
  const records=createPendingSessionStore(storage);
  for(const id of ['a','b'])records.save({orderId:id,userId:id,channelCode:'wechat',driverId:'wechat_sdk',createdAt:Date.now(),expiresAt:Date.now()+60000});
  const signIn=()=>session.setState({status:'authenticated',user:{id:'a',username:'a',displayName:'A'}});
  session.setState({status:'hydrating',user:null});
  gate.getState().acceptPrivacyPolicy();
  if(early)signIn();
  const view=await render(<Payments/>);
  if(!early){
    expect(verifyCheckoutOrder).not.toHaveBeenCalled();
    signIn();
  }
  await waitFor(()=>expect(records.list().map(item=>item.userId)).toEqual(['b']));
  signIn();
  expect(verifyCheckoutOrder.mock.calls).toHaveLength(1);
  expect(verifyCheckoutOrder).toHaveBeenCalledWith('a');
  await view.unmount();
  gate.getState().resetPrivacyConsent();
  records.remove('b');
  session.setState({status:'unauthenticated',user:null});
});

it('ignores a late verification after switching users or revoking consent', async()=>{
  const records=createPendingSessionStore(storage);
  for(const id of ['a','b'])records.save({orderId:id,userId:id,channelCode:'wechat',driverId:'wechat_sdk',createdAt:Date.now(),expiresAt:Date.now()+60000});
  let resolve!: (value:{status:'paid'})=>void;
  const pending=new Promise<{status:'paid'}>(done=>{resolve=done});
  const verifyCheckoutOrder=jest.fn(()=>pending);
  jest.mocked(getPaymentOptions).mockReturnValue({verifier:{verifyCheckoutOrder}});
  const signIn=(id:string)=>session.setState({status:'authenticated',user:{id,username:id,displayName:id}});
  gate.getState().acceptPrivacyPolicy();
  signIn('a');
  const view=await render(<Payments/>);
  await waitFor(()=>expect(verifyCheckoutOrder).toHaveBeenCalledWith('a'));
  signIn('b');
  expect(verifyCheckoutOrder).toHaveBeenNthCalledWith(2,'b');
  await act(async()=>gate.getState().resetPrivacyConsent());
  signIn('c');
  resolve({status:'paid'});
  await pending;
  expect(verifyCheckoutOrder).toHaveBeenCalledTimes(2);
  expect(records.list().map(item=>item.userId).sort()).toEqual(['a','b']);
  await view.unmount();
  records.remove('a');
  records.remove('b');
  session.setState({status:'unauthenticated',user:null});
});
