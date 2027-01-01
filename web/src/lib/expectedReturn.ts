// 个性化期望收益核心（纯函数，无 React 依赖，可跨端复用）。
// 深度化 P0：把「板块平均期望」升级为「以你的市值/权限，打这只的期望收益」。
// 口径：期望收益 = 单签收益(est_profit_yuan) × 中签率(win_rate_pct/100) × 你的配号数。
// 仅沪深新股适用（市值配售）；新债（信用申购）/北交所（现金申购）/未定价 → null。
import type { Issue } from "../types";
import { marketOf, lotsForMarket, MIN_MARKET_VALUE_WAN } from "./marketValue";

/** 单只标的对单一市场市值的期望收益 */
export interface IssueExpected {
  code: string;
  market: "沪" | "深" | null;
  /** 你的配号数 */
  lots: number;
  /** 期望收益（元）；null = 不适用或缺数据 */
  expectedYuan: number | null;
}

/** 单只标的期望收益：给定该市场市值（万元）。 */
export function expectedForIssue(issue: Issue, marketValueWan: number): IssueExpected {
  const market = marketOf(issue);
  if (market === null) {
    return { code: issue.code, market: null, lots: 0, expectedYuan: null };
  }
  const lots = lotsForMarket(market, marketValueWan).lots;
  const profit = issue.est_profit_yuan;
  const winRate = issue.win_rate_pct;
  if (profit == null || winRate == null || winRate <= 0 || lots <= 0) {
    return { code: issue.code, market, lots, expectedYuan: null };
  }
  // 期望 = 单签收益 × 中签率 × 配号数（四舍五入到整数元）
  const expectedYuan = Math.round(profit * (winRate / 100) * lots);
  return { code: issue.code, market, lots, expectedYuan };
}

/** 一组账户对一只标的的合计期望收益（权限不符或市值不足计 0）。 */
export function expectedForIssueAcrossAccounts(
  issue: Issue,
  accounts: readonly { huWan: number; shenWan: number; permissions: Record<string, boolean> }[],
  permOf: (issue: Issue) => string | null
): number {
  const perm = permOf(issue);
  let total = 0;
  for (const acct of accounts) {
    if (perm != null && !acct.permissions[perm]) continue;
    const market = marketOf(issue);
    if (market === null) continue;
    const mv = market === "沪" ? acct.huWan : acct.shenWan;
    if (mv < MIN_MARKET_VALUE_WAN) continue;
    const e = expectedForIssue(issue, mv);
    if (e.expectedYuan != null) total += e.expectedYuan;
  }
  return total;
}

/** 组合期望汇总（未来标的，按账户沪深市值） */
export interface PortfolioSummary {
  /** 期望收益合计（元） */
  totalYuan: number;
  /** 可参与（有期望值）的标的数 */
  eligibleCount: number;
  /** 期望最高的一只代码；无则 null */
  topCode: string | null;
  /** 期望最高的一只收益（元） */
  topYuan: number;
}

/** 汇总未来（申购日 ≥ todayKey）沪深新股的期望收益。 */
export function portfolioSummary(
  issues: readonly Issue[],
  huWan: number,
  shenWan: number,
  todayKey: string
): PortfolioSummary {
  let total = 0;
  let count = 0;
  let topYuan = 0;
  let topCode: string | null = null;
  for (const it of issues) {
    if (it.apply_date < todayKey) continue;
    const market = marketOf(it);
    if (market === null) continue;
    const mv = market === "沪" ? huWan : shenWan;
    if (mv < MIN_MARKET_VALUE_WAN) continue;
    const e = expectedForIssue(it, mv);
    if (e.expectedYuan == null) continue;
    total += e.expectedYuan;
    count += 1;
    if (e.expectedYuan > topYuan) {
      topYuan = e.expectedYuan;
      topCode = it.code;
    }
  }
  return { totalYuan: total, eligibleCount: count, topCode, topYuan };
}
