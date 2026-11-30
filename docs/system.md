# Askfolio 系统全景：从一次点击到一行数据

> 2026-11-29 写，对照 `scale` 分支的代码。**这篇是「整个系统怎么拼在一起」的总地图**：每一节讲清楚是什么、为什么、代码在哪，细节链到专门的文档，不在这里重复。
> 读法：先看第一节的全景图和第十一节「一次提问的完整旅程」，再按需要跳到中间各节。没见过的词先查第十二节名词表。
> 代码是唯一的事实来源：这篇和代码对不上时，以代码为准，并修正这篇。

## 目录

1. 一句话和全景图
2. 仓库和分层
3. 身份与安全
4. 链路 A：资料入库
5. 链路 B：问答
6. 学习链路
7. 模型层
8. 共享状态与扩容
9. 可观测与运维
10. 部署与配置
11. 一次提问的完整旅程
12. 名词表

---

## 一 · 一句话和全景图

**Askfolio 把用户的资料变成能问答、能出题练习的知识库。** 两条主干链路（[`architecture.md`](architecture.md) 第一节）：

- **链路 A · 入库**：上传 → 解析 → 切块 → 算向量 → 存储。慢、在后台跑、失败可以重试
- **链路 B · 问答**：提问 → 检索 → 交给模型 → 流式返回带引用的回答。用户在等，要快、失败要当场说清楚

学习（按文档出题、批改、复习）建在这两条之上：出题用链路 A 存好的文档和章节，批改用链路 B 同样的模型层。

```
  +-----------+  +-------------+  +-------------------+
  | Web       |  | Desktop     |  | Mobile (Expo)     |
  | (browser) |  | (Electron,  |  | iOS / Android     |
  |           |  |  loads web) |  |                   |
  +-----+-----+  +------+------+  +---------+---------+
        |               |                   |
        v               v                   | Authorization: Bearer <access token>
  +-----------------------------+           |
  | Next.js (Vercel)            |           |
  | Server Components, Actions, |           |
  | Route Handlers (SSE proxy)  |           |
  +--------------+--------------+           |
                 | X-Internal-Key + X-User-Id|
                 v                          v
  +-----------------------------------------------------------+
  | FastAPI (Railway)            ASKFOLIO_ROLE = all|api|worker |
  |  api:    routers -> module api -> services -> repositories  |
  |  worker: job loop (ingest)  +  daily agent loop             |
  +----+------------------+----------------+-------------------+
       |                  |                |
       v                  v                v
  +-----------+   +----------------+   +----------------------+
  | MongoDB   |   | shared state   |   | model providers      |
  | (Atlas)   |   | Mongo TTL coll |   | Claude / Gemini /    |
  | data,     |   | or Redis       |   | OpenAI-compatible,   |
  | job queue |   | cache, locks,  |   | embeddings, rerank   |
  | vectors   |   | semaphores     |   | (behind global gate) |
  +-----------+   +----------------+   +----------------------+
```

图里每个方框在后面各有一节：前端三端和 Next.js（第二、三节），FastAPI 的两种角色（第八节），MongoDB 里的数据（第四到六节），共享状态（第八节），模型服务商（第七节）。原文件现在存在 MongoDB 里（`document_blobs`），以后换成存储桶（R2，见 [`ideas/engineering/upload-storage.md`](ideas/engineering/upload-storage.md)）。

---

## 二 · 仓库和分层

### 2.1 目录

一个仓库放所有东西（monorepo），前端是一个 pnpm 工作区（依赖在仓库根装）：

| 目录 | 是什么 |
|---|---|
| `apps/web` | Next.js 15（App Router）：网页 + 少量 Route Handler，开发时在 :3001 |
| `apps/desktop` | Electron 桌面端：窗口里加载网页（加载哪个网址看 `package.json` 的 `askfolio.url`），界面和网页共用 |
| `apps/mobile` | Expo 手机 App，直接调后端（带访问令牌） |
| `packages/core` | 三端共用的纯逻辑：接口类型（由后端 OpenAPI 生成）、共用的接口封装 `api/endpoints.ts`、错误码和文案、中英文案 `locales/`、Learn 规则、日期格式化。不依赖 React / Next |
| `packages/tokens` | 颜色（浅色 / 深色）唯一的一份：手机直接用，网页的 `tokens.css` 由它生成（`pnpm gen:tokens`） |
| `services/api` | FastAPI + MongoDB：后端、RAG、后台任务，开发时在 :8000 |
| `docs/` | 文档，索引见 [`codemap.md`](codemap.md) |

**接口契约只有一份来源**：后端的 Pydantic 模型 → `pnpm gen:api` 导出 OpenAPI → 生成 `packages/core/src/api/api-types.ts`。后端改了字段、前端没重新生成，类型检查直接失败；CI 的 `contract` 任务也会检查生成的文件有没有更新。

### 2.2 后端的分层

```
  app.main / app.deps / app.indexes / app.mcp      wiring: assemble modules, auth deps, indexes
                     |
                     v
  app.modules.<module>                              business modules (ask, documents, learn, ...)
     router -> api -> service(s) -> repository      inside a module: only downward
                     |
                     v
  app.llm | app.rag | app.sandbox                   generic capabilities (models, RAG pure functions)
                     |
                     v
  app.core                                          config, db, errors, logs, kv (shared state), tracing
```

三条规则写在 `services/api/pyproject.toml` 的 `[tool.importlinter]`，`uv run lint-imports` 检查，CI 也跑：

1. **层次**：上层可以用下层，下层不能用上层（`core` 不知道有哪些业务模块）
2. **模块之间只通过对方的 `api.py` 和 `schemas.py`**：每份数据只归一个模块，别的模块不能直接碰它的 repository（有两个写明理由的例外：注销账号要知道所有集合；`users` 集合三个模块共用）
3. **模块内部也分层**：`router → api → service → repository`，只能往下引用

还有一条专门的：`learn/graph`（学习的图）只管编排，不许碰数据库和服务层。2026-11-29 加全局模型闸门时撞过这条：`learn/graph/tutor.py` 原来从 `app.llm` 包入口拿类型，入口里引用了闸门 → 共享状态 → 数据库，于是改成直接从 `app.llm.chat` 和 `app.llm.types` 拿。

放法和每个文件做什么见 [`codemap.md`](codemap.md)。

---

## 三 · 身份与安全

### 3.1 两种调用方，一个入口

所有业务接口都过 `app/deps.py` 的 `authenticate`：

| 调用方 | 带什么 | 后端怎么认 |
|---|---|---|
| 网页、桌面端（经过 Next.js 服务端） | `X-Internal-Key`（服务间密钥）+ `X-User-Id` | 用户在 Next.js 登录（Auth.js，会话在 cookie 里）。后端只确认请求来自 Next.js（`require_internal_key`，用 `secrets.compare_digest` 比较，防时序攻击），Next.js 说是谁就是谁 |
| 手机 App（直接调后端） | `Authorization: Bearer <访问令牌>` | 后端自己签的 JWT，验签名就知道是谁，不查库（`auth/services/tokens.py`） |

带了 `Authorization` 就只按令牌认：令牌不对直接 401，不会退回去读 `X-User-Id`。浏览器从来不直接调 FastAPI：网页的接口客户端 `apps/web/src/lib/api/client.ts` 第一行是 `import "server-only"`，被客户端组件引用时构建就失败，密钥不可能被打包进浏览器。

### 3.2 手机的两个令牌

- **访问令牌**：每个请求都带，15 分钟过期（发出去收不回，所以要短）
- **刷新令牌**：一串随机字符，库里只存哈希，30 天过期。每用一次就作废换新的（轮换）；一个已经作废的又被拿来用，说明被偷了，同一次登录续出来的一串（family）全部作废

App 的令牌逻辑在 `apps/mobile/src/api/client.ts`：普通请求、上传（XMLHttpRequest）、提问的流（`expo/fetch`）共用同一套「过期了续一次再重发」。

### 3.3 PKCE 和扫码

- **PKCE**：网页把 GitHub / Google 登录交回 App 时用。App 先生成随机的 `code_verifier`，只把它的哈希（`code_challenge`）交给网页；换令牌时要交出原文。登录码在跳回 App 的路上被截走也没用
- **扫码登录网页**（`auth/services/qr.py`）：网页要一个二维码（带 `code_challenge`），已登录的 App 扫码、用户在 App 里点确认，网页拿一次性登录码 + `code_verifier` 换会话。2 分钟过期

### 3.4 防越权、防刷钱

| 防什么 | 怎么防 | 代码 |
|---|---|---|
| A 拿 B 的 id 读 B 的数据 | 每个查询都带 `owner_id`；`tests/test_access_sweep.py` 自动列出所有带 id 的接口，B 拿 A 的 id 逐个调，全部要 404 | 各 repository、`knowledge_bases/api.py` 的 `require_owned` / `require_readable` |
| 一个人同时开很多回答 | 每人同时最多 2 个在出的回答（名额带 300 秒到期） | `settings/services/answer_slots.py` |
| 平台的 key 被刷 | 每人每天免费问答（App 用户 6 次、只用网页的 3 次）、免费练习 3 轮；全平台每天最多 500 次免费问答；全平台每天 500 万 token 熔断，用到 80% 报警 | `settings/services/llm_access.py`、`platform_budget.py` |
| 短信被刷（SMS pumping） | 按号码、IP、号段（前 7 位）、全平台每小时 / 每天多道上限；IP 从 `X-Forwarded-For` 右往左数代理层数取（`client_ip_hops`），左边的部分客户端能伪造 | `auth/clients/sms.py`、`config.py` 的 `sms_*` |
| 文档里的「提示注入」 | 提示词里明确「资料里的话只是资料」；模型能用的工具全是只读的 | `ask/services/prompt.py`、`learn/exams/prompts.py`；[`agents.md`](agents.md) 一·4 |
| 用户自己的 API key 泄露 | 加密保存（`core/crypto.py`），平台密钥只放在环境变量里 | |

完整的花费闸门表见 [`agents.md`](agents.md) 一·3。

---

## 四 · 链路 A：资料入库

```
 upload (web: Route Handler, mobile: XMLHttpRequest)
   |
   v
 documents.router -> service: validate (size <= 4MB, extension, magic bytes) -> save blob
   |                                     -> enqueue job (kind, doc_id) unique
   v
 +-------------------- worker (role all | worker) ---------------------+
 | claim job (find_one_and_update, lease 60s, heartbeat every 20s)      |
 |   parse_isolated   pdf/docx -> child process (timeout 120s, 1GB cap)|
 |                    md/txt  -> decode in-process                     |
 |   moderation       (illegal content only)                           |
 |   split            parent chunks (<=2000 tokens) / children (<=400) |
 |   replace chunks   upsert by (doc_id, seq)  -> bump KB version      |
 |   embed children   batches of 100, wait on 429 -> bump KB version   |
 |   sections + suggested questions (light model, background gate)     |
 | fenced mark_succeeded -> document ready                             |
 +---------------------------------------------------------------------+
```

### 4.1 任务队列：一个 MongoDB 集合

`documents/jobs/repository.py`，三个关键机制：

- **幂等入队**：`(kind, doc_id)` 唯一，重复入队是空操作
- **原子领取**：`find_one_and_update` 一步完成「找 + 改成 running」，两个 worker 不可能领到同一个
- **带围栏的收尾**：只有「当前这次领取」能写结果。worker 卡住、租约过期、别的 worker 接手以后，原来那个醒过来的迟到写入被丢掉

**租约和心跳**（`jobs/worker.py`）：领到任务时有 60 秒租约，处理时每隔 1/3 个租约续一次。进程死了不再续，租约过期后任务可以被别人重新领。失败按指数退避重试（2、4、8… 秒，封顶 60 秒）；确定重试也不会好的（`PermanentJobError`，比如文件损坏）直接 failed。

**处理函数必须幂等**：队列只保证「至少执行一次」，所以块按自然键 `(doc_id, seq)` 覆盖写，同样的输入跑两遍和跑一遍结果一样。「至少一次投递 + 幂等处理」= 效果上的恰好一次。

### 4.2 解析：放进子进程

`app/rag/parser/__init__.py` 的 `parse_isolated`，子进程入口 `app/rag/parser/child.py`。

- PDF / DOCX（有文件头 magic 的二进制格式）在子进程里解析，通过标准输入传字节、标准输出回一行 JSON
- 超时（`parse_timeout_seconds`，120 秒）就 kill，操作系统收回它的全部 CPU 和内存；Linux 上还限制子进程最多 1GB 内存
- md / txt 只是解码 UTF-8，不会卡，直接在当前进程做

为什么不用线程：Python 没法从外面停掉一个线程，卡住的线程会一直占着 CPU 和线程池的位置；吃光内存时整个服务一起被杀。代价是每次多起一个 Python 进程（约零点几秒），后台任务可以接受。

解析结果（规范文本）存进 `document_texts`，只解析一次：后面块的字符区间、查看原文、引用高亮都以它为准。

### 4.3 切块：父块和子块

`app/rag/splitter.py`。**子块**（≤400 token）只用来做向量匹配；**父块**（≤2000 token）只用来喂给模型。块切小匹配准但上下文不够，切大上下文够但匹配变钝，两层把这两件事拆开（[`architecture.md`](architecture.md) 第三节）。

块存在 `parent_chunks` / `child_chunks`（`documents/index/repositories/chunks.py`），`kb_id` 和 `owner_id` 冗余到每个块上：向量检索时在同一次查询里就按知识库和主人过滤。块是派生数据，删文档时硬删。

### 4.4 向量

`app/llm/embeddings.py`。平台固定一个向量模型（默认 Gemini `gemini-embedding-001`，768 维），存和查必须同一个模型。每个子块记下用的是哪个模型（`embedding_model` 字段），以后换模型时 `scripts/embedding_models.py` 能找出要重算的块。向量都归一化，点积就是余弦相似度。后台算向量时被限流（429）就按服务商说的时间等一等接着算；提问时不等，直接报「忙」。

### 4.5 章节和建议问题

切节（`documents/index/services/sectioning.py`）：有标题的按标题，没有的让模型切 5–12 节，学习按节出题。建议问题（`suggestions.py`）：用章节骨架让模型出几道题，再用真实的检索验证能答上来才留下。这两件事都只看骨架，用**便宜一档的模型**（`get_light_llm()`，配置 `ASKFOLIO_LLM_LIGHT_MODEL`，不配就是平台的模型），而且在 worker 里跑，属于**后台优先级**（第七节的闸门）。

### 4.6 知识库的内容版本号

`documents/index/repositories/versions.py`：`kb_content_versions` 集合里每个知识库一个计数。块的写入和删除（`replace_for_document`、`set_embeddings`、`delete_by_docs`）每次都把版本号加一。检索结果的缓存键里带它，内容一变旧缓存自然用不上（第五节）。加一放在块的仓库里，是因为能改变检索结果的只有块的写入和删除，业务路径（上传、重试、网页导入、拍照、删除）有很多条，在每条路上记得加一很容易漏。

---

## 五 · 链路 B：问答

### 5.1 整体

`ask/services/ask.py` 的 `start_answer`：

```
 question
   |
   v
 take answer slot (per user <= 2)
   |
   v
 require ready documents --> [multi-turn: condense follow-up, compact old turns]
   |
   v
 retrieve once (two-layer cache)  ----> choose key: platform quota / user's own key
   |
   v
 route: rules on question + retrieved docs
   |-- quick ---------> answer with these passages
   |-- agent ---------> research loop (<= 6 tool calls) -> evidence pool -> answer
   v
 SSE: [step...] -> sources -> delta... -> done
   |
   v
 record usage (incl. cached tokens) + history (with sources); release slot
```

检索放在选 key 之前：检索失败（向量服务不可用）时还没扣免费额度。多轮对话例外：改写追问要调模型，所以先选 key，后面失败再把这次退回去。快路和智能体都只扣一次免费回答。

### 5.2 检索

`documents/services/retrieval.py` 的 `retrieve`：

```
 question --embed (cached)--> vector --vector search (local | Atlas)--> candidates (20)
          --BM25 (hybrid only)------------------------------------> keyword candidates
                                  --> score gate (0.60) -> fuse -> [rerank] -> top 8
                                  --> fetch parents -> compose (<= 8000 tokens) -> [1] [2] ...
```

- 向量检索在哪做由 `ASKFOLIO_VECTOR_SEARCH` 决定：本地（`local`）把这个知识库的子块向量读出来在 Python 里算；线上必须是 `atlas`（MongoDB Atlas 的 `$vectorSearch`）
- 混合检索（`retrieval_mode=hybrid`）和重排（`rerank_provider`）默认都关着，每一项开不开都由评测决定（`services/api/eval/matrix.md`）
- 相似度门槛是「拒答」的第一道关：一段都不够相关时上下文为空，系统提示词让模型直接说「文档里没找到」

**两层缓存**（2026-11-29 加，存在共享状态里，第八节）：

| 缓存 | 键 | 什么时候作废 | 存多久 |
|---|---|---|---|
| 问题的向量 | 向量模型 + 维数 + 问题文字的哈希 | 不用作废（同样的字永远同样的向量） | 7 天，存成 float32 二进制（768 维 = 3KB） |
| 检索结果 | 主人 + 知识库 + 内容版本号 + 检索配置的哈希 + 问题的哈希 | 版本号变了、调了检索参数 | 6 小时 |

最常见的命中：建议问题（入库验证时已经检索过一次）、反复问同一句。**回答本身不缓存**：每个人的记忆、偏好、对话都不一样。缓存出错（Redis 连不上）只当没命中，记一条 L0003，请求照常走慢路。

### 5.3 快路还是研究智能体

`ask/agent/route.py` 的 `route`，只用规则，不调模型：

- 问题里有「比较 / 流程 / 步骤 / 所有 / 列出 / 汇总…」这类说法 → 智能体
- 先检索一次一段都没找到（换个说法也许能找到）→ 智能体
- 找到的段落分散在 3 份及以上文档里 → 智能体
- 其余走快路

配置 `ASKFOLIO_ASK_AGENT`：`auto`（默认，按上面的规则）、`off`（全走快路）、`always`（全走智能体）。

### 5.4 研究智能体

`ask/agent/graph.py`，用 LangGraph 写的「模型 ⇄ 工具」循环：

- 工具在 `app/modules/tools/`（检索、列文档、看大纲、读章节、图谱…），**全是只读的**
- 上限：每次提问最多 6 次工具调用（`MAX_TOOL_CALLS`）；证据池最多约 24000 字（约 8000 token），满了提示模型收尾
- 查到的段落和已有的重叠就不重复放进证据池
- **原地打转检测**（2026-11-29）：工具名 + 参数（文字参数去空白、不分大小写）和之前某次一模一样，就不再执行，告诉模型「这个调用已经做过，结果在上面；换个说法或者直接回答」。仍然算一次，所以一直重复也会很快到上限
- **同一轮的工具同时执行**（2026-11-29）：模型一次要了几个调用（比如搜三个词），`asyncio.gather` 一起跑，等最慢的那个就行。结果再按模型要的顺序收：证据编号 E1、E2… 和「查找过程」的顺序都和一个个跑时一样；其中一个出错（参数不对）不影响其他的
- 每查一步发一个 `step` 事件给前端（「查找过程」）；到了上限时，回答里要说清楚哪部分没找到

完整的讲解见 [`agents.md`](agents.md) 第二部分。

### 5.5 回答和流

- 提示词：`ask/services/prompt.py`。系统提示词里放规则、回答偏好、「关于你」；用户消息里放检索到的段落（`[1] [2]…`）和问题。模型回答时用 `[n]` 标出处
- 记忆：写回答前取这个知识库和全局的记忆（最多 12 条）放进提示词
- **SSE**（服务器推送事件）：后端按 `event: step | sources | delta | error | done` 一段段推。网页的路径是 浏览器 → Next.js Route Handler（`apps/web/src/app/api/kb/[id]/ask/route.ts`，只转发、不解析）→ FastAPI；手机用 `expo/fetch` 直接读流。浏览器断开时 `request.signal` 一路传到后端，后端停掉模型请求（不再花钱）
- 结束时 `_forward` 记一条用量（`llm_usage`，带 token、耗时、命中缓存的 token）和问答历史（连同来源，文档删了以后来源显示成灰色）

---

## 六 · 学习链路

### 6.1 一轮练习：跨很多次请求的图

`app/modules/learn/graph/graph.py`：

```
 START -> prepare_round -> make_question -> wait_answer -> grade
                               ^               ^ (interrupt) |
                               |               |             +- missed key points, no follow-up yet -> follow_up -+
                               |               +-------------|-------------------------------------------------+
                               |                             +- otherwise -> record -+- done -> summarize -> END
                               +-------------- next question ------------------------+
```

- 一轮跨很多次 HTTP 请求（开一轮、每题交一次答案），中间进程可能重启，所以要**存档器**（checkpointer）：每走完一个节点，LangGraph 把整个状态存进 MongoDB（`learn_checkpoints`），用 `thread_id`（= 这一轮的 id）区分
- `wait_answer` 里的 `interrupt` 让图停下；交答案的请求用 `Command(resume=答案)` 让图从停下的地方接着走
- 存档器用官方的同步版 `MongoDBSaver`，异步方法在**自己的线程池**里跑（`learn/graph/checkpoint.py`）；存档 30 天后由 TTL 索引自动删掉
- 每轮的模型调用有上限（固定一轮 40 次，自适应 50 次，`learn/rounds/services/setup.py`）
- 开一轮只写前两道题就返回，其余的在后台写（`learn/rounds/services/rest.py`），轮到第 3 题时 `make_question` 取进状态；后台写失败就当场写
- 存档按 LangGraph 默认的 `durability="async"` 写：存档在后台写，下一个节点不用等它（调用结束前一定写完）

设计和每个节点见 [`learn-loop.md`](learn-loop.md) 和 [`agents.md`](agents.md) 第三部分。

### 6.2 自适应辅导

从学习报告进入，模型决定下一步（出一道题 / 讲一张卡 / 结束），代码检查模型的决定是否合规（引用的那句原文必须真的在原文里、题型合法…）。交完答案时，下一步在后台准备（`learn/rounds/services/prepare.py`），交答案的请求不用等它；页面订阅 `GET /learn/rounds/{id}/events`（SSE），准备的每一步和最后的状态推过去（`decide` 用 `get_stream_writer()` 报，`events.py` 转）。`decide` 遇到暂时的故障整个节点重试一次（`RetryPolicy`）。见 [`agents.md`](agents.md) 第四部分。

### 6.3 复习：FSRS

`learn/review/schedule.py` 包了一层 py-fsrs。每张卡记难度、稳定性；每复习一次按评分（忘了 / 有点难 / 记得 / 很简单）更新，算出可提取率降到 90% 的那天作为下次到期。一轮里答错 → Again，追问后才答对 → Hard，直接答对 → Good。通用知识见 [`learning/learn/spaced-repetition.md`](learning/learn/spaced-repetition.md)。

### 6.4 记忆

`app/modules/memory/service.py`：

- **写**不在热路径上：每日后台 Agent 每天给活跃的人整理一次（或用户点「现在整理」）。最近的作答和提问 + 已有的记忆，一次模型调用决定新增 / 修改 / 删除，校验后写库
- **读**：问答写回答前、自适应辅导决定下一步前，取最多 12 条放进提示词
- 每人最多 60 条，满了不再新增，先让旧的被合并或删掉

见 [`agents.md`](agents.md) 第五部分、[`learning/agent/memory.md`](learning/agent/memory.md)。

### 6.5 每日后台 Agent

`app/modules/agenda/service.py`：每小时看一次，给最近 7 天活跃、今天还没跑完的人做三步：整理记忆 → 算今天各知识库到期多少张卡 → 写一句首页提醒。每一步做完写进 `daily_plans`，中途失败下次从没做完的那一步接着做。

多个实例时的做法（2026-11-29）：

```
 hourly loop on every instance
   |
   v
 try_lock("agenda:sweep", ttl 50 min) --- held by another instance ---> skip this hour
   |
   v
 active users, not done today --> up to 4 in parallel
   |                                  |
   |                                  v
   |                        try_lock("agenda:{user}:{date}", ttl 10 min) -- held --> skip
   |                                  |
   |                                  v
   |                        memory -> plan -> message  (model calls: background priority)
   v
 unlock sweep
```

- **扫描锁**：同一时刻只有一个实例在扫，扫完就放开
- **每人锁**：同一个人同一天，同一时刻只有一处在跑（另一个实例、首页上的「刷新」都算）
- 锁都带到期时间：实例跑到一半崩了，锁到期自己作废
- 共享状态出错时跳过这一轮（宁可晚一点，也不要两个实例同时给所有人跑一遍）
- 配置 `ASKFOLIO_DAILY_AGENT=true` 才打开

### 6.6 其他用模型做事的流程

- **知识点图谱**（`knowledge_graph/pipeline.py`）：LangGraph 一次跑完（不跨请求，不需要存档）：抽取 → 合并 → 整理 → 检查 ⇄ 修正（最多几轮）→ 落成图 → 给每条联系找原文证据（代码逐字核对引用）。在后台任务里跑，后台优先级。抽取那一步每批原文的结果存进共享缓存（按原文的指纹），加一份文档重建时没变的批不再调模型
- **编程题**：沙箱（`app/sandbox/`：本地或 E2B）跑测试判分
- **按样卷出题**：`learn/exams/`
- **MCP 服务端**（`app/mcp/`）：用个人访问令牌把知识库开放给 Claude Code / Cursor，七个只读工具

---

## 七 · 模型层

所有外部模型服务都关在 `app/llm/`，**全项目只有这一层 import 模型 SDK**。

### 7.1 网关接口

`app/llm/chat/base.py` 的 `LLMGateway`（Protocol，结构化类型）只有两个方法：

- `stream(...)`：流式生成，先产出若干 `TextDelta`，最后恰好一个 `Completion`（这次调用的「账单」：模型、结束原因、输入输出 token、其中命中缓存的输入 token）
- `tool_turn(...)`：带工具调用一次（不流式），研究智能体每一步用它

两种协议各一个实现：`chat/anthropic.py`（Claude 的 Messages API）和 `chat/openai.py`（OpenAI 的 Chat Completions 格式：OpenAI、Gemini、DeepSeek、通义千问、OpenRouter 都提供兼容地址）。SDK 的异常都翻译成三种：`LLMUnavailableError`（暂时不可用，可以重试）、`LLMRequestError`（请求被拒，我们的配置问题）、`UserLLMRejectedError`（用户自己的 key 有问题）。

服务商目录在 `app/llm/providers.py`：加一家只要加一行。`base_url` 写死，不让用户填（用户填的地址由我们的服务器去请求，可以被拿来探测内网，即 SSRF）。

### 7.2 两种 key

| | 谁出钱 | 选哪个模型 | 从哪拿 |
|---|---|---|---|
| 平台的 key | 我们 | 平台定（`ASKFOLIO_LLM_PROVIDER` / `_MODEL` / `_API_KEY`） | `get_llm()`；便宜一档 `get_light_llm()` |
| 用户自己的 key | 用户 | 用户在设置页选 | `build_gateway(...)`（按服务商 + 模型 + key 缓存实例，复用连接池） |

`settings/services/llm_access.py` 决定这次用哪一种：用户填了自己的 key 且选择优先用它 → 用户的；否则扣平台的免费额度（扣之前先查全平台预算熔断）。选出来的叫一个租约（`Lease`），失败时按规则退还免费次数。

### 7.3 全局模型闸门

`app/llm/gate.py`（2026-11-29）。模型服务商按每分钟请求数 / token 数限速。没有闸门时，100 个人同时提问就是 100 个请求一起打过去，一起撞上限速、一起慢慢超时。

```
 request --> [ gate: N slots shared by all instances ] --> model provider
                  | full: wait up to 8s, then 503 "busy, try again shortly"
 background work --> [ background slots = N x 0.5 ] --> [ gate ]
```

- 平台的网关外面套一层 `GatedGateway`：每次调用先在闸门排队拿名额，结束（写完 / 出错 / 用户断开）时归还。流式回答要等整个流结束才还
- 用户的请求在门口最多排 `llm_gate_wait_seconds`（8 秒），排不上就快速失败。这叫**背压**：下游扛不住时把压力挡在入口，而不是让它在内部堆积
- **两种优先级**：后台任务（索引、每日 Agent、图谱）先占「后台名额」（总数的一半），再占总名额，所以后台再忙也总给用户留着位置；后台最多排 10 分钟。用 `with gate.background():` 标出后台，标记存在 ContextVar 里，跟着当前异步任务走
- 名额存在共享状态的信号量里，带到期时间（进程崩了没还的名额到期作废）。共享状态出错时**放行**（闸门坏了不能让所有人都问不了）
- 用户自己的 key 不过闸门：花的是他自己的限速和钱
- **按模型分池**：主模型用 `llm:all`，便宜一档的模型（`get_light_llm()`）用 `llm:light:all`，各算各的名额（`ASKFOLIO_LLM_GATE_LIGHT_LIMIT`，不设和主模型一样多）。服务商按模型分别限速；共用一个池的话，入库高峰会把用户提问挤在门外
- **告诉前端几秒后再试**：排不上时的 503 带 `details.retry_after`（`llm_gate_retry_after_seconds`，默认 4 秒），同时放进标准的 `Retry-After` 响应头（`main.py` 的 `_error_response`，短信发太快的 429 也一样）。网页和手机收到后自动重试一次（`@askfolio/core` 的 `autoRetryDelay`，最多等 10 秒），用户看到的只是多转了几秒；还是满的才显示「稍后再试」。只重试流开始之前的错误：流开始以后再出错，前面的字已经显示了
- 配置：`ASKFOLIO_LLM_GATE_LIMIT`（默认 20，0 = 关）、`_LIGHT_LIMIT`、`_BACKGROUND_SHARE`、`_WAIT_SECONDS`、`_RETRY_AFTER_SECONDS`、`_SLOT_SECONDS`

### 7.4 提示词缓存

服务商把「从开头到某个标记」的提示词存几分钟，下一个请求开头一字不差时直接读缓存：这部分输入按约 0.05–0.1 倍计费，首字也更快。

- Claude 要显式标：`chat/anthropic.py` 把系统提示词写成带 `cache_control: {type: "ephemeral"}` 的文本块。请求按 工具 → 系统提示词 → 消息 的顺序拼，缓存是前缀匹配，所以标记放在系统提示词末尾。出题、批改、教练的系统提示词是常量，所有用户一样，能跨用户命中；每次不同的原文和问题都在后面的消息里
- 智能体（`tool_turn`）每一步都把之前所有的工具结果重发一遍，越往后越长：**最后一条消息也打一个标记**（`_cached_messages`）。下一步的请求开头和这一步一字不差，之前的历史整段读缓存，只有新加的工具结果算全价。一个请求最多 4 个标记，这里用 2 个
- OpenAI 和 Gemini 是自动缓存，不用改请求，用量里报 `prompt_tokens_details.cached_tokens`
- 两家的口径统一成「`input_tokens` = 输入总数，`cached_input_tokens` = 其中读自缓存的」，记进 `llm_usage`；`scripts/llm_costs.py` 按缓存价估钱，并显示每一步的命中比例。一直是 0% 说明前缀每次都在变

### 7.5 结构化输出、计时、假模型

- `app/llm/structured.py` 的 `ask_json`：出题、批改、切节、建议问题这类要 JSON 的调用都走它；解析失败重问一次（L0002），被截断的直接报错；用户在等的步骤有时限
- `app/llm/timing.py` 的 `timed()`：给每次调用补上步骤名（`Step`，见 `app/llm/types.py`）、首字时间、总时间，打一个 OpenTelemetry span，并经过故障开关（第九节）
- `app/llm/fake.py`：压测用的假模型（`ASKFOLIO_FAKE_LLM_SECONDS`，只许在开发环境）。每次回答花 N 秒、一段段吐字，不联网不花钱；它在闸门**里面**，压测能看到闸门满了以后的表现

---

## 八 · 共享状态与扩容

### 8.1 为什么需要「共享状态」

线上会开不止一个实例。放在进程内存里的缓存、计数，每个实例各有一份，互相看不见：限流会变成「每个实例各限 N 个」，锁也锁不住别的实例。所以缓存、锁、信号量都放在所有实例都能看到的地方。

### 8.2 一个接口，两种实现

`app/core/kv/`（2026-11-29）：

| 用法 | 方法 | 用在哪 |
|---|---|---|
| 缓存 | `get` / `set(ttl)` / `delete` | 问题的向量、检索结果 |
| 锁 | `try_lock(owner, ttl)` / `unlock(owner)` | 每日 Agent 的扫描锁、每人锁 |
| 信号量 | `acquire(holder, limit, ttl)` / `release` / `holders` | 全局模型闸门（总名额、后台名额） |

```
                 app.core.kv.get()
                        |
        ASKFOLIO_REDIS_URL set?
          no  |                  | yes
              v                  v
   +--------------------+   +----------------------------+
   | MongoKV            |   | RedisKV                    |
   | kv_cache           |   | SET key value PX ms        |
   | kv_locks           |   | SET key owner NX PX ms     |
   | kv_semaphores      |   | ZSET + Lua script (atomic) |
   | TTL index cleanup  |   | keys prefixed "askfolio:"  |
   +--------------------+   +----------------------------+
```

- **MongoDB 版**（默认）：三个带 TTL 索引的集合。TTL 线程大约每 60 秒才删一次，所以读的时候自己再比一次 `expires_at`。锁靠「不存在或已过期才写入」+ 唯一索引；信号量靠「数组里还不到 limit 个才 `$push`」的条件更新，都是一个原子操作
- **Redis 版**：数据都在内存里，每次操作不到 1 毫秒。锁是 `SET NX`（一条命令完成「看有没有人 + 占住」）；信号量是有序集合（成员 = 持有者，分数 = 到期时刻），「删过期的 → 数一数 → 不满就加」写成一段 Lua 脚本，Redis 执行脚本时不插入别的命令。释放锁也用脚本（「是我的才删」）
- **降级**：缓存出错当没命中；闸门出错放行；每日 Agent 出错跳过这一轮。都记 L0003
- 同一组测试分别跑两种实现（`tests/test_kv.py`）；CI 里有 Redis 服务，并把缓存、闸门、每日 Agent 的测试在 Redis 上再跑一遍

什么时候切到 Redis：多实例共享的限流每个请求都要查、要很快时，或者要跨实例推消息时（[`scale-checklist.md`](engineering/scale-checklist.md) 阶段 3）。切换只改一个环境变量。

### 8.3 两种实例

`ASKFOLIO_ROLE`（`app/main.py` 的 lifespan）：

| role | 做什么 |
|---|---|
| `all`（默认） | 接请求 + 跑后台（文档处理、每日 Agent）。本地开发、只开一个实例时 |
| `api` | 只接请求，可以开好几个 |
| `worker` | 只跑后台（也照常回 `/health`，平台的健康检查要用）。上传高峰时多开几个 |

同一个镜像，在 Railway 上建两个服务、设不同的环境变量。拆开以后，一下子传几十份 PDF 只让后台排队变长，不拖慢别人的提问。队列在 MongoDB 里、领任务带租约，开几个 worker 都不会重复处理。

### 8.4 压测的数字

`services/api/loadtest/`（2026-11-29，本机、单个进程、假模型每次 5 秒，详见那里的 README）：

- **关掉闸门**：200 个回答同时在流，一个都没失败，但首字从 0.3 秒涨到 1.5 秒。一个实例舒服的范围大约是同时 100 个回答
- **闸门 20 个名额**：超过的请求在 8 秒时收到「人多，稍后再试」，没有一个慢慢等到超时，服务也没被拖垮

### 8.5 按规模该做什么

压力主要来自「同时在等模型的请求」：日活 × 约 10%（同时在线）× 约 25%（同时在等模型）。先撞墙的是模型服务商的限速和每天的花费，其次是上传高峰时的解析和向量化。每个阶段（上架前、日活百 / 千 / 万）要提前做的事和信号见 [`engineering/scale-checklist.md`](engineering/scale-checklist.md)，为什么这么做见 [`ideas/engineering/production-readiness.md`](ideas/engineering/production-readiness.md)。

---

## 九 · 可观测与运维

| 方面 | 做法 | 代码 / 文档 |
|---|---|---|
| 日志事件 | 每种日志一个编号（L + 模块 2 位 + 序号 2 位），只通过 `log_event()` 打；级别跟着事件走。按编号搜就能找到同一类问题 | `app/core/logs.py` |
| 错误码 | 前后端的契约，前端按错误码显示文案（`packages/core` 的中英文案） | `app/core/errors.py` |
| Sentry | 后端和手机接了；ERROR 级别自动上报，少数 WARNING（预算 80%、短信到全平台上限）单独上报好设报警 | `logs.py` 的 `_ALSO_TO_SENTRY` |
| 链路追踪 | OpenTelemetry：一次运行一棵 span 树（`ask` → `retrieve` / `llm.<step>` / `agent.turn` / `tool.<name>`）。`ASKFOLIO_TRACING=off|console|langfuse|otlp`；提示词和回答内容只在 `ASKFOLIO_TRACE_CONTENT=true` 时记 | `app/core/tracing.py` |
| 成本 | 每次模型调用一条 `llm_usage`；`scripts/llm_costs.py` 按步骤和模型汇总耗时、token、命中缓存比例、估算花费 | |
| 故障演练 | `ASKFOLIO_FAULTS="grade=error,ask=slow:20"`（只许在开发环境）：让某一步故意失败 / 变慢，看用户看到什么、额度退没退、日志对不对 | `app/core/faults.py`、[`engineering/fault-drills.md`](engineering/fault-drills.md) |
| 健康检查 | `/health`（进程活着）、`/health/ready`（数据库能连，Railway 用它） | `app/main.py` |
| CI | `frontend`（所有前端包的类型检查、lint、单元测试）；`api`（MongoDB + Redis 服务，pytest、在 Redis 上再跑一遍共享状态相关测试、ruff、mypy、lint-imports）；`contract`（重新生成接口类型，必须和提交的一致） | `.github/workflows/ci.yml` |
| 评测 | 检索评测每周一跑一次，和 `eval/baseline.json` 比，掉得多就失败；回答质量、图谱、OCR、智能体轨迹的评测手动跑（要花钱） | `.github/workflows/eval.yml`、`services/api/eval/` |
| 本地约束 | Claude Code 的 hooks：拦下 `next build` 和整个目录的 `ruff format`；改完文件跑 lint；结束前跑类型检查 | [`engineering/harness.md`](engineering/harness.md) |

---

## 十 · 部署与配置

### 10.1 各端怎么上线

| 端 | 平台 | 要点 |
|---|---|---|
| 后端 | Railway | `services/api/Dockerfile`，单个 uvicorn 进程（`exec` 让关机信号到得了 uvicorn，走 lifespan 的关闭流程）；`railway.json` 的健康检查 `/health/ready`。要拆实例就建第二个服务，设 `ASKFOLIO_ROLE` |
| 网页 | Vercel | https://askfolio.net；连后端用 `ASKFOLIO_API_URL` + 服务间密钥 |
| 手机 | EAS Build / Submit | 正式包走 App Store 审核；只改 JS 的修复用 EAS Update（热更新，按 App 版本号分发，`app.json` 的 `runtimeVersion`）；后端 `GET /app/config` 给最低支持版本和功能开关，更旧的 App 一打开就提示更新 |
| 桌面 | Electron | 窗口加载网页；以后在官网放签名 + 公证的 dmg |

上线步骤和清单：[`release/checklist.md`](release/checklist.md)。

### 10.2 后端的环境变量（按用途）

全部以 `ASKFOLIO_` 开头，定义和默认值在 `app/core/config.py`（启动时就校验，少配关键的一项宁可启动失败）。

| 用途 | 变量 |
|---|---|
| 运行环境 | `ENVIRONMENT`（默认 production；本地写 development 才放开开发用的便利） |
| 数据库 | `MONGO_URL`、`DB_NAME` |
| 鉴权 | `INTERNAL_API_KEY`（服务间密钥）、`TOKEN_SECRET`（签访问令牌）、`CREDENTIALS_KEY`（加密用户的 key）、`APPLE_CLIENT_IDS` |
| 平台模型 | `LLM_PROVIDER`、`LLM_MODEL`、`LLM_API_KEY`、`LLM_LIGHT_MODEL`（便宜一档，同服务商同 key） |
| 向量和检索 | `EMBEDDING_PROVIDER` / `_MODEL` / `_DIMENSIONS` / `_API_KEY`、`VECTOR_SEARCH`（线上 `atlas`）、`VECTOR_QUANTIZATION`（索引压缩，默认 `scalar`）、`RETRIEVAL_*`、`RERANK_*` |
| 花费和额度 | `FREE_TURNS_PER_DAY`、`FREE_TURNS_PER_DAY_WEB`、`LEARN_FREE_ROUNDS_PER_DAY`、`PLATFORM_DAILY_TURN_CAP`、`PLATFORM_DAILY_TOKEN_BUDGET`、`MAX_CONCURRENT_ANSWERS`、`MAX_DOCUMENTS_PER_USER` / `MAX_CHUNKS_PER_USER`（每人能存多少，30 份 / 3,000 个子块 ≈ 1,500 页） |
| 全局闸门 | `LLM_GATE_LIMIT`、`LLM_GATE_BACKGROUND_SHARE`、`LLM_GATE_WAIT_SECONDS`、`LLM_GATE_SLOT_SECONDS` |
| 扩容 | `ROLE`（all / api / worker）、`REDIS_URL`（不设 = 共享状态用 MongoDB） |
| 后台 | `WORKER_ENABLED`、`DAILY_AGENT`、`JOB_LEASE_SECONDS`、`PARSE_TIMEOUT_SECONDS` |
| 短信 | `SMS_PROVIDER`、`ALIYUN_*`、`SMS_*` 上限、`CLIENT_IP_HOPS`、`REVIEW_PHONE` / `REVIEW_CODE`（审核账号） |
| App | `MIN_APP_VERSION`、各功能开关（`*_ENABLED`，经 `GET /app/config` 发给网页和 App） |
| 观测 | `SENTRY_DSN`、`TRACING`、`TRACE_CONTENT`、`OTLP_ENDPOINT` |
| 只许开发环境 | `FAULTS`（故障演练）、`FAKE_LLM_SECONDS`（压测用的假模型） |

注意：密钥变量不用时要删掉，不能设成空字符串。空字符串会被当成「有 key，内容是空的」。

---

## 十一 · 一次提问的完整旅程

在网页上问「怎么把 api 部署到 Railway？」，按时间顺序：

1. **浏览器**：Ask 页把问题 POST 给 Next.js 的 `/api/kb/{id}/ask`
2. **Next.js**：`apps/web/src/app/api/kb/[id]/ask/route.ts` 校验问题不为空，`lib/api/client.ts` 的 `askStream` 从登录会话取用户 id，加上 `X-Internal-Key` + `X-User-Id` 转给 FastAPI。浏览器的 `request.signal` 一起传过去
3. **FastAPI 鉴权**：`app/deps.py` 的 `authenticate` → `require_internal_key` 比对密钥 → `get_current_user_id` 得到用户 id
4. **路由**：`ask/router.py` 收到请求，调 `ask/services/ask.py` 的 `start_answer`
5. **名额**：`llm_access.take_answer_slot` 在 `answer_slots` 占一个名额（这个人已经有 2 个在出就 429）
6. **归属和文档**：`require_owned` 确认知识库是他的；`_require_ready_documents` 确认有处理好的文档（没有就 409）
7. **检索**：`documents/services/retrieval.py` 的 `retrieve`：
   - 读这个知识库的内容版本号（`versions.get`）→ 拼出检索结果的缓存键 → `kv.cached_get`。命中就直接用
   - 没命中：`embed_query` 先查问题向量的缓存，没有才调向量模型 → 向量检索（Atlas）→ 门槛 → 取父块 → 组装成 `[1] [2]…` → 写回缓存
8. **选 key**：`llm_access` 看他有没有自己的 key；没有就查全平台预算、扣一次免费问答，拿到平台网关（外面套着全局闸门）
9. **路由**：`route` 看问题和检索结果。这个问题只涉及一份文档、没有「流程 / 对比」这类词 → 快路
10. **提示词**：`prompt.py` 的 `build_system_prompt`（规则 + 回答偏好 + 「关于你」）+ `build_user_message`（段落 + 问题）+ 最多 12 条记忆
   - **回答缓存**：`answer_cache.py` 把「模型 + 系统提示词 + 每条消息 + 生成参数」算一个哈希。一天之内一字不差地问过（平台的 key、上一次正常说完）就直接回放那次的回答，不调模型，用量记 0 个 token；免费次数照常扣。键就是输入本身，所以不用作废：文档、记忆、偏好一变，输入就变了。能命中的多是「同一个人新开对话问同一句话」（只有主人能提问）
11. **闸门**：`GatedGateway.stream` 调 `gate.enter()`，在共享状态的信号量 `llm:all` 里占一个名额（满了最多等 8 秒，再满回 503 + `Retry-After`，前端等几秒自动重试一次）
12. **调模型**：`chat/anthropic.py`（或 `openai.py`）发流式请求，系统提示词带缓存标记；`timing.timed` 记首字时间、打 span
13. **流回去**：`ask/router.py` 先发 `sources` 事件（出处列表），再把每段 `TextDelta` 变成 `delta` 事件；Next.js 原样转给浏览器，界面一段段出字，`[1]` 变成可以点的角标
14. **收尾**：最后的 `Completion` 到了 → `_forward` 记一条 `llm_usage`（token、耗时、命中缓存的 token）和问答历史；闸门名额和回答名额都归还（`finally` 里，用 `anyio.CancelScope(shield=True)` 挡住取消，用户中途关页面也能还上）
15. **用户中途关页面**：浏览器断开 → Next.js 的 `request.signal` abort → FastAPI 的流被取消 → 网关 `aclose()` 把关闭传给 SDK，断开和服务商的连接，不再计费；第一个事件发出去之前就失败的，免费次数退回

如果第 9 步判断成复杂问题，第 10 步之前会先跑研究智能体（第五节 5.4）：每一轮 `tool_turn` 也过闸门，每调一个工具发一个 `step` 事件，最后带着证据池去写回答。

---

## 十二 · 名词表

| 名词 | 意思 |
|---|---|
| 链路 A / 链路 B | 入库（资料进系统）/ 问答（问题出答案），见第一节 |
| BFF | Backend For Frontend：浏览器只和 Next.js 说话，Next.js 服务端再调后端，密钥留在服务端 |
| 服务间密钥 | `X-Internal-Key`：后端只信任知道它的调用方（Next.js 服务端） |
| 访问令牌 / 刷新令牌 | 手机 App 用的两个令牌：前者每个请求带、15 分钟过期；后者只用来换新的、30 天过期、每用一次轮换 |
| PKCE | 先给哈希、兑换时交原文的登录码绑定方式，截走登录码也没用 |
| 父块 / 子块 | 两层切块：子块（≤400 token）做向量匹配，父块（≤2000 token）喂给模型 |
| 规范文本 | 每种文件格式解析出来的统一文本（Markdown 或纯文本），块的字符区间都指向它 |
| 向量（embedding） | 把一段文字变成一串数字，意思相近的文字向量也相近 |
| 检索 | 按问题找出最相关的段落：向量检索（按意思）+ 可选的关键词检索（BM25）+ 可选的重排 |
| 内容版本号 | 每个知识库一个计数，块写入或删除就加一；缓存键带它，内容一变旧缓存就用不上 |
| 任务队列 | `jobs` 集合，后台任务排在这里，worker 来领 |
| 租约 / 心跳 | 领到任务后「这段时间归我」；处理中定期续租，进程死了租约过期别人能接手 |
| 围栏 | 只有当前这次领取能写任务结果，过期的迟到写入被丢掉 |
| 幂等 | 同样的操作做两遍和做一遍结果一样 |
| worker | 处理任务队列的循环；`ASKFOLIO_ROLE=worker` 的实例只做这个（和每日 Agent） |
| 快路 / 研究智能体 | 问答的两条路：检索一次就回答 / 模型自己决定再查什么（最多 6 次工具调用） |
| 工具 | 智能体能做的动作（检索、看大纲、读章节…），全是只读的 |
| 原地打转 | 智能体重复做一模一样的工具调用；被检测到就不再执行 |
| SSE | 服务器推送事件：一个 HTTP 响应里一段段推 `event: ... data: ...`，用来流式出字 |
| 存档器（checkpointer） | LangGraph 把图的状态存下来，停下后能接着跑；学习的一轮用它跨请求 |
| interrupt / resume | 图在某个节点停下等外部输入 / 带着输入接着跑 |
| FSRS | 间隔重复的排期算法：按记忆的难度和稳定性算下次复习时间 |
| 每日后台 Agent | 每小时扫一次，给活跃的人整理记忆、算到期卡、写提醒 |
| 网关 | 模型层对外的接口（`LLMGateway`），业务代码只认它，不认具体 SDK |
| 平台的 key / 用户自己的 key | 我们出钱、平台选模型 / 用户出钱、用户选模型 |
| 租约（Lease，模型层） | 这次请求用哪把 key、扣了哪些额度；失败时据此退还 |
| 全局模型闸门 | 所有实例加起来同一时刻最多 N 个平台模型请求；满了排队，排太久快速失败 |
| 背压 | 下游扛不住时把压力挡在入口（快速拒绝），不让它在内部堆积到全部超时 |
| 后台优先级 | 后台任务只能占闸门的一部分名额，总给用户的请求留位置 |
| 提示词缓存 | 服务商缓存请求开头不变的部分，下次命中时便宜、更快；前缀差一个字就不算 |
| 共享状态 | 所有实例都能看到的缓存、锁、信号量（`app/core/kv`，MongoDB 或 Redis） |
| 锁 | 同一时刻只许一个持有者；带到期时间，持有者崩了自动作废 |
| 信号量 | 同一时刻最多 N 个持有者；闸门用它 |
| TTL 索引 | MongoDB 按时间字段自动删除过期文档的索引（后台线程约每 60 秒一次） |
| 降级 | 依赖出问题时退回一个更差但能用的做法（缓存当没命中、闸门放行） |
| 熔断 | 全平台今天的 token 用到预算就暂停免费回答，防止钱一夜烧光 |
| 故障开关 | 开发环境里让某一步故意失败 / 变慢，用来演练 |
| 假模型 | 压测用的不联网的模型，按设定的秒数吐字 |
| role | 实例的角色：`all` / `api` / `worker` |
| 热更新（OTA） | 只改了 JS 的修复不经过商店审核直接推给已安装的 App |
