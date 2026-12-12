export type Preset = 'lite' | 'standard' | 'enterprise';
export type Selection = { preset: Preset; add: string[]; remove: string[] };
export type ModuleSpec = {
  requires: readonly string[];
  dependencies: readonly string[];
  plugins: readonly string[];
};
function capability(packages = '', requires = '', plugins = ''): ModuleSpec {
  const words = (s: string) => (s ? s.split(' ') : []);
  return { requires: words(requires), dependencies: words(packages), plugins: words(plugins) };
}
export const catalog = {
  base: capability(
    '@expo/vector-icons expo expo-constants expo-linking expo-router expo-splash-screen expo-status-bar expo-system-ui expo-dev-client react react-dom react-native react-native-safe-area-context react-native-screens react-native-gesture-handler react-native-reanimated react-native-worklets react-native-mmkv react-native-nitro-modules @react-native-community/netinfo @tanstack/react-query axios zustand zod react-hook-form @hookform/resolvers',
    '',
    'expo-router expo-dev-client',
  ),
  permissions: capability(),
  auth: capability('expo-secure-store', '', 'expo-secure-store'),
  account: capability('', 'auth i18n'),
  'offline-cache': capability(
    '@tanstack/query-sync-storage-persister @tanstack/react-query-persist-client',
  ),
  i18n: capability('expo-localization i18next react-i18next', '', 'expo-localization'),
  devtools: capability(),
  camera: capability('expo-camera @gorhom/bottom-sheet', 'permissions i18n', 'expo-camera'),
  media: capability(
    'expo-image-picker expo-media-library expo-image-manipulator',
    'permissions',
    'expo-image-picker expo-media-library',
  ),
  files: capability('expo-document-picker expo-file-system expo-sharing', 'permissions'),
  upload: capability(
    'expo-file-system react-native-compressor tus-js-client expo-image-manipulator',
    'permissions',
  ),
  notifications: capability('expo-notifications expo-device', 'permissions', 'expo-notifications'),
  biometrics: capability(
    'expo-local-authentication',
    'permissions auth',
    'expo-local-authentication',
  ),
  location: capability('expo-location', 'permissions', 'expo-location'),
  webview: capability('react-native-webview react-native-keyboard-controller', 'i18n'),
  'audio-video': capability('expo-audio expo-video', 'permissions', 'expo-audio expo-video'),
  music: capability('expo-audio', '', 'expo-audio'),
  backgroundAudio: capability('', 'audio-video'),
  'device-feedback': capability('expo-clipboard expo-haptics expo-device expo-application'),
  payment: capability(),
  iap: capability('', 'payment'),
  'wechat-pay': capability('', 'payment'),
  alipay: capability('', 'payment'),
  vendors: capability(),
  'social-auth': capability('', 'auth vendors'),
  monitoring: capability('', 'vendors'),
  'version-policy': capability('expo-application'),
  delivery: capability(),
};
const standard = [
  'base',
  'account',
  'offline-cache',
  'i18n',
  'devtools',
  'camera',
  'media',
  'files',
  'upload',
  'notifications',
  'biometrics',
  'location',
  'webview',
  'audio-video',
  'music',
  'device-feedback',
];
export const presets = {
  lite: ['base'],
  standard,
  enterprise: [...standard, 'payment', 'social-auth', 'monitoring', 'version-policy', 'delivery'],
};
