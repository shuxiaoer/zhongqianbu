// 缴款资金检查（深度化 P2）：回答「中签后缴款日临近，资金备足了吗，会不会被弃购」。
// 口径：缴款日 16:00 前备足资金；12 个月内 3 次弃购 → 180 天禁打。
// 纯函数，无 React 依赖，可跨端复用。
import type { Issue } from "../types";

/** 缴款日临近阈值（天）：≤ 此天数且未备资金 → 预警 */
export const PAY_DUE_SOON_DAYS = 2;

/** 缴款资金检查状态 */
export type PaymentStatus = "none" | "ready" | "due-soon" | "not-ready" | "overdue";

/** 缴款资金检查结果 */
export interface PaymentCheck {
  /** 缴款日（YYYY-MM-DD，无则 null） */
  payDate: string | null;
  /** 距缴款日天数（今天→缴款日，无缴款日为 null） */
  daysUntilPay: number | null;
  /** 是否已备资金 */
  isFunded: boolean;
  /** 状态 */
  status: PaymentStatus;
  /** 面向用户的一句话结论 */
  takeaway: string;
}

/** 两个日期相差天数（YYYY-MM-DD，本地历法） */
function daysBetween(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = toKey.split("-").map(Number);
  const from = new Date(fy, fm - 1, fd);
  const to = new Date(ty, tm - 1, td);
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

/** 缴款资金检查：给定标的 + 是否已备资金 + 今天，算缴款状态与预警。 */
export function paymentCheck(issue: Issue, isFunded: boolean, todayKey: string): PaymentCheck {
  const payDate = issue.pay_date;
  if (payDate == null || payDate.length === 0) {
    return {
      payDate: null,
      daysUntilPay: null,
      isFunded,
      status: "none",
      takeaway: "无缴款日（信用申购或数据缺失）。",
    };
  }

  const daysUntilPay = daysBetween(todayKey, payDate);

  // 缴款日已过（历史标的）
  if (daysUntilPay < 0) {
    return {
      payDate,
      daysUntilPay,
      isFunded,
      status: "overdue",
      takeaway: `缴款日 ${payDate} 已过。`,
    };
  }

  // 缴款日临近且未备资金 → 预警
  if (isFunded) {
    return {
      payDate,
      daysUntilPay,
      isFunded,
      status: "ready",
      takeaway: `缴款日 ${payDate}（${daysUntilPay} 天后），资金已备妥。`,
    };
  }

  if (daysUntilPay <= PAY_DUE_SOON_DAYS) {
    return {
      payDate,
      daysUntilPay,
      isFunded,
      status: "due-soon",
      takeaway: `缴款日 ${payDate} 仅剩 ${daysUntilPay} 天，资金未备！16:00 前备足，逾期视为弃购。`,
    };
  }

  return {
    payDate,
    daysUntilPay,
    isFunded,
    status: "not-ready",
    takeaway: `缴款日 ${payDate}（${daysUntilPay} 天后），资金未备，请及时准备。`,
  };
}
