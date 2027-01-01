import type { Issue } from "../types";
import { buildIcs } from "../lib/ics";

interface IcsExportButtonProps {
  issues: Issue[];
}

/** 生成并下载 .ics 日历（含全部申购/缴款/上市事件） */
export function IcsExportButton({ issues }: IcsExportButtonProps) {
  const onClick = () => {
    const ics = buildIcs(issues);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "daxin-calendar.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <button type="button" className="ics-btn" onClick={onClick}>
      导出 .ics 日历
    </button>
  );
}