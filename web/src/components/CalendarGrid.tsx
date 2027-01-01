import type { Issue } from "../types";
import {
  attachEvents,
  buildMonthGrid,
  hasEvents,
  MARKER_LABEL,
  type DayCell,
  type MarkerKind,
} from "../lib/calendar";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"] as const;
const MARKER_ORDER: readonly MarkerKind[] = ["apply", "pay", "list"] as const;

interface CalendarGridProps {
  cursor: Date; // 当月 1 号
  issues: Issue[];
  todayKey: string;
  activeDay: string | null;
  onSelectDay: (key: string) => void;
  onPrev: () => void;
  onNext: () => void;
}

/** 生成悬停提示：如 "12/17 申购「示例精密」、缴款、上市" */
function dayTitle(cell: DayCell): string {
  const md = `${cell.key.slice(5, 7)}/${cell.key.slice(8, 10)}`;
  const parts: string[] = [];
  MARKER_ORDER.forEach((k) => {
    const ev = cell.events[k];
    if (ev.length > 0) {
      const names = ev.map((i) => i.name).join("、");
      parts.push(`${MARKER_LABEL[k]}：${names}`);
    }
  });
  return parts.length > 0 ? `${md} ${parts.join("；")}` : md;
}

export function CalendarGrid({ cursor, issues, todayKey, activeDay, onSelectDay, onPrev, onNext }: CalendarGridProps) {
  const grid = attachEvents(
    buildMonthGrid(cursor.getFullYear(), cursor.getMonth(), todayKey),
    issues
  );
  const year = cursor.getFullYear();
  const month = cursor.getMonth() + 1;

  return (
    <div className="calendar">
      <div className="cal-head">
        <button className="cal-nav" type="button" aria-label="上一月" onClick={onPrev}>
          ‹
        </button>
        <h2 className="cal-title">
          {year} 年 {month} 月
        </h2>
        <button className="cal-nav" type="button" aria-label="下一月" onClick={onNext}>
          ›
        </button>
      </div>

      <div className="cal-weekdays">
        {WEEKDAYS.map((d) => (
          <span key={d} className="cal-wd">
            周{d}
          </span>
        ))}
      </div>

      <div className="cal-grid">
        {grid.map((cell) => (
          <DayButton key={cell.key} cell={cell} active={cell.key === activeDay} onSelect={onSelectDay} />
        ))}
      </div>

      <div className="cal-legend">
        <span className="legend-item">
          <span className="legend-dot legend-dot--apply" />
          申购
        </span>
        <span className="legend-item">
          <span className="legend-dot legend-dot--pay" />
          缴款
        </span>
        <span className="legend-item">
          <span className="legend-dot legend-dot--list" />
          上市
        </span>
      </div>
    </div>
  );
}

function DayButton({ cell, active, onSelect }: { cell: DayCell; active: boolean; onSelect: (key: string) => void }) {
  const events = cell.events;
  const cls = [
    "day",
    cell.inMonth ? "" : "day--out",
    cell.isToday ? "day--today" : "",
    active ? "day--active" : "",
    events.apply.length > 0 ? "day--apply" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type="button" className={cls} title={dayTitle(cell)} onClick={() => onSelect(cell.key)}>
      <span className="day-num">{cell.day}</span>
      {hasEvents(events) && (
        <span className="day-marks">
          {MARKER_ORDER.map((k) =>
            events[k].length > 0 ? (
              <span key={k} className={`day-mark day-mark--${k}`}>
                {MARKER_LABEL[k]}
              </span>
            ) : null
          )}
        </span>
      )}
    </button>
  );
}