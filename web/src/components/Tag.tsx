import type { IssueType } from "../types";

/** 品类标签：新股（珊瑚红）/ 新债（青绿） */
export function TypeTag({ type }: { type: IssueType }) {
  const cls = type === "新股" ? "tag tag--ipo" : "tag tag--bond";
  return <span className={cls}>{type}</span>;
}