import {execFileSync} from 'node:child_process';
import {appIdentity} from '../app.identity';
for(const variant of ['development','staging','production']){
 const json=execFileSync('pnpm',['exec','expo','config','--type','public','--json'],{encoding:'utf8',stdio:'pipe',env:{...process.env,APP_VARIANT:variant,EXPO_NO_TELEMETRY:'1'}});
 const config=JSON.parse(json);
 const suffix=variant==='production'?'':variant==='development'?'.dev':'.stg';
 if(config.ios.bundleIdentifier!==appIdentity.iosBundleIdentifier+suffix||config.android.package!==appIdentity.androidPackage+suffix||config.extra.appVariant!==variant)throw Error('Unexpected variant '+variant);
}
