import { withAppBuildGradle, withXcodeProject, type ConfigPlugin } from 'expo/config-plugins';
import type { AppVariant } from '../src/core/config/types';

// 原因：直接从 IDE 归档可能丢失 prebuild 环境，必须在打包 JS 前对照原生工程校验。
export function guardGradle(source: string, variant: AppVariant): string {
  const guard = `// @variant-guard-start
gradle.taskGraph.whenReady { graph ->
    if (graph.allTasks.any { it.path.startsWith(':app:') && it.name ==~ /^(pre.*ReleaseBuild|createBundle.*ReleaseJsAndAssets|(?:assemble|package|bundle).*Release)$/ } &&
        System.getenv('APP_VARIANT') != '${variant}') {
        throw new GradleException('APP_VARIANT must match prebuild (${variant}) for Release')
    }
}
// @variant-guard-end`;
  const previous = /\/\/ @variant-guard-start[\s\S]*?\/\/ @variant-guard-end/;
  return previous.test(source) ? source.replace(previous, guard) : `${source}\n${guard}\n`;
}

export function guardBundleScript(script: string, variant: AppVariant): string {
  const start = script.lastIndexOf('\n', script.indexOf('react-native-xcode.sh'));
  if (!script.includes('react-native-xcode.sh') || start < 0)
    throw Error('Missing Xcode bundle command');
  const guard = `# @variant-guard-start
if [ "$CONFIGURATION" = Release ] && [ "$APP_VARIANT" != "${variant}" ]; then
  echo "error: APP_VARIANT must match prebuild (${variant}) for Release" >&2
  exit 1
fi
# @variant-guard-end`;
  const previous = /# @variant-guard-start[\s\S]*?# @variant-guard-end/;
  if (previous.test(script)) return script.replace(previous, guard);
  return script.slice(0, start + 1) + guard + '\n' + script.slice(start + 1);
}

const withReleaseVariant: ConfigPlugin<{ variant: AppVariant }> = (config, { variant }) => {
  config = withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') throw Error('Expected Groovy app/build.gradle');
    mod.modResults.contents = guardGradle(mod.modResults.contents, variant);
    return mod;
  });
  return withXcodeProject(config, (mod) => {
    const phases: Record<string, { shellScript?: string }> =
      mod.modResults.hash.project.objects.PBXShellScriptBuildPhase;
    const bundle = Object.values(phases).find((p) =>
      p.shellScript?.includes('react-native-xcode.sh'),
    );
    if (!bundle?.shellScript) throw Error('Missing Xcode React Native bundle phase');
    bundle.shellScript = JSON.stringify(guardBundleScript(JSON.parse(bundle.shellScript), variant));
    return mod;
  });
};
export default withReleaseVariant;
