// 日历纯逻辑：月网格生成 + 当日事件聚合。无 React 依赖，可跨端复用。
import type { Issue } from "../types";
import { dateKey } from "./format";

/** 日历上标记的事件类型 */
export type MarkerKind = "apply" | "pay" | "list";

export const MARKER_LABEL: Record<MarkerKind, string> = {
  apply: "申购",
  pay: "缴款",
  list: "上市",
};

/** 单日的三色事件聚合 */
export interface DayEvents {
  apply: Issue[];
  pay: Issue[];
  list: Issue[];
}

/** 日历网格单元格 */
export interface DayCell {
  /** YYYY-MM-DD（当月/补位均为真实日期） */
  key: string;
  /** 日号（1-31） */
  day: number;
  /** 是否属于当前显示月 */
  inMonth: boolean;
  isToday: boolean;
  events: DayEvents;
}

/** 聚合某日期的三色事件 */
export function eventsOn(issues: readonly Issue[], key: string): DayEvents {
  const apply = issues.filter((i) => i.apply_date === key);
  const pay = issues.filter((i) => i.pay_date === key);
  const list = issues.filter((i) => i.list_date === key);
  return { apply, pay, list };
}

/** 生成某月的 42 格日历（周一起始，含前后月补位） */
export function buildMonthGrid(year: number, monthZeroBased: number, todayKey: string): DayCell[] {
  const first = new Date(year, monthZeroBased, 1);
  // 周一为 0：getDay() 周日=0 周一=1 … 周六=6 → 偏移 (day+6)%7
  const startOffset = (first.getDay() + 6) % 7;
  const start = new Date(year, monthZeroBased, 1 - startOffset);

  const cells: DayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    cells.push({
      key: dateKey(d),
      day: d.getDate(),
      inMonth: d.getMonth() === monthZeroBased && d.getFullYear() === year,
      isToday: dateKey(d) === todayKey,
      events: eventsOn([], dateKey(d)), // 占位，由调用方二次填充
    });
  }
  return cells;
}

/** 给网格单元填充事件 */
export function attachEvents(cells: readonly DayCell[], issues: readonly Issue[]): DayCell[] {
  return cells.map((c) => ({ ...c, events: eventsOn(issues, c.key) }));
}

/** 是否三色事件中任一非空 */
export function hasEvents(events: DayEvents): boolean {
  return events.apply.length > 0 || events.pay.length > 0 || events.list.length > 0;
}

/** 按申购日升序排序（稳定，不改变原数组） */
export function sortByApplyDate(issues: readonly Issue[]): Issue[] {
  return [...issues].sort((a, b) => a.apply_date.localeCompare(b.apply_date));
}

/** 某条记录是否落在指定日（申购/缴款/上市任一） */
export function issueTouchesDay(issue: Issue, key: string): boolean {
  return issue.apply_date === key || issue.pay_date === key || issue.list_date === key;
}
