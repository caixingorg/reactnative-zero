import {render,act,fireEvent,renderHook} from '@testing-library/react-native';
import {CameraCaptureModal,BarcodeScannerView,useCameraCapability,type CameraCaptureAsset} from '@/core/capabilities/camera';
import {gate} from '@/core/runtime';
jest.mock('expo-camera',()=>({
 Camera:{getCameraPermissionsAsync:async()=>({status:'granted',granted:true})},
 CameraView:({ref,onCameraReady,onBarcodeScanned}:{ref:React.Ref<unknown>,onCameraReady?:()=>void,onBarcodeScanned?:(v:{data:string,type:string})=>void})=>{
 const React=jest.requireActual('react');
 const {Button}=jest.requireActual('react-native');
 React.useImperativeHandle(ref,()=>({takePictureAsync:async()=>({uri:'local',width:10,height:10})}));
 return React.createElement(Button,{title:'preview',onPress:()=>onCameraReady?onCameraReady():onBarcodeScanned?.({type:'qr',data:'test'})});
 }
}));
jest.mock('@/core/ui/BottomSheetModal',()=>({BottomSheetModal:({children}:{children:React.ReactNode})=>children}));
it('allows shutter only after readiness and debounces repeated barcodes',async()=>{
 gate.getState().acceptPrivacyPolicy();
 const rationale={title:'Camera',description:'Purpose'};
 const hook=await renderHook(()=>useCameraCapability());
 const view=await render(<CameraCaptureModal camera={hook.result.current}/>);
 let pending:Promise<CameraCaptureAsset|null>|undefined;
 await act(async()=>{pending=hook.result.current.capturePhotoWithPermission(rationale);await Promise.resolve()});
 await fireEvent.press(await view.findByText('preview'));
 await fireEvent.press(view.getByText(/拍照|快门/));
 expect(await pending).toMatchObject({uri:'local'});
 await view.unmount();
 const scanned=jest.fn();
 const scanner=await render(<BarcodeScannerView rationale={rationale} onScanned={scanned}/>);
 await fireEvent.press(await scanner.findByText('preview'));
 await fireEvent.press(scanner.getByText('preview'));
 expect(scanned).toHaveBeenCalledTimes(1);
 await scanner.unmount();
});
