// 破发风险量化（深度化 P12）：把「相对风险级别」升级为「风险调整后的期望收益」。
// 口径：PRD §3.3 历史破发率（2022 ≈28% / 2025-26 ≈0%）+ 板块结构 + 市盈率缺失信号。
// 不编造逐板块精确破发率；用保守的「破发概率 + 破发跌幅」估算，对期望收益做风险折价。
// 纯函数，可跨端复用。
import type { Issue } from "../types";
import { marketOf, lotsForMarket } from "./marketValue";

/** 破发风险量化结果 */
export interface RiskAdjustedExpected {
  code: string;
  market: "沪" | "深" | null;
  /** 你的配号数 */
  lots: number;
  /** 未调整期望收益（元，P0 口径） */
  baseExpectedYuan: number | null;
  /** 破发概率（%，估算） */
  breakProbPct: number;
  /** 破发时的跌幅（%，估算，正数表示下跌） */
  breakDropPct: number;
  /** 风险调整期望收益（元）= 中签后 期望(不破发赚 base, 破发亏 breakDrop) */
  adjustedExpectedYuan: number | null;
  /** 面向用户的一句话 */
  advice: string;
}

/** 估算破发概率（%）：基于板块 + 市盈率缺失 + PRD §3.3 结构。 */
function estimateBreakProb(issue: Issue): number {
  if (issue.type === "新债") return 0; // 可转债 2025-26 破发 0
  let prob = 0;
  if (issue.board === "北交所") prob += 8; // 波动更大
  if (issue.board === "创业板" || issue.board === "科创板") prob += 4;
  if (issue.pe == null && (issue.board === "创业板" || issue.board === "科创板")) prob += 6; // 未盈利/估值不确定
  if (issue.pe != null && issue.pe > 80) prob += 4; // 高估值
  return Math.min(prob, 30); // 上限，避免夸大
}

/** 估算破发跌幅（%）：破发时相对发行价的跌幅。 */
function estimateBreakDrop(issue: Issue): number {
  if (issue.type === "新债") return 0;
  // 首日跌幅限制 −43.3%；历史破发多为小幅（−5%~−20%），取保守中值
  if (issue.board === "北交所") return 15;
  if (issue.board === "创业板" || issue.board === "科创板") return 12;
  return 8;
}

/** 风险调整期望收益：给定该市场市值（万元）。 */
export function riskAdjustedExpected(issue: Issue, marketValueWan: number): RiskAdjustedExpected {
  const market = marketOf(issue);
  if (market === null) {
    return {
      code: issue.code,
      market: null,
      lots: 0,
      baseExpectedYuan: null,
      breakProbPct: 0,
      breakDropPct: 0,
      adjustedExpectedYuan: null,
      advice: "非沪深新股，不适用市值配售期望。",
    };
  }

  const lots = lotsForMarket(market, marketValueWan).lots;
  const profit = issue.est_profit_yuan;
  const winRate = issue.win_rate_pct;

  if (profit == null || winRate == null || winRate <= 0 || lots <= 0) {
    return {
      code: issue.code,
      market,
      lots,
      baseExpectedYuan: null,
      breakProbPct: 0,
      breakDropPct: 0,
      adjustedExpectedYuan: null,
      advice: "缺收益/中签率数据，无法计算风险调整期望。",
    };
  }

  const baseExpectedYuan = Math.round(profit * (winRate / 100) * lots);
  const breakProbPct = estimateBreakProb(issue);
  const breakDropPct = estimateBreakDrop(issue);

  // 中签后：不破发赚 profit（对应 base 口径），破发亏 price×lots×drop%
  // 单签期望 = (1−p) × profit − p × (发行价 × 每签股数 × drop%)
  const price = issue.price ?? 0;
  const sharesPerLot = 500; // 沪深统一
  const breakLossPerLot = price * sharesPerLot * (breakDropPct / 100);
  const netPerLot = (1 - breakProbPct / 100) * profit - (breakProbPct / 100) * breakLossPerLot;
  const adjustedExpectedYuan = Math.round(netPerLot * (winRate / 100) * lots);

  const advice =
    breakProbPct === 0
      ? `风险调整期望 ¥${adjustedExpectedYuan}（与未调整一致，暂无破发信号）。`
      : `破发概率约 ${breakProbPct}%，破发时可能亏 ${breakDropPct}%；风险调整期望 ¥${adjustedExpectedYuan}（未调整 ¥${baseExpectedYuan}）。`;

  return {
    code: issue.code,
    market,
    lots,
    baseExpectedYuan,
    breakProbPct,
    breakDropPct,
    adjustedExpectedYuan,
    advice,
  };
}
