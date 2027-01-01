// 数据加载：优先读取 public/calendar.json（数据 agent 产出），
// 缺失/损坏时回退到内置样例（仅布局演示，非真实数据）。
import type { CalendarData } from "../types";
import { normalizeCalendar } from "./parse";
import { SAMPLE_DATA } from "../data/sample";

export interface LoadResult {
  data: CalendarData;
  usedSample: boolean;
}

const DATA_URL = `${import.meta.env.BASE_URL}calendar.json`;

export async function loadCalendar(): Promise<LoadResult> {
  try {
    const res = await fetch(DATA_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json: unknown = await res.json();
    const data = normalizeCalendar(json);
    if (data.issues.length === 0) throw new Error("empty issues");
    return { data, usedSample: false };
  } catch {
    return { data: normalizeCalendar(SAMPLE_DATA), usedSample: true };
  }
}
