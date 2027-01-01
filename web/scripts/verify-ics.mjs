// 验证脚本：校验 lib/ics.ts 生成的 .ics、lib/reminders.ts 的提醒分组、lib/payment.ts 的弃购计数。
// 使用 Node 原生 TS 类型剥离直接导入源文件（无需编译）。
// 用法：cd web && node scripts/verify-ics.mjs
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, "..");

const { buildIcs, issueEvents, escapeText, foldLine } = await import(
  join(webRoot, "src/lib/ics.ts")
);
const { remindersFor, shiftDay } = await import(join(webRoot, "src/lib/reminders.ts"));
const { abandonCountWithinWindow, parseAbandonTimes, fundedKey, ABANDON_LIMIT } = await import(
  join(webRoot, "src/lib/payment.ts")
);

const data = JSON.parse(readFileSync(join(webRoot, "public/calendar.json"), "utf8"));
const issues = data.issues;

let failed = 0;
function check(name, cond, detail = "") {
  if (cond) {
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.error(`  FAIL  ${name}  ${detail}`);
  }
}

function okay(value, label) {
  console.log(`  ${label}: ${value}`);
}

// ── 1. .ics ──────────────────────────────────────────────
console.log("\n[1] .ics 合法性");

const ics = buildIcs(issues, { now: new Date("2026-12-16T00:00:00Z") });

check("以 BEGIN:VCALENDAR 开头并以 CRLF 换行", ics.startsWith("BEGIN:VCALENDAR\r\n"));
check("以 END:VCALENDAR\r\n 结尾", ics.endsWith("END:VCALENDAR\r\n"));
check("无孤立 LF（全部 CRLF）", !/(?<!\r)\n/.test(ics));

const veventCount = (ics.match(/BEGIN:VEVENT\r\n/g) ?? []).length;
const expectedVevent = issues.reduce(
  (n, i) => n + (i.apply_date ? 1 : 0) + (i.pay_date ? 1 : 0) + (i.list_date ? 1 : 0),
  0
);
okay(veventCount, "VEVENT 数量");
okay(expectedVevent, "期望（按非空日期槽）");
check("VEVENT 数量 == 非空日期槽数", veventCount === expectedVevent);

const blocks = ics.split("BEGIN:VEVENT\r\n").slice(1).map((b) => "BEGIN:VEVENT\r\n" + b);
const endEventCount = (ics.match(/END:VEVENT\r\n/g) ?? []).length;
check("END:VEVENT 数量 == BEGIN:VEVENT 数量", endEventCount === veventCount);
check("每个 VEVENT 块都含 END:VEVENT", blocks.every((b) => b.includes("END:VEVENT")));

let linesOver75 = 0;
const enc = new TextEncoder();
for (const line of ics.split("\r\n")) {
  if (enc.encode(line).length > 75) linesOver75++;
}
okay(linesOver75, "物理行 > 75 八位组的行数（应为 0）");
check("所有物理行 ≤ 75 八位组", linesOver75 === 0);

// 逐事件校验字段
let badStart = 0;
let badEnd = 0;
let badSummary = 0;
const seenUids = new Set();
let dupUid = 0;
let badDtend = 0;
for (const b of blocks) {
  const start = /DTSTART;VALUE=DATE:(\d{8})/.exec(b);
  const end = /DTEND;VALUE=DATE:(\d{8})/.exec(b);
  const summary = /SUMMARY:(.*)/.exec(b);
  const uid = /UID:(.*)/.exec(b);
  if (!start) badStart++;
  if (!end) badEnd++;
  if (!summary || !/^(申购|缴款|上市) .+ \(新股|新债\)$/.test(summary[1])) badSummary++;
  if (uid) seenUids.has(uid[1]) ? dupUid++ : seenUids.add(uid[1]);
  // DTEND 应为 DTSTART 次日
  if (start && end) {
    const s = new Date(
      Number(start[1].slice(0, 4)),
      Number(start[1].slice(4, 6)) - 1,
      Number(start[1].slice(6, 8)) + 1
    );
    const got = `${s.getFullYear()}${String(s.getMonth() + 1).padStart(2, "0")}${String(
      s.getDate()
    ).padStart(2, "0")}`;
    if (got !== end[1]) badDtend++;
  }
}
check("每个事件有 DTSTART;VALUE=DATE", badStart === 0, `缺失 ${badStart}`);
check("每个事件有 DTEND;VALUE=DATE", badEnd === 0, `缺失 ${badEnd}`);
check("SUMMARY 形如「申购 X (新股)」", badSummary === 0, `不符 ${badSummary}`);
check("UID 全局唯一", dupUid === 0, `重复 ${dupUid}`);
check("DTEND == DTSTART 次日", badDtend === 0, `不符 ${badDtend}`);

// 转义 + 折行单元校验
check("escapeText 转义 \\ ; , 换行", escapeText("a,b;c\\d\ne") === "a\\,b\\;c\\\\d\\ne");
okay(JSON.stringify(foldLine("DTSTART;VALUE=DATE:20261217")), "foldLine 短行原样");
check(
  "foldLine 长行折好后每段 ≤ 75 字节",
  foldLine("SUMMARY:" + "很长的中文名".repeat(20))
    .split("\r\n")
    .every((l) => enc.encode(l).length <= 75)
);
check("issueEvents 跳过空日期（pay_date=null 无缴款事件）", issueEvents({
  code: "x",
  name: "x",
  type: "新股",
  apply_date: "2026-12-17",
  pay_date: null,
  list_date: "2026-12-20",
}).length === 2);

// ── 2. 提醒分组 ─────────────────────────────────────────
console.log("\n[2] 提醒分组");

const r1612 = remindersFor(issues, "2026-12-16");
check(
  "2026-12-16：今日含 申购 羲禾科技",
  r1612.today.some((it) => it.kind === "apply" && it.issue.name === "羲禾科技")
);
check("2026-12-16：明日为空", r1612.tomorrow.length === 0);

const r1712 = remindersFor(issues, "2026-12-17");
check("2026-12-17：今日为空", r1712.today.length === 0);
check(
  "2026-12-17：明日含 缴款 羲禾科技",
  r1712.tomorrow.some((it) => it.kind === "pay" && it.issue.name === "羲禾科技")
);

check("shiftDay 跨月", shiftDay("2026-01-31", 1) === "2026-02-01");
check("shiftDay 跨年", shiftDay("2026-12-31", 1) === "2027-01-01");
check(
  "提醒排序：申购在缴款前",
  (() => {
    const items = remindersFor(
      [{ code: "1", name: "A", type: "新股", apply_date: "2026-12-31", pay_date: "2026-12-31", list_date: null }],
      "2026-12-31"
    ).today;
    return items.length === 2 && items[0].kind === "apply" && items[1].kind === "pay";
  })()
);

// ── 3. 弃购计数 ─────────────────────────────────────────
console.log("\n[3] 弃购计数");

const now = Date.now();
const day = 24 * 60 * 60 * 1000;
const within = abandonCountWithinWindow([now, now - 100 * day, now - 400 * day], now);
check("12 个月内计数（排除 400 天前）", within === 2, `=${within}`);

check(
  "parseAbandonTimes 损坏输入回退空数组",
  parseAbandonTimes("not-json").length === 0 && parseAbandonTimes(null).length === 0
);
const parsed = parseAbandonTimes("[123,456,0,-1,\"x\"]");
check("parseAbandonTimes 过滤非正整数", parsed.length === 2 && parsed[0] === 123 && parsed[1] === 456);

check("ABANDON_LIMIT == 3", ABANDON_LIMIT === 3);
check("fundedKey 按代码区分", fundedKey("a") !== fundedKey("b"));

// ── 汇总 ────────────────────────────────────────────────
console.log("\n" + (failed === 0 ? "✅ 全部通过" : `❌ ${failed} 项失败`));
process.exit(failed === 0 ? 0 : 1);