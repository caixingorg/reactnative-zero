import {createNativeKeyValueStorage} from '@/core/storage/native-storage';
jest.mock('react-native-mmkv',()=>({createMMKV:()=>{
 const map=new Map();
 return {getString:map.get.bind(map),getBoolean:map.get.bind(map),set:map.set.bind(map),remove:map.delete.bind(map),clearAll:map.clear.bind(map),getAllKeys:()=>[...map.keys()]};
}}));
it('persists preferences, removes entries and clears local data',()=>{
 const data=createNativeKeyValueStorage('local');
 data.setBoolean('flag',true);
 data.setString('name','test');
 expect(data.getBoolean('flag')).toBe(true);
 expect(data.getString('name')).toBe('test');
 data.deleteKey('flag');
 expect(data.getBoolean('flag')).toBeUndefined();
 data.clearAll();
 expect(data.isEmpty()).toBe(true);
});
