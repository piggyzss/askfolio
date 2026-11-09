# Askfolio 代码地图（主干与枝叶）

> `architecture.md` 讲**为什么**这样分层；这篇讲**代码具体在哪**、先读哪个文件。
> 每天长出新文件后，回来更新「枝叶」那一节。
>
> 最后更新：Day 5 之后（解析 + 父块/子块两层切分 + Composer；文档查看页加了 Chunks 视图）

---

## 一、主干：一个请求穿过五层（外加一个 LLM 层）

整个项目的主干只有一句话：**请求从页面出发，穿过固定的五层，最后到达数据库。**
之后每一天加功能，都是往某一层上**挂新文件**，层本身不变。

```yml
 浏览器
   │         apps/web/src/middleware.ts       没登录的页面请求先被拦下；规则在 src/lib/auth/config.ts
   │
 ① 展示层   apps/web/src/app/                  只放路由：page.tsx 取数 + 组装，route.ts 只用于登录（Auth.js）和流式问答（SSE 转发）
   │         apps/web/src/features/*/          按功能分组的组件、hook、Server Action（写操作）
   │         apps/web/src/components/          跨功能共享的组件：ui/ 基础组件、layout/ 顶栏页脚、auth/ 登录弹窗
   │
 ② 传输层   apps/web/src/lib/api/client.ts    唯一出口：带 X-User-Id（来自登录会话）和密钥，类型来自 OpenAPI
   │         apps/web/src/lib/api/errors.ts    错误的唯一入口：ApiError、isApiError、给用户看的文案
   │ 
   │  ─ ─ ─ ─ ─ ─ ─ HTTP + X-Internal-Key + X-User-Id ─ ─ ─ ─ ─ ─ ─
   │ 
 ③ 接口层   services/api/app/routers/*.py         收参数、调 service、定状态码；不碰 repository
   │         services/api/app/deps.py             身份（X-User-Id）、密钥、db 注入
   │
 ④ 领域层   services/api/app/services/*.py        业务规则；权限只在 services/knowledge_bases.py 判断
   │         services/api/app/services/worker.py  后台循环：领取 → 执行 → 记录结果
   │
 ⑤ 存储层   services/api/app/repositories/*.py    唯一直接操作 Mongo 的地方；对外只用字符串 id
             MongoDB：knowledge_bases / documents / document_blobs / jobs（都是软删除）
                      parent_chunks / child_chunks（派生数据，删除时硬删）

    纯函数   services/api/app/rag/                parser / splitter / composer：不碰数据库、不调模型，可以单独测试

 ⑥ 外部依赖 services/api/app/llm/                 LLM 网关：领域层通过它调模型，不直接用 SDK
```

### 旅程一：上传文档（链路 A，慢、异步）

```
features/documents/upload-form.tsx → documents/actions.ts uploadDocumentAction → lib/api/client.ts uploadDocument()
  → routers/documents.py（kb_documents：/knowledge-bases/{kb_id}/documents 这一组）
    → services/documents.py upload()
        ├ services/knowledge_bases.py require_owned()   只有主人能传
        ├ repositories/documents.py         存原文（document_blobs）+ 文档记录（documents）
        ├ repositories/knowledge_bases.py   $inc 文档计数
        └ repositories/jobs.py enqueue()    放一个 index_document 任务
  ← 立刻返回 status = pending

（另一条时间线，后台）
services/worker.py run_forever
  → jobs.claim()                     原子领取 + 租约
  → services/indexing.py index_document
      ├ rag/parser.py parse()          字节 → 纯文本（目前只有 UTF-8 解码）
      ├ rag/splitter.py split()        纯文本 → 父块[]，每个父块里有子块[]，都带原文区间
      ├ repositories/chunks.py         按 (doc_id, seq) 覆盖写入两个集合（重复执行也只有一份）
      └ repositories/documents.py      文档 ready + stats（字符数、父块数、子块数）
  → jobs.mark_succeeded / schedule_retry / mark_failed
                                      ↓
features/documents/auto-refresh.tsx 每 2 秒 router.refresh() → 页面看到「已就绪」
```

### 旅程二：提问（链路 B，快、流式）

```
features/ask/ask-panel.tsx（界面）→ use-ask-stream.ts（状态机）→ fetch /api/kb/{id}/ask
  → app/api/kb/[id]/ask/route.ts      Route Handler，原样转发流，不解析
  → lib/api/client.ts askStream()     parseAs: "stream"，带上 request.signal
  → routers/ask.py                    把事件写成 SSE：delta* → done | error
    → services/ask.py start_answer()
        ├ require_owned()             只有主人能问（花的是主人的钱）
        ├ 至少一份文档已就绪
        ├ services/llm_access.py acquire()   用谁的 key：免费额度（扣一次）/ 用户自己的 / 都没有 → 429
        └ gateway.stream()            Claude 或 OpenAI 兼容；先等到第一个事件，开头就失败 → 正常的错误码（并退回额度）
                                      看到最后的 Completion → 记一条 llm_usage + 一条 completed 的问答历史
  ← 一个字一个字推回浏览器

点 Stop / 关页面：浏览器 abort → Next.js → FastAPI 取消生成器 → 关掉和 Anthropic 的连接，不再计费；
已经生成的部分存成一条 stopped 的问答历史（流到一半出错的不存）
```

**这三条时间线读通，主干就通了。**

---

## 二、重点文件（按优先级）

### ⭐⭐⭐ 必读：主干本身

| 文件 | 一句话职责 | 读的时候盯住 |
|---|---|---|
| `services/api/app/main.py` | 应用入口与组装 | lifespan 的启动和关闭顺序；路由挂载时带的密钥依赖；四个异常处理器怎么把所有错误变成同一种响应体 |
| `services/api/app/services/knowledge_bases.py` | **权限的唯一入口** | `require_readable`（主人或公开）和 `require_owned`（只有主人）；级联删除为什么先删子数据 |
| `services/api/app/services/documents.py` | 链路 A 的业务核心 | `upload` 的写入顺序，以及为什么这样排（没有事务时如何保证一致性） |
| `services/api/app/repositories/jobs.py` | 任务队列 | `claim` 的原子领取、租约、fencing token、幂等入队。**全项目技术含量最高的文件** |
| `services/api/app/services/worker.py` | 后台执行器 | `run_once` 的三个分支：成功 / 永久失败 / 可重试失败（指数退避） |
| `services/api/app/services/ask.py` + `routers/ask.py` | 链路 B | 为什么先「偷看」第一个事件；流开始前和流开始后的错误为什么走两条路 |
| `services/api/app/services/indexing.py` + `app/rag/splitter.py` | 链路 A 的切分 | 解析 → 切分 → 存储三步；切分的「递归切开 + 贪心合并」；为什么 `text == 原文[char_start:char_end]` 必须成立 |
| `services/api/app/repositories/chunks.py` | 切块的存储 | 子块用 `(doc_id, parent_seq)` 指向父块；为什么按自然键覆盖写而不是先删后插 |
| `apps/web/src/lib/api/client.ts` | 前后端契约 | 为什么所有请求都从这里出去；用户身份怎么从会话放进 `X-User-Id`；`unwrap` 怎样把错误变成 `ApiError` |

### ⭐⭐ 常读：规则与约定

| 文件 | 看什么 |
|---|---|
| `services/api/app/errors.py` + `models.py` | 7 位错误码的编号规则；对外的数据形状（Pydantic → OpenAPI → TS 类型） |
| `services/api/app/deps.py` | 依赖注入：身份、密钥、db 从哪来 |
| `services/api/app/repositories/soft_delete.py` | 软删除的四件事：`ALIVE` 过滤、部分唯一索引、worker 跳过、TTL 清理 |
| `services/api/app/repositories/documents.py` | 索引设计（ESR、部分唯一索引）、reference vs embed |
| `services/api/app/rag/composer.py` | 命中 → 带引用编号的上下文：先按分数挑、再按原文排；Day 6 接上检索 |
| `services/api/app/llm/` | `LLMGateway` 协议 + `ClaudeGateway` 实现；SDK 的异常怎么翻译成三种领域异常 |
| `apps/web/src/lib/api/errors.ts` | `isApiError(e, ...codes)`；`MESSAGES` 按错误码给文案（后端新增错误码不补文案会编译失败） |
| `apps/web/src/lib/auth/` | 登录：`config.ts` 是 Auth.js 配置（会话里的用户 id `github:123`），`session.ts` 取当前用户 / `isOwner`，`redirect.ts` 的 `safeRedirect` 防开放重定向 |
| `apps/web/src/app/kb/[id]/page.tsx` + `src/features/*/actions.ts` | Server Component 与 Server Action 的分工；预期内的错误返回给表单，意外的错误抛出 |
| `.claude/skills/askfolio-ui-style/SKILL.md` | 界面规范：颜色 token、字号、圆角、**有哪些基础组件**（改界面前必读） |

### ⭐ 用到再看

| 文件 | 什么时候看 |
|---|---|
| `services/api/app/config.py` | 有哪些配置项；环境变量都以 `ASKFOLIO_` 开头 |
| `services/api/app/db.py` | 连接与 `ObjectId` 解析 |
| `services/api/app/routers/*.py` | 很薄，只做转发；查某个接口的 URL 和状态码 |
| `services/api/tests/` | **测试是最好的用法说明**。公共的身份、`make_kb`、`upload`、`FakeLLM` 都在 `conftest.py`；`test_jobs.py` 演示并发领取和 fencing，`test_visibility.py` 是权限矩阵 |
| `apps/web/src/lib/routes.ts` | 站内所有路径（链接、跳转、`revalidatePath`）。**不手写 `"/kb/..."` 这种字符串**，改路由只改这里 |
| `apps/web/src/lib/api/load-page.ts` | 页面取数：找不到 → 404，没登录 → 去登录页 |
| `apps/web/src/features/documents/summary.ts` | `summarizeDocuments`：页面头部和提问框共用的「文档准备好了没」 |
| `apps/web/src/features/documents/upload-rules.ts` | 上传格式和大小的说明文字（后端改规则时同步改这里） |
| `apps/web/src/lib/sse.ts` | 极简 SSE 解析器：`pipeThrough` 串起"字节→文字→事件"两段转换流（为什么不用 EventSource） |
| `apps/web/src/lib/format.ts` | 时间和大小的格式化（时区固定为东八区，大小用十进制单位） |
| `services/api/Dockerfile`、`railway.json` | 部署出问题时 |

### 不用读

| 文件 | 原因 |
|---|---|
| `apps/web/src/lib/api/` 下的 `api-types.ts`、`openapi.json`、`error-codes.ts` | `pnpm gen:api` 自动生成，**不要手改** |
| `uv.lock`、`pnpm-lock.yaml` | 依赖锁文件 |
| `apps/web/src/app/globals.css` | 颜色和字体 token，规则见样式规范 |

---

## 三、枝叶：已经长出来的，和之后会长在哪里

```
services/api/app/
├── llm/                      ✅ D4  第 6 层：LLM 网关（超时、重试、流式、服务端降级）
│   ├── providers.py          ✅      服务商目录：加一家 = 加一行（Claude 原生 + OpenAI 兼容协议）
│   └── openai_compat.py      ✅      OpenAI / Gemini / DeepSeek / 通义千问 / OpenRouter 共用
│                                 D6  + embedding（只用平台的 key）      D8  + rerank
├── crypto.py                 ✅      用户 API key 的加密（Fernet）
├── routers/settings.py       ✅      /me/llm-settings：自己的 key、模型、先用谁、今天的免费额度
├── routers/ask.py            ✅ D4  问答接口，SSE 流式返回；GET …/history 问答历史（只给主人）
├── services/
│   ├── ask.py                ✅ D4  校验 → 调 LLM；D6 检索插在这两步之间，接口不变
│   ├── llm_access.py         ✅      每次提问用谁的 key + 每日免费额度（原子扣减、失败退回）
│   ├── user_settings.py      ✅      保存 key 前先验证；只回传后 4 位
│   ├── knowledge_bases.py    ✅      权限入口 + 修改设置 + 级联软删除
│   ├── indexing.py           ✅ D5  解析 → 切分 → 存块
│   │                             D6  + 嵌入子块
│   ├── retriever.py          🌱 D6  向量检索（权限过滤在同一次查询里完成）
│   └── answerer.py           🌱 D6  上下文 + 问题 → LLM → 回答 + 引用；拒答
├── rag/                      ✅ D5  纯函数，不碰数据库、不调模型
│   ├── parser.py             ✅ D5  字节 → 纯文本（文档抽屉和索引共用）；主线完成后加 PDF
│   ├── splitter.py           ✅ D5  父块 / 子块两层切分；D8 对比不同大小、要不要重叠
│   └── composer.py           ✅ D5  命中的子块 → 带引用编号的上下文段落；D6 接上检索
└── repositories/
    ├── soft_delete.py        ✅      软删除的公共部分
    ├── chunks.py             ✅ D5  parent_chunks / child_chunks，已加进文档和知识库的删除
    ├── user_settings.py      ✅      每个用户一份：加密的 key、模型、prefer_own_key
    ├── quota.py              ✅      每日计数器：带条件的 upsert，并发也不会超额
    ├── llm_usage.py          ✅      用量流水：谁、用谁的 key、哪个模型、多少 token
    └── ask_history.py        ✅      问答历史：问题 + 回答全文，completed / stopped；按 _id 游标翻页
                                  D6  子块加 embedding + Atlas Vector Search 索引

eval/                         🌱 D7  评测集 + Recall@K、引用准确性脚本
                                  D8  切分策略和 rerank 的对比矩阵
.github/workflows/            🌱 D9  CI：测试 + lint + 评估回归基线

apps/web/src/features/
├── ask/                      ✅ D4  问答放在知识库页顶部（没有单独的问答页）
│   ├── exchange.tsx          ✅      一问一答的样子 (问题气泡 + 回答气泡 + 下面一行说明), 主区域和历史抽屉共用
│   ├── history-drawer.tsx    ✅      问答历史抽屉：最新的在最上，按天分组，每次打开现取最新一页，「Show earlier questions」往后接更早的
│   ├── actions.ts            ✅      取历史的 Server Action
│   ├── use-typewriter.ts     ✅      回答匀速打字：收到的字按帧吐出来，不一截一截地蹦
│   └── use-ask-stream.ts     ✅ D4  流式请求的状态机；D6 在这里解析引用
│                                 D6  引用角标 → 点击高亮原文片段
├── settings/                 ✅      设置页（三个标签 ?tab=model / answers / parameters）：免费额度、自己的 key 和模型、先用谁；这个月的用量（usage.tsx）；回答语言 / 长度（answer-preferences.tsx）；temperature / 回答长度上限（model-parameters.tsx）；改了就存（auto-save.ts）
├── documents/                ✅      列表、上传、删除；之后加新格式（upload-rules.ts）
│   ├── document-drawer.tsx   ✅      在知识库页上用抽屉查看文档（地址带 ?doc=<id>），不跳页
│   ├── document-content.tsx  ✅      抽屉正文：Markdown 文档 Preview / Source 切换，纯文本只显示原文
│   ├── documents-sheet.tsx   ✅      窄屏的文档入口：「N documents」按钮 + 抽屉（宽屏文档在左栏）
│   ├── document-search.tsx   ✅      窄版列表上方的搜索框（按文件名过滤，行仍由服务端渲染）
│   ├── retry-document-button.tsx ✅  失败文档的重试图标（提交中转圈）
│   └── document-detail.tsx   ✅      抽屉里的内容（服务端渲染）：原文 + Copy；切分结果不给用户看
apps/web/src/app/kb/[id]/documents/[docId]/   ✅  旧的文档查看页地址，只做跳转（→ /kb/{id}?doc={docId}）
apps/web/src/app/api/kb/[id]/ask/             ✅ D4  流式响应用 Route Handler 转发，而不是 Server Action
```

✅ = 已完成　🌱 = 新文件　🌿 = 现有文件加厚

### 枝叶怎么长：六条规律

1. **新功能 = router + service + repository 三件套。**
   接口层负责翻译，领域层负责规则，存储层负责持久化。路由只调 service，不直接碰 repository。

2. **涉及知识库的操作，先选权限：** 读用 `require_readable`，写用 `require_owned`（都在 `services/knowledge_bases.py`）。
   不要在别处再写一遍「查知识库 → 不存在就 404」。新接口记得在 `tests/test_visibility.py` 的权限矩阵里加一行。

3. **新的后台任务 = 在 worker 的 handler 表里注册一个函数。**
   `services/worker.py` 里的 `DEFAULT_HANDLERS = {"index_document": index_document}`，
   按 `job.kind` 分发。D5、D6 的索引流水线都是在加厚 `index_document` 这个 handler，队列和 worker 循环本身不用改。

4. **新接口接到前端 = 后端改完 → `pnpm gen:api` → `lib/api/client.ts` 加一个函数。**
   类型自动跟上，字段对不上的话编译直接报错；新增的错误码要在 `lib/api/errors.ts` 的 `MESSAGES` 里补文案，否则同样编译失败。
   错误判断一律用 `isApiError(e, ErrorCode.X)`，页面取数用 `loadPage()`。

5. **新界面先找基础组件，再按目录规则放文件。** `components/ui/` 里有 Button、Dialog、ConfirmDialog、Alert、EmptyState、BackLink、Card / `panelClasses`、Toast 等，
   清单和用法在样式规范第 11 节。新组件放哪见下面的「前端目录规则」。

6. **唯一新增的一层是 `llm/`（第 6 层，外部依赖）。**
   它和存储层平级：领域层通过它调用模型，就像通过 repository 访问数据库一样，不在业务代码里直接使用 SDK 或 HTTP 客户端。

### 前端目录规则（`apps/web/src/`）

```
src/
├── middleware.ts      Next.js 只认项目根目录或 src/ 下的这个文件
├── app/               只放路由：page / layout / route。取数 + 组装，不写组件
├── features/          按功能分组：组件 + hook + Server Action + 这个功能的规则
│   ├── knowledge-base/   卡片、表单、设置 / 删除、新建入口
│   ├── documents/        列表、上传、删除、状态汇总、上传规则
│   ├── ask/              问答面板 + 流式状态机
│   └── home/             首页的演示卡片
├── components/        跨功能共享、有 JSX 的组件
│   ├── ui/               基础组件，和业务无关
│   ├── markdown/         Markdown 渲染（回答 + 文档预览共用）：markdown.tsx（react-markdown + remark-gfm，不渲染原始 HTML，D6 引用角标挂在这里）、code-highlight.tsx（语法高亮，按需下载）、prism-setup.ts（补 bash / java / prisma）
│   ├── layout/           顶栏、页脚、字标；overlay-scrollbar.tsx：全站竖向滚动条（浮在内容上、滚动时才出现、可拖）
│   └── auth/             登录弹窗、登录按钮
└── lib/               没有 JSX 的通用逻辑
    ├── api/              API 客户端、错误、页面取数；api-types / openapi / error-codes 是生成的
    ├── auth/             Auth.js 配置、会话、跳转检查、登录 / 退出的 Server Action
    ├── routes.ts         站内所有路径
    ├── format.ts
    └── sse.ts
└── types/             跨 feature 共用的类型（只有类型声明，不放函数和常量）
```

**依赖只能往下：`app → features → components → lib`**，feature 之间不互相导入；`types/` 在最底层，谁都可以导入它，它自己不导入任何项目代码。
`pnpm lint` 会检查这些规则（`eslint.config.mjs` 的 `restrictImports`）。

两个 feature 都要用的东西往下放：有 JSX 的放 `components/`，没有 JSX 的逻辑放 `lib/`，**只是类型**的放 `types/`。
`types/` 很容易变成杂物间，所以只收**被两个及以上 feature 用到**的类型；只在一个 feature 里用的类型留在那个 feature 里。
API 返回的实体（`KnowledgeBase`、`Document`…）是 API 契约，跟着 `lib/api/client.ts`，不放 `types/`。

---

## 四、本地启动

完整命令在根目录 [`README.md`](../README.md) 的「一键启动」一节。前提：**先打开 Docker Desktop**。

**一键启动**（在项目根目录执行）：

```bash
./scripts/dev.sh
```

它依次做三件事：启动 MongoDB（容器 `askfolio-mongo`）并等到能 ping 通 → 并行启动后端和前端，日志用 `[api]` / `[web]` 前缀合并输出 →
Ctrl+C 时连同子进程一起停掉后端和前端（MongoDB 继续在后台运行，`docker compose stop mongo` 停掉它）。
任何一个服务启动失败（比如端口被占用），整个脚本都会退出，不会留下半套环境。

**分开启动**（三个终端）：

```bash
docker compose up -d mongo                                    # 终端 1：数据库（后台运行）
cd services/api && uv run uvicorn app.main:app --reload       # 终端 2：后端 :8000（/docs 看接口）
cd apps/web && pnpm dev                                       # 终端 3：前端 :3001
```

本地不设 `ASKFOLIO_INTERNAL_API_KEY`，后端也就不检查密钥；本地和线上是两个独立的数据库。
问答需要平台的 LLM key（`ASKFOLIO_LLM_PROVIDER` / `ASKFOLIO_LLM_MODEL` / `ASKFOLIO_LLM_API_KEY`，换服务商只改这三个），或者在设置页填自己的 key；登录需要 `apps/web/.env.local` 里的 `AUTH_*`（见 `docs/learning/auth.md`）。

**改完代码的检查**（看退出码，不要接 `| tail`，管道会吞掉失败）：

```bash
cd services/api && uv run pytest && uv run mypy app && uv run ruff check .
cd apps/web && pnpm typecheck && pnpm lint
```

`apps/web` 的 dev server 在跑时**不要** `pnpm build`：两者共用 `.next/`，构建会把 dev server 弄坏。

| 现象 | 原因 |
|---|---|
| 页面「取数失败 fetch failed」 | 后端没启动 |
| 后端启动卡住约 30 秒后报 `ServerSelectionTimeoutError` | Mongo 没启动 |
| `Cannot connect to the Docker daemon` | Docker Desktop 没打开 |
| 端口被占用 | 旧进程还在：`lsof -i :8000` 找到后结束它 |
| 页面没有样式、或全部 500 | `.next/` 被构建覆盖过：停掉 dev server，`rm -rf .next` 后重新 `pnpm dev` |
| 提问提示「Q&A isn't set up」 | 没有设 `ASKFOLIO_LLM_API_KEY`，用户也没在设置页填自己的 key |

---

## 五、线上部署对应关系（Day 3 起）

```
浏览器 ──► Vercel（apps/web）──X-Internal-Key──► Railway（services/api + 进程内 worker）──► MongoDB Atlas
            ASKFOLIO_API_URL                         ASKFOLIO_MONGO_URL、ASKFOLIO_DB_NAME
            ASKFOLIO_INTERNAL_API_KEY                ASKFOLIO_INTERNAL_API_KEY（同一个值）
            AUTH_SECRET、AUTH_GITHUB_*、AUTH_GOOGLE_*  ASKFOLIO_LLM_*、ASKFOLIO_CREDENTIALS_KEY、ASKFOLIO_SENTRY_DSN
```

| 平台 | 部署的目录 | 配置文件 | 健康检查 |
|---|---|---|---|
| Vercel | `apps/web` | `next.config.ts` | — |
| Railway | `services/api` | `Dockerfile`、`railway.json` | `/health/ready`（会 ping 数据库） |
| MongoDB Atlas | — | Network Access `0.0.0.0/0` | — |

详细步骤与排错见 `docs/log/day03.md` 第三部分（3.1 一步步部署、3.2 线上排查流程）；登录的 OAuth 配置见 `docs/learning/auth.md`。
