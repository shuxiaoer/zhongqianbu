import { useMemo, useState } from "react";
import type { Issue } from "../types";
import { fmtInt, fmtMdCn, fmtWan } from "../lib/format";
import {
  ACCOUNTS_KEY,
  PERMISSION_KEYS,
  eligibilityOf,
  genAccountId,
  lotTotalsFor,
  marketLotsAcross,
  parseAccounts,
  serializeAccounts,
  totalLotsAcross,
  upcomingIssues,
  type Account,
  type AccountPermissions,
  type EligibilityStatus,
  type PermissionKey,
} from "../lib/accounts";

interface AccountsViewProps {
  issues: Issue[];
  todayKey: string;
}

function readAccounts(): Account[] {
  try {
    return parseAccounts(localStorage.getItem(ACCOUNTS_KEY));
  } catch {
    return [];
  }
}

function persist(accounts: readonly Account[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, serializeAccounts(accounts));
  } catch {
    // 隐私模式等场景 localStorage 不可用，忽略持久化失败。
  }
}

function parseWan(s: string): number {
  const n = Number.parseFloat(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

const EMPTY_PERMS: AccountPermissions = { 创业板: false, 科创板: false, 北交所: false, 可转债: false };

export function AccountsView({ issues, todayKey }: AccountsViewProps) {
  const [accounts, setAccounts] = useState<Account[]>(() => readAccounts());
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [hu, setHu] = useState("30");
  const [shen, setShen] = useState("30");
  const [perms, setPerms] = useState<AccountPermissions>({ ...EMPTY_PERMS, 创业板: true });

  const upcoming = useMemo(() => upcomingIssues(issues, todayKey), [issues, todayKey]);
  const totals = useMemo(() => lotTotalsFor(accounts), [accounts]);
  const grand = useMemo(() => totalLotsAcross(accounts), [accounts]);
  const byMarket = useMemo(() => marketLotsAcross(accounts), [accounts]);

  const save = (next: Account[]) => {
    setAccounts(next);
    persist(next);
  };

  const addAccount = () => {
    if (name.trim().length === 0) return;
    const acct: Account = {
      id: genAccountId(),
      name: name.trim(),
      huWan: parseWan(hu),
      shenWan: parseWan(shen),
      permissions: { ...perms },
    };
    save([...accounts, acct]);
    setName("");
    setHu("30");
    setShen("30");
    setPerms({ ...EMPTY_PERMS, 创业板: true });
    setShowForm(false);
  };

  const removeAccount = (id: string) => save(accounts.filter((a) => a.id !== id));

  const togglePerm = (id: string, k: PermissionKey) =>
    save(
      accounts.map((a) =>
        a.id === id ? { ...a, permissions: { ...a.permissions, [k]: !a.permissions[k] } } : a
      )
    );

  const toggleFormPerm = (k: PermissionKey) => setPerms((p) => ({ ...p, [k]: !p[k] }));

  return (
    <div className="panel">
      <h2 className="panel-title">多账户</h2>
      <p className="panel-sub">添加多个账户（沪深市值 + 板块权限），一键看清各账户的申购资格与总配号。</p>

      <section className="panel-section">
        <h3 className="section-title">总配号</h3>
        <div className="acct-total">
          <div className="acct-total-main">
            <span className="acct-total-num">{fmtInt(grand)}</span>
            <span className="acct-total-unit">配号</span>
          </div>
          <span className="acct-total-sub">
            沪 {fmtInt(byMarket.hu)} + 深 {fmtInt(byMarket.shen)}
          </span>
        </div>
        <p className="panel-note">全部账户合计：每 5000 元日均市值 = 1 个配号（500 股），沪打沪、深打深。</p>
      </section>

      <section className="panel-section">
        <h3 className="section-title">账户（{accounts.length}）</h3>
        {accounts.length === 0 ? (
          <div className="empty">还没有账户，点下方「添加账户」开始。</div>
        ) : (
          <ul className="acct-list">
            {accounts.map((acct) => {
              const t = totals.find((x) => x.account.id === acct.id);
              return (
                <li key={acct.id} className="acct-card">
                  <header className="acct-head">
                    <span className="acct-name">{acct.name}</span>
                    <button
                      type="button"
                      className="acct-remove"
                      aria-label={`删除账户 ${acct.name}`}
                      onClick={() => removeAccount(acct.id)}
                    >
                      删除
                    </button>
                  </header>
                  <div className="acct-meta">
                    <span>沪 {fmtWan(acct.huWan)}</span>
                    <span>深 {fmtWan(acct.shenWan)}</span>
                    <span>配号 {fmtInt(t?.totalLots ?? 0)}</span>
                  </div>
                  <div className="acct-perms" role="group" aria-label={`${acct.name} 权限`}>
                    {PERMISSION_KEYS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        className={`perm-chip ${acct.permissions[k] ? "perm-chip--on" : ""}`}
                        onClick={() => togglePerm(acct.id, k)}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                  <ul className="acct-elig">
                    {upcoming.map((issue) => {
                      const e = eligibilityOf(acct, issue);
                      return (
                        <li key={issue.code} className="elig-row">
                          <span className="elig-main">
                            <span className="elig-name">{issue.name}</span>
                            <span className="elig-meta">
                              {fmtMdCn(issue.apply_date)} 申购 · {issue.board}
                            </span>
                          </span>
                          <EligBadge status={e.status} title={e.detail} />
                        </li>
                      );
                    })}
                  </ul>
                  {upcoming.length === 0 && <div className="empty">近期暂无标的</div>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {showForm ? (
        <section className="panel-section acct-form">
          <h3 className="section-title">添加账户</h3>
          <label className="field">
            <span className="field-label">账户名称</span>
            <span className="field-control">
              <input
                type="text"
                value={name}
                placeholder="如：我 / 家人"
                onChange={(e) => setName(e.target.value)}
              />
            </span>
          </label>
          <div className="helper-inputs">
            <label className="field">
              <span className="field-label">沪市日均市值</span>
              <span className="field-control">
                <input
                  type="number"
                  min="0"
                  inputMode="decimal"
                  value={hu}
                  onChange={(e) => setHu(e.target.value)}
                />
                <span className="field-unit">万元</span>
              </span>
            </label>
            <label className="field">
              <span className="field-label">深市日均市值</span>
              <span className="field-control">
                <input
                  type="number"
                  min="0"
                  inputMode="decimal"
                  value={shen}
                  onChange={(e) => setShen(e.target.value)}
                />
                <span className="field-unit">万元</span>
              </span>
            </label>
          </div>
          <div className="perm-checks" role="group" aria-label="已开通权限">
            {PERMISSION_KEYS.map((k) => (
              <label key={k} className="perm-check">
                <input type="checkbox" checked={perms[k]} onChange={() => toggleFormPerm(k)} />
                <span className="perm-check-text">{k}</span>
              </label>
            ))}
          </div>
          <div className="acct-form-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={addAccount}
              disabled={name.trim().length === 0}
            >
              添加
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setShowForm(false)}>
              取消
            </button>
          </div>
        </section>
      ) : (
        <button type="button" className="btn btn--ghost acct-add" onClick={() => setShowForm(true)}>
          + 添加账户
        </button>
      )}
    </div>
  );
}

const ELIG_CLASS: Record<EligibilityStatus, string> = {
  顶格申购: "badge badge--ok",
  可申购: "badge badge--warn",
  市值不足: "badge badge--muted",
  权限不符: "badge badge--danger",
};

function EligBadge({ status, title }: { status: EligibilityStatus; title: string }) {
  return (
    <span className={ELIG_CLASS[status]} title={title}>
      {status}
    </span>
  );
}