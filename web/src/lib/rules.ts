// 三套规则速查（深度化 P6）：新股(市值)/新债(信用)/北交所(现金)差异。
// 口径：PRD §3.1–3.3 + 权限门槛（痛点 11）+ 北交所规则切换提示。
// 静态内容模块，三端共用同一份数据，保证渲染一致。

/** 一条规则要点 */
export interface RuleItem {
  label: string;
  value: string;
}

/** 一套规则（新股/新债/北交所之一） */
export interface RuleSet {
  /** 规则类型标识 */
  id: "ipo" | "bond" | "bse";
  /** 显示名 */
  title: string;
  /** 一句话副标题 */
  subtitle: string;
  /** 申购方式标签 */
  mode: "市值配售" | "信用申购" | "现金申购";
  /** 权限门槛 */
  permission: string;
  /** 规则要点 */
  items: RuleItem[];
  /** 特别提示（如规则将变） */
  note: string | null;
}

/** 三套规则速查数据 */
export const RULE_SETS: readonly RuleSet[] = [
  {
    id: "ipo",
    title: "新股（沪深）",
    subtitle: "市值配售，中签后缴款",
    mode: "市值配售",
    permission: "创业板 10 万 / 科创板 50 万（沪深主板无资产门槛）",
    items: [
      { label: "市值要求", value: "T-2 前 20 个交易日日均市值 ≥ 1 万；沪深分开计算，沪打沪、深打深" },
      { label: "申购单位", value: "沪市每 1 万元市值 → 1000 股（主板）/ 500 股（科创板）；深市每 1 万元 → 500 股" },
      { label: "预缴资金", value: "无需预缴，中签后再缴款" },
      { label: "中签缴款", value: "T+2 日 16:00 前备足资金，逾期视为弃购" },
    ],
    note: null,
  },
  {
    id: "bond",
    title: "新债（可转债）",
    subtitle: "信用申购，零市值零预缴",
    mode: "信用申购",
    permission: "转债 10 万 + 24 个月经验（部分券商放宽）",
    items: [
      { label: "市值要求", value: "无（信用申购，人人可参与）" },
      { label: "申购单位", value: "顶格申购（通常 100 万 / 1000 张）" },
      { label: "预缴资金", value: "无需预缴，中签后再缴款" },
      { label: "首日涨跌幅", value: "+57.3% / −43.3%；次日起 ±20%" },
    ],
    note: "「零门槛」误导新手：信用申购无需市值，但仍需开通转债权限。",
  },
  {
    id: "bse",
    title: "北交所",
    subtitle: "全额现金申购，规则将变",
    mode: "现金申购",
    permission: "北交所 50 万 + 2 年经验",
    items: [
      { label: "申购方式", value: "全额现金申购（非市值配售），现金冻结至解冻日" },
      { label: "中签单位", value: "每签 100 股" },
      { label: "资金门槛", value: "顶格需大额现金（均值约 680 万），资金占用显著" },
      { label: "解冻", value: "未中签部分 T+2 起解冻" },
    ],
    note: "⚠️ 规则将变：证监会 2026-10 已宣布「稳妥实施北交所新股市值配售」，截至 2026-12 仍为现金预缴、无细则无时间表——本应用兼容两套规则并提示切换。",
  },
];
