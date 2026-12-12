import { createInterface } from 'node:readline/promises';
import { parseCreateArgs, resolveAnswers } from './generator/cli';
import { buildPlan } from './generator/plan';
import { emitApp } from './generator/emit';
import { catalog } from './generator/catalog';
const help = [
  'pnpm create-app --preset lite --output ../my-app --name "My App" --slug my-app --bundle-id com.acme.myapp [--dry-run]',
  'Lite 单首页和本地构建 | Standard 双 Tab、账号和设备权限 | Enterprise 增加支付接口、监控和 CI',
  '--add id,id --remove id,id --android-package --scheme --api-url --privacy-url --terms-url',
  Object.keys(catalog).join(', '),
].join('\n');
async function main() {
  const args = parseCreateArgs(process.argv.slice(2));
  if (args.help) {
    console.log(help);
    return;
  }
  const rl =
    process.stdin.isTTY && process.argv.length === 2
      ? createInterface({ input: process.stdin, output: process.stdout })
      : undefined;
  if (rl) console.log(help);
  const ask = async (field: string, fallback: string) =>
    (await rl!.question(field + ' [' + fallback + '] ')).trim() || fallback;
  try {
    const input = await resolveAnswers(args, rl ? ask : undefined);
    const plan = buildPlan(input);
    console.log(
      JSON.stringify(
        {
          preset: input.preset,
          selected: plan.selected,
          dependencies: plan.dependencies,
          devDependencies: plan.devDependencies,
          files: [...plan.files.map((f) => f.path), 'pnpm-lock.yaml'],
        },
        null,
        2,
      ),
    );
    if (args.dryRun || (rl && (await ask('创建工程？输入 yes', 'no')) !== 'yes')) return;
    await emitApp(plan);
    console.log('已创建 ' + plan.output);
  } finally {
    rl?.close();
  }
}
main().catch((error) => {
  const message = error instanceof Error ? error.message : 'Generation failed';
  console.error(
    /https?:|Url|URL/i.test(message) ? '请检查公开 URL 和依赖源配置' : message.split('\n')[0],
  );
  process.exitCode = 1;
});
