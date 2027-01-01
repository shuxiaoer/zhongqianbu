// 展示格式化：金额/百分比/日期。纯函数，无 React 依赖，可跨端复用。

const intFormatter = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 });
const decFormatter = new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** 3,200 */
export function fmtInt(n: number): string {
  return intFormatter.format(n);
}

/** 12.66 */
export function fmtDec(n: number): string {
  return decFormatter.format(n);
}

/** "3,200 元"；null/undefined 返回 "—" */
export function fmtYuan(v: number | null | undefined): string {
  return v == null ? "—" : `${fmtInt(v)} 元`;
}

/** "+3,200 元"（带符号） */
export function fmtYuanSigned(v: number | null | undefined): string {
  if (v == null) return "—";
  const s = fmtInt(Math.abs(v));
  return v < 0 ? `-${s} 元` : `+${s} 元`;
}

/** "0.031%"；null → "—" */
export function fmtPct(v: number | null | undefined): string {
  return v == null ? "—" : `${decFormatter.format(v)}%`;
}

/** "+262.4%"（带符号，用于涨幅） */
export function fmtPctSigned(v: number | null | undefined): string {
  if (v == null) return "—";
  const s = decFormatter.format(Math.abs(v));
  return v < 0 ? `-${s}%` : `+${s}%`;
}

/** "12.66 元"（发行价） */
export function fmtPrice(v: number | null | undefined): string {
  return v == null ? "—" : `${decFormatter.format(v)} 元`;
}

/** "21.4 倍"（市盈率） */
export function fmtPe(v: number | null | undefined): string {
  return v == null ? "—" : `${decFormatter.format(v)} 倍`;
}

/** "18.5 万"（市值） */
export function fmtWan(v: number | null | undefined): string {
  return v == null ? "—" : `${decFormatter.format(v)} 万`;
}

// ---- 日期 ----

const WEEKDAYS_CN = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

/** 解析 "YYYY-MM-DD" 为本地 Date；非法返回 null。 */
export function parseISODate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const d = new Date(year, month, day);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Date → "YYYY-MM-DD"（本地时区） */
export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** "12 月 17 日"；null → "—" */
export function fmtMdCn(s: string | null | undefined): string {
  if (!s) return "—";
  const d = parseISODate(s);
  if (!d) return s;
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

/** "12/17"；null → "—" */
export function fmtShortMd(s: string | null | undefined): string {
  if (!s) return "—";
  const d = parseISODate(s);
  if (!d) return s;
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** "周四"；null → "" */
export function fmtWeekday(s: string | null | undefined): string {
  if (!s) return "";
  const d = parseISODate(s);
  if (!d) return "";
  return WEEKDAYS_CN[d.getDay()] ?? "";
}

/** 完整日期 "2026-12-17 · 周四"；null → "—" */
export function fmtFullDate(s: string | null | undefined): string {
  if (!s) return "—";
  const wd = fmtWeekday(s);
  return wd ? `${s} · ${wd}` : s;
}
