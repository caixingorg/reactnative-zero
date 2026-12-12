import {render,fireEvent,act} from '@testing-library/react-native';
import {Text} from 'react-native';
import {HomeScreen} from '@/features/home';
import {gate,connectivity,useAppearance} from '@/core/runtime';
import {Boundary} from '@/core/observability/Boundary';
import Layout from '@/app/_layout';
jest.mock('expo-router',()=>({Stack:()=>null}));
jest.mock('react-native-reanimated',()=>({useReducedMotion:()=>true}));
jest.mock('@expo/vector-icons/Feather',()=>()=>null);
jest.mock('expo-constants',()=>({expoConfig:{extra:{appIdentity:jest.requireActual('@root/app.identity').appIdentity,runtimeEnv:{appVariant:'development',apiBaseUrl:'https://api.example.com',privacyPolicyUrl:'https://legal.example.com/privacy',userAgreementUrl:'https://legal.example.com/terms'}}}}));
jest.mock('@/core/storage/native-storage',()=>({createNativeSecretStorage:jest.requireActual('@/core/storage/memory-storage').createMemorySecretStorage,createNativeKeyValueStorage:jest.requireActual('@/core/storage/memory-storage').createMemoryKeyValueStorage}));
it('gates startup, displays the editable home and switches theme',async()=>{
 const layout=await render(<Layout/>);
 await fireEvent.press(layout.getByText('暂不同意'));
 expect(gate.getState().phase2Initialized).toBe(false);
 await fireEvent.press(layout.getByText('同意并继续'));
 expect(gate.getState().phase2Initialized).toBe(true);
 const home=await render(<HomeScreen/>);
 expect(home.getByRole('header')).toBeTruthy();
 await fireEvent.press(home.getByText('切换主题'));
 expect(useAppearance.getState().dark).toBe(true);
 await act(async()=>connectivity.setState({isOnline:false}));
 expect(home.getByText('网络已断开')).toBeTruthy();
 await fireEvent.press(home.getByText('撤回同意'));
 expect(gate.getState().phase).toBe('awaiting-consent');
});
it('allows recovery after render failure',async()=>{
 let fail=true;
 function Child(){if(fail)throw Error('test');return <Text>ok</Text>}
 const errors=jest.spyOn(console,'error').mockImplementation(()=>undefined);
 try{
 const page=await render(<Boundary><Child/></Boundary>);
 fail=false;
 await fireEvent.press(page.getByText('重试'));
 expect(page.getByText('ok')).toBeTruthy();
 }finally{errors.mockRestore()}
});
jest.mock('@react-native-community/netinfo',()=>({addEventListener:()=>()=>undefined}));
it('explores the selected build and persists only its own counter',async()=>{
 const page=await render(<HomeScreen/>);
 const tap=async(label:string)=>fireEvent.press(page.getByText(label));
 const close=async()=>fireEvent.press(page.getByLabelText('关闭'));
 await tap('查看模块');
 expect(page.getByText('base')).toBeTruthy();
 await close();
 await tap('存储');
 await tap('加一');
 await close();
 await tap('存储');
 expect(page.getByText('1')).toBeTruthy();
 await tap('重置');
 expect(page.getByText('0')).toBeTruthy();
 await close();
 await tap('组件');
 await fireEvent.press(page.getByLabelText('#08786c'));
 await tap('预览按钮');
 expect(page.getByText('已点击')).toBeTruthy();
 await close();
 await tap('动效');
 await tap('播放动效');
 await close();
 await tap('设备');
 expect(page.getByText('窗口尺寸')).toBeTruthy();
});
it('reflows the shortcuts with the available width and system text size',async()=>{
 const dimensions=jest.spyOn(jest.requireActual<typeof import('react-native')>('react-native'),'useWindowDimensions');
 try{
 for(const [width,fontScale,expected] of [[320,1,'50%'],[393,1.5,'50%'],[393,1,'25%']] as const){
 dimensions.mockReturnValue({width,height:852,scale:3,fontScale});
 const page=await render(<HomeScreen/>);
 expect(page.getByRole('button',{name:'组件'})).toHaveStyle({width:expected});
 await page.unmount();
 }
 }finally{dimensions.mockRestore()}
});
