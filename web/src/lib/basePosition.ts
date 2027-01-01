// 底仓机会成本 vs 打新收益（深度化 P1）：回答「为打新专门配底仓，值不值」。
// 口径：打新需要沪深市值（底仓），底仓有波动风险 + 资金占用成本；
//   打新期望收益（P0）对比底仓持有期波动风险，给出「值不值」的结论。
// 纯函数，无 React 依赖，可跨端复用。
// 波动率/无风险利率是公开统计的保守假设（非精确值），作为可调常量显式标注。
import type { Issue } from "../types";
import { planAllocation, upcomingMarketIpos } from "./marketValue";
import { portfolioSummary } from "./expectedReturn";

/** 底仓波动假设：A股年化波动率约 20%（保守口径，公开统计） */
export const ANNUAL_VOL: number = 0.2;
/** 资金无风险年化收益（逆回购/货基约 2%） */
export const RISK_FREE: number = 0.02;

/** 底仓机会成本评估 */
export interface BasePositionPlan {
  /** 沪市底仓需求（万元，顶格） */
  huWan: number | null;
  /** 深市底仓需求（万元，顶格） */
  shenWan: number | null;
  /** 底仓合计（万元） */
  totalWan: number;
  /** 持有期（天）：从今天到未来标的最晚上市日 */
  holdDays: number;
  /** 打新期望收益（元，P0） */
  expectedYuan: number;
  /** 底仓波动风险成本（元）：totalWan × 年化波动率 × sqrt(持有期/365) */
  riskYuan: number;
  /** 资金占用成本（元）：totalWan × 无风险 × 持有期/365 */
  fundingYuan: number;
  /** 结论：值 / 偏薄 / 不值 */
  verdict: "值" | "偏薄" | "不值";
  /** 面向用户的一句话解释 */
  detail: string;
}

/** 两个日期相差天数（YYYY-MM-DD，本地历法） */
function daysBetween(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = toKey.split("-").map(Number);
  const from = new Date(fy, fm - 1, fd);
  const to = new Date(ty, tm - 1, td);
  return Math.max(0, Math.round((to.getTime() - from.getTime()) / 86400000));
}

/** 未来标的最晚上市日（YYYY-MM-DD）；无上市日则用申购日 + 30 天兜底 */
function latestListKey(issues: readonly Issue[], todayKey: string): string {
  let latest: string = todayKey;
  for (const it of issues) {
    const d = it.list_date != null && it.list_date.length > 0 ? it.list_date : it.apply_date;
    if (d != null && d.length > 0 && d > latest) {
      latest = d;
    }
  }
  return latest;
}

/** 评估底仓机会成本：给定沪深市值与未来标的，算打新期望 vs 底仓波动风险。 */
export function basePositionPlan(
  issues: readonly Issue[],
  huWan: number,
  shenWan: number,
  todayKey: string
): BasePositionPlan {
  const alloc = planAllocation(upcomingMarketIpos(issues, todayKey));
  const huNeed = alloc.huNeedWan;
  const shenNeed = alloc.shenNeedWan;
  const totalWan = (huNeed ?? 0) + (shenNeed ?? 0);

  const holdDays = daysBetween(todayKey, latestListKey(issues, todayKey));
  const expectedYuan = portfolioSummary(issues, huWan, shenWan, todayKey).totalYuan;

  // 波动风险：底仓 × 年化波动率 × sqrt(持有期/365)（平方根时间法则）
  const riskYuan =
    totalWan > 0 && holdDays > 0
      ? Math.round(totalWan * 10000 * ANNUAL_VOL * Math.sqrt(holdDays / 365))
      : 0;
  // 资金占用成本：底仓 × 无风险 × 持有期/365
  const fundingYuan =
    totalWan > 0 && holdDays > 0
      ? Math.round(totalWan * 10000 * RISK_FREE * (holdDays / 365))
      : 0;

  // 结论：打新期望 ≥ 波动风险 → 值；≥ 资金成本但 < 风险 → 偏薄；< 资金成本 → 不值
  let verdict: BasePositionPlan["verdict"];
  if (expectedYuan >= riskYuan && riskYuan > 0) {
    verdict = "值";
  } else if (expectedYuan >= fundingYuan && fundingYuan > 0) {
    verdict = "偏薄";
  } else {
    verdict = "不值";
  }

  const detail =
    totalWan === 0
      ? "近期无沪深新股，无需为打新配底仓。"
      : `要打满近期顶格，需底仓约 ${totalWan.toFixed(1)} 万（沪 ${huNeed ?? 0} / 深 ${shenNeed ?? 0}），` +
        `持有 ${holdDays} 天波动风险约 ¥${riskYuan.toLocaleString("zh-CN")}、` +
        `资金成本约 ¥${fundingYuan.toLocaleString("zh-CN")}；` +
        `打新期望 ¥${expectedYuan.toLocaleString("zh-CN")} → ${verdict}。`;

  return {
    huWan: huNeed,
    shenWan: shenNeed,
    totalWan,
    holdDays,
    expectedYuan,
    riskYuan,
    fundingYuan,
    verdict,
    detail,
  };
}
