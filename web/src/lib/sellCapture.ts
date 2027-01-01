// 卖出捕获敏感性（深度化 P15）：量化「卖出时机值多少钱」。
// 口径：历史回测用首日最高涨幅（理想卖在最高点），但实际难以精准逃顶；
// 按「捕获首日最高涨幅的百分比」(100/80/60/40%) 重算期望，差值即卖出时机的价值。
// PRD §2.4/§8：「上市即巅峰」、次日约 70% 下跌 → 卖出时机直接影响收益。
// 纯函数，可跨端复用。
import type { Issue } from "../types";
import { marketOf, lotsForMarket, SHARES_PER_LOT } from "./marketValue";

/** 单档捕获率结果 */
export interface CaptureRateResult {
  /** 捕获首日最高涨幅的百分比（100/80/60/40） */
  capturePct: number;
  /** 该捕获率下期望总收益（元） */
  totalYuan: number;
}

/** 卖出捕获敏感性 */
export interface SellCaptureBacktest {
  /** 各捕获率档的期望总收益（按 capturePct 降序） */
  rates: CaptureRateResult[];
  /** 理想捕获（100%）期望总收益（元） */
  fullYuan: number;
  /** 低捕获（40%）期望总收益（元） */
  lowYuan: number;
  /** 卖出时机的价值（元）= full − low */
  timingValueYuan: number;
  /** 面向用户的一句话 */
  advice: string;
}

/** 捕获率档（降序） */
const CAPTURE_RATES: readonly number[] = [100, 80, 60, 40];

/** 卖出捕获敏感性：给定市值与全部标的，算不同捕获率下的过去新股期望总收益。 */
export function sellCaptureBacktest(
  issues: readonly Issue[],
  huWan: number,
  shenWan: number,
  todayKey: string
): SellCaptureBacktest {
  const rates: CaptureRateResult[] = CAPTURE_RATES.map((capturePct) => ({
    capturePct,
    totalYuan: captureTotal(issues, huWan, shenWan, todayKey, capturePct),
  }));

  const fullYuan = rates[0].totalYuan;
  const lowYuan = rates[rates.length - 1].totalYuan;
  const timingValueYuan = fullYuan - lowYuan;

  const advice = buildAdvice(fullYuan, lowYuan, timingValueYuan);

  return { rates, fullYuan, lowYuan, timingValueYuan, advice };
}

/** 某捕获率下，过去沪深新股的期望总收益。 */
function captureTotal(
  issues: readonly Issue[],
  huWan: number,
  shenWan: number,
  todayKey: string,
  capturePct: number
): number {
  let total = 0;
  for (const it of issues) {
    if (it.type !== "新股") continue;
    if (it.apply_date >= todayKey) continue;
    const market = marketOf(it);
    if (market === null) continue;
    const mv = market === "沪" ? huWan : shenWan;
    const lots = lotsForMarket(market, mv).lots;
    if (lots <= 0) continue;
    const price = it.price;
    const winRate = it.win_rate_pct;
    const fdHigh = it.first_day_high_pct;
    if (price == null || winRate == null || fdHigh == null || winRate <= 0) continue;

    const perWin = Math.round(price * SHARES_PER_LOT * (fdHigh / 100) * (capturePct / 100));
    total += Math.round(perWin * (winRate / 100) * lots);
  }
  return total;
}

/** 一句话建议 */
function buildAdvice(fullYuan: number, lowYuan: number, timingValueYuan: number): string {
  if (fullYuan === 0) {
    return "过去一年无符合条件的沪深新股回测数据。";
  }
  if (timingValueYuan <= 0) {
    return `理想卖在最高点期望 ¥${fullYuan}；卖出时机对收益影响有限。`;
  }
  return `理想卖在最高点期望 ¥${fullYuan}，若只捕获四成约 ¥${lowYuan}；卖出时机价值约 ¥${timingValueYuan}，次日约 70% 下跌（「上市即巅峰」），建议首日逢高卖出。`;
}
