// 市值配置助手核心逻辑（纯函数，无 React 依赖，可跨端复用）。
// 规则口径：PRD §3.1 + V1 fetch_calendar.requirements_for 的「每 5000 元市值 1 个配号」。
import type { Issue } from "../types";

export type Market = "沪" | "深";

/** 每配号所需市值（元），沪深统一口径 */
export const VALUE_PER_LOT_YUAN = 5000;
/** 每配号股数，沪深统一口径 */
export const SHARES_PER_LOT = 500;
/** 申购最低日均市值（万元） */
export const MIN_MARKET_VALUE_WAN = 1;

export interface MarketLots {
  market: Market;
  lots: number;
  shares: number;
}

export function lotsForMarket(market: Market, marketValueWan: number): MarketLots {
  const lots = Math.floor((marketValueWan * 10000) / VALUE_PER_LOT_YUAN);
  return { market, lots, shares: lots * SHARES_PER_LOT };
}

export function marketOf(issue: Issue): Market | null {
  if (issue.type !== "新股") return null;
  if (issue.board === "科创板" || issue.board === "沪主板") return "沪";
  if (issue.board === "创业板" || issue.board === "深主板") return "深";
  if (issue.board === "主板") {
    if (issue.code.startsWith("6")) return "沪";
    if (issue.code.startsWith("0")) return "深";
    return null;
  }
  return null;
}

export interface IpoReachability {
  issue: Issue;
  market: Market;
  canSubscribe: boolean;
  canTop: boolean;
  topValueWan: number | null;
  gapToTopWan: number | null;
}

export function reachabilityOf(issue: Issue, marketValueWan: number): IpoReachability | null {
  const market = marketOf(issue);
  if (market === null) return null;
  const top = issue.top_market_value_wan;
  const canSubscribe = marketValueWan >= MIN_MARKET_VALUE_WAN;
  const canTop = top != null && marketValueWan >= top;
  const gapToTopWan = top != null ? round1(Math.max(0, top - marketValueWan)) : null;
  return { issue, market, canSubscribe, canTop, topValueWan: top, gapToTopWan };
}

export function upcomingMarketIpos(issues: readonly Issue[], todayKey: string): Issue[] {
  return issues
    .filter((i) => i.type === "新股" && i.board !== "北交所" && i.apply_date >= todayKey)
    .sort((a, b) => a.apply_date.localeCompare(b.apply_date));
}

export interface AllocationPlan {
  huNeedWan: number | null;
  shenNeedWan: number | null;
}

export function planAllocation(issues: readonly Issue[]): AllocationPlan {
  let hu = 0;
  let shen = 0;
  for (const it of issues) {
    const market = marketOf(it);
    if (market === null) continue;
    const top = it.top_market_value_wan;
    if (top == null) continue;
    if (market === "沪") hu = Math.max(hu, top);
    else shen = Math.max(shen, top);
  }
  return {
    huNeedWan: hu > 0 ? round1(hu) : null,
    shenNeedWan: shen > 0 ? round1(shen) : null,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
