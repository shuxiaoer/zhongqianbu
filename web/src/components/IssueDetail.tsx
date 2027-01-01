import type { Issue } from "../types";
import {
  fmtFullDate,
  fmtInt,
  fmtPe,
  fmtPct,
  fmtPctSigned,
  fmtPrice,
  fmtWan,
  fmtYuan,
  fmtYuanSigned,
} from "../lib/format";
import { breakRiskFor, type BreakRiskLevel } from "../lib/breakRisk";
import { riskAdjustedExpected } from "../lib/riskAdjusted";
import { sellTimingDistribution, sellTimingFor } from "../lib/sellTiming";
import { expectedForIssue } from "../lib/expectedReturn";
import { marketOf } from "../lib/marketValue";
import { bseCashPlan } from "../lib/bseCash";
import { winProbability } from "../lib/winProbability";
import { optimizeWin } from "../lib/winOptimizer";
import { TypeTag } from "./Tag";
import { PaymentPrep } from "./PaymentPrep";

interface IssueDetailProps {
  issue: Issue;
  issues: readonly Issue[];
  todayKey: string;
  onClose: () => void;
}

function readMv(): { hu: number; shen: number } {
  try {
    const raw = localStorage.getItem("daxin:mv");
    if (raw) {
      const parsed = JSON.parse(raw) as { hu?: unknown; shen?: unknown };
      const hu = typeof parsed.hu === "number" && Number.isFinite(parsed.hu) && parsed.hu >= 0 ? parsed.hu : 30;
      const shen = typeof parsed.shen === "number" && Number.isFinite(parsed.shen) && parsed.shen >= 0 ? parsed.shen : 30;
      return { hu, shen };
    }
  } catch {
    // 隐私模式等场景 localStorage 不可用，忽略读取失败。
  }
  return { hu: 30, shen: 30 };
}

function topMarketLabel(issue: Issue): string {
  if (issue.top_market_value_wan != null) return `需配市值 ${fmtWan(issue.top_market_value_wan)}`;
  if (issue.type === "新债") return "信用申购（无需市值）";
  if (issue.board === "北交所") return "全额现金申购";
  return "—";
}

function KV({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`kv ${highlight ? "kv--highlight" : ""}`}>
      <dt className="kv-label">{label}</dt>
      <dd className="kv-value">{value}</dd>
    </div>
  );
}

const RISK_CLASS: Record<BreakRiskLevel, string> = {
  低: "badge badge--ok",
  中: "badge badge--warn",
  高: "badge badge--danger",
};

function BreakRiskSection({ issue }: { issue: Issue }) {
  const risk = breakRiskFor(issue);
  return (
    <section className="detail-section">
      <h3 className="section-title">破发预警</h3>
      <div className="risk-row">
        <span className={RISK_CLASS[risk.level]} title={risk.reasons.join("；")}>
          破发风险 {risk.level}
        </span>
        <span className="risk-board">{risk.boardNote}</span>
      </div>
      <ul className="risk-reasons">
        {risk.reasons.map((r) => (
          <li key={r} className="risk-reason">
            {r}
          </li>
        ))}
      </ul>
      <p className="section-body note">公开统计口径（PRD §3.3），仅作参考，非投资建议。</p>
    </section>
  );
}

function RiskAdjustedSection({ issue, mv }: { issue: Issue; mv: { hu: number; shen: number } }) {
  const market = marketOf(issue);
  if (market === null) return null;
  const marketValueWan = market === "沪" ? mv.hu : mv.shen;
  const r = riskAdjustedExpected(issue, marketValueWan);
  if (r.adjustedExpectedYuan == null) return null;
  return (
    <section className="detail-section">
      <h3 className="section-title">风险调整期望</h3>
      <div className="win-opt-card">{r.advice}</div>
      <p className="section-body note">
        按板块历史破发率与估值信号折价；未调整期望 ¥{fmtInt(r.baseExpectedYuan ?? 0)} → 风险调整 ¥
        {fmtInt(r.adjustedExpectedYuan ?? 0)}。
      </p>
    </section>
  );
}

function SellTimingSection({ issue, issues }: { issue: Issue; issues: readonly Issue[] }) {
  const timing = sellTimingFor(issue);
  if (timing === null) return null;
  const dist = sellTimingDistribution(issues);
  return (
    <section className="detail-section">
      <h3 className="section-title">卖出时机</h3>
      <p className="section-body">{timing.takeaway}</p>
      <div className="sell-note">
        <span className="sell-note-label">首日最高涨幅</span>
        <span className="sell-note-value">{fmtPctSigned(timing.firstDayHighPct)}</span>
      </div>
      <p className="section-body note">{dist.takeaway}</p>
      <p className="section-body note">公开统计口径，非投资建议。</p>
    </section>
  );
}

function BseCashSection({ issue, todayKey }: { issue: Issue; todayKey: string }) {
  if (issue.board !== "北交所") return null;
  const plan = bseCashPlan(issue, null, todayKey);
  return (
    <section className="detail-section">
      <h3 className="section-title">北交所现金申购</h3>
      <div className="summary-card">{plan.detail}</div>
    </section>
  );
}

function WinProbabilitySection({ issue, mv }: { issue: Issue; mv: { hu: number; shen: number } }) {
  const market = marketOf(issue);
  if (market === null) return null;
  const marketValueWan = market === "沪" ? mv.hu : mv.shen;
  const prob = winProbability(issue, marketValueWan);
  return (
    <section className="detail-section">
      <h3 className="section-title">中签概率</h3>
      <div className="win-prob-card">{prob.detail}</div>
    </section>
  );
}

function WinOptimizeSection({ issue, mv }: { issue: Issue; mv: { hu: number; shen: number } }) {
  const market = marketOf(issue);
  if (market === null) return null;
  const marketValueWan = market === "沪" ? mv.hu : mv.shen;
  const opt = optimizeWin(issue, marketValueWan);
  return (
    <section className="detail-section">
      <h3 className="section-title">中签优化</h3>
      <div className="win-opt-card">{opt.advice}</div>
      {opt.gapWan != null && opt.gapWan > 0 && (
        <p className="section-body note">
          补市值到顶格可增加配号；多账户（不同身份证）各自独立摇号，可再提高合计中签概率。
        </p>
      )}
    </section>
  );
}

export function IssueDetail({ issue, issues, todayKey, onClose }: IssueDetailProps) {
  const mv = readMv();
  const market = marketOf(issue);
  const expected = expectedForIssue(issue, market === "沪" ? mv.hu : market === "深" ? mv.shen : 0);
  const expectedLine =
    market === null
      ? "信用/现金申购，无配号期望"
      : expected.expectedYuan != null
        ? `你的期望收益 ¥${fmtInt(expected.expectedYuan)}（配号 ${expected.lots} 个）`
        : null;
  const heroLabel =
    issue.expected_return_yuan != null
      ? "预期收益（中一签）"
      : issue.expected_return_low != null && issue.expected_return_high != null
        ? "预期首日涨幅（板块均值）"
        : "预期收益（中一签）";
  const heroValue =
    issue.expected_return_yuan != null
      ? fmtYuanSigned(issue.expected_return_yuan)
      : issue.expected_return_low != null && issue.expected_return_high != null
        ? `${fmtInt(issue.expected_return_low)}%–${fmtInt(issue.expected_return_high)}%`
        : "—";
  return (
    <div className="detail-overlay" role="dialog" aria-modal="true" aria-label={issue.name} onClick={onClose}>
      <aside className="detail-panel" onClick={(e) => e.stopPropagation()}>
        <header className="detail-head">
          <div className="detail-head-main">
            <div className="detail-tags">
              <TypeTag type={issue.type} />
              <span className="tag tag--board">{issue.board}</span>
            </div>
            <h2 className="detail-title">{issue.name}</h2>
            <div className="detail-code">申购代码 {issue.code}</div>
          </div>
          <button className="detail-close" type="button" aria-label="关闭" onClick={onClose}>
            ×
          </button>
        </header>

        <div className="detail-hero">
          <div className="hero-label">{heroLabel}</div>
          <div className="hero-value">{heroValue}</div>
          <div className="hero-sub">
            <span>首日最高 {fmtPctSigned(issue.first_day_high_pct)}</span>
            <span className="hero-dot">·</span>
            <span>中签率 {fmtPct(issue.win_rate_pct)}</span>
          </div>
          {expectedLine != null && <div className="hero-expected">{expectedLine}</div>}
        </div>

        <section className="detail-section">
          <h3 className="section-title">申购要求</h3>
          <p className="section-body">{issue.requirements ?? "—"}</p>
        </section>

        <section className="detail-section">
          <h3 className="section-title">发行信息</h3>
          <dl className="kv-grid">
            <KV label="板块" value={issue.board} />
            <KV label="发行价" value={fmtPrice(issue.price)} />
            <KV label="市盈率" value={fmtPe(issue.pe)} />
            <KV label="中签率" value={fmtPct(issue.win_rate_pct)} />
            <KV label="申购日" value={fmtFullDate(issue.apply_date)} />
            <KV label="缴款日" value={fmtFullDate(issue.pay_date)} />
            <KV label="上市日" value={fmtFullDate(issue.list_date)} />
            <KV label="顶格申购" value={topMarketLabel(issue)} />
            <KV label="打新收益预估" value={fmtYuan(issue.est_profit_yuan)} />
          </dl>
        </section>

        <WinProbabilitySection issue={issue} mv={mv} />

        <WinOptimizeSection issue={issue} mv={mv} />

        <BreakRiskSection issue={issue} />

        <RiskAdjustedSection issue={issue} mv={mv} />

        <SellTimingSection issue={issue} issues={issues} />

        <BseCashSection issue={issue} todayKey={todayKey} />

        <PaymentPrep issue={issue} todayKey={todayKey} />

        {issue.notes != null && (
          <section className="detail-section">
            <h3 className="section-title">备注</h3>
            <p className="section-body note">{issue.notes}</p>
          </section>
        )}
      </aside>
    </div>
  );
}