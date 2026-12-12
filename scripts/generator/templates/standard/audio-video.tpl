import {createAudioVideoCapability} from '@/core/capabilities/audio-video';
jest.mock('@/core/runtime',()=>({}));
const mockRemove=jest.fn();
jest.mock('expo-audio',()=>({createAudioPlayer:()=>({play:jest.fn(),remove:mockRemove})}));
it('releases playback before replacement and stops disabled playback',async()=>{
 const audio=createAudioVideoCapability({enabled:true});
 expect((await audio.playSampleAudio('file:///track'))?.playing).toBe(true);
 await audio.playSampleAudio('file:///next');
 audio.releaseAudio();
 expect(mockRemove).toHaveBeenCalledTimes(2);
 expect(await createAudioVideoCapability({enabled:false}).playSampleAudio('file:///track')).toBeNull();
});
