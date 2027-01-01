import { useState } from "react";
import type { Issue } from "../types";
import { fundedKey } from "../lib/payment";
import { paymentCheck, type PaymentStatus } from "../lib/paymentCheck";

function readFunded(code: string): boolean {
  try {
    return localStorage.getItem(fundedKey(code)) === "1";
  } catch {
    return false;
  }
}

const STATUS_CLASS: Record<PaymentStatus, string> = {
  none: "payment-status--muted",
  ready: "payment-status--ok",
  "due-soon": "payment-status--warn",
  "not-ready": "payment-status--muted",
  overdue: "payment-status--danger",
};

/** 每只的「已备缴款资金」勾选（按申购代码持久化到 localStorage）；无缴款日则不渲染 */
export function PaymentPrep({ issue, todayKey }: { issue: Issue; todayKey: string }) {
  const payDate = issue.pay_date;
  const [funded, setFunded] = useState<boolean>(() => readFunded(issue.code));

  if (payDate == null) return null;

  const chk = paymentCheck(issue, funded, todayKey);

  const toggle = () => {
    const next = !funded;
    setFunded(next);
    try {
      localStorage.setItem(fundedKey(issue.code), next ? "1" : "0");
    } catch {
      // 隐私模式等场景 localStorage 不可用，忽略持久化失败。
    }
  };

  return (
    <section className="detail-section">
      <h3 className="section-title">缴款准备</h3>
      <label className="payment-check">
        <input type="checkbox" checked={funded} onChange={toggle} />
        <span className="payment-check-text">已备缴款资金</span>
      </label>
      <p className={`payment-status ${STATUS_CLASS[chk.status]}`}>{chk.takeaway}</p>
      <p className="section-body note">中签后于缴款日（{payDate}）16:00 前备足资金，逾期未缴视为弃购。</p>
    </section>
  );
}