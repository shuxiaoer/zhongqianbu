// 破发预警：基于板块 + 市盈率是否缺失 + PRD §3.3 历史破发率的结构化信号。
// 口径严格取自 PRD §3.3，不编造逐板块破发率；本提示为相对排序，非预测。
import type { Issue } from "../types";

export type BreakRiskLevel = "低" | "中" | "高";

export interface BreakRisk {
  level: BreakRiskLevel;
  /** 构成该级别的数据背书理由（面向用户，含 PRD §3.3 数字） */
  reasons: string[];
  /** 板块背景（PRD §3.3 结构口径） */
  boardNote: string;
}

/** 新股 2025/2026 首日破发率 + 历史峰值（PRD §3.3） */
const IPO_BREAK_NOTE = "新股 2025/2026 首日破发率 ≈0%（历史峰值 2022 ≈28%）";

export function breakRiskFor(issue: Issue): BreakRisk {
  if (issue.type === "新债") {
    return {
      level: "低",
      reasons: ["可转债 2025–2026 破发 0 只"],
      boardNote: "信用申购，历史破发率显著低于新股",
    };
  }

  const signals: string[] = [];

  // 板块信号：北交所波动更大（PRD §3.3）
  if (issue.board === "北交所") {
    signals.push("北交所首日波动更大");
  }

  // 估值信号：创业板/科创板允许未盈利上市，无市盈率 → 估值不确定性
  if (issue.pe == null && (issue.board === "创业板" || issue.board === "科创板")) {
    signals.push("市盈率未披露（可能未盈利）");
  }

  const level: BreakRiskLevel = signals.length >= 2 ? "高" : signals.length === 1 ? "中" : "低";

  return {
    level,
    reasons: [IPO_BREAK_NOTE, ...signals],
    boardNote: boardContext(issue),
  };
}

function boardContext(issue: Issue): string {
  switch (issue.board) {
    case "北交所":
      return "北交所波动更大（PRD §3.3）";
    case "创业板":
    case "科创板":
      return "创业板/科创板首日涨幅高于主板（PRD §3.3）";
    case "可转债":
      return "信用申购（PRD §3.2）";
    default:
      return "主板首日涨幅相对较低（PRD §3.3）";
  }
}
