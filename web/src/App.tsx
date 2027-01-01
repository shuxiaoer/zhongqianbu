import { useEffect, useMemo, useState } from "react";
import type { CalendarData, Filter } from "./types";
import { loadCalendar } from "./lib/load";
import { dateKey } from "./lib/format";
import { sortByApplyDate } from "./lib/calendar";
import { CalendarGrid } from "./components/CalendarGrid";
import { IssueList } from "./components/IssueList";
import { IssueDetail } from "./components/IssueDetail";
import { MarketValueHelper } from "./components/MarketValueHelper";
import { AccountsView } from "./components/AccountsView";
import { HistoryView } from "./components/HistoryView";
import { LedgerView } from "./components/LedgerView";
import { ReminderBanner } from "./components/ReminderBanner";
import { IcsExportButton } from "./components/IcsExportButton";
import { SettingsView } from "./components/SettingsView";
import { RulesView } from "./components/RulesView";
import { BattlePlanView } from "./components/BattlePlanView";
import { dataFreshness } from "./lib/freshness";

type View = "battle" | "calendar" | "helper" | "accounts" | "history" | "ledger" | "rules" | "settings";

const TABS: readonly { id: View; label: string }[] = [
  { id: "battle", label: "作战图" },
  { id: "calendar", label: "日历" },
  { id: "helper", label: "市值助手" },
  { id: "accounts", label: "多账户" },
  { id: "history", label: "历史收益" },
  { id: "ledger", label: "收益账本" },
  { id: "rules", label: "规则速查" },
  { id: "settings", label: "设置" },
];

export function App() {
  const [data, setData] = useState<CalendarData | null>(null);
  const [usedSample, setUsedSample] = useState(false);
  const [view, setView] = useState<View>("battle");
  const [cursor, setCursor] = useState(() => new Date());
  const [activeDay, setActiveDay] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("全部");

  useEffect(() => {
    let ok = true;
    loadCalendar().then((r) => {
      if (!ok) return;
      setData(r.data);
      setUsedSample(r.usedSample);
    });
    return () => {
      ok = false;
    };
  }, []);

  const todayKey = useMemo(() => dateKey(new Date()), []);

  const freshness = useMemo(
    () => dataFreshness(data?.generated_at, todayKey),
    [data?.generated_at, todayKey]
  );
  const [refreshing, setRefreshing] = useState(false);

  const refreshData = async () => {
    setRefreshing(true);
    try {
      await fetch("/refresh", { method: "POST" }).catch(() => undefined);
      // 等待后端刷新完成后重新拉取
      await new Promise((r) => setTimeout(r, 4000));
      const r = await loadCalendar();
      setData(r.data);
      setUsedSample(r.usedSample);
    } finally {
      setRefreshing(false);
    }
  };

  const visible = useMemo(() => {
    if (!data) return [];
    let list = data.issues;
    if (filter !== "全部") list = list.filter((i) => i.type === filter);
    if (activeDay) {
      list = list.filter(
        (i) => i.apply_date === activeDay || i.pay_date === activeDay || i.list_date === activeDay
      );
    }
    return sortByApplyDate(list);
  }, [data, filter, activeDay]);

  const selected = useMemo(
    () => data?.issues.find((i) => i.code === selectedCode) ?? null,
    [data, selectedCode]
  );

  if (!data) return <div className="loading">加载中…</div>;

  return (
    <div className="app">
      <header className="app-head">
        <h1 className="app-title">打新日历</h1>
        <p className="app-sub">新股 / 新债 · 申购 · 缴款 · 上市</p>
        {usedSample && <p className="app-warn">当前为示例数据（真实数据源加载失败）</p>}
        <div className={`freshness freshness--${freshness.status}`}>
          <span className="freshness-dot" />
          <span className="freshness-text">{freshness.advice}</span>
          {freshness.status !== "fresh" && (
            <button type="button" className="freshness-btn" onClick={refreshData} disabled={refreshing}>
              {refreshing ? "刷新中…" : "刷新数据"}
            </button>
          )}
        </div>
      </header>

      <ReminderBanner issues={data.issues} todayKey={todayKey} onSelect={setSelectedCode} />

      <nav className="tabs" role="tablist" aria-label="视图切换">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={view === t.id}
            className={`tab ${view === t.id ? "tab--active" : ""}`}
            onClick={() => setView(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {view === "battle" && <BattlePlanView issues={data.issues} todayKey={todayKey} />}

      {view === "calendar" && (
        <main className="app-main">
          <div className="cal-toolbar">
            <IcsExportButton issues={data.issues} />
          </div>
          <CalendarGrid
            cursor={cursor}
            issues={data.issues}
            todayKey={todayKey}
            activeDay={activeDay}
            onSelectDay={(k) => setActiveDay((prev) => (prev === k ? null : k))}
            onPrev={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
            onNext={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          />
          <IssueList
            issues={visible}
            todayKey={todayKey}
            selectedCode={selectedCode}
            activeDay={activeDay}
            filter={filter}
            onFilterChange={setFilter}
            onSelect={(code) => setSelectedCode(code)}
            onClearDay={() => setActiveDay(null)}
          />
        </main>
      )}

      {view === "helper" && <MarketValueHelper issues={data.issues} todayKey={todayKey} />}

      {view === "accounts" && <AccountsView issues={data.issues} todayKey={todayKey} />}

      {view === "history" && <HistoryView />}

      {view === "ledger" && <LedgerView issues={data.issues} todayKey={todayKey} />}

      {view === "rules" && <RulesView />}

      {view === "settings" && <SettingsView />}

      {selected && <IssueDetail issue={selected} issues={data.issues} todayKey={todayKey} onClose={() => setSelectedCode(null)} />}
    </div>
  );
}