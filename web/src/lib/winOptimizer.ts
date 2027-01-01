// 中签优化器（深度化 P7）：回答「怎样更容易中签」。
// 三条路径：① 补到顶格（每 5000 元市值 1 配号，顶格后不再增益）；
// ② 多账户（不同身份证各算独立配号，同身份证只算首笔）；
// ③ 选高概率标的（按当前市值下的至少中一签概率排序）。
// 纯函数，无 React 依赖，可跨端复用。
import type { Issue } from "../types";
import { marketOf, lotsForMarket, type Market } from "./marketValue";
import { winProbability } from "./winProbability";

/** 单只标的的中签优化建议 */
export interface WinOptimization {
  code: string;
  market: Market | null;
  /** 当前配号数 */
  currentLots: number;
  /** 当前至少中一签概率（%） */
  currentProbPct: number | null;
  /** 顶格所需市值（万元） */
  topWan: number | null;
  /** 顶格配号数 */
  topLots: number | null;
  /** 顶格概率（%） */
  topProbPct: number | null;
  /** 距顶格还差多少万（已达顶格为 0） */
  gapWan: number | null;
  /** 面向用户的一句话建议 */
  advice: string;
}

/** 给定当前市值，算单只标的的中签优化（当前 vs 顶格）。 */
export function optimizeWin(issue: Issue, currentWan: number): WinOptimization {
  const market = marketOf(issue);
  if (market === null) {
    return {
      code: issue.code,
      market: null,
      currentLots: 0,
      currentProbPct: null,
      topWan: null,
      topLots: null,
      topProbPct: null,
      gapWan: null,
      advice: "非沪深新股，不适用市值配售。",
    };
  }

  const currentLots = lotsForMarket(market, currentWan).lots;
  const currentProb = winProbability(issue, currentWan).probabilityPct;
  const topWan = issue.top_market_value_wan;
  const topLots = topWan != null ? lotsForMarket(market, topWan).lots : null;
  const topProb = topWan != null ? winProbability(issue, topWan).probabilityPct : null;
  const gapWan = topWan != null ? Math.max(0, topWan - currentWan) : null;

  let advice: string;
  if (topWan == null) {
    advice = `无顶格限制；当前 ${currentWan} 万 → ${currentLots} 个配号，至少中一签概率约 ${currentProb}%。`;
  } else if (currentWan >= topWan) {
    advice = `已达顶格（${topWan} 万），概率约 ${topProb}%；再增市值不再增益配号。`;
  } else {
    advice = `距顶格还差 ${gapWan} 万；补到 ${topWan} 万，配号 ${currentLots}→${topLots}，概率 ${currentProb}%→${topProb}%。`;
  }

  return {
    code: issue.code,
    market,
    currentLots,
    currentProbPct: currentProb,
    topWan,
    topLots,
    topProbPct: topProb,
    gapWan,
    advice,
  };
}

/** 多账户合计中签概率 */
export interface MultiAccountProb {
  code: string;
  /** 账户数 */
  accountCount: number;
  /** 单账户概率（%） */
  singleProbPct: number | null;
  /** N 账户合计至少中一签概率（%） */
  combinedProbPct: number | null;
  /** 面向用户的一句话结论 */
  detail: string;
}

/** 多账户合计：1 − (1 − 单账户概率)^N。同身份证只算首笔，故 N 须为不同身份证。 */
export function multiAccountProb(issue: Issue, wanPerAccount: number, accountCount: number): MultiAccountProb {
  const single = winProbability(issue, wanPerAccount).probabilityPct;
  if (single == null || accountCount <= 0) {
    return {
      code: issue.code,
      accountCount,
      singleProbPct: single,
      combinedProbPct: null,
      detail: "无法计算（概率缺失或账户数无效）。",
    };
  }
  const combined = Math.round((1 - Math.pow(1 - single / 100, accountCount)) * 1000) / 10;
  const detail =
    `${accountCount} 个不同身份证账户（各 ${wanPerAccount} 万）合计至少中一签概率约 ${combined}%` +
    `（单账户 ${single}%，多账户各自独立摇号）。`;
  return {
    code: issue.code,
    accountCount,
    singleProbPct: single,
    combinedProbPct: combined,
    detail,
  };
}

/** 未来标的的中签排名行 */
export interface WinRankRow {
  code: string;
  name: string;
  applyDate: string;
  board: string;
  /** 顶格所需市值（万元） */
  topWan: number | null;
  /** 当前市值下的至少中一签概率（%） */
  probPct: number | null;
  /** 距顶格差（万元） */
  gapWan: number | null;
  /** 是否已达顶格 */
  reachedTop: boolean;
}

/** 排序分：概率高者优先，概率相同则距顶格近者优先（更容易补到达标）。 */
function rankScore(row: WinRankRow): number {
  const prob = row.probPct ?? -1;
  const gapScore = row.gapWan != null ? -row.gapWan : 0;
  return prob * 1000 + gapScore;
}

/** 未来沪深新股按「中签容易度」排序（概率 desc，距顶格 asc）。 */
export function winRankUpcoming(
  issues: readonly Issue[],
  huWan: number,
  shenWan: number,
  todayKey: string
): WinRankRow[] {
  const rows: WinRankRow[] = [];
  for (const it of issues) {
    if (it.type !== "新股") continue;
    if (it.apply_date < todayKey) continue;
    const market = marketOf(it);
    if (market === null) continue; // 北交所现金申购，另算
    const mv = market === "沪" ? huWan : shenWan;
    const prob = winProbability(it, mv).probabilityPct;
    const topWan = it.top_market_value_wan;
    const gapWan = topWan != null ? Math.max(0, topWan - mv) : null;
    rows.push({
      code: it.code,
      name: it.name,
      applyDate: it.apply_date,
      board: it.board,
      topWan,
      probPct: prob,
      gapWan,
      reachedTop: topWan != null && mv >= topWan,
    });
  }
  rows.sort((a, b) => rankScore(b) - rankScore(a));
  return rows;
}
