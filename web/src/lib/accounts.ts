// 多账户视图核心逻辑（纯函数，无 React 依赖，可跨端复用）。
// 规则口径：PRD §2.4（痛点 9 多账户 / 痛点 11 权限门槛）+ §3.1 市值配售 + §3.2 信用申购。
import type { Issue } from "../types";
import { lotsForMarket, marketOf, MIN_MARKET_VALUE_WAN } from "./marketValue";

/** 板块交易权限（各账户各自开通）。true = 已开通。 */
export interface AccountPermissions {
  创业板: boolean;
  科创板: boolean;
  北交所: boolean;
  可转债: boolean;
}

export type PermissionKey = keyof AccountPermissions;

export const PERMISSION_KEYS: readonly PermissionKey[] = ["创业板", "科创板", "北交所", "可转债"];

/** 一个打新账户。市值单位为「万元」（日均市值）。 */
export interface Account {
  id: string;
  name: string;
  huWan: number;
  shenWan: number;
  permissions: AccountPermissions;
}

/** localStorage 键：账户列表 */
export const ACCOUNTS_KEY = "daxin:accounts";

/** 生成账户 id（仅本地标识，不依赖 crypto） */
export function genAccountId(): string {
  return `acct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** 该标的所需的交易权限；主板（沪/深）无需额外权限，返回 null。 */
export function requiredPermission(issue: Issue): PermissionKey | null {
  if (issue.type === "新债") return "可转债";
  if (issue.board === "创业板") return "创业板";
  if (issue.board === "科创板") return "科创板";
  if (issue.board === "北交所") return "北交所";
  return null;
}

export type EligibilityStatus = "顶格申购" | "可申购" | "市值不足" | "权限不符";

export interface Eligibility {
  issue: Issue;
  status: EligibilityStatus;
  /** 面向用户的一句话解释 */
  detail: string;
}

/** 计算单个账户对单只标的的申购资格。 */
export function eligibilityOf(account: Account, issue: Issue): Eligibility {
  const perm = requiredPermission(issue);
  if (perm !== null && !account.permissions[perm]) {
    return { issue, status: "权限不符", detail: `缺「${perm}」权限` };
  }

  // 北交所：权限相符即全额现金申购，无市值要求（PRD §3.1）
  if (issue.board === "北交所") {
    return { issue, status: "可申购", detail: "全额现金申购（无市值要求）" };
  }
  // 可转债：信用申购，无市值要求（PRD §3.2）
  if (issue.type === "新债") {
    return { issue, status: "可申购", detail: "信用申购（无需市值）" };
  }

  // 沪深新股市值配售
  const market = marketOf(issue);
  if (market === null) {
    return { issue, status: "市值不足", detail: "无法确定沪深口径" };
  }
  const valueWan = market === "沪" ? account.huWan : account.shenWan;
  if (valueWan < MIN_MARKET_VALUE_WAN) {
    return {
      issue,
      status: "市值不足",
      detail: `${market}市日均市值不足 ${MIN_MARKET_VALUE_WAN} 万元`,
    };
  }
  const top = issue.top_market_value_wan;
  if (top != null && valueWan >= top) {
    return {
      issue,
      status: "顶格申购",
      detail: `${market}市市值 ${fmtWan(valueWan)} ≥ 顶格 ${fmtWan(top)}`,
    };
  }
  if (top != null) {
    const gap = round1(Math.max(0, top - valueWan));
    return {
      issue,
      status: "可申购",
      detail: `${market}市市值可申购 · 距顶格差 ${fmtWan(gap)}`,
    };
  }
  return { issue, status: "可申购", detail: `${market}市市值可申购` };
}

/** 近期标的：申购日 ≥ todayKey（含新股/新债/北交所），按申购日升序。 */
export function upcomingIssues(issues: readonly Issue[], todayKey: string): Issue[] {
  return issues
    .filter((i) => i.apply_date >= todayKey)
    .sort((a, b) => a.apply_date.localeCompare(b.apply_date));
}

export interface AccountLotTotals {
  account: Account;
  huLots: number;
  shenLots: number;
  totalLots: number;
}

/** 每个账户的沪/深配号数与合计 */
export function lotTotalsFor(accounts: readonly Account[]): AccountLotTotals[] {
  return accounts.map((a) => {
    const hu = lotsForMarket("沪", a.huWan).lots;
    const shen = lotsForMarket("深", a.shenWan).lots;
    return { account: a, huLots: hu, shenLots: shen, totalLots: hu + shen };
  });
}

/** 全部账户配号总数（沪 + 深） */
export function totalLotsAcross(accounts: readonly Account[]): number {
  return lotTotalsFor(accounts).reduce((sum, x) => sum + x.totalLots, 0);
}

/** 全部账户沪/深配号分别合计 */
export function marketLotsAcross(accounts: readonly Account[]): { hu: number; shen: number } {
  return lotTotalsFor(accounts).reduce(
    (acc, x) => ({ hu: acc.hu + x.huLots, shen: acc.shen + x.shenLots }),
    { hu: 0, shen: 0 }
  );
}

// ---- 持久化 ----

function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number.parseFloat(String(v));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
}

function normalizeAccount(raw: Record<string, unknown>): Account | null {
  const name = typeof raw["name"] === "string" ? raw["name"].trim() : "";
  if (name.length === 0) return null;
  const permissions: AccountPermissions = { 创业板: false, 科创板: false, 北交所: false, 可转债: false };
  const p = raw["permissions"];
  if (p != null && typeof p === "object" && !Array.isArray(p)) {
    const permObj = p as Record<string, unknown>;
    for (const k of PERMISSION_KEYS) {
      if (permObj[k] === true) permissions[k] = true;
    }
  }
  const id = typeof raw["id"] === "string" && raw["id"].length > 0 ? raw["id"] : genAccountId();
  return { id, name, huWan: num(raw["huWan"]), shenWan: num(raw["shenWan"]), permissions };
}

/** 解析存储的账户列表；缺失/损坏回退空数组。 */
export function parseAccounts(raw: string | null): Account[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v
      .filter((a): a is Record<string, unknown> => a != null && typeof a === "object")
      .map(normalizeAccount)
      .filter((a): a is Account => a !== null);
  } catch {
    return [];
  }
}

/** 序列化账户列表（供 localStorage） */
export function serializeAccounts(accounts: readonly Account[]): string {
  return JSON.stringify(accounts);
}

function fmtWan(v: number): string {
  return `${round1(v)} 万`;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
