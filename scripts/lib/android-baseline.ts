// 只解析必要的数值。ADB 格式不兼容、进程重启和空采样均应中止，不能记为 0。
export function selectPhysicalDevice(devices: string): string {
  const serials = [...devices.matchAll(/^([^\s]+)\s+device\s*$/gm)].map((m) => m[1]);
  const serial = serials[0];
  if (!serial || serials.length !== 1 || serial.startsWith('emulator-')) {
    throw new Error('需要且仅允许一台在线且已授权的 Android 真机。');
  }
  return serial;
}

function numberField(text: string, pattern: RegExp, field: string, min = 0): number {
  const matches = [...text.matchAll(pattern)];
  const value = Number(matches[0]?.[1]);
  if (matches.length !== 1 || !Number.isSafeInteger(value) || value < min)
    throw new Error(`无效或不唯一的 ${field}，请核对系统版本和前台进程。`);
  return value;
}

export function coldStartMs(output: string): number {
  if (!/^Status:\s*ok\s*$/m.test(output) || !/^LaunchState:\s*COLD\s*$/m.test(output)) {
    throw new Error('未确认 COLD 冷启动，拒绝混入温启动或热启动。');
  }
  return numberField(output, /^TotalTime:\s*(\d+)\s*$/gm, 'TotalTime', 1);
}

export function totalPssKiB(output: string): number {
  return numberField(output, /^\s*TOTAL PSS:\s*(\d+)\b/gm, 'TOTAL PSS', 1);
}

export function frameSample(output: string) {
  const frames = numberField(output, /^\s*Total frames rendered:\s*(\d+)\b/gm, 'Total frames', 1);
  const janky = numberField(output, /^\s*Janky frames:\s*(\d+)\b/gm, 'Janky frames');
  const p95Ms = numberField(output, /^\s*95th percentile:\s*(\d+)ms\b/gm, '95th percentile', 1);
  if (janky > frames) throw new Error('卡顿帧数超过总帧数。');
  return { frames, janky, p95Ms };
}

export function summarize(values: readonly number[]) {
  if (!values.length || !values.every(Number.isFinite)) throw new Error('缺少有效样本。');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return {
    n: sorted.length,
    median: sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1]!,
  };
}

export function summarizeFrames(samples: readonly ReturnType<typeof frameSample>[]) {
  const frames = samples.reduce((n, row) => n + row.frames, 0);
  const janky = samples.reduce((n, row) => n + row.janky, 0);
  return {
    roundP95Ms: summarize(samples.map((row) => row.p95Ms)),
    frames,
    janky,
    jankPercent: (100 * janky) / frames,
  };
}
