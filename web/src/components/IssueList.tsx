import type { Filter, Issue } from "../types";
import { fmtMdCn } from "../lib/format";
import { TypeTag } from "./Tag";

const FILTERS: readonly Filter[] = ["全部", "新股", "新债"] as const;

interface IssueListProps {
  issues: Issue[]; // 已排序、已过滤（含 activeDay 过滤）
  todayKey: string;
  selectedCode: string | null;
  activeDay: string | null;
  filter: Filter;
  onFilterChange: (f: Filter) => void;
  onSelect: (code: string) => void;
  onClearDay: () => void;
}

interface Status {
  label: string;
  tone: "today" | "done";
}

function statusOf(issue: Issue, todayKey: string): Status | null {
  if (issue.apply_date === todayKey) return { label: "今日", tone: "today" };
  if (issue.list_date != null && issue.list_date <= todayKey) return { label: "已上市", tone: "done" };
  if (issue.apply_date < todayKey) return { label: "已申购", tone: "done" };
  return null;
}

export function IssueList({
  issues,
  todayKey,
  selectedCode,
  activeDay,
  filter,
  onFilterChange,
  onSelect,
  onClearDay,
}: IssueListProps) {
  return (
    <div className="list">
      <div className="list-head">
        <div className="list-head-row">
          <h2 className="list-title">近期申购</h2>
          <span className="list-count">{issues.length} 只</span>
        </div>
        <div className="chips" role="tablist" aria-label="品类筛选">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              className={`chip ${filter === f ? "chip--active" : ""}`}
              onClick={() => onFilterChange(f)}
            >
              {f}
            </button>
          ))}
        </div>
        {activeDay && (
          <button type="button" className="clear-day" onClick={onClearDay}>
            {fmtMdCn(activeDay)} · 查看全部 ✕
          </button>
        )}
      </div>

      {issues.length === 0 ? (
        <div className="empty">该日期暂无申购 / 缴款 / 上市安排</div>
      ) : (
        <ul className="issue-rows">
          {issues.map((issue) => {
            const status = statusOf(issue, todayKey);
            const active = issue.code === selectedCode;
            return (
              <li key={issue.code}>
                <button
                  type="button"
                  className={`issue-row ${active ? "issue-row--active" : ""}`}
                  onClick={() => onSelect(issue.code)}
                >
                  <span className="issue-main">
                    <span className="issue-top">
                      <span className="issue-name">{issue.name}</span>
                      {status && (
                        <span className={`issue-status issue-status--${status.tone}`}>{status.label}</span>
                      )}
                    </span>
                    <span className="issue-meta">
                      <TypeTag type={issue.type} />
                      <span className="issue-board">{issue.board}</span>
                      <span className="issue-code">{issue.code}</span>
                    </span>
                  </span>
                  <span className="issue-side">
                    <span className="issue-date">{fmtMdCn(issue.apply_date)} 申购</span>
                    <span className="issue-profit">
                      {profitLabel(issue.expected_return_yuan)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function profitLabel(v: number | null): string {
  if (v == null) return "—";
  const abs = Math.abs(v);
  const s = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 }).format(abs);
  return v < 0 ? `-${s} 元` : `+${s} 元`;
}