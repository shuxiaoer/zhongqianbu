// 多账户作战图（深度化 P9）：把「如何更容易中签」落到多账户维度。
// 对每只未来沪深新股，逐账户算市值是否够 + 中签概率，再算合计至少中一签概率
// 1 − Π(1 − pᵢ)（各账户市值可不同，比等市值假设更准）。
// 口径：PRD §3.1 市值配售 + P5 winProbability + P7 多账户思路。纯函数，可跨端复用。
import type { Issue } from "../types";
import { marketOf, lotsForMarket } from "./marketValue";
import { winProbability } from "./winProbability";
import type { Account } from "./accounts";

/** 单账户对某标的的作战状态 */
export interface AccountBattleState {
  accountId: string;
  accountName: string;
  /** 该标的所属市场下该账户的市值（万） */
  marketValueWan: number;
  /** 配号数 */
  lots: number;
  /** 市值是否够申购 */
  eligible: boolean;
  /** 该账户至少中一签概率（%） */
  probPct: number | null;
}

/** 多账户作战图的一条（每只未来沪深新股） */
export interface MultiAccountBattleItem {
  code: string;
  name: string;
  board: string;
  applyDate: string;
  daysAway: number;
  /** 逐账户状态 */
  accounts: AccountBattleState[];
  /** 有资格申购的账户数 */
  eligibleCount: number;
  /** 合计至少中一签概率（%） */
  combinedProbPct: number | null;
  /** 单账户最高概率（%） */
  bestSingleProbPct: number | null;
  /** 面向用户的一句话建议 */
  advice: string;
}

/** 多账户作战图 */
export interface MultiAccountBattlePlan {
  todayKey: string;
  daysAhead: number;
  items: MultiAccountBattleItem[];
  summary: string;
}

/** 两个日期相差天数（YYYY-MM-DD，本地历法） */
function daysBetween(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = toKey.split("-").map(Number);
  const from = new Date(fy, fm - 1, fd);
  const to = new Date(ty, tm - 1, td);
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

/** 多账户作战图：未来 daysAhead 天内的沪深新股，逐账户 + 合计中签概率。 */
export function multiAccountBattlePlan(
  issues: readonly Issue[],
  accounts: readonly Account[],
  todayKey: string,
  daysAhead: number = 7
): MultiAccountBattlePlan {
  const items: MultiAccountBattleItem[] = [];

  for (const it of issues) {
    const market = marketOf(it);
    if (market === null) continue; // 仅沪深市值配售新股
    if (it.apply_date < todayKey) continue;
    const daysAway = daysBetween(todayKey, it.apply_date);
    if (daysAway > daysAhead) continue;

    const states: AccountBattleState[] = accounts.map((acct) => {
      const mv = market === "沪" ? acct.huWan : acct.shenWan;
      const lots = lotsForMarket(market, mv).lots;
      const eligible = lots > 0;
      const probPct = winProbability(it, mv).probabilityPct;
      return {
        accountId: acct.id,
        accountName: acct.name,
        marketValueWan: mv,
        lots,
        eligible,
        probPct,
      };
    });

    const eligibleStates = states.filter((s) => s.eligible && s.probPct != null);
    const eligibleCount = eligibleStates.length;

    // 合计至少中一签概率 = 1 − Π(1 − pᵢ)
    let combinedProbPct: number | null = null;
    if (eligibleCount > 0) {
      let noneProb = 1;
      for (const s of eligibleStates) {
        noneProb *= 1 - (s.probPct as number) / 100;
      }
      combinedProbPct = Math.round((1 - noneProb) * 1000) / 10;
    }

    const bestSingleProbPct =
      eligibleStates.length === 0
        ? null
        : Math.max(...eligibleStates.map((s) => s.probPct as number));

    items.push({
      code: it.code,
      name: it.name,
      board: it.board,
      applyDate: it.apply_date,
      daysAway,
      accounts: states,
      eligibleCount,
      combinedProbPct,
      bestSingleProbPct,
      advice: buildAdvice(it.name, eligibleCount, combinedProbPct, bestSingleProbPct),
    });
  }

  // 排序：合计概率降序（最容易中签的在前）
  items.sort((a, b) => (b.combinedProbPct ?? -1) - (a.combinedProbPct ?? -1));

  const summary = buildSummary(items, daysAhead);
  return { todayKey, daysAhead, items, summary };
}

/** 一句话建议 */
function buildAdvice(
  name: string,
  eligibleCount: number,
  combined: number | null,
  best: number | null
): string {
  if (eligibleCount === 0) {
    return `暂无账户够市值申购 ${name}；补市值或增加账户。`;
  }
  if (eligibleCount === 1) {
    return `${name}：1 个账户可申购，概率约 ${best}%；再增 1 个不同身份证账户可显著提高合计概率。`;
  }
  return `${name}：${eligibleCount} 个账户可申购，合计至少中一签概率约 ${combined}%（单账户最高 ${best}%）。`;
}

/** 汇总一句话 */
function buildSummary(items: readonly MultiAccountBattleItem[], daysAhead: number): string {
  if (items.length === 0) return `未来 ${daysAhead} 天暂无沪深市值配售新股。`;
  const best = items[0];
  return `未来 ${daysAhead} 天 ${items.length} 只沪深新股；最易中签：${best.name}（合计 ${best.combinedProbPct ?? "—"}%）。`;
}
