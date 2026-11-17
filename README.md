# Askfolio —— AI 知识库平台

全链路冲刺项目。计划见 [`docs/architecture.md`](./docs/architecture.md) 第三节（最初 10 天，插入 LangGraph 后为 12 天），项目定位和验收清单见 [`PLAN.md`](./PLAN.md)；每日学习日志在 [`docs/log/`](./docs/log/)，按主题整理的学习笔记在 [`docs/learning/`](./docs/learning/)，还没排期的新想法在 [`docs/ideas/`](./docs/ideas/)。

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

- **环境变量本地基本不用配**：前端默认连 `http://localhost:8000`，后端默认连本地 Mongo，不检查服务间密钥。
  需要改时参考 `apps/web/.env.example`（复制成 `.env.local`）和 `services/api/.env.example`（复制成 `.env`）。
  唯一例外是提问：要么配平台的模型（见下面「配置平台的模型」），要么在网页的设置页里填自己的 key。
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

## 配置平台的模型

平台的模型用来回答免费额度内的问题（每人每天 6 次），所有用户共用这一个。
不配也能跑：没有免费额度，用户在设置页填了自己的 key 照样能问。

在 `services/api/.env` 里设置三个变量（没有这个文件就从 `.env.example` 复制一份；它在 `.gitignore` 里，不会被提交）：

```bash
ASKFOLIO_LLM_PROVIDER=gemini          # anthropic / openai / gemini / deepseek / qwen / openrouter
ASKFOLIO_LLM_MODEL=gemini-3.5-flash-lite
ASKFOLIO_LLM_API_KEY=你的key
```

- **改完要重启后端**：配置只在启动时读一次；`--reload` 只监听 `.py` 文件，改 `.env` 不会触发重启。
- **`PROVIDER` 只能填 `app/llm/providers.py` 目录里的服务商**，拼错了启动时就会报错。
  各家的 `base_url` 写死在目录里，不用配。
- **模型名**：目录里的 `models` 只是建议，可以填该服务商支持的任何模型名。
- **调优参数**（思考强度、拒答兜底）只有 Anthropic 支持，换成别家时自动不传，不影响使用。
- **线上（Railway）**：在 Railway 后台的环境变量里设置同样的三项，保存后会自动重新部署。
- **用目录里没有的服务商**（比如 Groq、智谱）：只要它提供 OpenAI 兼容接口，
  在 `providers.py` 的 `PROVIDERS` 里加一行（id、名称、`base_url`、建议模型、申请 key 的链接），
  再把 id 加进 `ProviderId`。漏改一处，`tests/test_llm_settings.py` 会失败。
- **免费额度的次数**：`ASKFOLIO_FREE_TURNS_PER_DAY`（每人每天，默认 6）、
  `ASKFOLIO_PLATFORM_DAILY_TURN_CAP`（全平台每天，默认 500），都在 `app/config.py` 里有说明。
- **检索用的 embedding**：默认 Gemini 的 `gemini-embedding-001`，平台 LLM 也是 Gemini 时直接用同一把 key，不用另外配。
  换 embedding 模型要把所有文档重新嵌入一遍。Gemini 免费层每分钟 100 次（一批里每段文字各算一次），
  后台索引被限流时会等一等接着算，文档只是处理得慢一点。
- **线上（Railway + Atlas）要加一个变量**：`ASKFOLIO_VECTOR_SEARCH=atlas`。启动时会在 Atlas 上自动建向量索引（要等几十秒才能用）；
  本地的普通 MongoDB 不支持向量检索，默认 `local`，在 Python 里算相似度。
- **免费回答的长度上限**：`ASKFOLIO_FREE_MAX_OUTPUT_TOKENS`（默认 4000 token）。用户在设置页把「回答长度上限」调得再大，
  免费回答也最多这么长；用户自己的 key 不受限制。

想先免费跑起来：用 Google AI Studio 申请一个 Gemini 的 key（不用绑卡），按上面的例子填 `gemini` + `gemini-3.5-flash-lite`。

- **模型名会过期**：比如 `gemini-2.5-flash` 已经不对新用户开放，调用会返回 404，页面上显示成 "The model rejected the request"。
  换模型前先查这个 key 能用哪些：`curl "https://generativelanguage.googleapis.com/v1beta/models?key=你的key"`。
  列表里有的也不一定能调通，最好实际问一次。
- **免费层很挤**（2026-11 实测）：完整的 Flash 新版本经常 503 或几十秒不出字，Lite 系列 2–4 秒出第一个字。
  回答质量不够时再换更强的模型，只改 `ASKFOLIO_LLM_MODEL` 一行。
免费层有每天的次数限制，而且数据可能被用来改进模型，不要上传敏感文档。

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
       → PyMongo 异步客户端 → MongoDB
```
