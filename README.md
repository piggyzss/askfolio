# Askfolio —— AI 知识库平台

RAG 知识库（上传文档 → 带引用的问答）+ 学习链路（按文档出题、批改、复习），网页、桌面端、手机 App 三端。计划和架构以 [`docs/architecture.md`](./docs/architecture.md) 为准（`PLAN.md` 已废弃），每个目录做什么见 [`docs/codemap.md`](./docs/codemap.md)；每日学习日志在 [`docs/log/`](./docs/log/)，按主题整理的学习笔记在 [`docs/learning/`](./docs/learning/)，还没排期的新想法在 [`docs/ideas/`](./docs/ideas/)。

## 换一台电脑：从零跑起来

按顺序做完这几步就能在新电脑上开发。下面每一步在后面都有详细说明。

1. **装工具**（见「环境要求」）：Homebrew、Git、Docker Desktop、Node.js、pnpm、uv。
2. **拿代码、装依赖**：`git clone` 之后在仓库根跑 `pnpm install`，再 `cd services/api && uv sync`。
3. **补上不在 git 里的文件**（见「本机才有的配置」）：至少要有 `apps/web/.env.local` 里的 `AUTH_SECRET`，不然网页登录不了。
4. **（可选）搬数据**（见「本地数据怎么搬」）：知识库、文档、学习记录都在本机 Docker 里的 MongoDB，不跟着 git 走。不搬就是一个空库。
5. **启动**：`./scripts/dev.sh`，打开 http://localhost:3001 。
6. **确认没问题**：跑一遍「检查命令」。
7. **手机 App**：见 [`apps/mobile/README.md`](apps/mobile/README.md)；新电脑上要重新 `eas login`（Expo 账号）。证书存在 EAS 上，打包时会自动取，只有登记新手机、改能力、证书续期时才要登录苹果账号。

## 环境要求

| 工具 | 版本 | 安装 |
|---|---|---|
| Homebrew | 任意 | https://brew.sh 上的一行安装命令；下面装 uv 用它 |
| Git | 任意 | macOS 自带（第一次用时会提示装命令行工具） |
| Docker Desktop | 任意较新版本 | 官网下载；用来跑本地 MongoDB。启动项目前要先打开它 |
| Node.js | ≥ 20 | 官网或 `nvm install 20` |
| pnpm | 10.11.0（`package.json` 的 `packageManager` 写死了这个版本） | `npm install -g pnpm@10.11.0`（Node 25 起不再自带 corepack，`corepack enable` 用不了） |
| uv | ≥ 0.11 | `brew install uv`（它会按需自动下载 Python 3.12，不用单独装 Python） |

只做网页、后端，这些就够了。手机 App 和桌面端另外要什么，见各自的说明。

## 安装依赖（clone 之后执行一次）

```bash
# 前端：网页、桌面端、手机端和共享包是一个 pnpm 工作区，在仓库根目录装一次（按根目录的 pnpm-lock.yaml）
pnpm install

# 后端：按 uv.lock 创建 services/api/.venv 并安装（含测试、lint 等开发依赖）
cd services/api && uv sync
```

- **之后 `git pull` 了别人的改动**：后端不用管，`uv run` 每次启动前会自动按 `uv.lock` 同步依赖；
  前端如果 `package.json` 变了，重新 `pnpm install`。`./scripts/dev.sh` 发现没有 `node_modules` 时也会自动安装。

## 本机才有的配置（不在 git 里，换电脑要重新准备）

两个文件都在 `.gitignore` 里，不会提交。换电脑时可以从旧电脑拷过来（**用 U 盘或密码管理器，不要发到聊天软件或提交进 git**：里面有密钥），也可以照着 `.env.example` 重新填。

**`apps/web/.env.local`（必须有）**：从 `apps/web/.env.example` 复制一份。

| 变量 | 必须吗 | 怎么得到 |
|---|---|---|
| `AUTH_SECRET` | **必须**：没有它网页登录直接报错；e2e 测试也用它签测试用户的登录状态 | `npx auth secret` 或 `openssl rand -base64 33`；随便生成一个新的就行（换了只是旧的登录会话失效） |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | 想在本地用 GitHub 登录才要 | GitHub → Settings → Developer settings → OAuth Apps；回调地址 `http://localhost:3001/api/auth/callback/github`。可以继续用旧电脑上那一对 |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | 想在本地用 Google 登录才要 | Google Cloud Console → Credentials（见 `.env.example` 里的说明） |
| `ASKFOLIO_API_URL`、`ASKFOLIO_INTERNAL_API_KEY` | 本地不用填 | 默认连 `http://localhost:8000`，本地不检查服务间密钥 |

不配 GitHub / Google 也能登录：用手机号，开发环境验证码固定是 `000000`。

**`services/api/.env`（建议有）**：从 `services/api/.env.example` 复制一份。

| 变量 | 必须吗 | 说明 |
|---|---|---|
| `ASKFOLIO_ENVIRONMENT=development` | **必须** | 不写就按线上处理，没设服务间密钥会拒绝启动 |
| `ASKFOLIO_LLM_PROVIDER` / `_MODEL` / `_API_KEY` | 想要免费额度时才要 | 平台的模型，见下面「配置平台的模型」。不配也能问：在网页设置页填自己的 key |
| `ASKFOLIO_SMS_PROVIDER` | 本地**不要设**（默认 `fake`） | `fake` = 不发短信，验证码固定 `000000`。设成 `aliyun` 会真的发短信（要配 `ASKFOLIO_ALIYUN_*` 四个变量），只在要测真实短信时临时打开，测完改回来：e2e 的手机号登录测试要求是 `fake` |
| `ASKFOLIO_APPLE_CLIENT_IDS` | 测 Apple 登录才要 | `["app.askfolio.mobile"]` |

其余变量本地都有默认值。**改了 `.env` 要重启后端**（`--reload` 只盯着 `.py` 文件）。

## 本地数据怎么搬（可选）

本地的知识库、上传的文档（文件本身也存在 MongoDB 里）、问答历史、学习记录，都在 Docker 的数据卷 `mongo-data` 里，**不在 git 里**。新电脑上不搬，就是一个空库，重新上传文档就行。要搬的话：

```bash
# 旧电脑（仓库根目录，MongoDB 开着）：导出成一个文件
docker compose exec -T mongo mongodump --archive --db askfolio > askfolio.archive

# 把 askfolio.archive 拷到新电脑的仓库根目录，然后（MongoDB 开着）：
docker compose up -d mongo
docker compose exec -T mongo mongorestore --archive --drop < askfolio.archive
```

- `--drop`：先清掉新电脑上同名的集合再导入，结果和旧电脑一模一样。
- 导出的文件里有你的全部数据（包括加密后的模型 key），不要提交进 git。
- 用户存的模型 key 是用后端的加密密钥加密的；本地没设 `ASKFOLIO_CREDENTIALS_KEY` 时两台电脑用的是同一把内置开发密钥，搬过去照样能解开。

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

## 看桌面端（Electron）

桌面端的窗口里加载的就是网页，所以**先按上面把后端和前端开起来**（`./scripts/dev.sh` 或分开启动），再开一个终端：

```bash
cd apps/desktop
pnpm dev         # 编译后弹出桌面窗口，加载 http://localhost:3001
```

- 在窗口里点 GitHub / Google 登录，会打开系统浏览器；在浏览器里登录完，窗口会自动登录。手机号登录直接在窗口里完成。
- 想让窗口加载别的地址：`ASKFOLIO_URL=https://… pnpm dev`。
- 打包：`pnpm dist`（输出在 `apps/desktop/release/`）。打包前把 `apps/desktop/package.json` 里的 `askfolio.url` 改成线上地址。
- 设计和登录流程见 [`docs/ideas/platform/multi-platform.md`](docs/ideas/platform/multi-platform.md)。
- 如果提示找不到 Electron（重装依赖后偶尔会漏下载它的程序文件），在仓库根目录跑一次 `node node_modules/electron/install.js`。

## 看手机端（Expo，在自己的手机上）

两种跑法，详细步骤和常见问题都在 [`apps/mobile/README.md`](apps/mobile/README.md)：

- **Expo Go**（最快，手机装个 App 就行）：除了语音作答，其他功能都能用，包括「我的 → 扫码登录网页」。
- **自己打的开发版**：功能最全（语音作答、Apple 登录、用系统相机扫网页二维码打开 App），要付费的苹果开发者账号 + Expo 账号，用 EAS 在云端打包。

每次开发都是两个终端：

```bash
./scripts/dev.sh --lan            # 终端 1（仓库根）：数据库 + 后端 + 网页；--lan 让手机能连上后端
cd apps/mobile && pnpm start      # 终端 2：手机 App 的打包服务，会打出一个二维码
```

手机和电脑连同一个 Wi-Fi，扫二维码打开；登录用手机号，验证码 `000000`。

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
  `ASKFOLIO_PLATFORM_DAILY_TURN_CAP`（全平台每天，默认 500），都在 `app/core/config.py` 里有说明。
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

## 检查命令

改完代码、或者在新电脑上装好之后，用这几条确认一切正常（`CLAUDE.md` 里有「改完要跑什么」的完整说明）：

```bash
# 后端（要先开着 MongoDB：docker compose up -d mongo）
cd services/api && uv run pytest -q && uv run ruff check --ignore E501 . && uv run mypy app && uv run lint-imports

# 前端（仓库根：网页、桌面、手机、共享包一起）
pnpm typecheck && pnpm test

# 网页的端到端测试（要先开着 ./scripts/dev.sh；要有 apps/web/.env.local 的 AUTH_SECRET，后端短信是 fake）
cd apps/web && pnpm test:e2e
```

## 链路

```
浏览器 → Next.js Server Component (apps/web/src/app/page.tsx)
       → src/lib/api/client.ts  fetch + X-User-Id
       → FastAPI 路由 (app/modules/knowledge_bases/router.py)
       → 依赖注入解析当前用户 (app/deps.py)
       → repository (app/modules/knowledge_bases/repository.py)
       → PyMongo 异步客户端 → MongoDB
```
