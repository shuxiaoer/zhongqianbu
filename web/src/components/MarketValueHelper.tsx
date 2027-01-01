import { useMemo, useState } from "react";
import type { Issue } from "../types";
import { fmtInt, fmtMdCn, fmtPct } from "../lib/format";
import { TypeTag } from "./Tag";
import {
  lotsForMarket,
  marketOf,
  planAllocation,
  reachabilityOf,
  upcomingMarketIpos,
  MIN_MARKET_VALUE_WAN,
} from "../lib/marketValue";
import { portfolioSummary } from "../lib/expectedReturn";
import { portfolioTopGap } from "../lib/portfolioTopGap";
import { basePositionPlan, type BasePositionPlan } from "../lib/basePosition";
import { backtest } from "../lib/backtest";
import { sellCaptureBacktest } from "../lib/sellCapture";
import { winRankUpcoming } from "../lib/winOptimizer";

interface MarketValueHelperProps {
  issues: Issue[];
  todayKey: string;
}

function parseWan(s: string): number {
  const n = Number.parseFloat(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

const MV_KEY = "daxin:mv";

function readMv(): { hu: number; shen: number } {
  try {
    const raw = localStorage.getItem(MV_KEY);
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

function persistMv(hu: number, shen: number): void {
  try {
    localStorage.setItem(MV_KEY, JSON.stringify({ hu, shen }));
  } catch {
    // 隐私模式等场景 localStorage 不可用，忽略持久化失败。
  }
}

export function MarketValueHelper({ issues, todayKey }: MarketValueHelperProps) {
  const [huInput, setHuInput] = useState(() => String(readMv().hu));
  const [shenInput, setShenInput] = useState(() => String(readMv().shen));

  const huWan = parseWan(huInput);
  const shenWan = parseWan(shenInput);

  const hu = lotsForMarket("沪", huWan);
  const shen = lotsForMarket("深", shenWan);

  const upcoming = useMemo(() => upcomingMarketIpos(issues, todayKey), [issues, todayKey]);
  const alloc = useMemo(() => planAllocation(upcoming), [upcoming]);
  const plan = useMemo(() => basePositionPlan(issues, huWan, shenWan, todayKey), [issues, huWan, shenWan, todayKey]);
  const summary = useMemo(() => portfolioSummary(upcoming, huWan, shenWan, todayKey), [upcoming, huWan, shenWan, todayKey]);

  const topGap = useMemo(() => portfolioTopGap(issues, huWan, shenWan, todayKey), [issues, huWan, shenWan, todayKey]);
  const bt = useMemo(() => backtest(issues, huWan, shenWan, todayKey), [issues, huWan, shenWan, todayKey]);

  const sc = useMemo(() => sellCaptureBacktest(issues, huWan, shenWan, todayKey), [issues, huWan, shenWan, todayKey]);
  const winRank = useMemo(() => winRankUpcoming(issues, huWan, shenWan, todayKey), [issues, huWan, shenWan, todayKey]);
  const topName =
    summary.topCode != null ? (issues.find((i) => i.code === summary.topCode)?.name ?? "—") : "—";

  const rows = useMemo(
    () =>
      upcoming.map((it) => {
        const market = marketOf(it);
        const reach = market !== null ? reachabilityOf(it, market === "沪" ? huWan : shenWan) : null;
        return { issue: it, reach };
      }),
    [upcoming, huWan, shenWan]
  );

  return (
    <div className="panel">
      <h2 className="panel-title">市值配置助手</h2>
      <p className="panel-sub">输入沪深日均市值，估算可申购配号、顶格上限与够得着的近期新股。</p>

      <div className="helper-inputs">
        <label className="field">
          <span className="field-label">沪市日均市值</span>
          <span className="field-control">
            <input
              type="number"
              min="0"
              inputMode="decimal"
              value={huInput}
              onChange={(e) => {
                const v = e.target.value;
                setHuInput(v);
                persistMv(parseWan(v), shenWan);
              }}
            />
            <span className="field-unit">万元</span>
          </span>
        </label>
        <label className="field">
          <span className="field-label">深市日均市值</span>
          <span className="field-control">
            <input
              type="number"
              min="0"
              inputMode="decimal"
              value={shenInput}
              onChange={(e) => {
                const v = e.target.value;
                setShenInput(v);
                persistMv(huWan, parseWan(v));
              }}
            />
            <span className="field-unit">万元</span>
          </span>
        </label>
      </div>

      <section className="panel-section">
        <h3 className="section-title">未来打新期望</h3>
        <div className="summary-card">
          未来打新期望 ¥{fmtInt(summary.totalYuan)} · 可打 {summary.eligibleCount} 只 · 最高 {topName} ¥{fmtInt(summary.topYuan)}
        </div>
        <p className="panel-note">按你的沪深日均市值与近期新股期望收益估算。</p>
      </section>

      <section className="panel-section">
        <h3 className="section-title">补到顶格值不值</h3>
        <div className="summary-card">{topGap.advice}</div>
        <p className="panel-note">
          当前期望 ¥{fmtInt(topGap.currentTotalYuan)} → 都到顶格 ¥{fmtInt(topGap.topTotalYuan)}；
          {topGap.gapWan > 0 ? `需补 ${topGap.gapWan} 万` : "已覆盖顶格"}。
        </p>
      </section>

      <section className="panel-section">
        <h3 className="section-title">历史回测</h3>
        <div className="summary-card">{bt.detail}</div>
        <p className="panel-note">按你当前沪深日均市值回测过去沪深新股的期望收益，仅作参考。</p>
      </section>

      <section className="panel-section">
        <h3 className="section-title">卖出时机值多少</h3>
        <div className="summary-card">{sc.advice}</div>
        <div className="sc-rates">
          {sc.rates.map((r) => (
            <span key={r.capturePct} className="sc-rate">
              捕获 {r.capturePct}% → ¥{fmtInt(r.totalYuan)}
            </span>
          ))}
        </div>
        <p className="panel-note">按捕获首日最高涨幅的百分比估算；次日约 70% 下跌（「上市即巅峰」）。</p>
      </section>

      <section className="panel-section">
        <h3 className="section-title">底仓值不值</h3>
        <PositionCard detail={plan.detail} verdict={plan.verdict} />
        <p className="panel-note">为打新专门配底仓，需权衡底仓波动风险与资金占用成本。</p>
      </section>

      <section className="panel-section">
        <h3 className="section-title">可申购配号</h3>
        <div className="lot-grid">
          <LotCard market="沪" lots={hu.lots} shares={hu.shares} />
          <LotCard market="深" lots={shen.lots} shares={shen.shares} />
        </div>
        <p className="panel-note">
          每 5000 元日均市值 = 1 个配号（500 股）；沪打沪、深打深，市值不足 {MIN_MARKET_VALUE_WAN} 万元不可申购。
        </p>
      </section>

      <section className="panel-section">
        <h3 className="section-title">建议配置</h3>
        <div className="plan-grid">
          <PlanItem market="沪" needWan={alloc.huNeedWan} />
          <PlanItem market="深" needWan={alloc.shenNeedWan} />
        </div>
        <p className="panel-note">取近期新股的最大顶格申购需配市值，供「顶格打满」参考。</p>
      </section>

      <section className="panel-section">
        <h3 className="section-title">够得着哪些新股</h3>
        {rows.length === 0 ? (
          <div className="empty">近期暂无市值配售新股（北交所需现金申购，不受市值限制）</div>
        ) : (
          <ul className="reach-rows">
            {rows.map(({ issue, reach }) => (
              <li key={issue.code} className="reach-row">
                <span className="reach-main">
                  <span className="reach-name">{issue.name}</span>
                  <span className="reach-meta">
                    <TypeTag type={issue.type} />
                    <span className="reach-board">{issue.board}</span>
                    <span className="reach-date">{fmtMdCn(issue.apply_date)} 申购</span>
                  </span>
                </span>
                <span className="reach-side">
                  <span className="reach-top">顶格 {topLabel(reach)}</span>
                  <ReachBadge reach={reach} />
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="panel-note">北交所为全额现金申购，不参与市值配售；以下均指沪深市值配售新股。</p>
      </section>

      <section className="panel-section">
        <h3 className="section-title">中签优化排名</h3>
        {winRank.length === 0 ? (
          <div className="empty">近期暂无沪深市值配售新股可排名。</div>
        ) : (
          <ul className="winrank-rows">
            {winRank.map((row) => (
              <li key={row.code} className="winrank-row">
                <span className="winrank-main">
                  <span className="winrank-name">{row.name}</span>
                  <span className="winrank-meta">
                    <TypeTag type="新股" />
                    <span className="winrank-board">{row.board}</span>
                    <span className="winrank-date">{fmtMdCn(row.applyDate)} 申购</span>
                  </span>
                </span>
                <span className="winrank-side">
                  <span className="winrank-prob">
                    {row.probPct != null ? `概率 ${fmtPct(row.probPct)}` : "概率 —"}
                  </span>
                  <span className="winrank-gap">
                    {row.reachedTop
                      ? "已达顶格"
                      : row.gapWan != null
                        ? `差 ${fmtInt(row.gapWan)} 万顶格`
                        : "无顶格限制"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="panel-note">按「至少中一签概率」从高到低排序；概率相同则距顶格近者优先。</p>
      </section>
    </div>
  );
}

function LotCard({ market, lots, shares }: { market: string; lots: number; shares: number }) {
  return (
    <div className="lot-card">
      <div className="lot-market">{market}市</div>
      <div className="lot-value">{fmtInt(lots)} 配号</div>
      <div className="lot-sub">≈ {fmtInt(shares)} 股</div>
    </div>
  );
}

function PlanItem({ market, needWan }: { market: string; needWan: number | null }) {
  return (
    <div className="plan-item">
      <div className="plan-market">{market}市</div>
      <div className="plan-value">{needWan != null ? `≥ ${fmtInt(needWan)} 万元` : "暂无新股"}</div>
    </div>
  );
}

function topLabel(reach: { topValueWan: number | null } | null): string {
  if (reach == null || reach.topValueWan == null) return "—";
  return `${fmtInt(reach.topValueWan)} 万`;
}

function ReachBadge({ reach }: { reach: { canSubscribe: boolean; canTop: boolean; gapToTopWan: number | null } | null }) {
  if (reach == null) return <span>—</span>;
  if (reach.canTop) return <span className="badge badge--ok">可顶格</span>;
  if (reach.canSubscribe) {
    return (
      <span className="badge badge--warn">
        可申购{reach.gapToTopWan != null ? ` · 差 ${fmtInt(reach.gapToTopWan)} 万顶格` : ""}
      </span>
    );
  }
  return <span className="badge badge--muted">市值不足</span>;
}

function PositionCard({ detail, verdict }: { detail: string; verdict: BasePositionPlan["verdict"] }) {
  const cls =
    verdict === "值" ? "position-verdict--ok" : verdict === "偏薄" ? "position-verdict--warn" : "position-verdict--danger";
  const idx = detail.indexOf("→ ");
  if (idx < 0) return <div className="position-card">{detail}</div>;
  return (
    <div className="position-card">
      {detail.slice(0, idx + 2)}
      <span className={`position-verdict ${cls}`}>{detail.slice(idx + 2)}</span>
    </div>
  );
}