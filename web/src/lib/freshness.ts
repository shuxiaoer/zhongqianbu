// 数据新鲜度（深度化 P11）：判断 calendar.json 距今多久，提示用户数据是否过时。
// 口径：fetch_calendar.py 产出的 generated_at（ISO）与今天比较；纯函数，可跨端复用。

/** 数据新鲜度 */
export interface DataFreshness {
  /** 数据生成日（YYYY-MM-DD，解析失败为 null） */
  generatedDate: string | null;
  /** 距今天数（数据生成日 → 今天；解析失败为 null） */
  ageDays: number | null;
  /** 状态：fresh（≤1 天）/ stale（>1 天）/ unknown（无法解析） */
  status: "fresh" | "stale" | "unknown";
  /** 面向用户的一句话 */
  advice: string;
}

/** 解析 ISO 时间戳为 YYYY-MM-DD（本地历法）；失败返回 null */
function isoToDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  // 取前 10 个字符（YYYY-MM-DD）
  const head = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(head)) return null;
  return head;
}

/** 两个日期相差天数（YYYY-MM-DD，本地历法） */
function daysBetween(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = toKey.split("-").map(Number);
  const from = new Date(fy, fm - 1, fd);
  const to = new Date(ty, tm - 1, td);
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

/** 数据新鲜度：给定 generated_at（ISO）与今天，算状态与建议。 */
export function dataFreshness(generatedAt: string | null | undefined, todayKey: string): DataFreshness {
  const generatedDate = isoToDate(generatedAt);
  if (generatedDate === null) {
    return {
      generatedDate: null,
      ageDays: null,
      status: "unknown",
      advice: "数据生成时间未知，建议刷新。",
    };
  }
  const ageDays = daysBetween(generatedDate, todayKey);
  if (ageDays <= 1) {
    return {
      generatedDate,
      ageDays,
      status: "fresh",
      advice: `数据更新于 ${generatedDate}（${ageDays} 天前），已是最新。`,
    };
  }
  return {
    generatedDate,
    ageDays,
    status: "stale",
    advice: `数据更新于 ${generatedDate}（已 ${ageDays} 天），建议刷新以获取最新打新日历。`,
  };
}
