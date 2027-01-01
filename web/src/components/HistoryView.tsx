import type { YearStat } from "../data/history";
import { BOND_YEARS, IPO_YEARS, LOTTERY_RATES } from "../data/history";

export function HistoryView() {
  return (
    <div className="history">
      <h2 className="panel-title">历史收益</h2>
      <p className="panel-sub">新股 / 新债 逐年首日涨幅均值与破发率，口径见 PRD §3.3，仅作参考。</p>

      <YearTable title="新股（沪深）" years={IPO_YEARS} />
      <YearTable title="新债（可转债）" years={BOND_YEARS} />

      <section className="panel-section">
        <h3 className="section-title">中签率</h3>
        <dl className="lottery-list">
          {LOTTERY_RATES.map((r) => (
            <div key={r.label} className="lottery-row">
              <dt className="lottery-label">{r.label}</dt>
              <dd className="lottery-value">{r.value}</dd>
            </div>
          ))}
        </dl>
        <p className="panel-note">中签率极低，靠市值与配号数量累计；数据为公开统计中位数口径。</p>
      </section>
    </div>
  );
}

function YearTable({ title, years }: { title: string; years: readonly YearStat[] }) {
  const max = years.reduce((m, y) => Math.max(m, y.firstDayPct ?? 0), 0);
  return (
    <section className="panel-section">
      <h3 className="section-title">{title}</h3>
      <table className="hist-table">
        <thead>
          <tr>
            <th>年份</th>
            <th>首日涨幅均值</th>
            <th>破发率</th>
          </tr>
        </thead>
        <tbody>
          {years.map((y) => (
            <tr key={y.year}>
              <td className="hist-year">{y.year}</td>
              <td className="hist-bar-cell">
                <span className="hist-pct">{y.firstDayPct != null ? `${y.firstDayPct}%` : "—"}</span>
                {y.firstDayPct != null && <Bar value={y.firstDayPct} max={max} />}
              </td>
              <td className="hist-break">
                {y.breakNote ?? (y.breakPct != null ? `${y.breakPct}%` : "—")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Bar({ value, max }: { value: number; max: number }) {
  const width = max > 0 ? Math.max(3, (value / max) * 100) : 0;
  return (
    <div className="hist-bar-track">
      <div className="hist-bar-fill" style={{ width: `${width}%` }} />
    </div>
  );
}