import { copyCore, readSource, edit } from './source';
import type { OutputFile } from './plan';
export function standard(root: string, ids: string[], files: OutputFile[]) {
  const has = (name: string) => ids.includes(name);
  const runtime = 'src/core/runtime/index.ts';
  const append = (code: string) => edit(files, runtime, (v) => v + '\n' + code);
  const core = (...names: string[]) => copyCore(root, files, names);
  const add = (path: string, content: string) => files.push({ path, content });
  const template = (name: string) =>
    readSource(root, 'scripts/generator/templates/standard/' + name + '.tpl').toString();
  for (const feature of [
    'permissions',
    'media',
    'location',
    'notifications',
    'files',
    'biometrics',
    'camera',
    'audio-video',
  ])
    if (has(feature)) add('tests/' + feature + '.test.ts', template(feature));
  if (has('auth')) {
    add('tests/transport.ts', template('transport'));
    add('tests/refresh.test.ts', template('refresh'));
  }
  if (has('offline-cache')) add('tests/persistence.test.ts', template('persistence'));
  if (has('webview')) add('tests/bridge.test.ts', template('bridge'));
  if (has('upload')) {
    add(
      'tests/media-compression.test.ts',
      readSource(root, 'tests/seam-runtime/media-compression-native-driver.test.ts').toString() +
        "\njest.mock('@/core/runtime',()=>({}));",
    );
    add('tests/upload.test.ts', template(has('auth') ? 'upload' : 'queue'));
  }
  if (has('camera'))
    edit(
      files,
      'tests/home.test.tsx',
      (v) =>
        v +
        `
jest.mock('@gorhom/bottom-sheet',()=>({BottomSheetModalProvider:jest.requireActual('react').Fragment}));
jest.mock('react-native-gesture-handler',()=>({GestureHandlerRootView:jest.requireActual('react-native').View}));
`,
    );
  if (has('webview'))
    edit(
      files,
      'tests/home.test.tsx',
      (v) =>
        v +
        "\njest.mock('react-native-keyboard-controller',()=>jest.requireActual('react-native-keyboard-controller/jest'));",
    );
  if (has('offline-cache')) core('network/query-persistence.ts');
  if (has('auth')) {
    core(
      'auth/auth-session-store.ts',
      'auth/session-schemas.ts',
      'network/default-backend-adapter.ts',
      'network/http-client.ts',
      'network/refresh-failure-policy.ts',
      'network/response-validation.ts',
    );
    const clearUploads = has('upload') ? 'clearUploadCheckpoints(storage);' : '';
    if (has('upload'))
      append("import {clearUploadCheckpoints} from '../storage/upload-checkpoints';");
    append(`
import {createNativeSecretStorage} from '../storage/native-storage';
import {createAuthSessionStore} from '../auth/auth-session-store';
import {createHttpClient} from '../network/http-client';
import {createDefaultBackendAdapter} from '../network/default-backend-adapter';
export const secretStorage=createNativeSecretStorage();
export const session=createAuthSessionStore({secretStorage,keyValueStorage:storage,reconcileFreshInstall:true});
export const httpClient=createHttpClient({getBaseUrl:()=>{
 if(gate.getState().phase!=='ready')throw Error('Consent required');
 return env.apiBaseUrl;
},backendAdapter:createDefaultBackendAdapter(),authSessionStore:session,logger:observability.logger});
`);
    edit(files, runtime, (v) =>
      v
        .replace(
          'const sync=()',
          `void session.getState().hydrateSession().catch(()=>observability.logger.error('Session unavailable'));
 const sync=()`,
        )
        .replace(
          'return ()=>{stop();',
          `const clear=session.getState().onSessionCleared(()=>{queryClient.clear();${clearUploads}${has('offline-cache') ? 'offline.clearPersistedSnapshots();' : ''}});
 return ()=>{if(gate.getState().phase!=='ready'){${clearUploads}${has('offline-cache') ? 'offline.clearPersistedSnapshots();' : ''}void session.getState().clearSession().catch(()=>observability.logger.error('Session cleanup failed'))}clear();stop();`,
        ),
    );
  }
  if (has('i18n')) {
    core('i18n/i18n.ts', 'i18n/resources.ts', 'preferences/preferences-store.ts');
    append(`
import {createAppI18n} from '../i18n/i18n';
import {createPreferencesStore,readInitialLanguage} from '../preferences/preferences-store';
export const language=createAppI18n(readInitialLanguage(storage,appIdentity.defaultLanguage));
export const preferences=createPreferencesStore({keyValueStorage:storage,i18n:language,fallbackLanguage:appIdentity.defaultLanguage});`);
  }
  if (has('devtools')) {
    add(
      'src/core/devtools/diagnostics.ts',
      `import {env,observability} from '../runtime';
export function diagnostics(){return __DEV__&&env.enableDevTools?observability.logger.getRecentEntries():[]}
`,
    );
  }
  if (has('device-feedback')) add('tests/feedback.test.ts', template('feedback'));
  const setup = files
    .find((f) => f.path === 'tests/home.test.tsx')!
    .content.toString()
    .split('\n')
    .filter((line) => line.startsWith('jest.mock(') && !line.includes('expo-router'))
    .join('\n');
  if (has('webview')) add('tests/web.test.tsx', template('web-ui') + setup);
  if (has('camera')) add('tests/camera-ui.test.tsx', template('camera-ui') + setup);
  if (!has('account')) return;
  if (has('notifications')) add('tests/taps.test.tsx', template('taps-test') + setup);
  if (has('biometrics')) add('tests/lock.test.tsx', template('lock-test') + setup);
  add('tests/account.test.tsx', template('account-test') + setup);

  for (const feature of ['auth', 'settings', 'profile']) {
    add('src/features/' + feature + '/index.tsx', template(feature));
  }
  add('src/shared/i18n/account-resources.ts', template('resources'));
  edit(
    files,
    'src/app/_layout.tsx',
    (v) =>
      `import {translations} from '@/shared/i18n/account-resources';

` +
      v.replace('{activate,env', '{language,activate,env').replace(
        'function open',
        `for(const [lang,resources] of Object.entries(translations))language.addResourceBundle(lang,'translation',resources,true,true);
function open`,
      ),
  );
  add(
    'src/app/(tabs)/_layout.tsx',
    `import Feather from '@expo/vector-icons/Feather';
import {usePalette} from '@/core/ui';
import {Tabs} from 'expo-router';
import {useTranslation} from 'react-i18next';
export default function Layout(){
 const {t}=useTranslation();
 const c=usePalette();
 return <Tabs screenOptions={({route})=>({headerShown:false,tabBarActiveTintColor:c.accent,tabBarInactiveTintColor:c.muted,tabBarStyle:{backgroundColor:c.card,borderTopColor:c.line},tabBarIcon:({focused})=><Feather name={route.name==='index'?'grid':'user'} size={21} color={focused?c.accent:c.muted}/>})}><Tabs.Screen name="index" options={{title:t('account.home')}}/><Tabs.Screen name="profile" options={{title:t('account.profile')}}/></Tabs>
}`,
  );
  for (const [route, feature, view] of [
    ['(auth)/login', 'auth', 'LoginScreen'],
    ['(auth)/register', 'auth', 'RegisterScreen'],
    ['(tabs)/profile', 'profile', 'ProfileScreen'],
    ['settings', 'settings', 'SettingsScreen'],
  ]) {
    add(
      'src/app/' + route + '.tsx',
      `export { ${view} as default } from '@/features/${feature}';\n`,
    );
  }
  add(
    'src/app/privacy-consent.tsx',
    `import {Button} from 'react-native';
import {gate} from '@/core/runtime';
import {useAppCopy} from '@/shared/i18n/app-resources';
export default function Privacy(){const copy=useAppCopy();return <Button title={copy.revoke} onPress={gate.getState().resetPrivacyConsent}/>}`,
  );
}
