// 打新日历共享核心类型。
// 设计原则（对齐 PRD §5.1）：类型即数据契约，外部 JSON 在边界处归一化为这些类型，
// 下游组件只信任类型，不信任 any。字段可为 null 表示「未知/不适用」，而非空字符串。

export type IssueType = "新股" | "新债";

/** 列表筛选（品类） */
export type Filter = "全部" | IssueType;

export type BoardType =
  | "沪主板"
  | "深主板"
  | "创业板"
  | "科创板"
  | "北交所"
  | "可转债"
  | "其他";

/** 一条打新记录（新股 / 新债）。数值字段统一为 number | null，文本字段统一为 string | null。 */
export interface Issue {
  /** 申购代码 */
  code: string;
  /** 名称 */
  name: string;
  /** 品类：新股 / 新债 */
  type: IssueType;
  /** 板块 */
  board: BoardType | string;
  /** 申购日（YYYY-MM-DD） */
  apply_date: string;
  /** 发行价（元） */
  price: number | null;
  /** 发行市盈率（倍） */
  pe: number | null;
  /** 中签率（百分比数值，0.028 表示 0.028%） */
  win_rate_pct: number | null;
  /** 缴款日（YYYY-MM-DD，可为 null） */
  pay_date: string | null;
  /** 上市日（YYYY-MM-DD，可为 null） */
  list_date: string | null;
  /** 顶格申购需配市值（万元，可为 null，如信用申购/现金申购） */
  top_market_value_wan: number | null;
  /** 打新收益预估（元） */
  est_profit_yuan: number | null;
  /** 首日最高涨幅（%） */
  first_day_high_pct: number | null;
  /** 预期收益（元，中一签预估） */
  expected_return_yuan: number | null;
  /** 预期首日涨幅区间下限（百分比点数，未定价新股按板块基准估算） */
  expected_return_low: number | null;
  /** 预期首日涨幅区间上限（百分比点数，未定价新股按板块基准估算） */
  expected_return_high: number | null;
  /** 申购要求（文本） */
  requirements: string | null;
  /** 备注 */
  notes: string | null;
}

/** calendar.json 顶层结构 */
export interface CalendarData {
  generated_at: string;
  source: string;
  issues: Issue[];
}
