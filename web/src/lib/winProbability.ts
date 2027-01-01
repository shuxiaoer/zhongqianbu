// 中签概率预估（深度化 P5）：给定你的市值，算「至少中一签」的概率。
// 口径：P(至少中一签) = 1 − (1 − 中签率)^配号数。
// 配号数由市值决定（每 5000 元 1 个配号），与 marketValue 一致。
// 纯函数，无 React 依赖，可跨端复用。
import type { Issue } from "../types";
import { marketOf, lotsForMarket, type Market } from "./marketValue";

/** 中签概率评估结果 */
export interface WinProbability {
  code: string;
  /** 所属市场（沪深），非沪深为 null */
  market: Market | null;
  /** 配号数 */
  lots: number;
  /** 中签率（%） */
  winRatePct: number | null;
  /** 至少中一签概率（%），1 位小数；无法计算为 null */
  probabilityPct: number | null;
  /** 面向用户的一句话结论 */
  detail: string;
}

/** 至少中一签概率：1 − (1 − p)^lots，保留 1 位小数 */
function atLeastOneProbability(winRatePct: number, lots: number): number {
  const pNone = Math.pow(1 - winRatePct / 100, lots);
  return Math.round((1 - pNone) * 1000) / 10;
}

/** 中签概率预估：给定标的 + 你的市值，算至少中一签的概率。 */
export function winProbability(issue: Issue, marketValueWan: number): WinProbability {
  const market = marketOf(issue);
  if (market === null) {
    return {
      code: issue.code,
      market: null,
      lots: 0,
      winRatePct: null,
      probabilityPct: null,
      detail: "非沪深新股，不适用市值配售。",
    };
  }

  const lots = lotsForMarket(market, marketValueWan).lots;
  const winRate = issue.win_rate_pct;

  if (winRate == null || winRate <= 0 || lots <= 0) {
    return {
      code: issue.code,
      market,
      lots,
      winRatePct: winRate,
      probabilityPct: null,
      detail: "中签率数据缺失或市值不足，无法计算概率。",
    };
  }

  const probabilityPct = atLeastOneProbability(winRate, lots);
  const detail =
    `${market}市市值 ${marketValueWan} 万 → ${lots} 个配号，` +
    `中签率 ${winRate}% → 至少中一签概率约 ${probabilityPct}%。`;

  return {
    code: issue.code,
    market,
    lots,
    winRatePct: winRate,
    probabilityPct,
    detail,
  };
}
