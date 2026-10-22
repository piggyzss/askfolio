# Atlas —— AI 知识库平台

10 天全链路冲刺项目。计划见 [`PLAN.md`](./PLAN.md)，每日学习日志在 [`docs/learning/`](./docs/learning/)。

## 启动（三个终端）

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
浏览器 → Next.js Server Component (apps/web/app/page.tsx)
       → lib/api.ts  fetch + X-User-Id
       → FastAPI 路由 (app/routers/knowledge_bases.py)
       → 依赖注入解析当前用户 (app/deps.py)
       → repository (app/repositories/knowledge_bases.py)
       → Motor → MongoDB
```
