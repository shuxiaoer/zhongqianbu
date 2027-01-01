# ============================================================================
# 打新日历 · 自托管容器
#
# 一条命令启动（在仓库根目录执行）：
#     docker compose up --build
# 然后浏览器打开 http://localhost:8000
#
# 单一暴露端口：8000（容器内），由 docker-compose.yml 映射到宿主机 8000。
# 架构：stage 1 用 node 构建前端静态产物，stage 2 用 python 安装 akshare + pandas，
# 启动时抓一次数据、之后每 REFRESH_HOURS 小时定时刷新，再用 python -m http.server
# 静态服务 web/dist。不依赖 data/serve.py 的 /refresh 端点，也不占用 8080。
# ============================================================================

# ---- stage 1：构建前端静态产物 ----
FROM node:22-alpine AS web-build
WORKDIR /src
# 先装依赖（利用 layer cache），再拷源码
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# ---- stage 2：python 运行时（抓数据 + 静态服务）----
FROM python:3.12-slim AS runtime
WORKDIR /app

# akshare 1.18.83 是 data/fetch_calendar.py 已验证的版本（stock_ipo_ths / bond_zh_cov
# 两个接口在该版本可用，见脚本顶部注释）。pandas 由 akshare 引入并显式安装。
# --default-timeout 提高慢网下从 PyPI 下载大 wheel（numpy/pandas）的读超时，避免中途超时失败。
RUN pip install --no-cache-dir --default-timeout=120 "akshare==1.18.83" pandas

# 只拷运行所需文件：数据抓取脚本 + 已构建前端产物 + 已提交的 calendar.json 种子
COPY data/fetch_calendar.py /app/data/fetch_calendar.py
COPY --from=web-build /src/dist /app/web/dist
COPY web/public/calendar.json /app/web/public/calendar.json
COPY docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod +x /app/docker-entrypoint.sh

# 运行时可用环境变量覆盖
ENV PORT=8000 \
    REFRESH_HOURS=6

EXPOSE 8000

CMD ["/app/docker-entrypoint.sh"]
