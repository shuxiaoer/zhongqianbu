// 打新作战图（深度化 P8）：把期望收益/中签概率/顶格优化/缴款提醒合成一张每日行动清单。
// 口径：PRD §3 全链路（T 申购 → T+2 缴款 → 上市）+ P0 期望收益 + P5 中签概率 + P7 顶格优化。
// 纯函数，无 React 依赖，可跨端复用。
import type { Issue } from "../types";
import { marketOf, lotsForMarket, MIN_MARKET_VALUE_WAN, SHARES_PER_LOT } from "./marketValue";
import { expectedForIssue } from "./expectedReturn";
import { winProbability } from "./winProbability";
import { optimizeWin } from "./winOptimizer";

/** 行动类型 */
export type BattleKind = "申购" | "缴款" | "上市";

/** 作战图的一条行动 */
export interface BattleItem {
  code: string;
  name: string;
  type: Issue["type"];
  board: string;
  /** 行动日（YYYY-MM-DD） */
  date: string;
  /** 距今天数 */
  daysAway: number;
  kind: BattleKind;
  /** 是否沪深新股（市值配售） */
  isShenHu: boolean;
  /** 市值是否够申购（仅沪深新股有意义） */
  eligible: boolean;
  /** 期望收益（元，仅沪深新股） */
  expectedYuan: number | null;
  /** 至少中一签概率（%，仅沪深新股） */
  probPct: number | null;
  /** 顶格市值（万，仅沪深新股） */
  topWan: number | null;
  /** 距顶格差（万，仅沪深新股） */
  gapWan: number | null;
  /** 一句话建议 */
  advice: string;
}

/** 作战图 */
export interface BattlePlan {
  todayKey: string;
  /** 覆盖天数 */
  daysAhead: number;
  items: BattleItem[];
  /** 汇总一句话 */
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

/** 行动优先级：申购 > 缴款 > 上市；同日按期望收益降序 */
function kindRank(k: BattleKind): number {
  if (k === "申购") return 0;
  if (k === "缴款") return 1;
  return 2;
}

/** 生成作战图：未来 daysAhead 天内的全部行动（申购/缴款/上市），沪深新股附期望/概率/顶格建议。 */
export function battlePlan(
  issues: readonly Issue[],
  huWan: number,
  shenWan: number,
  todayKey: string,
  daysAhead: number = 7
): BattlePlan {
  const items: BattleItem[] = [];

  for (const it of issues) {
    const market = marketOf(it);
    const isShenHu = market !== null;
    const mv = market === "沪" ? huWan : market === "深" ? shenWan : 0;
    const lots = isShenHu ? lotsForMarket(market as "沪" | "深", mv).lots : 0;
    const eligible = isShenHu && lots > 0;
    const expected = isShenHu ? expectedForIssue(it, mv).expectedYuan : null;
    const prob = isShenHu ? winProbability(it, mv).probabilityPct : null;
    const opt = isShenHu ? optimizeWin(it, mv) : null;

    // 申购
    if (it.apply_date >= todayKey && daysBetween(todayKey, it.apply_date) <= daysAhead) {
      items.push(buildItem(it, it.apply_date, "申购", todayKey, isShenHu, eligible, expected, prob, opt));
    }
    // 缴款
    if (it.pay_date != null && it.pay_date >= todayKey && daysBetween(todayKey, it.pay_date) <= daysAhead) {
      items.push(buildItem(it, it.pay_date, "缴款", todayKey, isShenHu, eligible, expected, prob, opt));
    }
    // 上市
    if (it.list_date != null && it.list_date >= todayKey && daysBetween(todayKey, it.list_date) <= daysAhead) {
      items.push(buildItem(it, it.list_date, "上市", todayKey, isShenHu, eligible, expected, prob, opt));
    }
  }

  // 排序：日期升序，同日申购优先，再按期望收益降序
  items.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const kr = kindRank(a.kind) - kindRank(b.kind);
    if (kr !== 0) return kr;
    return (b.expectedYuan ?? -1) - (a.expectedYuan ?? -1);
  });

  const summary = buildSummary(items, todayKey, daysAhead);
  return { todayKey, daysAhead, items, summary };
}

/** 构造一条行动 */
function buildItem(
  it: Issue,
  date: string,
  kind: BattleKind,
  todayKey: string,
  isShenHu: boolean,
  eligible: boolean,
  expectedYuan: number | null,
  probPct: number | null,
  opt: ReturnType<typeof optimizeWin> | null
): BattleItem {
  const daysAway = daysBetween(todayKey, date);
  let advice: string;

  if (kind === "申购") {
    if (!isShenHu) {
      advice = it.type === "新债" ? "信用申购，无需市值，顶格打。" : "北交所现金申购，备足现金。";
    } else if (eligible) {
      advice = `市值够，可申购；期望 ¥${expectedYuan ?? 0}，概率约 ${probPct}%。`;
    } else {
      advice = `市值不够（需 ${opt?.topWan ?? MIN_MARKET_VALUE_WAN} 万），无法申购。`;
    }
  } else if (kind === "缴款") {
    advice = isShenHu && eligible
      ? `若中签，16:00 前备足 ¥${Math.round((it.price ?? 0) * SHARES_PER_LOT)}（1 签）。`
      : "中签后缴款，留意账户资金。";
  } else {
    advice = isShenHu ? "上市首日关注涨幅，参考卖出时机提示。" : "上市首日关注涨幅。";
  }

  return {
    code: it.code,
    name: it.name,
    type: it.type,
    board: it.board,
    date,
    daysAway,
    kind,
    isShenHu,
    eligible,
    expectedYuan,
    probPct,
    topWan: opt?.topWan ?? null,
    gapWan: opt?.gapWan ?? null,
    advice,
  };
}

/** 汇总一句话 */
function buildSummary(items: readonly BattleItem[], todayKey: string, daysAhead: number): string {
  if (items.length === 0) {
    return `未来 ${daysAhead} 天暂无打新动作。`;
  }
  const today = items.filter((i) => i.date === todayKey);
  const applyToday = today.filter((i) => i.kind === "申购");
  const parts: string[] = [`未来 ${daysAhead} 天 ${items.length} 个动作`];
  if (applyToday.length > 0) {
    parts.push(`今日申购 ${applyToday.length} 只`);
  } else if (today.length > 0) {
    parts.push(`今日 ${today.length} 个提醒`);
  } else {
    const next = items[0];
    parts.push(`最近 ${next.date} ${next.kind} ${next.name}`);
  }
  return parts.join("，") + "。";
}
