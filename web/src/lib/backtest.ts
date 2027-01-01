// 历史回测（深度化 P2）：过去一年用你现在的市值打新，期望能赚多少。
// 口径：对每个过去沪深新股（有发行价/中签率/首日最高涨幅），
//   单签实际收益 = 发行价 × 500股 × 首日最高涨幅%；
//   期望 = 单签收益 × 中签率 × 配号数（按你当前市值）。北交所现金申购不计入。
// 纯函数，无 React 依赖，可跨端复用。
import type { Issue } from "../types";
import { marketOf, lotsForMarket, SHARES_PER_LOT } from "./marketValue";

/** 历史回测结果 */
export interface BacktestResult {
  /** 参与回测的过去新股数（市值够、数据全） */
  totalCount: number;
  /** 期望总收益（元） */
  totalProfitYuan: number;
  /** 平均每只期望收益（元） */
  avgProfitYuan: number;
  /** 期望收益最高的一只代码 */
  bestCode: string | null;
  /** 期望收益最高的一只收益（元） */
  bestProfitYuan: number;
  /** 面向用户的一句话结论 */
  detail: string;
}

/** 历史回测：给定市值与全部标的，算过去沪深新股的期望总收益。 */
export function backtest(
  issues: readonly Issue[],
  huWan: number,
  shenWan: number,
  todayKey: string
): BacktestResult {
  let total = 0;
  let count = 0;
  let bestYuan = 0;
  let bestCode: string | null = null;

  for (const it of issues) {
    if (it.type !== "新股") continue;
    if (it.apply_date >= todayKey) continue; // 仅过去标的
    const market = marketOf(it);
    if (market === null) continue; // 北交所现金申购不计入
    const mv = market === "沪" ? huWan : shenWan;
    const lots = lotsForMarket(market, mv).lots;
    if (lots <= 0) continue; // 市值不够，打不了
    const price = it.price;
    const winRate = it.win_rate_pct;
    const fdHigh = it.first_day_high_pct;
    if (price == null || winRate == null || fdHigh == null || winRate <= 0) continue;

    // 单签实际收益 = 发行价 × 500股 × 首日最高涨幅%
    const perWin = Math.round(price * SHARES_PER_LOT * (fdHigh / 100));
    // 期望 = 单签收益 × 中签率 × 配号数
    const expected = Math.round(perWin * (winRate / 100) * lots);
    total += expected;
    count += 1;
    if (expected > bestYuan) {
      bestYuan = expected;
      bestCode = it.code;
    }
  }

  const avg = count > 0 ? Math.round(total / count) : 0;
  const detail =
    count > 0
      ? `过去 ${count} 只沪深新股，用你当前市值（沪 ${huWan} / 深 ${shenWan} 万）打新，期望总收益约 ¥${total.toLocaleString("zh-CN")}，平均每只 ¥${avg.toLocaleString("zh-CN")}。`
      : "过去一年无符合条件的沪深新股回测数据。";

  return {
    totalCount: count,
    totalProfitYuan: total,
    avgProfitYuan: avg,
    bestCode,
    bestProfitYuan: bestYuan,
    detail,
  };
}
