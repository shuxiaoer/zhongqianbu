import { useMemo, useState } from "react";
import type { Issue } from "../types";
import { MARKER_LABEL } from "../lib/calendar";
import { remindersFor, type ReminderItem } from "../lib/reminders";

interface ReminderBannerProps {
  issues: Issue[];
  todayKey: string;
  onSelect: (code: string) => void;
}

/** 顶部提醒横幅：今日 / 明日 的 申购·缴款·上市 事项，可关闭 */
export function ReminderBanner({ issues, todayKey, onSelect }: ReminderBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const reminders = useMemo(() => remindersFor(issues, todayKey), [issues, todayKey]);

  if (dismissed) return null;
  if (reminders.today.length === 0 && reminders.tomorrow.length === 0) return null;

  return (
    <div className="reminder" role="region" aria-label="打新日程提醒">
      <div className="reminder-head">
        <span className="reminder-title">待办提醒</span>
        <button
          type="button"
          className="reminder-dismiss"
          aria-label="关闭提醒"
          onClick={() => setDismissed(true)}
        >
          ×
        </button>
      </div>
      <ReminderDay label="今日" items={reminders.today} onSelect={onSelect} />
      <ReminderDay label="明日" items={reminders.tomorrow} onSelect={onSelect} />
    </div>
  );
}

function ReminderDay({
  label,
  items,
  onSelect,
}: {
  label: string;
  items: ReminderItem[];
  onSelect: (code: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="reminder-day">
      <span className="reminder-day-label">{label}</span>
      <ul className="reminder-items">
        {items.map((it) => (
          <li key={`${it.kind}-${it.issue.code}`}>
            <button type="button" className="reminder-item" onClick={() => onSelect(it.issue.code)}>
              <span className={`reminder-dot reminder-dot--${it.kind}`}>{MARKER_LABEL[it.kind]}</span>
              <span className="reminder-name">{it.issue.name}</span>
              <span className="reminder-type">{it.issue.type}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}