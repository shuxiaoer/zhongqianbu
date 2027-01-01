// 打新作战图（深度化 P8）：把期望收益/中签概率/顶格优化/缴款提醒合成一张每日行动清单。
// 对齐 web/src/lib/battlePlan.ts；UI 风格参考 MarketValueHelper / IssueDetail。
import { useMemo, useState } from "react";
import type { Issue } from "../types";
import { battlePlan, type BattleItem } from "../lib/battlePlan";
import { multiAccountBattlePlan } from "../lib/multiAccountBattlePlan";
import { ACCOUNTS_KEY, parseAccounts, type Account } from "../lib/accounts";
import { fmtInt, fmtPct, fmtMdCn } from "../lib/format";

interface BattlePlanViewProps {
  issues: readonly Issue[];
  todayKey: string;
}

const MV_KEY = "daxin:mv";

function readMv(): { hu: number; shen: number } {
  try {
    const raw = localStorage.getItem(MV_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { hu?: unknown; shen?: unknown };
      const hu = typeof parsed.hu === "number" && isFinite(parsed.hu) ? parsed.hu : 30;
      const shen = typeof parsed.shen === "number" && isFinite(parsed.shen) ? parsed.shen : 30;
      return { hu, shen };
    }
  } catch {
    // ignore
  }
  return { hu: 30, shen: 30 };
}

function daysLabel(n: number): string {
  if (n === 0) return "今天";
  if (n === 1) return "明天";
  return `${n} 天后`;
}

function kindClass(kind: BattleItem["kind"]): string {
  if (kind === "申购") return "bp-kind bp-kind--apply";
  if (kind === "缴款") return "bp-kind bp-kind--pay";
  return "bp-kind bp-kind--list";
}

export function BattlePlanView({ issues, todayKey }: BattlePlanViewProps) {
  const [huInput, setHuInput] = useState(() => String(readMv().hu));
  const [shenInput, setShenInput] = useState(() => String(readMv().shen));
  const hu = Math.max(0, Number(huInput) || 0);
  const shen = Math.max(0, Number(shenInput) || 0);

  const plan = useMemo(() => battlePlan(issues, hu, shen, todayKey, 7), [issues, hu, shen, todayKey]);

  return (
    <main className="app-main">
      <section className="panel-section">
        <h3 className="section-title">打新作战图</h3>
        <p className="panel-note">{plan.summary}</p>
        <div className="mv-inputs">
          <label>
            沪市市值（万）
            <input type="number" min={0} value={huInput} onChange={(e) => setHuInput(e.target.value)} />
          </label>
          <label>
            深市市值（万）
            <input type="number" min={0} value={shenInput} onChange={(e) => setShenInput(e.target.value)} />
          </label>
        </div>
      </section>

      {plan.items.length === 0 ? (
        <section className="panel-section">
          <div className="empty">未来 7 天暂无打新动作。</div>
        </section>
      ) : (
        <ul className="bp-rows">
          {plan.items.map((it, idx) => (
            <li key={`${it.code}-${it.kind}-${idx}`} className="bp-row">
              <span className="bp-date">
                <span className="bp-date-day">{fmtMdCn(it.date)}</span>
                <span className="bp-date-rel">{daysLabel(it.daysAway)}</span>
              </span>
              <span className={kindClass(it.kind)}>{it.kind}</span>
              <span className="bp-main">
                <span className="bp-name">{it.name}</span>
                <span className="bp-meta">
                  <span className="bp-board">{it.board}</span>
                  {it.isShenHu && it.eligible && it.expectedYuan != null && (
                    <span className="bp-stat">期望 ¥{fmtInt(it.expectedYuan)}</span>
                  )}
                  {it.isShenHu && it.probPct != null && (
                    <span className="bp-stat">概率 {fmtPct(it.probPct)}</span>
                  )}
                </span>
              </span>
              <span className="bp-advice">{it.advice}</span>
            </li>
          ))}
        </ul>
      )}

      <MultiAccountSection issues={issues} todayKey={todayKey} />
    </main>
  );
}

function readAccounts(): Account[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (raw) return parseAccounts(raw);
  } catch {
    // ignore
  }
  return [];
}

function MultiAccountSection({ issues, todayKey }: { issues: readonly Issue[]; todayKey: string }) {
  const accounts = useMemo(() => readAccounts(), []);
  const plan = useMemo(
    () => multiAccountBattlePlan(issues, accounts, todayKey, 7),
    [issues, accounts, todayKey]
  );

  if (accounts.length === 0) {
    return (
      <section className="panel-section">
        <h3 className="section-title">多账户作战</h3>
        <div className="empty">尚未配置账户；到「多账户」页添加，不同身份证各自独立摇号。</div>
      </section>
    );
  }

  return (
    <section className="panel-section">
      <h3 className="section-title">多账户作战</h3>
      <p className="panel-note">{plan.summary}</p>
      {plan.items.length === 0 ? (
        <div className="empty">未来 7 天暂无沪深市值配售新股。</div>
      ) : (
        <ul className="mbp-rows">
          {plan.items.map((it, idx) => (
            <li key={`${it.code}-${idx}`} className="mbp-row">
              <span className="bp-main">
                <span className="bp-name">{it.name}</span>
                <span className="bp-meta">
                  <span className="bp-board">{it.board}</span>
                  <span className="bp-date-rel">{fmtMdCn(it.applyDate)} 申购</span>
                  {it.combinedProbPct != null && (
                    <span className="bp-stat">合计 {fmtPct(it.combinedProbPct)}</span>
                  )}
                </span>
                <span className="mbp-accounts">
                  {it.accounts.map((a) => (
                    <span
                      key={a.accountId}
                      className={`mbp-acct ${a.eligible ? "mbp-acct--ok" : "mbp-acct--no"}`}
                    >
                      {a.accountName} {a.eligible ? `可申购 ${fmtPct(a.probPct)}` : "市值不够"}
                    </span>
                  ))}
                </span>
              </span>
              <span className="bp-advice">{it.advice}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
