// 北交所现金申购计算器（深度化 P3）：北交所用全额现金申购（非市值配售），
// 100 股/签，现金从申购日冻结到解冻日。算清「门槛、期望收益、锁定成本」。
// 口径：PRD §3.1 北交所规则 + 痛点 6（全额预缴、100股门槛、资金占用）。
// 规则将变：证监会 2026-10 宣布北交所新股市值配售，但尚未落地——本计算器按现金申购口径。
// 纯函数，无 React 依赖，可跨端复用。
import type { Issue } from "../types";

/** 北交所每签股数（100 股/签） */
export const BSE_SHARES_PER_LOT: number = 100;
/** 资金无风险年化收益（逆回购/货基约 2%），与 basePosition 一致 */
export const BSE_RISK_FREE: number = 0.02;

/** 北交所现金申购评估结果 */
export interface BseCashPlan {
  code: string;
  /** 发行价（元） */
  price: number | null;
  /** 每签股数 */
  sharesPerLot: number;
  /** 每签现金门槛（元）= price × 100 */
  cashPerLotYuan: number | null;
  /** 可用现金能申购的签数 */
  lots: number;
  /** 中签率（%） */
  winRatePct: number | null;
  /** 首日最高涨幅（%） */
  firstDayHighPct: number | null;
  /** 期望收益（元） */
  expectedYuan: number | null;
  /** 现金锁定天数（申购日 → 上市日） */
  lockDays: number | null;
  /** 资金成本（元）= cashYuan × 2% × lockDays/365 */
  fundingYuan: number;
  /** 面向用户的一句话结论 */
  detail: string;
}

/** 两个日期相差天数（YYYY-MM-DD，本地历法） */
function daysBetween(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = toKey.split("-").map(Number);
  const from = new Date(fy, fm - 1, fd);
  const to = new Date(ty, tm - 1, td);
  return Math.max(0, Math.round((to.getTime() - from.getTime()) / 86400000));
}

/** 北交所现金申购评估：给定标的 + 可用现金（null = 按 1 签门槛算）+ 今天。 */
export function bseCashPlan(issue: Issue, cashYuan: number | null, _todayKey: string): BseCashPlan {
  const price = issue.price;
  const cashPerLotYuan = price != null ? Math.round(price * BSE_SHARES_PER_LOT) : null;

  // 签数：有现金则按现金算，否则按 1 签（门槛）
  const lots = cashYuan != null && cashPerLotYuan != null && cashPerLotYuan > 0
    ? Math.max(1, Math.floor(cashYuan / cashPerLotYuan))
    : 1;

  const winRate = issue.win_rate_pct;
  const fdHigh = issue.first_day_high_pct;

  // 期望收益 = 中签率 × 每签现金 × 首日涨幅 × 签数
  const expectedYuan = cashPerLotYuan != null && winRate != null && fdHigh != null && winRate > 0
    ? Math.round((winRate / 100) * cashPerLotYuan * (fdHigh / 100) * lots)
    : null;

  // 锁定天数：申购日 → 上市日
  const lockDays = issue.list_date != null && issue.list_date.length > 0
    ? daysBetween(issue.apply_date, issue.list_date)
    : null;

  // 资金成本：现金 × 无风险 × 锁定天数/365
  const fundingYuan = cashYuan != null && lockDays != null && lockDays > 0
    ? Math.round(cashYuan * BSE_RISK_FREE * (lockDays / 365))
    : 0;

  const detail = buildDetail(issue, cashPerLotYuan, lots, expectedYuan, lockDays, fundingYuan);

  return {
    code: issue.code,
    price,
    sharesPerLot: BSE_SHARES_PER_LOT,
    cashPerLotYuan,
    lots,
    winRatePct: winRate,
    firstDayHighPct: fdHigh,
    expectedYuan,
    lockDays,
    fundingYuan,
    detail,
  };
}

/** 生成一句话结论 */
function buildDetail(
  issue: Issue,
  cashPerLotYuan: number | null,
  lots: number,
  expectedYuan: number | null,
  lockDays: number | null,
  fundingYuan: number
): string {
  if (cashPerLotYuan == null) {
    return `北交所 ${issue.code}：发行价未定，无法计算现金门槛。`;
  }
  const parts: string[] = [];
  parts.push(`北交所全额现金申购：每签（100股）¥${cashPerLotYuan.toLocaleString("zh-CN")}`);
  if (lots > 1) parts.push(`可用现金可申 ${lots} 签`);
  if (expectedYuan != null) parts.push(`期望收益 ¥${expectedYuan.toLocaleString("zh-CN")}`);
  if (lockDays != null) parts.push(`现金锁定 ${lockDays} 天`);
  if (fundingYuan > 0) parts.push(`资金成本约 ¥${fundingYuan.toLocaleString("zh-CN")}`);
  return parts.join("，") + "。北交所改市值配售已宣布未落地，当前仍为现金预缴。";
}
