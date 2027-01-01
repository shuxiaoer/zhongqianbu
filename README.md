# 打新日历

A 股打新信息查询工具：新股 / 新债的申购、缴款、上市日历，一眼看清未来打新节奏。
Web PWA（React + Vite），数据来自 akshare（免费公开接口，无需任何 API key）。

> **免责声明**：本工具展示的数据来自公开网络接口（akshare），仅供信息参考，
> 不构成任何投资建议。打新有风险，申购需谨慎；请以交易所与券商官方公告为准。

## 快速开始（无需后端）

仓库已提交 `web/public/calendar.json`，首次运行无需联网、无需装 Python：

```bash
cd web
npm install
npm run dev
```

浏览器打开 Vite 提示的地址（默认 http://localhost:5173），看到的是已提交的日历数据。

## 快速开始（带实时数据）

```bash
git clone <仓库地址> && cd <仓库目录>
pip install akshare pandas
python3 data/fetch_calendar.py           # 抓最新数据 → web/public/calendar.json
cd web && npm install && npm run build   # 构建 → web/dist/（含 calendar.json）
cd .. && python3 -m http.server 8080 -d web/dist
```

浏览器打开 http://localhost:8080。抓取脚本默认用 `python3` 运行；如需指定解释器，
设环境变量 `PY`（`scripts/refresh.sh`、`data/serve.py`、`data/monitor.py` 均读 `${PY:-python3}`）。

## Docker 一条命令

```bash
docker compose up --build
```

打开 http://localhost:8000。容器启动时抓一次数据，之后每 6 小时自动刷新（`REFRESH_HOURS` 可改），
并静态服务 `web/dist`。不依赖 `data/serve.py` 的 `/refresh` 端点，也不占用 8080。

## 需要什么 API key？

**不需要。** 数据源 akshare 走公开免费接口，无 token、无密钥。整个项目不读取、不写入任何密钥或凭据。

## 数据是怎么进来的

```
akshare (stock_ipo_ths + bond_zh_cov)
        │  data/fetch_calendar.py 抓取并 normalize
        ▼
web/public/calendar.json   （已提交，离线也能看）
        │  npm run build（vite 复制进 dist），或 Docker 启动时定时刷新
        ▼
web/dist/calendar.json     （前端静态读取）
```

## 环境依赖

- **前端构建**：Node.js + npm（`web/`，Vite 6 + React 19）。
- **数据抓取**：Python 3 + akshare + pandas（`data/fetch_calendar.py`，已验证 akshare 1.18.83）。
