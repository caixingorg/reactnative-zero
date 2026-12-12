import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import {useContext,type PropsWithChildren} from 'react';
import {Pressable,ScrollView,StatusBar,Text,View} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import {appIdentity,useAppearance} from '../runtime';
export function usePalette(){
 const dark=useAppearance(s=>s.dark);
 return {dark,accent:dark?appIdentity.theme.primaryDark:appIdentity.theme.primaryLight,
 bg:dark?'#101724':'#f4f6fa',card:dark?'#1b2638':'#fff',ink:dark?'#f3f7ff':'#13233a',muted:dark?'#afbed4':'#55647b',line:dark?'#33425a':'#e8ecf3'};
}
export function PageButton({title,onPress,disabled,primary}:{title:string;onPress:()=>void;disabled?:boolean;primary?:boolean}){
 const c=usePalette();
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>({minHeight:52,justifyContent:'center',padding:14,borderRadius:15,backgroundColor:primary?c.accent:c.card,opacity:disabled||pressed?.6:1})}><Text style={{textAlign:'center',fontSize:16,fontWeight:'600',color:primary?c.bg:c.ink}}>{title}</Text></Pressable>
}
export function Page({children,title}:PropsWithChildren<{title:string}>){
 const c=usePalette();
 const inset=useContext(SafeAreaInsetsContext);
 return <ScrollView automaticallyAdjustKeyboardInsets style={{backgroundColor:c.bg}} keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1,alignSelf:'center',width:'100%',maxWidth:560,paddingLeft:24+(inset?.left??0),paddingRight:24+(inset?.right??0),paddingTop:24+(inset?.top??0),paddingBottom:24+(inset?.bottom??0),justifyContent:'center',gap:12}}>
 <StatusBar barStyle={c.dark?'light-content':'dark-content'}/>
 <View style={{gap:14,marginBottom:14}}>
 <Feather name="layers" size={32} color={c.accent}/>
 <Text accessibilityRole="header" style={{fontSize:28,fontWeight:'700',color:c.ink}}>{title}</Text></View>
 {children}</ScrollView>
}
