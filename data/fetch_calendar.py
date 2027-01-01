#!/usr/bin/env python3
"""打新日历（新股 / 新债）数据采集与规范化。

从 akshare 抓取 A 股打新数据，normalize 成统一 JSON schema，写入
`web/public/calendar.json`（供前端静态读取）。

数据源
------
- 新股：`akshare.stock_ipo_ths`（同花顺"新股申购与中签"一览，18 列）。
- 新债：`akshare.bond_zh_cov`（东方财富 RPT_BOND_CB_LIST，可转债数据）。

  ⚠️ 任务书里点名的 `bond_cb_list_em` / `bond_cb_list_ths` 在 akshare 1.18.83
  中已不存在（2024–2026 akshare 接口大规模改名/下线，见 PRD §8 风险）。
  `bond_zh_cov()` 是当前版本对同一份东方财富 `RPT_BOND_CB_LIST` 报表的封装
  （源码内 `reportName: "RPT_BOND_CB_LIST"`），故作为新债主源。

日期处理
--------
- akshare 的"申购日期/中签缴款日期/上市日期"可能是缺年份的 `MM-DD 周X` 或
  `MM-DD`，也可能是完整 `YYYY-MM-DD`。对缺年份的日期用"距今天最近的同月日"
  规则推断年份（跨年亦然：1 月的 `12-23` 推断为上一年的 12-23）。
- `-` / 空串 / NaN / NaT 一律当作 null。

用法
----
    python3 data/fetch_calendar.py
"""

from __future__ import annotations

import json
import logging
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path

import pandas as pd

import akshare as ak

# 输出路径：始终写到 <repo>/web/public/calendar.json（相对脚本自身定位，不受 cwd 影响）
OUTPUT_PATH = Path(__file__).resolve().parent.parent / "web" / "public" / "calendar.json"

# 采"最近 N 天 + 全部未来"的申购节奏窗口；更早的旧债/旧股不进入日历
LOOKBACK_DAYS = 90

# 可转债交易所发行面值恒为 100 元（akshare bond_zh_cov 不单独回传发行价）
CONVERTIBLE_BOND_PAR_VALUE = 100.0

# 板块基准首日涨幅区间（%）。口径：PRD §3.3 历史首日涨幅 + 任务书板块均值。
# 新债为任务书明确的 30–50%；新股各板块取 ~X% 作为中值、±25% 相对浮动带（取整）。
# 用途：尚未定价的未来新股无法计算单签期望收益（无发行价/打新收益），
# 用板块历史首日涨幅区间给出一条可解释的「预期涨幅区间」信号，落库为
# expected_return_low / expected_return_high（百分比点数，如 260 表示 260%）。
BOARD_FIRST_DAY_RANGE_PCT: dict[str, tuple[int, int]] = {
    "主板": (150, 250),    # ~200%
    "创业板": (260, 440),  # ~350%
    "科创板": (300, 500),  # ~400%
    "北交所": (150, 250),  # ~200%
    "新债": (30, 50),      # 30–50%
}

_WEEKDAY_RE = re.compile(r"周[一二三四五六日天]")
_NULL_TOKENS = {"", "-", "--", "None", "none", "null", "nan", "NaN", "NAN", "NaT", "nat"}


def parse_number(value) -> float | None:
    """把 akshare 的数值字段解析成 float，无法解析（"-"、NaN、空）返回 None。"""
    if value is None:
        return None
    if isinstance(value, float) and value != value:  # NaN
        return None
    s = str(value).strip()
    if s in _NULL_TOKENS:
        return None
    s = s.replace(",", "").replace("%", "").replace("元", "").strip()
    try:
        return float(s)
    except (ValueError, TypeError):
        return None


def _infer_yearless(month: int, day: int, today: date) -> str | None:
    """缺年份的月日 → 距今天最近的一个合法日期（跨年自动校正）。"""
    best: date | None = None
    for year in (today.year - 1, today.year, today.year + 1):
        try:
            candidate = date(year, month, day)
        except ValueError:
            continue
        if best is None or abs((candidate - today).days) < abs((best - today).days):
            best = candidate
    return best.isoformat() if best else None


def parse_date(value, today: date) -> str | None:
    """解析 akshare 日期：完整 `YYYY-MM-DD` / 缺年份 `MM-DD[ 周X]` / `-`→None。"""
    if value is None:
        return None
    if isinstance(value, float) and value != value:  # NaN
        return None
    s = str(value).strip()
    if s in _NULL_TOKENS:
        return None
    s = _WEEKDAY_RE.sub("", s).strip()
    s = s.replace("/", "-").replace(".", "-").strip()
    if not s:
        return None
    for fmt in ("%Y-%m-%d", "%Y%m%d"):
        try:
            return datetime.strptime(s, fmt).date().isoformat()
        except ValueError:
            continue
    m = re.match(r"^(\d{1,2})-(\d{1,2})$", s)
    if m:
        return _infer_yearless(int(m.group(1)), int(m.group(2)), today)
    return None


def classify_board(code: str) -> str:
    """按代码前缀映射板块：60=沪主板, 688/689=科创板, 00=深主板, 300/301=创业板,
    8xx/920/43x=北交所。沪/深主板统一折叠为"主板"（与 schema 枚举一致）。"""
    c = str(code).strip()
    if c.startswith(("688", "689")):
        return "科创板"
    if c.startswith(("300", "301")):
        return "创业板"
    if c.startswith("60"):
        return "主板"
    if c.startswith("00"):
        return "主板"
    if c.startswith(("920", "43", "8")):
        return "北交所"
    return "主板"


def requirements_for(board: str, code: str) -> str:
    """按板块推导申购门槛说明（口径见 PRD §3.1/§3.2）。"""
    c = str(code).strip()
    if board == "新债":
        return "信用申购，无需市值"
    if board == "北交所":
        return "全额现金申购，需开通权限"
    if board == "科创板":
        return "沪市日均1万元市值；每5000元市值1个配号；需开通科创板权限"
    if board == "创业板":
        return "深市日均1万元市值；每5000元市值1个配号；需开通创业板权限"
    if board == "主板" and c.startswith("60"):
        return "沪市日均1万元市值；每5000元市值1个配号"
    return "深市日均1万元市值；每5000元市值1个配号"


def _rows(df: pd.DataFrame):
    """把 NaN/NaT 统一替换为 None 后逐行 yield dict，供下游解析。"""
    df = df.astype(object).where(pd.notnull(df), None)
    for _, row in df.iterrows():
        yield row.to_dict()


def normalize_ipo(row: dict, today: date) -> dict:
    code = str(row.get("股票代码") or "").strip()
    board = classify_board(code)
    name = str(row.get("股票简称") or "").strip() or code
    apply_date = parse_date(row.get("申购日期"), today)
    price = parse_number(row.get("发行价格"))
    pe = parse_number(row.get("发行市盈率"))
    win_rate_pct = parse_number(row.get("中签率（%）"))  # 源码列已带单位，值即百分数
    pay_date = parse_date(row.get("中签缴款日期"), today)
    list_date = parse_date(row.get("上市日期"), today)
    top_mv = parse_number(row.get("顶格申购需配市值（万元）"))
    est_profit = parse_number(row.get("打新收益（元）"))
    first_day_high = parse_number(row.get("首日最高涨幅"))  # "54.12%" -> 54.12
    # 期望收益 = 单签收益 × 中签概率（PRD §3.4 简化口径，不含配号数）
    expected_return = (
        round(est_profit * win_rate_pct / 100.0, 2)
        if (est_profit is not None and win_rate_pct is not None)
        else None
    )
    # 尚未定价（无发行价）的未来新股：给板块基准首日涨幅区间作为预期收益区间
    expected_return_low: int | None = None
    expected_return_high: int | None = None
    if price is None:
        rng = BOARD_FIRST_DAY_RANGE_PCT.get(board)
        if rng is not None:
            expected_return_low, expected_return_high = rng

    notes_bits = []
    apply_code = str(row.get("申购代码") or "").strip()
    if apply_code and apply_code != "-":
        notes_bits.append(f"申购代码:{apply_code}")
    industry_pe = parse_number(row.get("行业市盈率"))
    if industry_pe is not None:
        notes_bits.append(f"行业市盈率:{industry_pe}")

    return {
        "code": code,
        "name": name,
        "type": "新股",
        "board": board,
        "apply_date": apply_date,
        "price": price,
        "pe": pe,
        "win_rate_pct": win_rate_pct,
        "pay_date": pay_date,
        "list_date": list_date,
        "top_market_value_wan": top_mv,
        "est_profit_yuan": est_profit,
        "first_day_high_pct": first_day_high,
        "expected_return_yuan": expected_return,
        "expected_return_low": expected_return_low,
        "expected_return_high": expected_return_high,
        "requirements": requirements_for(board, code),
        "notes": "；".join(notes_bits),
    }


def normalize_bond(row: dict, today: date) -> dict:
    code = str(row.get("债券代码") or "").strip()
    name = str(row.get("债券简称") or "").strip() or code
    apply_date = parse_date(row.get("申购日期"), today)
    # bond_zh_cov 的"中签率"是比率（如 0.000868 = 0.0868%），统一换算成百分数
    win_rate_ratio = parse_number(row.get("中签率"))
    win_rate_pct = (
        round(win_rate_ratio * 100.0, 5) if win_rate_ratio is not None else None
    )
    list_date = parse_date(row.get("上市时间"), today)
    # bond_zh_cov 无"中签缴款日期"字段（可转债 T+2 缴款，此处留空，前端提示）
    pay_date = None

    notes_bits = []
    rating = str(row.get("信用评级") or "").strip()
    if rating and rating not in _NULL_TOKENS:
        notes_bits.append(f"信用评级:{rating}")
    stock_name = str(row.get("正股简称") or "").strip()
    if stock_name:
        notes_bits.append(f"正股:{stock_name}")
    scale = parse_number(row.get("发行规模"))
    if scale is not None:
        notes_bits.append(f"发行规模:{scale}亿")

    return {
        "code": code,
        "name": name,
        "type": "新债",
        "board": "新债",
        "apply_date": apply_date,
        "price": CONVERTIBLE_BOND_PAR_VALUE,
        "pe": None,
        "win_rate_pct": win_rate_pct,
        "pay_date": pay_date,
        "list_date": list_date,
        "top_market_value_wan": None,
        "est_profit_yuan": None,
        "first_day_high_pct": None,
        "expected_return_yuan": None,
        "expected_return_low": None,
        "expected_return_high": None,
        "requirements": requirements_for("新债", code),
        "notes": "；".join(notes_bits),
    }


def fetch_new_stocks(today: date) -> list[dict]:
    df = ak.stock_ipo_ths(symbol="全部A股")
    issues = []
    for row in _rows(df):
        issue = normalize_ipo(row, today)
        if issue["apply_date"] and (today - date.fromisoformat(issue["apply_date"])).days > LOOKBACK_DAYS:
            continue
        issues.append(issue)
    return issues


def fetch_new_bonds(today: date) -> list[dict]:
    df = ak.bond_zh_cov()
    issues = []
    for row in _rows(df):
        issue = normalize_bond(row, today)
        if issue["apply_date"] and (today - date.fromisoformat(issue["apply_date"])).days > LOOKBACK_DAYS:
            continue
        issues.append(issue)
    return issues


def main(argv: list[str]) -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    today = date.today()

    errors: list[str] = []
    new_stocks: list[dict] = []
    new_bonds: list[dict] = []

    try:
        new_stocks = fetch_new_stocks(today)
        logging.info("新股: %d 条", len(new_stocks))
    except Exception as exc:  # noqa: BLE001 - 采集失败须报告，不能虚构数据
        errors.append(f"stock_ipo_ths 失败: {exc!r}")
        logging.error(errors[-1])

    try:
        new_bonds = fetch_new_bonds(today)
        logging.info("新债: %d 条", len(new_bonds))
    except Exception as exc:  # noqa: BLE001
        errors.append(f"bond_zh_cov 失败: {exc!r}")
        logging.error(errors[-1])

    issues = sorted(
        new_stocks + new_bonds,
        key=lambda x: (x["apply_date"] is None, x["apply_date"] or ""),
    )

    if not issues:
        print("无有效数据：两个数据源均失败或返回空，未写入 calendar.json", file=sys.stderr)
        for err in errors:
            print("  " + err, file=sys.stderr)
        return 1

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source": "akshare",
        "issues": issues,
    }
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    valid_dates = sum(1 for i in issues if i["apply_date"])
    print(
        f"已写入 {OUTPUT_PATH}: 共 {len(issues)} 条 "
        f"(新股 {len(new_stocks)}，新债 {len(new_bonds)})，有效申购日期 {valid_dates} 条"
    )
    if errors:
        print("部分数据源失败（已忽略，仍写入幸存数据源）:")
        for err in errors:
            print("  " + err)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))