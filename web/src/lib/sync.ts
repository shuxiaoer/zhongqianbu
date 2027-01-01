// 数据同步合并（深度化 P14）：远程 calendar.json 与打包 calendar.json 取更新者。
// 口径：比较 generated_at（ISO 时间戳）；时间相同取 issue 多的；解析失败用打包兜底。
// 纯函数，可跨端复用；远程抓取是各端 I/O 薄壳，核心合并逻辑在此锁定。
import type { CalendarData } from "../types";

/** 同步结果 */
export interface SyncResult {
  /** 采用的数据源 */
  chosen: "remote" | "bundled";
  /** 采用的日历 */
  calendar: CalendarData;
  /** 面向用户的一句话 */
  reason: string;
}

/** 解析 ISO 时间戳为毫秒；失败返回 null */
function isoTime(s: string | null | undefined): number | null {
  if (!s) return null;
  const t = Date.parse(s);
  return isNaN(t) ? null : t;
}

/** 合并：远程与打包取更新者（时间相同取 issue 多者；远程无效用打包兜底）。 */
export function pickFresherCalendar(bundled: CalendarData, remote: CalendarData): SyncResult {
  const bt = isoTime(bundled.generated_at);
  const rt = isoTime(remote.generated_at);

  if (rt == null) {
    return { chosen: "bundled", calendar: bundled, reason: "远程数据时间无效，用打包数据。" };
  }
  if (bt == null) {
    return { chosen: "remote", calendar: remote, reason: "打包数据时间无效，用远程数据。" };
  }
  if (rt > bt) {
    return { chosen: "remote", calendar: remote, reason: "远程数据更新，已采用。" };
  }
  if (bt > rt) {
    return { chosen: "bundled", calendar: bundled, reason: "打包数据更新，用打包数据。" };
  }
  // 时间相同
  if (remote.issues.length > bundled.issues.length) {
    return { chosen: "remote", calendar: remote, reason: "时间相同，远程数据更多，已采用。" };
  }
  return { chosen: "bundled", calendar: bundled, reason: "时间相同，用打包数据。" };
}
