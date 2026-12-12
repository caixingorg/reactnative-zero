import {
  coldStartMs,
  frameSample,
  selectPhysicalDevice,
  summarize,
  summarizeFrames,
  totalPssKiB,
} from '../../scripts/lib/android-baseline';

describe('Android performance capture (synthetic command output)', () => {
  it('stops if no unique authorized physical device is available', () => {
    const header = 'List of devices attached\n';
    for (const output of [
      '',
      'a\toffline',
      'a\tunauthorized',
      'emulator-5554\tdevice',
      'a\tdevice\nb\tdevice',
    ]) {
      expect(() => selectPhysicalDevice(header + output)).toThrow();
    }
    expect(selectPhysicalDevice(header + 'physical\tdevice\n')).toBe('physical');
  });

  it('accepts only measured cold launches, separate from WaitTime', () => {
    const sample = 'Status: ok\r\nLaunchState: COLD\r\nTotalTime: 247\r\nWaitTime: 500';
    expect(coldStartMs(sample)).toBe(247);
    for (const text of [
      'Status: ok',
      sample.replace('COLD', 'WARM'),
      sample.replace('247', '0'),
      sample.replace('ok', 'timeout'),
    ]) {
      expect(() => coldStartMs(text)).toThrow();
    }
  });
  it('records the primary process PSS and rejects ambiguous or empty output', () => {
    const text = '  TOTAL PSS: 124000   TOTAL RSS: 223000  TOTAL SWAP PSS: 0';
    expect(totalPssKiB(text)).toBe(124000);
    expect(() => totalPssKiB(text + '\n' + text)).toThrow();
    expect(() => totalPssKiB('No process found')).toThrow();
  });
  it('weights frame counts and rejects a zero-frame or impossible result', () => {
    const output =
      'Total frames rendered: 100\nJanky frames: 5 (5.00%)\nJanky frames (legacy): 2 (2.0%)\n95th percentile: 20ms';
    const first = frameSample(output);
    expect(first).toEqual({ frames: 100, janky: 5, p95Ms: 20 });
    const second = frameSample(output.replace('100', '400').replace('20ms', '40ms'));
    expect(summarizeFrames([first, second])).toEqual({
      frames: 500,
      janky: 10,
      jankPercent: 2,
      roundP95Ms: { n: 2, median: 30, p95: 40 },
    });
    expect(() => frameSample(output.replace('100', '0'))).toThrow();
    expect(() => frameSample(output.replace('100', '4'))).toThrow();
    expect(() => frameSample(output.replace('95th', '90th'))).toThrow();
  });
  it('uses nearest rank P95 and rejects missing or non-finite measurements', () => {
    expect(summarize(Array.from({ length: 20 }, (_, i) => 20 - i))).toEqual({
      n: 20,
      median: 10.5,
      p95: 19,
    });
    expect(() => summarize([])).toThrow();
    expect(() => summarize([2, NaN])).toThrow();
  });
});
