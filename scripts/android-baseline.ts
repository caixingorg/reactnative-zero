import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { appIdentity } from '../app.identity';
import {
  coldStartMs,
  frameSample,
  selectPhysicalDevice,
  summarize,
  summarizeFrames,
  totalPssKiB,
} from './lib/android-baseline';

const pkg = `${appIdentity.androidPackage}.stg`;
function adb(...args: string[]): string {
  try {
    return execFileSync('adb', args, {
      encoding: 'utf8',
      timeout: 30000,
      maxBuffer: 8 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    // 命令行和原始输出可能包含设备标识。
    throw new Error('ADB 执行失败。请检查平台工具、USB 授权和 staging 安装状态。');
  }
}
function connect() {
  const serial = selectPhysicalDevice(adb('devices'));
  const shell = (...args: string[]) => adb('-s', serial, 'shell', ...args);
  const prop = (key: string) => shell('getprop', key);
  const model = prop('ro.product.model');
  if (
    !model ||
    prop('ro.kernel.qemu') === '1' ||
    prop('ro.boot.qemu') === '1' ||
    /emulator|sdk_gphone|generic/i.test(model)
  ) {
    throw new Error('未确认 Android 真机。');
  }
  if (!/^[a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*)+\.stg$/.test(pkg)) throw new Error('只支持 staging 包。');
  const packageInfo = shell('dumpsys', 'package', pkg);
  const flags = packageInfo.match(/^\s*(?:pkgFlags|flags)=\[([^\]]*)\]/m)?.[1];
  const version = packageInfo.match(/^\s*versionCode=(\d+)/m)?.[1];
  if (!version || !flags || /\bDEBUGGABLE\b/.test(flags))
    throw new Error('请安装不可调试的 staging Release 包。');
  const meta = { model, android: prop('ro.build.version.release'), pkg, versionCode: version };
  return { shell, meta };
}

async function main() {
  const [mode = 'check', label] = process.argv.slice(2);
  if (
    !['check', 'startup', 'list', 'memory'].includes(mode) ||
    (mode !== 'check' && (!label || !/^[-a-zA-Z0-9_]{1,64}$/.test(label)))
  ) {
    throw new Error(
      '用法：pnpm exec tsx scripts/android-baseline.ts check 或 startup|list|memory <构建与场景标签>',
    );
  }
  const { shell, meta } = connect();
  console.log(meta);
  if (mode === 'check') return;
  if (!process.stdin.isTTY) throw new Error('需要在交互终端确认测试场景。');
  const dir = join(__dirname, '..', '.scratch', 'rn-performance');
  const start = new Date().toISOString();
  const file = join(dir, `${mode}-${label}-${start.replace(/:/g, '-')}.json`);
  function save(samples: unknown, summary: unknown) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      file,
      JSON.stringify({ start, ...meta, mode, label, samples, summary }, null, 2) + '\n',
      { flag: 'wx' },
    );
    console.log(file, summary);
  }
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    if (mode === 'startup') {
      const activity = shell(
        'cmd',
        'package',
        'resolve-activity',
        '--brief',
        '-a',
        'android.intent.action.MAIN',
        '-c',
        'android.intent.category.LAUNCHER',
        pkg,
      )
        .split(/\r?\n/)
        .at(-1);
      if (!activity?.startsWith(pkg + '/') || !/^[-\w.]+\/[\w.]+$/.test(activity))
        throw new Error('未能确定 staging 启动页。');
      const answer = await prompt.question(
        `将停止并重启 ${pkg} 20 次，未保存的操作会丢失，不清空数据。输入 START 开始：`,
      );
      if (answer !== 'START') return;
      const samples: number[] = [];
      for (let i = 1; i <= 20; i++) {
        const ms = coldStartMs(
          shell(
            'am',
            'start',
            '-W',
            '-S',
            '-a',
            'android.intent.action.MAIN',
            '-c',
            'android.intent.category.LAUNCHER',
            '-n',
            activity,
          ),
        );
        samples.push(ms);
        console.log(i, ms, 'ms');
        if (i < 20) await delay(5000);
      }
      save(samples, { coldStartMs: summarize(samples) });
      return;
    }
    const pid = () => shell('pidof', pkg);
    const processId = pid();
    if (!/^\d+$/.test(processId)) throw new Error('请先启动 staging，进入推荐列表。');
    function checkProcess() {
      if (pid() !== processId) throw new Error('采集期间应用进程发生变化，请重测。');
    }
    const pss = () => totalPssKiB(shell('dumpsys', 'meminfo', processId));
    if (mode === 'list') {
      const samples: ReturnType<typeof frameSample>[] = [];
      for (let i = 1; i <= 5; i++) {
        await prompt.question(`第 ${i}/5 轮，回到推荐页顶部，按回车后连续快速滚动 30 秒。`);
        checkProcess();
        shell('dumpsys', 'gfxinfo', pkg, 'reset');
        console.log('开始滚动');
        await delay(30000);
        const sample = frameSample(shell('dumpsys', 'gfxinfo', pkg));
        checkProcess();
        samples.push(sample);
        console.log('停止滚动', sample);
      }
      save(samples, summarizeFrames(samples));
      return;
    }
    await prompt.question('首页数据加载完成后按回车。采集前请保持静止 30 秒。');
    await delay(30000);
    checkProcess();
    const beforeKiB = pss();
    const samples = [];
    for (let i = 1; i <= 10; i++) {
      await prompt.question(`第 ${i}/10 轮，开关抽屉、切换 Tab、进入详情并返回同一位置后按回车。`);
      checkProcess();
      const afterKiB = pss();
      console.log('保持静止 30 秒');
      await delay(30000);
      const idleKiB = pss();
      checkProcess();
      samples.push({ afterKiB, idleKiB, deltaKiB: idleKiB - beforeKiB });
    }
    save(samples, {
      beforeKiB,
      idleKiB: summarize(samples.map((s) => s.idleKiB)),
      lastDeltaKiB: samples.at(-1)?.deltaKiB,
    });
  } finally {
    prompt.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : '采集失败');
  process.exitCode = 1;
});
