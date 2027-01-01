// 收益账本（深度化 P4）：记录实际中签结果，算真实收益，与期望对比。
// 口径：中一签 = 500 股（沪深）；收益 = 股数 ×（卖出价 − 发行价），
// 未知卖出价时按首日最高涨幅算：股数 × 发行价 × 首日最高涨幅%。
// 纯函数，无 React 依赖，可跨端复用。
import type { IssueType } from "../types";

/** 每签股数（沪深统一口径，与 marketValue.SHARES_PER_LOT 一致） */
export const LEDGER_SHARES_PER_LOT: number = 500;

/** 一条账本记录（字段名对齐 Issue 约定：snake_case） */
export interface LedgerRecord {
  code: string;
  name: string;
  type: IssueType;
  board: string;
  /** 申购日（YYYY-MM-DD） */
  apply_date: string;
  /** 是否中签 */
  won: boolean;
  /** 中签股数 */
  shares: number;
  /** 卖出价（元）；null = 按首日最高涨幅算 */
  sell_price: number | null;
  /** 发行价（元） */
  price: number | null;
  /** 首日最高涨幅（%） */
  first_day_high_pct: number | null;
}

/** 账本汇总 */
export interface LedgerSummary {
  /** 记录总数 */
  totalRecords: number;
  /** 中签数 */
  wonCount: number;
  /** 中签率（%） */
  winRatePct: number;
  /** 总收益（元） */
  totalProfitYuan: number;
  /** 平均每签收益（元） */
  avgProfitYuan: number;
  /** 收益最高的一只代码 */
  bestCode: string | null;
  /** 收益最高的一只收益（元） */
  bestProfitYuan: number;
  /** 面向用户的一句话结论 */
  detail: string;
}

/** 单条记录的实际收益 */
export function ledgerProfit(r: LedgerRecord): number {
  if (!r.won) return 0;
  // 优先用卖出价 − 发行价
  if (r.sell_price != null && r.price != null) {
    return Math.round(r.shares * (r.sell_price - r.price));
  }
  // 否则按首日最高涨幅
  if (r.first_day_high_pct != null && r.price != null) {
    return Math.round(r.shares * r.price * (r.first_day_high_pct / 100));
  }
  return 0;
}

/** 账本汇总：给定记录，算总收益、中签率、最佳一只。 */
export function ledgerSummary(records: readonly LedgerRecord[]): LedgerSummary {
  let total = 0;
  let wonCount = 0;
  let bestYuan = 0;
  let bestCode: string | null = null;

  for (const r of records) {
    if (!r.won) continue;
    wonCount += 1;
    const profit = ledgerProfit(r);
    total += profit;
    if (profit > bestYuan) {
      bestYuan = profit;
      bestCode = r.code;
    }
  }

  const winRatePct = records.length > 0 ? Math.round((wonCount / records.length) * 100) : 0;
  const avg = wonCount > 0 ? Math.round(total / wonCount) : 0;
  const detail =
    records.length > 0
      ? `已记录 ${records.length} 只，中签 ${wonCount} 只（${winRatePct}%），总收益 ¥${total.toLocaleString("zh-CN")}，平均每签 ¥${avg.toLocaleString("zh-CN")}。`
      : "暂无记录。";

  return {
    totalRecords: records.length,
    wonCount,
    winRatePct,
    totalProfitYuan: total,
    avgProfitYuan: avg,
    bestCode,
    bestProfitYuan: bestYuan,
    detail,
  };
}
