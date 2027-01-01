// 卖出时机提示：数据背书来自 PRD §2.4（痛点 5）+ §3.3 / §8。
// 关键事实：2025 年新股首日破发率 ≈0%，但次日约 70% 下跌（「上市即巅峰」）。
import type { Issue } from "../types";
import { fmtDec } from "./format";

/** 2025 年新股次日下跌占比（公开统计口径，PRD §2.4/§8） */
export const DAY2_FALL_PCT = 70;

export interface SellTiming {
  /** 首日最高涨幅（%），未知为 null */
  firstDayHighPct: number | null;
  /** 数据背书的一句话结论 */
  takeaway: string;
}

/** 仅对新股给出卖出时机提示；新债规则不同，返回 null。 */
export function sellTimingFor(issue: Issue): SellTiming | null {
  if (issue.type !== "新股") return null;
  return {
    firstDayHighPct: issue.first_day_high_pct,
    takeaway:
      `公开统计：2025 年新股首日破发率 ≈0%，但次日约 ${DAY2_FALL_PCT}% 下跌（「上市即巅峰」）。` +
      "历史数据偏向首日卖出，请结合个股盘面与自身风险偏好决策。",
  };
}

/** 卖出时机分布：从已实现新股的首日最高涨幅算分位，叠加次日下跌占比。 */
export interface SellTimingDistribution {
  /** 有首日涨幅数据的新股数 */
  count: number;
  /** 首日最高涨幅中位数（%），无数据为 null */
  medianPct: number | null;
  /** 25 分位（%），无数据为 null */
  p25Pct: number | null;
  /** 75 分位（%），无数据为 null */
  p75Pct: number | null;
  /** 次日下跌占比（%） */
  day2FallPct: number;
  /** 数据背书的一句话结论 */
  takeaway: string;
}

/** 分位数（最近邻法）：sorted 升序，p ∈ [0,100]，取 floor(p/100·(n−1)) 索引。 */
function percentile(sorted: number[], p: number): number {
  const index = Math.floor((p / 100) * (sorted.length - 1));
  return sorted[index];
}

/** 从已实现新股计算卖出时机分布；无数据时 count=0、分位为 null。 */
export function sellTimingDistribution(issues: readonly Issue[]): SellTimingDistribution {
  const vals = issues
    .filter((i) => i.type === "新股" && i.first_day_high_pct != null)
    .map((i) => i.first_day_high_pct as number)
    .sort((a, b) => a - b);

  const count = vals.length;
  const medianPct = count > 0 ? percentile(vals, 50) : null;
  const p25Pct = count > 0 ? percentile(vals, 25) : null;
  const p75Pct = count > 0 ? percentile(vals, 75) : null;

  const takeaway =
    count > 0
      ? `近期 ${count} 只新股首日最高涨幅中位数 ${fmtDec(medianPct as number)}%` +
        `（25–75 分位 ${fmtDec(p25Pct as number)}%–${fmtDec(p75Pct as number)}%）；` +
        `但次日约 ${DAY2_FALL_PCT}% 下跌（「上市即巅峰」）。历史数据偏向首日卖出。`
      : "暂无已实现新股的首日涨幅数据。";

  return { count, medianPct, p25Pct, p75Pct, day2FallPct: DAY2_FALL_PCT, takeaway };
}
