// iCalendar (.ics) 生成。纯函数，无 React / DOM 依赖，可跨端复用。
// 产出 RFC 5545 全天后（VALUE=DATE）事件：申购日 / 缴款日 / 上市日各一条 VEVENT。
import type { Issue } from "../types";

const CRLF = "\r\n";

export type IcsKind = "apply" | "pay" | "list";

export const ICS_KIND_LABEL: Record<IcsKind, string> = {
  apply: "申购",
  pay: "缴款",
  list: "上市",
};

/** 转义 TEXT 值：反斜杠、分号、逗号、换行（RFC 5545 §3.3.11） */
export function escapeText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** UTF-8 字节长度（折行以八位组计，CJK 每字符 3 字节） */
function byteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

/** 按 RFC 5545 折行：物理行 ≤ 75 八位组；续行以单个空格开头 */
export function foldLine(line: string): string {
  if (byteLength(line) <= 75) return line;
  const out: string[] = [];
  let rest = line;
  let budget = 75; // 首行预算；续行以 " " 开头，内容预算 74
  while (byteLength(rest) > budget) {
    let cut = rest.length;
    while (cut > 0 && byteLength(rest.slice(0, cut)) > budget) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
    budget = 74;
  }
  out.push(rest);
  return out.join(CRLF);
}

/** "YYYY-MM-DD" → "YYYYMMDD" */
function toIcalDate(s: string): string {
  return s.replace(/-/g, "");
}

/** "YYYY-MM-DD" 平移 deltaDays 天，返回 "YYYY-MM-DD"（本地历法，跨月/跨年安全） */
function shiftDay(s: string, deltaDays: number): string {
  const [y, m, d] = s.split("-").map((n) => Number(n));
  const date = new Date(y, m - 1, d + deltaDays);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** UTC DTSTAMP："YYYYMMDDTHHMMSSZ" */
function dtstampUtc(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}` +
    `T${p(now.getUTCHours())}${p(now.getUTCMinutes())}${p(now.getUTCSeconds())}Z`
  );
}

export interface IcsEvent {
  kind: IcsKind;
  /** YYYY-MM-DD */
  date: string;
  /** 如 "申购 羲禾科技 (新股)" */
  summary: string;
  uid: string;
}

/** 一条打新记录生成 1–3 条全天后事件（申购 / 缴款 / 上市，空日期跳过） */
export function issueEvents(issue: Issue): IcsEvent[] {
  const out: IcsEvent[] = [];
  const push = (kind: IcsKind, date: string | null) => {
    if (!date) return;
    out.push({
      kind,
      date,
      summary: `${ICS_KIND_LABEL[kind]} ${issue.name} (${issue.type})`,
      uid: `${issue.code}-${kind}-${date}@daxin-calendar`,
    });
  };
  push("apply", issue.apply_date);
  push("pay", issue.pay_date);
  push("list", issue.list_date);
  return out;
}

export interface IcsOptions {
  prodid?: string;
  now?: Date;
}

const DEFAULT_PRODID = "-//daxin-calendar//打新日历//CN";

/** 生成完整 iCalendar 字符串（以 CRLF 结尾） */
export function buildIcs(issues: readonly Issue[], opts: IcsOptions = {}): string {
  const now = opts.now ?? new Date();
  const stamp = dtstampUtc(now);
  const body: string[] = [];

  body.push("BEGIN:VCALENDAR");
  body.push("VERSION:2.0");
  body.push(`PRODID:${escapeText(opts.prodid ?? DEFAULT_PRODID)}`);
  body.push("CALSCALE:GREGORIAN");
  body.push("METHOD:PUBLISH");

  for (const issue of issues) {
    for (const ev of issueEvents(issue)) {
      body.push("BEGIN:VEVENT");
      body.push(`UID:${escapeText(ev.uid)}`);
      body.push(`DTSTAMP:${stamp}`);
      body.push(`DTSTART;VALUE=DATE:${toIcalDate(ev.date)}`);
      body.push(`DTEND;VALUE=DATE:${toIcalDate(shiftDay(ev.date, 1))}`);
      body.push(`SUMMARY:${escapeText(ev.summary)}`);
      body.push("END:VEVENT");
    }
  }

  body.push("END:VCALENDAR");
  return body.map(foldLine).join(CRLF) + CRLF;
}