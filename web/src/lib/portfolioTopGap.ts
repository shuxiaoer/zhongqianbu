// 组合顶格缺口分析（深度化 P13）：把「补到顶格」的建议升级为「补多少、值不值」。
// 口径：对你的沪深市值，算未来新股当前期望合计 vs 若都到顶格的期望合计，
// 给出缺口（万）与每补 1 万的边际期望（元/万），供「值不值得补市值」决策。
// 纯函数，可跨端复用。
import type { Issue } from "../types";
import { marketOf } from "./marketValue";
import { expectedForIssue } from "./expectedReturn";

/** 组合顶格缺口分析 */
export interface PortfolioTopGap {
  /** 沪市当前市值（万） */
  huWan: number;
  /** 深市当前市值（万） */
  shenWan: number;
  /** 沪市顶格所需最大市值（万，取未来沪新股顶格最大值；无则 null） */
  topHuWan: number | null;
  /** 深市顶格所需最大市值（万） */
  topShenWan: number | null;
  /** 当前期望合计（元） */
  currentTotalYuan: number;
  /** 若都到顶格的期望合计（元） */
  topTotalYuan: number;
  /** 期望增量（元）= top − current */
  gainYuan: number;
  /** 需补市值合计（万）= max(0, topHu−hu) + max(0, topShen−shen) */
  gapWan: number;
  /** 每补 1 万的边际期望（元/万）；gapWan=0 时为 null */
  marginalPerWan: number | null;
  /** 面向用户的一句话 */
  advice: string;
}

/** 组合顶格缺口分析：给定当前沪深市值与未来新股日历。 */
export function portfolioTopGap(
  issues: readonly Issue[],
  huWan: number,
  shenWan: number,
  todayKey: string
): PortfolioTopGap {
  let currentTotal = 0;
  let topTotal = 0;
  let topHu = 0;
  let topShen = 0;

  for (const it of issues) {
    if (it.apply_date < todayKey) continue;
    const market = marketOf(it);
    if (market === null) continue;
    const top = it.top_market_value_wan;
    if (market === "沪" && top != null && top > topHu) topHu = top;
    if (market === "深" && top != null && top > topShen) topShen = top;

    const curMv = market === "沪" ? huWan : market === "深" ? shenWan : 0;
    const cur = expectedForIssue(it, curMv).expectedYuan;
    if (cur != null) currentTotal += cur;

    // 顶格期望：用该市场顶格市值（若当前已超顶格，用当前值）
    const topMv = market === "沪" ? (topHu > 0 ? Math.max(topHu, huWan) : huWan) : topShen > 0 ? Math.max(topShen, shenWan) : shenWan;
    const atTop = expectedForIssue(it, topMv).expectedYuan;
    if (atTop != null) topTotal += atTop;
  }

  const gapHu = Math.max(0, topHu - huWan);
  const gapShen = Math.max(0, topShen - shenWan);
  const gapWan = gapHu + gapShen;
  const gainYuan = topTotal - currentTotal;
  const marginalPerWan = gapWan > 0 ? Math.round(gainYuan / gapWan) : null;

  const advice = buildAdvice(gapWan, gainYuan, marginalPerWan);

  return {
    huWan,
    shenWan,
    topHuWan: topHu > 0 ? topHu : null,
    topShenWan: topShen > 0 ? topShen : null,
    currentTotalYuan: currentTotal,
    topTotalYuan: topTotal,
    gainYuan,
    gapWan,
    marginalPerWan,
    advice,
  };
}

/** 一句话建议：边际期望高于资金成本门槛（约 ¥10/万，20 天年化 2%）则值得补。 */
function buildAdvice(gapWan: number, gainYuan: number, marginal: number | null): string {
  if (gapWan === 0) {
    return "当前市值已覆盖未来新股顶格，无需补市值。";
  }
  if (marginal === null) {
    return `需补 ${gapWan} 万到顶格，但暂无期望收益数据。`;
  }
  if (marginal >= 10) {
    return `补 ${gapWan} 万到顶格，期望多赚 ¥${gainYuan}（边际 ¥${marginal}/万），高于资金成本，值得补。`;
  }
  return `补 ${gapWan} 万到顶格，期望多赚 ¥${gainYuan}（边际 ¥${marginal}/万），边际偏低，按需补。`;
}
