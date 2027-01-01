import { useMemo, useState } from "react";
import type { Issue } from "../types";
import { fmtInt, fmtMdCn } from "../lib/format";
import { TypeTag } from "./Tag";
import { LEDGER_SHARES_PER_LOT, ledgerProfit, ledgerSummary, type LedgerRecord } from "../lib/ledger";

interface LedgerViewProps {
  issues: Issue[];
  todayKey: string;
}

/** 单只新股的账本条目（持久化到 localStorage） */
interface Entry {
  won: boolean;
  shares: number;
  /** 卖出价（元）；null = 留空，按首日最高涨幅算 */
  sellPrice: number | null;
}

const DEFAULT_ENTRY: Entry = { won: false, shares: LEDGER_SHARES_PER_LOT, sellPrice: null };

function ledgerKey(code: string): string {
  return `daxin:ledger:${code}`;
}

function readEntry(code: string): Entry {
  try {
    const raw = localStorage.getItem(ledgerKey(code));
    if (raw) {
      const p = JSON.parse(raw) as Partial<Entry>;
      return {
        won: typeof p.won === "boolean" ? p.won : false,
        shares:
          typeof p.shares === "number" && Number.isFinite(p.shares) && p.shares > 0
            ? p.shares
            : LEDGER_SHARES_PER_LOT,
        sellPrice:
          typeof p.sellPrice === "number" && Number.isFinite(p.sellPrice) ? p.sellPrice : null,
      };
    }
  } catch {
    // 隐私模式等场景 localStorage 不可用，忽略读取失败。
  }
  return { ...DEFAULT_ENTRY };
}

function persistEntry(code: string, e: Entry): void {
  try {
    localStorage.setItem(ledgerKey(code), JSON.stringify(e));
  } catch {
    // 隐私模式等场景 localStorage 不可用，忽略持久化失败。
  }
}

/** 过去沪深新股：新股、非北交所、申购日早于今天；按申购日倒序（最近在前）。 */
function pastIpos(issues: readonly Issue[], todayKey: string): Issue[] {
  return issues
    .filter((i) => i.type === "新股" && i.board !== "北交所" && i.apply_date < todayKey)
    .sort((a, b) => b.apply_date.localeCompare(a.apply_date));
}

function recordOf(issue: Issue, e: Entry): LedgerRecord {
  return {
    code: issue.code,
    name: issue.name,
    type: issue.type,
    board: issue.board,
    apply_date: issue.apply_date,
    won: e.won,
    shares: e.shares,
    sell_price: e.sellPrice,
    price: issue.price,
    first_day_high_pct: issue.first_day_high_pct,
  };
}

export function LedgerView({ issues, todayKey }: LedgerViewProps) {
  const past = useMemo(() => pastIpos(issues, todayKey), [issues, todayKey]);

  const [entries, setEntries] = useState<Record<string, Entry>>(() => {
    const init: Record<string, Entry> = {};
    for (const i of pastIpos(issues, todayKey)) init[i.code] = readEntry(i.code);
    return init;
  });

  const update = (code: string, patch: Partial<Entry>) => {
    const cur = entries[code] ?? DEFAULT_ENTRY;
    const nextEntry: Entry = { ...cur, ...patch };
    setEntries({ ...entries, [code]: nextEntry });
    persistEntry(code, nextEntry);
  };

  const records = useMemo<LedgerRecord[]>(
    () => past.map((i) => recordOf(i, entries[i.code] ?? DEFAULT_ENTRY)),
    [past, entries]
  );

  const summary = useMemo(() => ledgerSummary(records), [records]);

  return (
    <div className="panel">
      <h2 className="panel-title">收益账本</h2>
      <p className="panel-sub">记录过去沪深新股的中签结果，算真实收益，与期望对比。</p>

      <section className="panel-section">
        <h3 className="section-title">汇总</h3>
        <div className="summary-card">{summary.detail}</div>
        <p className="panel-note">留空卖出价时按首日最高涨幅算；中一签默认 500 股。</p>
      </section>

      <section className="panel-section">
        <h3 className="section-title">过去沪深新股（{past.length}）</h3>
        {past.length === 0 ? (
          <div className="empty">暂无已申购的沪深新股</div>
        ) : (
          <ul className="ledger-rows">
            {past.map((i) => {
              const e = entries[i.code] ?? DEFAULT_ENTRY;
              const rec = recordOf(i, e);
              const profit = ledgerProfit(rec);
              return (
                <li key={i.code} className="ledger-row">
                  <div className="ledger-head">
                    <span className="ledger-name">{i.name}</span>
                    <span className="ledger-meta">
                      <TypeTag type={i.type} />
                      <span className="ledger-board">{i.board}</span>
                      <span className="ledger-code">{i.code}</span>
                      <span className="ledger-date">{fmtMdCn(i.apply_date)} 申购</span>
                    </span>
                  </div>
                  <div className="ledger-controls">
                    <label className="ledger-check">
                      <input
                        type="checkbox"
                        checked={e.won}
                        onChange={(ev) => update(i.code, { won: ev.target.checked })}
                      />
                      <span className="ledger-check-text">中签</span>
                    </label>
                    <label className="ledger-field">
                      <span className="ledger-field-label">股数</span>
                      <input
                        type="number"
                        min="0"
                        inputMode="numeric"
                        value={e.shares}
                        onChange={(ev) => {
                          const n = Number.parseInt(ev.target.value, 10);
                          update(i.code, { shares: Number.isFinite(n) && n > 0 ? n : 0 });
                        }}
                      />
                    </label>
                    <label className="ledger-field">
                      <span className="ledger-field-label">卖出价</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="留空按首日最高涨幅算"
                        value={e.sellPrice == null ? "" : String(e.sellPrice)}
                        onChange={(ev) => {
                          const v = ev.target.value.trim();
                          const n = Number.parseFloat(v);
                          update(i.code, { sellPrice: v === "" || !Number.isFinite(n) ? null : n });
                        }}
                      />
                    </label>
                  </div>
                  {e.won && (
                    <div className="ledger-profit">
                      本签收益 {profit < 0 ? "-" : "+"}¥{fmtInt(Math.abs(profit))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
