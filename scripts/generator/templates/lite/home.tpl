import {useContext,useState} from 'react';
import {Image,Pressable,ScrollView,StatusBar,Text,useWindowDimensions,View} from 'react-native';
import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import {useStore} from 'zustand';
import {usePalette} from '@/core/ui';
import {appIdentity,connectivity,gate,useAppearance} from '@/core/runtime';
import {useAppCopy} from '@/shared/i18n/app-resources';
import {edition} from '../edition';
import {Panels,type Panel} from './Panels';

const actions=[
 ['controls','sliders','#2256c4','#e1ebff'],
 ['motion','wind','#7640bf','#ede5ff'],
 ['storage','database','#08786c','#d9f5ee'],
 ['device','smartphone','#b55017','#ffead8'],
] as const;
export function HomeScreen(){
 const copy=useAppCopy();
 const online=useStore(connectivity,s=>s.isOnline);
 const toggle=useAppearance(s=>s.toggle);
 const c=usePalette();
 const inset=useContext(SafeAreaInsetsContext);
 const {width,height,fontScale}=useWindowDimensions();
 const safeWidth=width-(inset?.left??0)-(inset?.right??0);
 const gutter=safeWidth<360?14:20;
 const available=Math.min(560,safeWidth)-2*gutter;
 const compact=available/fontScale<320;
 const large=available/fontScale<260;
 const bannerHeight=Math.round(Math.max(146,Math.min(210,available*.48)));
 const [panel,setPanel]=useState<Panel>();
 const heading={color:c.ink,fontSize:19,fontWeight:'700',marginTop:height<750?18:26,marginBottom:14} as const;
 const row={flexDirection:'row',alignItems:'center',gap:compact?8:12} as const;
 const label={color:c.ink,flex:1,fontSize:16,fontWeight:'500'} as const;
 return <ScrollView contentInsetAdjustmentBehavior="never" style={{backgroundColor:c.bg}} contentContainerStyle={{width:Math.min(560,safeWidth),alignSelf:'center',paddingHorizontal:gutter,paddingTop:(inset?.top??0)+16,paddingBottom:(inset?.bottom??0)+20}}>
 <StatusBar barStyle={c.dark?'light-content':'dark-content'}/>
 <View style={[row,{marginBottom:18,alignItems:large?'flex-start':'center',flexDirection:large?'column':'row'}]}>
 <Feather name="layers" size={24} color={c.accent}/>
 <Text numberOfLines={2} style={[label,{flex:large?undefined:1,fontSize:compact?17:20,fontWeight:'700'}]}>{appIdentity.displayName}</Text>
 <View style={[row,{gap:6}]}><View style={{height:8,width:8,borderRadius:4,backgroundColor:online?'#19ac7e':'#ed8740'}}/><Text accessibilityRole={online?'text':'alert'} style={{fontSize:13,color:c.muted}}>{online?copy.online:copy.offline}</Text></View>
 </View>
 <Pressable accessibilityRole="button" accessibilityLabel={copy.modules} onPress={()=>setPanel('modules')} style={({pressed})=>({backgroundColor:'#103b84',borderRadius:22,overflow:'hidden',minHeight:bannerHeight,padding:compact?16:22,justifyContent:'center',opacity:pressed?.85:1})}>
 <Image source={require('@root/assets/coast.jpg')} resizeMode="cover" style={{position:'absolute',right:'-6%',top:0,width:bannerHeight*3,height:bannerHeight}}/>
 <View pointerEvents="none" style={{position:'absolute',inset:0,backgroundColor:compact?'#08285b66':'#08285b14'}}/>
 <Text style={{color:'#deedff',fontSize:11,fontWeight:'700',letterSpacing:2}}>{edition.toUpperCase()}</Text>
 <Text accessibilityRole="header" style={{fontSize:compact?22:27,color:'white',fontWeight:'700',marginTop:4,marginBottom:20}}>{copy.hero}</Text>
 <View style={[row,{paddingVertical:9,paddingHorizontal:14,borderRadius:22,backgroundColor:'#fff',alignSelf:'flex-start'}]}><Text style={{color:'#143c80',fontWeight:'600'}}>{copy.modules}</Text><Feather name="arrow-right" size={16} color="#143c80"/></View>
 </Pressable>
 <Text style={heading}>{copy.tryIt}</Text>
 <View style={[row,{backgroundColor:c.card,borderRadius:20,paddingVertical:compact?14:20,flexWrap:'wrap',gap:0,rowGap:20}]}>
 {actions.map(([id,icon,color,bg])=><Pressable key={id} accessibilityLabel={copy[id]} accessibilityRole="button" onPress={()=>setPanel(id)} style={({pressed})=>({width:compact?'50%':'25%',alignItems:'center',gap:10,opacity:pressed?.6:1})}>
 <View style={{padding:13,borderRadius:17,backgroundColor:bg}}><Feather name={icon} size={24} color={color}/></View>
 <Text style={{color:c.ink,fontWeight:'500',fontSize:14,textAlign:'center'}}>{copy[id]}</Text></Pressable>)}
 </View>
 <Text style={heading}>{copy.prefs}</Text>
 <View style={{backgroundColor:c.card,borderRadius:20,paddingHorizontal:compact?12:16}}>
 <Pressable accessibilityRole="switch" accessibilityState={{checked:c.dark}} onPress={toggle} style={[row,{minHeight:64,paddingVertical:12,borderBottomWidth:1,borderColor:c.line}]}>
 <Feather name={c.dark?'moon':'sun'} size={21} color={c.accent}/><Text style={label}>{copy.toggle}</Text><Text style={{color:c.muted,flexShrink:1}}>{c.dark?copy.dark:copy.light}</Text>
 <View style={{width:42,padding:3,borderRadius:16,backgroundColor:c.dark?c.accent:'#c5cfdd',alignItems:c.dark?'flex-end':'flex-start'}}><View style={{width:19,height:19,borderRadius:12,backgroundColor:'white'}}/></View>
 </Pressable>
 <Pressable accessibilityRole="button" accessibilityLabel={copy.revoke} onPress={gate.getState().resetPrivacyConsent} style={[row,{minHeight:64,paddingVertical:12}]}><Feather name="shield" size={21} color={c.accent}/><View style={{flex:1,flexDirection:compact||copy.localeIndex===1?'column':'row',justifyContent:'space-between',gap:4}}><Text style={{color:c.ink,fontSize:16,fontWeight:'500'}}>{copy.privacy}</Text><Text style={{color:c.muted}}>{copy.revoke}</Text></View><Feather name="chevron-right" size={16} color={c.muted}/></Pressable>
 </View>
 {panel&&<Panels panel={panel} close={()=>setPanel(undefined)}/>}
 </ScrollView>
}
