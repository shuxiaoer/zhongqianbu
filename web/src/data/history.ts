// 历史收益数据（PRD §3.3 公开统计口径，仅作产品展示参考，不构成投资建议）。
// 首日涨幅均值的「≈」已省略；破发率为区间时取中值并保留原文标注。

export interface YearStat {
  year: string;
  firstDayPct: number | null;
  breakPct: number | null;
  breakNote: string | null;
}

export const IPO_YEARS: readonly YearStat[] = [
  { year: "2021", firstDayPct: 164, breakPct: 3, breakNote: "≈3%" },
  { year: "2022", firstDayPct: 30.6, breakPct: 28, breakNote: "≈28%（118/424）" },
  { year: "2023", firstDayPct: 66.9, breakPct: 18.5, breakNote: "≈16–21%" },
  { year: "2024", firstDayPct: 252.8, breakPct: 1.5, breakNote: "≈1–2%" },
  { year: "2025", firstDayPct: 259.3, breakPct: 0, breakNote: "≈0%" },
  { year: "2026YTD", firstDayPct: 262.5, breakPct: 0, breakNote: "≈0%" },
];

export const BOND_YEARS: readonly YearStat[] = [
  { year: "2018", firstDayPct: 2.4, breakPct: 53, breakNote: "41/77（53%）" },
  { year: "2022", firstDayPct: 29.7, breakPct: null, breakNote: "1（齐鲁转债）" },
  { year: "2023", firstDayPct: 33.7, breakPct: 0, breakNote: "≈0" },
  { year: "2024", firstDayPct: 24.1, breakPct: 0, breakNote: "≈0" },
  { year: "2025", firstDayPct: 38, breakPct: 0, breakNote: "0" },
  { year: "2026YTD", firstDayPct: 52.95, breakPct: 0, breakNote: "0" },
];

export interface LotteryRate {
  label: string;
  value: string;
}

export const LOTTERY_RATES: readonly LotteryRate[] = [
  { label: "新股中签率（中位数）", value: "0.02%–0.04%" },
  { label: "新债中签率", value: "0.003%–0.009%" },
];