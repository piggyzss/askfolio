#!/usr/bin/env bash
# 一条命令启动本地开发环境：MongoDB + FastAPI + Next.js
#
#   ./scripts/dev.sh          只有本机能访问
#   ./scripts/dev.sh --lan    同一个 Wi-Fi 里的手机也能访问后端 (手机 App 开发时用, 见 apps/mobile/README.md)
#
# 两个服务的日志合并输出到当前终端，用 [api] / [web] 前缀区分。
# Ctrl+C 同时停掉后端和前端；MongoDB 容器继续在后台运行（它是数据库，没必要每次重启），
# 想停掉它：docker compose stop mongo

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# 后端监听哪个地址. 默认 127.0.0.1: 只有本机能连.
# --lan 换成 0.0.0.0: 局域网里的设备 (你的手机) 也能连. 开发环境不检查服务间密钥,
# 所以同一个 Wi-Fi 里的任何人都能冒充任何用户调后端: 只在自己家 / 自己的网络里用
API_HOST=127.0.0.1
if [ "${1:-}" = "--lan" ]; then
  API_HOST=0.0.0.0
fi

# 带颜色的前缀。awk 的 fflush() 保证日志逐行输出，而不是攒满缓冲区才吐出来
prefix() { awk -v p="$1" '{ print p " " $0; fflush() }'; }
API_TAG=$'\033[36m[api]\033[0m'
WEB_TAG=$'\033[35m[web]\033[0m'

# 1. Docker 必须先打开
if ! docker info >/dev/null 2>&1; then
  echo "✕ Docker 没有运行：先打开 Docker Desktop，等图标显示运行中再试" >&2
  exit 1
fi

# 前端依赖：clone 后第一次运行时自动安装。网页、桌面、手机和共享包是一个 pnpm 工作区，在仓库根装一次。
# 后端不用管：uv run 每次启动前都会按 uv.lock 自动同步 .venv
if [ ! -d node_modules ]; then
  echo "→ 首次运行，安装前端依赖"
  pnpm install --frozen-lockfile
fi

# 2. MongoDB：起容器，并等到它真正能响应 ping（容器启动 ≠ 数据库就绪）
echo "→ 启动 MongoDB"
docker compose up -d mongo >/dev/null
for _ in $(seq 1 30); do
  if docker exec askfolio-mongo mongosh --quiet --eval 'db.runCommand({ ping: 1 }).ok' >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
echo "✓ MongoDB 就绪  localhost:27017"

# 3. 后端和前端各自放进独立的进程组（set -m 开启作业控制，每个后台任务的组号 = 它的 PID）。
#    这样停止时 kill -- -PID 能连同孙进程一起结束：uv → uvicorn 的重载器 → worker 进程、
#    pnpm → node。只 kill 直接子进程的话，这些孙进程会留下来继续占着 8000 / 3001 端口。
set -m
cleanup() {
  trap - INT TERM EXIT
  echo
  echo "→ 停止后端和前端"
  for pid in "${API_PID:-}" "${WEB_PID:-}"; do
    [ -n "$pid" ] && kill -TERM -- "-$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
  echo "✓ 已停止（MongoDB 仍在后台运行）"
}
trap cleanup INT TERM EXIT

# 4. 后端和前端并行启动
#    PYTHONUNBUFFERED=1：Python 输出到管道时默认整块缓冲，不加这个日志会延迟很久才出现
(cd services/api && PYTHONUNBUFFERED=1 uv run uvicorn app.main:app --reload --host "$API_HOST" 2>&1 | prefix "$API_TAG") &
API_PID=$!
(cd apps/web && pnpm dev 2>&1 | prefix "$WEB_TAG") &
WEB_PID=$!

echo "✓ 后端  http://localhost:8000   （接口文档 /docs）"
echo "✓ 前端  http://localhost:3001"
if [ "$API_HOST" = 0.0.0.0 ]; then
  LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || true)"
  echo "✓ 局域网 后端 http://${LAN_IP:-<本机 IP>}:8000   手机 App：另开一个终端 cd apps/mobile && pnpm start"
fi
echo "  Ctrl+C 停止"
echo

# 任意一个服务退出（比如端口被占用启动失败），就整体退出，不留半套环境。
# （macOS 自带的 bash 3.2 没有 wait -n，所以用轮询代替）
while kill -0 "$API_PID" 2>/dev/null && kill -0 "$WEB_PID" 2>/dev/null; do
  sleep 1
done
