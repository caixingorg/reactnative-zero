import {createFilesCapability,assertSafeSandboxFileName} from '@/core/capabilities/files';
jest.mock('@/core/runtime',()=>({}));
jest.mock('expo-sharing',()=>({isAvailableAsync:async()=>true,shareAsync:jest.fn()}));
jest.mock('expo-document-picker',()=>({getDocumentAsync:async()=>({assets:[{name:'doc',uri:'uri'}]})}));
jest.mock('expo-file-system',()=>({Paths:{cache:'cache'},File:class{uri='local';exists=true;write=jest.fn();text=async()=>'text'}}));
it('confines file operations to sandbox names and supports disabled devices',async()=>{
 for(const file of ['../escape','/absolute',''])expect(()=>assertSafeSandboxFileName(file)).toThrow();
 for(const enabled of [true,false]){
 const api=createFilesCapability({enabled});
 expect((await api.pickDocument())?.name).toBe(enabled?'doc':undefined);
 expect(await api.writeSandboxTextFile('doc','text')).toBe(enabled?'local':null);
 expect(await api.writeSandboxBytesFile('doc',new Uint8Array([1]))).toBe(enabled?'local':null);
 expect(await api.readSandboxTextFile('doc')).toBe(enabled?'text':null);
 expect((await api.writeTextFileAndShare('doc','text'))?.shared).toBe(enabled?true:undefined);
 }
});
