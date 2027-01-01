import { RULE_SETS, type RuleSet } from "../lib/rules";
import { MYTHS } from "../lib/myths";

const MODE_BADGE: Record<RuleSet["mode"], string> = {
  市值配售: "badge badge--ok",
  信用申购: "badge badge--warn",
  现金申购: "badge badge--muted",
};

export function RulesView() {
  return (
    <div className="panel">
      <h2 className="panel-title">规则速查</h2>
      <p className="panel-sub">新股（市值配售）/ 新债（信用申购）/ 北交所（现金申购）三套规则差异速览。</p>

      {RULE_SETS.map((s) => (
        <section className="panel-section" key={s.id}>
          <div className="rules-card">
            <div className="rules-head">
              <h3 className="rules-title">{s.title}</h3>
              <span className={MODE_BADGE[s.mode]}>{s.mode}</span>
            </div>
            <p className="rules-sub">{s.subtitle}</p>
            <p className="rules-perm">权限：{s.permission}</p>
            <dl className="rules-items">
              {s.items.map((it) => (
                <div key={it.label} className="rules-item">
                  <dt className="rules-label">{it.label}</dt>
                  <dd className="rules-value">{it.value}</dd>
                </div>
              ))}
            </dl>
            {s.note && <p className="rules-note">{s.note}</p>}
          </div>
        </section>
      ))}

      <section className="panel-section">
        <h3 className="section-title">迷信纠正</h3>
        <p className="panel-sub">打新常见误区，按交易所官方口径纠正。</p>
        <div className="myth-list">
          {MYTHS.map((m) => (
            <div key={m.id} className="myth-card">
              <div className="myth-head">
                <span className="myth-tag">{m.tag}</span>
                <span className="myth-myth">{m.myth}</span>
              </div>
              <p className="myth-fact">{m.fact}</p>
              <p className="myth-impact">影响：{m.impact}</p>
              <p className="myth-correct">正确做法：{m.correct}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
