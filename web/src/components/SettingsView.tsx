import { useState } from "react";
import {
  ABANDON_LIMIT,
  ABANDON_TIMES_KEY,
  abandonCountWithinWindow,
  parseAbandonTimes,
} from "../lib/payment";

function readTimes(): number[] {
  try {
    return parseAbandonTimes(localStorage.getItem(ABANDON_TIMES_KEY));
  } catch {
    return [];
  }
}

/** 设置面板：弃购计数器（12 个月内 N/3） */
export function SettingsView() {
  const [times, setTimes] = useState<number[]>(() => readTimes());

  const count = abandonCountWithinWindow(times, Date.now());
  const atLimit = count >= ABANDON_LIMIT;

  const increment = () => {
    const next = [...times, Date.now()];
    setTimes(next);
    try {
      localStorage.setItem(ABANDON_TIMES_KEY, JSON.stringify(next));
    } catch {
      // 隐私模式等场景 localStorage 不可用，忽略持久化失败。
    }
  };

  const reset = () => {
    setTimes([]);
    try {
      localStorage.removeItem(ABANDON_TIMES_KEY);
    } catch {
      // 同上。
    }
  };

  return (
    <div className="panel">
      <h2 className="panel-title">设置</h2>
      <p className="panel-sub">缴款与弃购的个性化提醒，保存在本机浏览器，不上传。</p>

      <section className="panel-section">
        <h3 className="section-title">弃购计数器</h3>
        <div className={`abandon-count${atLimit ? " abandon-count--limit" : ""}`}>
          <span className="abandon-num">
            12 个月内已弃购 {count}/{ABANDON_LIMIT}
          </span>
        </div>
        <div className="abandon-actions">
          <button type="button" className="btn btn--primary" onClick={increment}>
            记一次弃购
          </button>
          {count > 0 && (
            <button type="button" className="btn btn--ghost" onClick={reset}>
              清零
            </button>
          )}
        </div>
        <p className="panel-note">
          弃购规则：连续 12 个月内累计 {ABANDON_LIMIT} 次中签放弃缴款，将被限制打新 180 天。本计数器仅作提醒，不接入券商系统。
        </p>
        {atLimit && <p className="abandon-warn">已达 {ABANDON_LIMIT} 次上限，请留意 180 天限制。</p>}
      </section>
    </div>
  );
}