// 边界归一化：把外部 JSON 解析为强类型的 CalendarData。
// 数据 agent 可能输出字符串/数字混合、缺失字段、空字符串，这里统一收敛到
// number | null / string | null，非法值一律降级为 null，绝不让 any 渗入组件层。
import type { CalendarData, Issue, IssueType } from "../types";

function str(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s.length > 0 ? s : null;
}

function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number.parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
}

function isIssueType(v: string | null): v is IssueType {
  return v === "新股" || v === "新债";
}

function normalizeIssue(raw: Record<string, unknown>): Issue {
  const type = str(raw["type"]);
  return {
    code: str(raw["code"]) ?? "",
    name: str(raw["name"]) ?? "",
    type: isIssueType(type) ? type : "新股",
    board: str(raw["board"]) ?? "其他",
    apply_date: str(raw["apply_date"]) ?? "",
    price: num(raw["price"]),
    pe: num(raw["pe"]),
    win_rate_pct: num(raw["win_rate_pct"]),
    pay_date: str(raw["pay_date"]),
    list_date: str(raw["list_date"]),
    top_market_value_wan: num(raw["top_market_value_wan"]),
    est_profit_yuan: num(raw["est_profit_yuan"]),
    first_day_high_pct: num(raw["first_day_high_pct"]),
    expected_return_yuan: num(raw["expected_return_yuan"]),
    expected_return_low: num(raw["expected_return_low"]),
    expected_return_high: num(raw["expected_return_high"]),
    requirements: str(raw["requirements"]),
    notes: str(raw["notes"]),
  };
}

/** 归一化 calendar.json 内容；缺失/损坏时返回空数据，由调用方决定是否回退样例。 */
export function normalizeCalendar(json: unknown): CalendarData {
  if (json != null && typeof json === "object") {
    const obj = json as Record<string, unknown>;
    const rawIssues = Array.isArray(obj["issues"]) ? obj["issues"] : [];
    const issues = rawIssues
      .filter((it): it is Record<string, unknown> => it != null && typeof it === "object")
      .map(normalizeIssue)
      .filter((it) => it.apply_date.length > 0);
    return {
      generated_at: str(obj["generated_at"]) ?? "",
      source: str(obj["source"]) ?? "",
      issues,
    };
  }
  return { generated_at: "", source: "", issues: [] };
}
