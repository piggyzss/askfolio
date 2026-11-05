# Askfolio —— AI 知识库平台

10 天全链路冲刺项目。计划见 [`PLAN.md`](./PLAN.md)，每日学习日志在 [`docs/learning/`](./docs/learning/)。

## 环境要求

| 工具 | 版本 | 安装 |
|---|---|---|
| Docker Desktop | 任意较新版本 | 官网下载；用来跑本地 MongoDB |
| Node.js | ≥ 20 | 官网或 `nvm install 20` |
| pnpm | ≥ 10 | `npm install -g pnpm` |
| uv | ≥ 0.11 | `brew install uv`（它会按需自动下载 Python 3.12，不用单独装 Python） |

## 安装依赖（clone 之后执行一次）

```bash
# 前端：按 pnpm-lock.yaml 安装到 apps/web/node_modules
cd apps/web && pnpm install

# 后端：按 uv.lock 创建 services/api/.venv 并安装（含测试、lint 等开发依赖）
cd services/api && uv sync
```

- **环境变量本地都不用配**：前端默认连 `http://localhost:8000`，后端默认连本地 Mongo，不检查服务间密钥。
  需要改时参考 `apps/web/.env.example`（复制成 `.env.local`）和 `services/api/.env.example`（复制成 `.env`）。
- **之后 `git pull` 了别人的改动**：后端不用管，`uv run` 每次启动前会自动按 `uv.lock` 同步依赖；
  前端如果 `package.json` 变了，重新 `pnpm install`。`./scripts/dev.sh` 发现没有 `node_modules` 时也会自动安装。

## 一键启动

```bash
./scripts/dev.sh     # MongoDB + 后端 :8000 + 前端 :3001，日志合并输出；Ctrl+C 停止后端和前端
```

## 分开启动（三个终端，需要单独看某个服务的日志时用）

```bash
# 1. 数据库
docker compose up -d mongo

# 2. 后端  http://localhost:8000  （文档在 /docs）
cd services/api && uv run uvicorn app.main:app --reload

# 3. 前端  http://localhost:3001
#    （3000 被你另一个 Vite 项目占着，这里固定用 3001）
cd apps/web && pnpm dev
```

## 验收命令

```bash
cd services/api && uv run pytest -q && uv run ruff check . && uv run mypy
cd apps/web && pnpm typecheck
```

## 链路

```
浏览器 → Next.js Server Component (apps/web/src/app/page.tsx)
       → src/lib/api/client.ts  fetch + X-User-Id
       → FastAPI 路由 (app/routers/knowledge_bases.py)
       → 依赖注入解析当前用户 (app/deps.py)
       → repository (app/repositories/knowledge_bases.py)
       → Motor → MongoDB
```
