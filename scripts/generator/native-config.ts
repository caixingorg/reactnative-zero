import type { CapabilityFlags } from '../../src/core/config/types';
import { packagesFor } from './resolve-selection';
export function resolveNativeSelection(ids: readonly string[]) {
  const has = (id: string) => ids.includes(id);
  const flags: CapabilityFlags = {
    camera: has('camera'),
    photoLibrary: has('media'),
    mediaLibrary: has('media'),
    filesAndSharing: has('files'),
    webview: has('webview'),
    location: has('location'),
    notifications: has('notifications'),
    biometrics: has('biometrics'),
    audioVideo: has('audio-video'),
    backgroundAudio: has('backgroundAudio'),
    mediaCompression: has('upload'),
  };
  return { flags, plugins: packagesFor([...ids], 'plugins'), dependencies: packagesFor([...ids]) };
}
