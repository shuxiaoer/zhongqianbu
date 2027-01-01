// 缴款准备 & 弃购计数器的纯逻辑与存储键。无 React 依赖。
// 弃购规则口径（PRD §3.1）：连续 12 个月内累计 3 次中签放弃缴款 → 限制打新 180 天。

export const ABANDON_LIMIT = 3;
export const ABANDON_WINDOW_DAYS = 365;

/** localStorage 键：某申购代码是否已备缴款资金 */
export function fundedKey(code: string): string {
  return `daxin:payment:funded:${code}`;
}

/** localStorage 键：弃购时间戳数组（epoch ms） */
export const ABANDON_TIMES_KEY = "daxin:abandon:times";

/** 解析弃购时间戳数组；缺失/损坏时回退空数组 */
export function parseAbandonTimes(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter((n): n is number => typeof n === "number" && Number.isFinite(n) && n > 0);
  } catch {
    return [];
  }
}

/** 12 个月内弃购次数（滚动窗口，窗口内时间戳计数） */
export function abandonCountWithinWindow(times: readonly number[], nowMs: number): number {
  const cutoff = nowMs - ABANDON_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  return times.filter((t) => t >= cutoff).length;
}