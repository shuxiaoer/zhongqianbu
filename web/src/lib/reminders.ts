// 提醒逻辑：聚合今天 / 明天的申购·缴款·上市事项。纯函数，无 React 依赖。
import type { Issue } from "../types";
import type { MarkerKind } from "./calendar";

export interface ReminderItem {
  kind: MarkerKind;
  issue: Issue;
  date: string;
}

export interface DayReminders {
  today: ReminderItem[];
  tomorrow: ReminderItem[];
}

const KIND_ORDER: Record<MarkerKind, number> = { apply: 0, pay: 1, list: 2 };

/** "YYYY-MM-DD" 平移 deltaDays 天（本地历法，跨月/跨年安全） */
export function shiftDay(key: string, deltaDays: number): string {
  const [y, m, d] = key.split("-").map((n) => Number(n));
  const date = new Date(y, m - 1, d + deltaDays);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** 按 申购→缴款→上市 顺序，再按名称码点序排序（不修改输入）。
 *  名称用 `<` 而非 localeCompare('zh-CN')：后者依赖各运行时 ICU，三端可能不同序。 */
function sortItems(items: ReminderItem[]): ReminderItem[] {
  return [...items].sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      (a.issue.name < b.issue.name ? -1 : a.issue.name > b.issue.name ? 1 : 0)
  );
}

/** 聚合今天 / 明天的三色事项 */
export function remindersFor(issues: readonly Issue[], todayKey: string): DayReminders {
  const tomorrowKey = shiftDay(todayKey, 1);
  const today: ReminderItem[] = [];
  const tomorrow: ReminderItem[] = [];

  for (const issue of issues) {
    const add = (kind: MarkerKind, date: string | null) => {
      if (!date) return;
      const item: ReminderItem = { kind, issue, date };
      if (date === todayKey) today.push(item);
      else if (date === tomorrowKey) tomorrow.push(item);
    };
    add("apply", issue.apply_date);
    add("pay", issue.pay_date);
    add("list", issue.list_date);
  }

  return { today: sortItems(today), tomorrow: sortItems(tomorrow) };
}