import {createRef} from 'react';
import {act,render,screen} from '@testing-library/react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {SecureHybridWebView,type WebViewBridgeChannelHandle} from '@/core/capabilities/webview';
import {gate} from '@/core/runtime';
const metrics={frame:{x:0,y:0,width:400,height:800},insets:{top:0,left:0,right:0,bottom:0}};
jest.mock('react-native-webview',()=>({WebView:({ref}:{ref:React.Ref<unknown>})=>{jest.requireActual('react').useImperativeHandle(ref,()=>({injectJavaScript:jest.fn()}));return null}}));
  it('blocks untrusted URLs (hiding external open button on pseudo-schemes) and executes bidirectional JSBridge calls via bridgeChannelRef', async () => {
    const onClose = jest.fn();
    const bridgeRef = createRef<WebViewBridgeChannelHandle>();

    gate.getState().acceptPrivacyPolicy();
    const blockedHttpsMount = await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <SecureHybridWebView
          url="https://untrusted-phishing.org/promo"
          trustedHosts={['example.com']}
          onClose={onClose}
        />
      </SafeAreaProvider>,
    );
    expect(screen.getByText('已拦截非受信任域名链接')).toBeTruthy();
    expect(screen.getByRole('button', { name: '使用系统浏览器打开' })).toBeTruthy();
    await blockedHttpsMount.unmount();

    const blockedPseudoMount = await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <SecureHybridWebView
          url="javascript:alert(1)"
          trustedHosts={['example.com']}
          onClose={onClose}
        />
      </SafeAreaProvider>,
    );
    expect(screen.getByText('已拦截非受信任域名链接')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '使用系统浏览器打开' })).toBeNull();
    await blockedPseudoMount.unmount();

    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <SecureHybridWebView
          url="https://legal.example.com/bridge-demo"
          trustedHosts={['example.com']}
          bridgeChannelRef={bridgeRef}
          onClose={onClose}
        />
      </SafeAreaProvider>,
    );

    await act(async () => {
      await bridgeRef.current?.receiveMessageFromWeb(
        JSON.stringify({
          bridgeVersion: '1.0',
          requestId: 'sim-1',
          action: 'showNotice',
          payload: { message: 'H5 消息桥联调成功' },
        }),
        'https://legal.example.com/bridge-demo',
      );
    });
    expect(await screen.findByText('H5 消息桥联调成功')).toBeTruthy();

    // 4. Forged subframe message (even with top-frame trusted originUrl) is rejected without session bridgeToken
    let iframeSpoofOutcome: unknown = null;
    await act(async () => {
      iframeSpoofOutcome = await bridgeRef.current?.receiveMessageFromWeb(
        JSON.stringify({
          bridgeVersion: '1.0',
          requestId: 'iframe-spoof-1',
          action: 'closeContainer',
        }),
        'https://legal.example.com/bridge-demo',
        { attachTopFrameToken: false },
      );
    });
    expect(iframeSpoofOutcome).toEqual({ accepted: false, reason: 'invalid_bridge_token' });
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      await bridgeRef.current?.receiveMessageFromWeb(
        JSON.stringify({
          bridgeVersion: '1.0',
          requestId: 'sim-2',
          action: 'closeContainer',
        }),
        'https://legal.example.com/bridge-demo',
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
