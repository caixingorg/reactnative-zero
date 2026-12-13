import { edit, readSource } from './source';
import type { OutputFile } from './plan';
export function integrations(root: string, ids: string[], files: OutputFile[]) {
  const has = (id: string) => ids.includes(id);
  const runtime = 'src/core/runtime/index.ts';
  const add = (path: string, content: string) => files.push({ path, content });
  const template = (path: string) =>
    readSource(root, 'scripts/generator/templates/' + path + '.tpl').toString();
  const append = (code: string) => edit(files, runtime, (v) => v + '\n' + code);
  const layout = 'src/app/_layout.tsx';
  const route = (imports: string, wrap: (child: string) => string) =>
    edit(
      files,
      layout,
      (v) =>
        imports +
        '\n' +
        v.replace('<Stack screenOptions={options}/>', wrap('<Stack screenOptions={options}/>')),
    );
  if (has('account') && has('biometrics')) {
    add('src/shared/SessionLock.tsx', template('standard/biometric-ui'));
    edit(
      files,
      'src/features/settings/index.tsx',
      (v) =>
        "import {LockSetting} from '@/shared/SessionLock';\n" +
        v.replace('{user&&<Button', '{user&&<LockSetting/>}{user&&<Button'),
    );
    edit(files, runtime, (v) =>
      v.replace(
        'onSessionCleared(()=>{',
        'onSessionCleared(()=>{preferences.getState().setBiometricLockEnabled(false);',
      ),
    );
    route(
      "import {SessionLock} from '@/shared/SessionLock';",
      (child) => '<SessionLock>' + child + '</SessionLock>',
    );
  }
  if (has('auth')) {
    route(
      "import {HydrationGate} from '@/core/auth/HydrationGate';",
      (child) => '<HydrationGate>' + child + '</HydrationGate>',
    );
    add(
      'src/core/auth/HydrationGate.tsx',
      `import type {PropsWithChildren} from 'react';
import {ActivityIndicator} from 'react-native';
import {useStore} from 'zustand';
import {session} from '../runtime';
export function HydrationGate({children}:PropsWithChildren){
 const loading=useStore(session,s=>s.status==='hydrating');
 return loading?<ActivityIndicator/>:<>{children}</>
}`,
    );
  }
  if (has('version-policy')) {
    append(`import {Platform} from 'react-native';
import {createVersionPolicyStore,type VersionPolicyAdapter} from '../version-policy/version-policy';
const adapter:VersionPolicyAdapter|undefined=undefined;
export const versionPolicy=createVersionPolicyStore({adapter,currentVersion:Constants.expoConfig?.version??'1.0.0',platform:Platform.OS==='ios'?'ios':'android',isConsentGranted:()=>gate.getState().phase==='ready'});`);
    add('src/core/version-policy/AppVersionGate.tsx', template('enterprise/version-ui'));
    route(
      "import {AppVersionGate} from '@/core/version-policy/AppVersionGate';",
      (child) => '<AppVersionGate>' + child + '</AppVersionGate>',
    );
  }
  if (has('social-auth')) {
    append(`import {createSocialAuthCoordinator,type SocialAuthDriverMap} from '../auth/social-auth';
export const socialDrivers:SocialAuthDriverMap={};
export const social=createSocialAuthCoordinator({drivers:socialDrivers,httpClient,authSessionStore:session});`);
    add('tests/social.test.ts', template('enterprise/social-test'));
    if (has('account')) {
      add('src/features/auth/SocialButtons.tsx', template('enterprise/social'));
      edit(
        files,
        'src/features/auth/index.tsx',
        (v) =>
          "import {SocialButtons} from './SocialButtons';\n" +
          v.replace('{!register&&', '{!register&&!unconfigured&&<SocialButtons/>}{!register&&'),
      );
    }
  }
  if (has('monitoring')) {
    add(
      'src/core/vendors/client.ts',
      `import type {SentryClientLike} from './sentry-error-reporter';
export function getClient():SentryClientLike|undefined{return undefined}`,
    );
    edit(
      files,
      runtime,
      (v) =>
        `import {getClient} from '../vendors/client';
import {createSentryErrorReporter} from '../vendors/sentry-error-reporter';
` +
        v.replace(
          'export const observability=createObservabilitySuite();',
          `let reporter:ReturnType<typeof createSentryErrorReporter>;
export const observability=createObservabilitySuite({errorReporter:{
 initialize(){
  if(!env.sentryDsn?.trim())return;
  const client=getClient();
  if(!client)return;
  reporter=createSentryErrorReporter({client,dsn:env.sentryDsn,environment:env.appVariant});
  return reporter?.initialize();
 },
 suspend(){const active=reporter;reporter=undefined;active?.suspend?.()},
 captureException(error,context){reporter?.captureException(error,context)}
}});`,
        ),
    );
  }
  if (has('payment')) {
    add(
      'src/core/capabilities/payment/integration.ts',
      `import type {CreatePaymentServiceOptions} from './types';
export function getPaymentOptions():Omit<CreatePaymentServiceOptions,'keyValueStorage'>|undefined{return undefined}`,
    );
    let payments = template('enterprise/payments');
    if (has('wechat-pay') && has('auth')) {
      payments = payments
        .replace('{gate,storage,observability}', '{gate,storage,observability,session}')
        .replace(
          'function release(',
          template('enterprise/wechat-recovery') + '\nfunction release(',
        )
        .replace(
          'payment=undefined;',
          'stopRecovery?.(); stopRecovery=undefined; payment=undefined;',
        )
        .replace(
          'service.initializeDrivers().catch',
          'service.initializeDrivers().then(()=>watchRecovery(service)).catch',
        );
      edit(
        files,
        'tests/payment-consent.test.tsx',
        (v) =>
          "import {createPendingSessionStore} from '@/core/capabilities/payment/pending-session-store';\n" +
          v
            .replace('{render,act}', '{render,act,waitFor}')
            .replace('{gate}', '{gate,session,storage}') +
          '\n' +
          template('enterprise/wechat-recovery-test'),
      );
    }
    add('src/shared/Payments.tsx', payments);
    route("import {Payments} from '@/shared/Payments';", (child) => '<Payments/>' + child);
  }
  if (has('account') && has('notifications')) {
    add('src/shared/NotificationRouter.tsx', template('standard/taps'));
    route(
      "import {NotificationRouter} from '@/shared/NotificationRouter';",
      (child) => child + '<NotificationRouter/>',
    );
  }
}
