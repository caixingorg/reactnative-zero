import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import {useContext,useState} from 'react';
import {Animated,Modal,Platform,Pressable,ScrollView,Text,useAnimatedValue,useWindowDimensions,View} from 'react-native';
import {useReducedMotion} from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import {modules} from '../edition';
import {storage} from '@/core/runtime';
import {PageButton as Button,usePalette} from '@/core/ui';
import {useAppCopy} from '@/shared/i18n/app-resources';

export type Panel='modules'|'controls'|'motion'|'storage'|'device';
const key='showcase.counter';
function Counter(){
 const copy=useAppCopy();
 const c=usePalette();
 const [count,setCount]=useState(()=>Number(storage.getString(key)??0));
 function save(n:number){
 if(n===0)storage.deleteKey(key);
 else storage.setString(key,String(n));
 setCount(n);
 }
 return <>
 <Text style={{color:c.muted}}>{copy.persist}</Text>
 <Text style={{fontSize:48,fontWeight:'700',color:c.ink,textAlign:'center'}}>{count}</Text>
 <Button primary title={copy.add} onPress={()=>save(count+1)}/>
 <Button title={copy.reset} onPress={()=>save(0)}/>
 </>
}
function Controls(){
 const copy=useAppCopy();
 const c=usePalette();
 const [accent,setAccent]=useState('#2456ba');
 const [pressed,setPressed]=useState(false);
 return <>
 <Text style={{color:c.muted}}>{copy.hint}</Text>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:16}}>
 {['#2456ba','#08786c','#7640bf','#ae4422'].map(color=><Pressable key={color} accessibilityRole="radio" accessibilityLabel={color} accessibilityState={{checked:color===accent}} onPress={()=>{setAccent(color);setPressed(false)}} style={{width:46,height:46,backgroundColor:color,borderRadius:24,alignItems:'center',justifyContent:'center'}}>{color===accent&&<Feather name="check" size={22} color="white"/>}</Pressable>)}
 </View>
 <Pressable accessibilityRole="button" onPress={()=>setPressed(!pressed)} style={{backgroundColor:accent,borderRadius:16,padding:16}}><Text style={{color:'white',textAlign:'center',fontWeight:'700'}}>{pressed?copy.pressed:copy.preview}</Text></Pressable>
 </>
}
function Motion(){
 const copy=useAppCopy();
 const c=usePalette();
 const x=useAnimatedValue(0);
 const reduce=useReducedMotion();
 const [end,setEnd]=useState(false);
 function play(){
 const toValue=end?0:160;
 if(reduce)x.setValue(toValue);
 else Animated.spring(x,{toValue,useNativeDriver:true}).start();
 setEnd(!end);
 }
 return <>
 <View style={{alignSelf:'center',width:204,borderRadius:24,backgroundColor:c.line,marginVertical:16}}>
 <Animated.View style={{width:44,height:44,borderRadius:24,backgroundColor:c.accent,transform:[{translateX:x}]}}/>
 </View>
 <Button primary title={copy.play} onPress={play}/>
 </>
}
export function Panels({panel,close}:{panel:Panel;close:()=>void}){
 const copy=useAppCopy();
 const c=usePalette();
 const inset=useContext(SafeAreaInsetsContext);
 const size=useWindowDimensions();
 const narrow=size.width/size.fontScale<365;
 const info=[[copy.system,Platform.OS+' '+Platform.Version],[copy.window,Math.round(size.width)+' × '+Math.round(size.height)+' dp'],[copy.density,size.scale+'×'],[copy.scale,size.fontScale+'×']];
 return <Modal visible transparent animationType="fade" onRequestClose={close}>
 <View style={{flex:1,justifyContent:'flex-end',backgroundColor:'#06193077'}}>
 <Pressable accessible={false} onPress={close} style={{flex:1}}/>
 <View style={{width:'100%',maxWidth:560,alignSelf:'center',maxHeight:Math.min(size.height*.88,size.height-(inset?.top??0)-12),backgroundColor:c.bg,borderTopLeftRadius:28,borderTopRightRadius:28,padding:narrow?16:22,paddingBottom:16+(inset?.bottom??0)}}>
 <View style={{flexDirection:'row',alignItems:'center',marginBottom:18}}>
 <Text style={{color:c.ink,fontSize:22,fontWeight:'700',flex:1}}>{panel==='storage'?copy.counter:copy[panel]}</Text>
 <Pressable accessibilityRole="button" accessibilityLabel={copy.close} onPress={close} style={{padding:12,backgroundColor:c.card,borderRadius:24}}><Feather name="x" size={20} color={c.ink}/></Pressable>
 </View>
 <ScrollView contentContainerStyle={{gap:16}}>
 {panel==='modules'&&<><Text style={{color:c.muted,lineHeight:22}}>{copy.note}</Text>
 <View style={{backgroundColor:c.card,paddingHorizontal:16,borderRadius:16}}>{modules.map(({id,labels})=><View key={id} style={{flexDirection:narrow?'column':'row',gap:8,paddingVertical:14,borderBottomWidth:1,borderColor:c.line}}><Text style={{color:c.ink,flex:narrow?undefined:1,fontWeight:'600'}}>{labels[copy.localeIndex]}</Text><Text style={{color:c.muted}}>{id}</Text></View>)}</View></>}
 {panel==='storage'&&<Counter/>}
 {panel==='controls'&&<Controls/>}
 {panel==='motion'&&<Motion/>}
 {panel==='device'&&info.map(([label,value])=><View key={label} style={{flexDirection:narrow?'column':'row',gap:6,justifyContent:'space-between'}}><Text style={{color:c.muted}}>{label}</Text><Text style={{color:c.ink,fontWeight:'600'}}>{value}</Text></View>)}
 </ScrollView>
 </View>
 </View>
 </Modal>
}
