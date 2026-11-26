# Askfolio 后端与 LLM 层梳理（面试版）

> 最后更新：2026-11-09（Day 5 之后，含多模型网关、用户自带 key、每日免费额度、统一响应外壳）
> 用途：面试时介绍「这个项目的后端和 LLM 部分」。按面试官通常的提问顺序组织，每一节都标了对应的代码位置。
> 读法：先看第十二节的讲法和追问，再按需回到前面各节找细节。

---

## 一、一句话定位和技术栈

> Askfolio 是一个 AI 知识库：用户上传文档，系统在后台解析、切分；用户针对自己的文档提问，回答流式返回。

| 层 | 选型 |
|---|---|
| 前端 | Next.js 15（App Router，Server Components / Server Actions），Auth.js 登录（GitHub / Google） |
| 后端 | FastAPI（Python 3.12，全异步），Pydantic 校验，mypy strict |
| 数据库 | MongoDB（PyMongo 自带的异步客户端），任务队列也用 MongoDB 自己实现 |
| LLM | 自己封装的网关：Claude 原生协议 + OpenAI 兼容协议，覆盖 6 家服务商 |
| 部署 | 前端 Vercel，后端 Docker on Railway，数据库 MongoDB Atlas，Sentry 监控 |
| 测试 | pytest（真实 MongoDB，139 个用例），Playwright e2e（10 个用例） |

---

## 二、整体架构

### 请求路径：浏览器从不直接访问后端（BFF - Backend For Frontend 结构）

```
浏览器 ──► Next.js 服务端 ──X-Internal-Key + X-User-Id──► FastAPI ──► MongoDB
            （登录会话在这里）                                  └──► LLM 服务商（Claude / 千问 / Gemini…）
```

BFF 的好处：

1. **登录只放在 Next.js 一处**：OAuth 跳转和回调、加密的 JWT cookie、读会话都由 Auth.js 现成提供；服务端渲染页面时 Next.js 本来就要知道用户是谁，直接拿得到。FastAPI 完全不碰登录，只认 `X-Internal-Key` + `X-User-Id` 两个请求头，保持纯业务。（如果浏览器直连 FastAPI，登录就得在 FastAPI 里自己实现一套，Next.js 渲染页面时还要能读懂它发的会话，两边都得懂登录。）
2. **身份伪造不了**：`X-User-Id` 本身谁都能填，但 FastAPI 只信任 Next.js，没有正确的服务间密钥一律 401（`deps.py` 的 `require_internal_key`，用 `secrets.compare_digest` 做恒定时间比较，防时序攻击）。所以用户 id 只能由 Next.js 服务端填，浏览器伪造不了。
3. **密钥和内部地址不外露**：服务间密钥、FastAPI 的地址只在服务端的环境变量里，浏览器看不到，后端可以不对公网开放。
4. **没有跨域**：浏览器始终只访问自己的域名，FastAPI 不用配 CORS，cookie 也不用跨站。
5. **按页面整理数据**（BFF 名字的本意）：中间这一层可以合并请求、改字段、做服务端渲染，后端接口不用为了某个页面去改。比如写操作走 Server Action，流式问答走 Route Handler（`app/api/kb/[id]/ask/route.ts`）转发 SSE：Server Action 要等函数执行完才一次性返回，做不了「边生成边推送」；Route Handler 返回的是可以一直不关闭的 HTTP 响应。

### 后端分层（`services/api/app/`）

```
main.py / deps.py / indexes.py   接线：把各模块拼起来（挂路由、依赖注入、启动时建索引、登记删除时谁跟着删）
modules/        业务模块：auth、profile、settings、knowledge_bases、documents、ask、learn
  └ 每个模块里：router.py      ③ 接口层：收参数、调 service、定状态码；不碰数据库
              service.py     ④ 服务层：业务规则和编排；权限判断集中在 knowledge_bases/service.py
              repository.py  ⑤ 存储层：唯一直接操作 MongoDB 的地方，对外只用字符串 id
              schemas.py     这个模块的请求 / 响应模型（Pydantic）
              api.py         给别的模块用的公开函数；别的模块只能 import api.py 和 schemas.py
rag/            纯函数：解析、切分、组装上下文；不碰数据库、不调模型，可以单独测
llm/            ⑥ 外部依赖：LLM 网关，业务代码只认接口，不认任何 SDK
core/           基础设施：配置、数据库连接、错误码、日志、响应外壳，不依赖任何业务模块
```

依赖只能往下走：接线 → modules → llm / rag → core。`uv run lint-imports` 检查这条规则和「模块之间只通过 api / schemas」（规则在 `pyproject.toml`，CI 也跑）。

| 文件 | 职责 |
|---|---|
| `main.py` | `lifespan`（连库、建索引、启动后台 worker）、挂路由、全局异常处理、健康检查、登记删除时的连带清理 |
| `deps.py` | 依赖注入：数据库、当前用户、服务间密钥、平台 LLM 网关、用户网关工厂 |
| `indexes.py` | 启动时建所有集合的索引 |
| `core/schemas.py` | 响应外壳 `Resp`、分页 `Page`、错误响应体 |
| `core/errors.py` | 错误码和领域异常 |
| `core/config.py` | 所有配置从环境变量来，启动时就校验 |
| `core/crypto.py` | 用户 API key 的加密存储 |
| `core/cleanup.py` | 删除时的连带清理：被删的一方只发通知，谁跟着删由 `main.py` 登记 |

**为什么要分层**：路由只管 HTTP，换存储只改 repository；领域异常不依赖 HTTP，同一个 service 被后台 worker 调用时抛出的仍然是有意义的异常。

---

## 三、两条主链路

### 链路 A：上传文档（慢、异步）

```
POST /knowledge-bases/{id}/documents
  → documents/router.py
    → documents/services/documents.py upload()
        ├ require_owned()             只有主人能传
        ├ 校验类型和大小               扩展名白名单；只多读 1 个字节判断是否超限
        ├ sha256 去重                  同一文件传两次返回原来那条（200）
        ├ 存原文 → 写文档记录 → 计数 +1 → 入队任务
  ← 立刻返回 201，status = pending

后台 worker（和 API 同一个进程、同一个事件循环）
  → jobs.claim() 原子领取 + 租约
  → documents/index/services/indexing.py：rag/parser 解析 → rag/splitter 切成父块 / 子块 → 存块
  → 标记 ready / failed
前端每 2 秒刷新一次，直到没有 pending / processing 的文档
```

**为什么异步**：解析、以后的嵌入都慢而且会失败。放进队列才能重试、退避，worker 崩了也能接着做；接口本身只负责「安全地收下」。

### 链路 B：提问（快、流式）

```
浏览器 → Next.js Route Handler（原样转发 SSE，带上取消信号）
  → ask/router.py                         把事件写成 SSE：delta* → done | error
    → ask/services/ask.py start_answer()
        ├ require_owned()                  只有主人能问（花的是主人的额度或钱）
        ├ 至少一份文档已就绪                 否则 409，不花钱调模型
        ├ settings/services/llm_access.py acquire() 决定这次用谁的 key，必要时扣一次免费额度
        └ gateway.stream()                 先等到第一个事件，再开始返回响应
  ← 一段一段推回浏览器；最后一个 done 事件带 token 用量
```

细节放在第六节「LLM 层」。

---

## 四、数据设计

### 集合

| 集合 | 存什么 | 说明 |
|---|---|---|
| `knowledge_bases` | 知识库 | 带 `owner_id`、`visibility`（private / public）、冗余的 `document_count` |
| `documents` | 文档元数据 | 文件名、状态、sha256、统计 |
| `document_blobs` | 原始字节 | 和元数据分开：列表页不该把文件内容读出来 |
| `jobs` | 任务队列 | 状态、租约、尝试次数 |
| `parent_chunks` / `child_chunks` | 切分结果 | 只存原文区间 `[char_start, char_end)`，不存文字 |
| `user_settings` | 用户自己的模型和 key | key 是密文，只回传后 4 位 |
| `quota` | 每日免费额度计数器 | 带 TTL，过期自动删 |
| `llm_usage` | LLM 用量流水 | 谁、用谁的 key、哪个模型、多少 token |

### 建模决策

- **`owner_id` 冗余到每条记录上**：数据隔离在同一次查询里完成，不依赖调用方先查过知识库。
- **计数用 `$inc` 原子加减**，不是读出来加一再写回。
- **切分结果只存区间**：文字从原文里截。以后做引用溯源时，引用就是一个区间，前端据此回到原文高亮。

### 索引（都在各 repository 的 `ensure_indexes`，启动时由 `indexes.py` 的 `ensure_all_indexes` 统一创建）

| 索引 | 服务于 |
|---|---|
| `(owner_id, deleted, created_at↓, _id↓)` | 我的知识库列表；`_id` 作并列时的决胜字段（Mongo 时间只有毫秒精度） |
| `(visibility, deleted, created_at↓, _id↓)` | 公开知识库列表 |
| `documents (kb_id, sha256)` 唯一 + 部分索引（只约束未删除的） | 上传去重；删掉的文件可以重新上传 |
| `jobs (kind, doc_id)` 唯一 | 入队幂等 |
| `jobs (status, run_after)`、`(status, lease_until)` | worker 领取任务、回收卡住的任务 |
| 块 `(doc_id, seq)` 唯一 | 重复索引时覆盖写 |
| `deleted_at` TTL | 软删除满 30 天自动清理 |
| `quota.expires_at` TTL | 额度计数器过期自动清理 |

### 没有事务时怎么保证一致性（亮点）

单机 MongoDB 没有跨集合事务。做法是**推演「崩在每一步之后会留下什么」，排好写入顺序，再让每一步都幂等**：

- **上传**：先存原文，再写文档记录，再加计数，最后入队。原则是「先写被引用的，后写引用者」：最坏只留下一点垃圾，不会出现「文档指向不存在的内容」；没来得及入队的，用户再传一次同一个文件就能自愈（sha256 去重会返回已有那条）。
- **删除**：反过来，先删子数据，最后删知识库本身。崩在中途时知识库还在，用户再点一次删除即可。

### 软删除

`deleted` + `deleted_at` 两个标记，配 TTL 索引自动清理（`core/soft_delete.py`）。最大风险是「查询忘了带条件，删掉的数据就复活」，用统一的 `ALIVE` 常量加 `tests/test_soft_delete.py` 来防。

---

## 五、异步任务队列（亮点）

**用一个 Mongo 集合自己实现**，没有用 Celery / BullMQ。项目已经有 MongoDB、任务量小，不想为此多维护一个 Redis；自己实现也把可靠队列的每个难点都摆在了明面上。

| 要解决的问题 | 做法 | 位置 |
|---|---|---|
| 两个 worker 抢到同一个任务 | `find_one_and_update` 一步完成「找到并改成 running」 | `documents/jobs/repository.py` 的 `claim` |
| worker 领了任务后崩溃，任务永远卡住 | 领取时写租约（默认 60 秒），过期后别人可以重新领 | `claim` 的第二个 `$or` 分支 |
| 卡住的旧 worker 醒来后覆盖新结果 | `attempts` 兼当围栏令牌：收尾时条件里带上它，对不上就写不进去 | `jobs._finish` |
| 下游临时故障 | 指数退避 2、4、8 秒，封顶 60 秒，最多 3 次 | `documents/jobs/worker.py` 的 `backoff` |
| 坏文件白白重试 | `PermanentJobError` 直接失败，不浪费重试次数 | `errors.py` |
| 次数用完怎么办 | 进 `failed`（相当于死信），用户在页面上手动点重试 | `jobs.requeue_failed` |
| 同一个任务被执行两次 | 入队用 upsert 去重；处理函数按文档整体覆盖写，跑两遍结果一样 | `documents/index/services/indexing.py` |

一句话总结：**队列只能保证「至少执行一次」，加上幂等的处理函数，效果上就是「恰好一次」。**

测试里时间全部通过参数注入（`now=`），测「退避 10 秒后重试」不需要真等 10 秒（`tests/test_jobs.py`）。

---

## 六、LLM 层（亮点）

### 6.1 网关抽象：业务代码不认任何 SDK

```
ask/services/ask.py         「回答这个问题」：只认 LLMGateway 接口
settings/services/llm_access.py  「这次用谁的 key」：平台免费额度 / 用户自己的
llm/                    「怎么跟这家说话」：协议翻译、流解析、错误翻译
```

接口只有一个方法（`llm/chat/base.py`）：

```python
def stream(self, *, system: str, messages: Sequence[ChatMessage]) -> AsyncGenerator[StreamEvent]
```

不管底下是哪家，吐出来的都是两种事件（`llm/types.py`）：若干个 `TextDelta`（一段文字），最后恰好一个 `Completion`（实际模型、结束原因、token 用量）。出错时统一抛我们自己的异常，不抛 SDK 的。

**好处**：换服务商、SDK 升级只影响 `llm/` 一个目录；测试里换一个假网关就行（`FakeLLM`），不联网、不花钱、结果可预测，不需要 mock 任何 HTTP。

### 6.2 多服务商：两种协议覆盖六家

| 协议 | 网关 | 服务商 |
|---|---|---|
| Anthropic Messages API | `llm/chat/anthropic.py` | Claude |
| OpenAI Chat Completions（事实标准） | `llm/chat/openai.py` | OpenAI、Gemini、DeepSeek、通义千问、OpenRouter |

- **服务商目录**在 `llm/providers.py`：每家一行（id、协议、`base_url`、建议模型、去哪里拿 key）。**加一家兼容 OpenAI 格式的服务商 = 加一行配置**，有测试保证 `ProviderId` 类型和目录一一对应。
- **为什么 Claude 单独走原生协议**：它的拒答兜底、effort（少思考、快出字）、prompt caching 这些能力，在 OpenAI 兼容层里用不了。只有平台自己的 key 才加这些调优参数（`tuned=True`），用户自选的模型不一定支持，传了反而 400。
- **结果对齐**：OpenAI 兼容接口的 `finish_reason`（`stop` / `length` / `content_filter`）在网关里换算成和 Claude 一样的 `end_turn` / `max_tokens` / `refusal`，前端只认一套。
- **`base_url` 写死在目录里，不让用户填**：用户填的地址会由我们的服务器去请求，可以被用来探测内网（SSRF）。需要别的模型的用户用 OpenRouter，一个 key 覆盖几百个模型。

### 6.3 平台模型是配置项

平台（免费额度）用哪家，只看三个环境变量（`config.py`）：

```bash
ASKFOLIO_LLM_PROVIDER=qwen         # 启动时校验在目录里，拼错直接启动失败
ASKFOLIO_LLM_MODEL=qwen-plus
ASKFOLIO_LLM_API_KEY=sk-...
```

从 Claude 换成千问或 Gemini 不用改代码。

### 6.4 每次提问用谁的 key（`settings/services/llm_access.py`）

```
1. 用户填了自己的 key，并选了「总是用我的 key」 → 用户的 key
2. 今天的免费额度还有（全平台今天的总量也没超） → 平台的 key，扣一次
3. 免费额度用完了，但用户填了 key               → 自动换成用户的 key，不打断用户
4. 都没有                                     → 429 FREE_TURNS_EXHAUSTED，前端提示「明天重置，或去设置页填 key」
```

- **额度按「用户 + UTC 日期」计，不按会话**：按会话的话，开一个新会话就绕过去了。默认每人每天 6 次，另有全平台每天的总上限，防止用户量上来后账单失控。
- **「检查还有没有 + 扣一次」必须原子**（`settings/repositories/quota.py`）：带条件的 upsert，`filter = {_id, count < limit}`。额度用完时匹配不到，upsert 会尝试插入同一个 `_id`，被唯一索引拒绝（`DuplicateKeyError`），就知道用完了。整个判断由 MongoDB 在一个文档上完成，两个同时到达的请求不可能都拿到最后一次。
- **失败退回**：请求在拿到第一段文字之前就失败（模型过载、key 无效），扣掉的次数退回去；全平台满了，也把用户那次退回去。
- **用量流水**：每次回答结束时，用最后的 `Completion` 记一条 `llm_usage`（谁、平台的还是自己的 key、哪个模型、多少 token），为以后做用量页面、按 token 计费打基础。

### 6.5 用户自带 key（BYOK）

- **先验证再保存**：保存前用这把 key 真请求一次（一句话的问题），key 错、没余额、模型名拼错当场就告诉用户，永远不会存下一把用不了的 key（`settings/services/settings.py`）。
- **加密存储**：Fernet（AES + HMAC，`crypto.py`），主密钥在环境变量里，和数据库分开存放。数据库被拖走也解不开。任何接口都只回传 key 的后 4 位。
- **主密钥换过怎么办**：解不开的 key 一律当作没存过。全项目「用户有没有 key」只在一个函数里判断（`llm_access.own_key`），设置页和提问的判断永远一致。
- **错误分开**：同样是「请求被拒」，平台的 key 被拒是我们的配置问题（502）；用户的 key 被拒是用户的问题（422 `USER_LLM_REJECTED`），前端带他去设置页。

### 6.6 流式回答的错误处理和取消（`ask/services/ask.py`）

- **先等第一个事件再开始响应**：HTTP 状态码一发出去就改不了。先把第一段拿到手，开头就失败的错误（key 无效、模型过载）还能返回正常的 4xx / 5xx；流开始之后的错误，才走流里的 `error` 事件。
- **取消一路传到模型**：用户点 Stop 或关掉页面 → 浏览器 abort → Next.js → FastAPI 取消生成器 → `aclose()` 关掉和模型服务商的连接，模型停止生成，后面的 token 不再计费。
- **超时和重试**：连接超时 5 秒；读取超时 60 秒，指的是「两块数据之间最多等多久」，不是整个回答的总时长。SDK 只在流还没开始时重试（`max_retries=2`，只重试 429 和 5xx）；流开始后断了不能自动重试，否则前半段文字会重复发给用户。

---

## 七、RAG 现状（Day 5 → Day 6）

已经完成（`rag/` 下都是纯函数）：

- **解析**（`rag/parser.py`）：字节 → 纯文本，目前只支持 UTF-8 的 Markdown / 纯文本。
- **父子两层切分**（`rag/splitter.py`）：父块最多约 2000 token，是「送给模型读的单位」；子块最多约 400 token，是「向量匹配的单位」。检索用小块提高精度，回答时把它所在的大块交给模型，保证上下文完整。
- **区间而不是文字**：块只存 `[char_start, char_end)`。后端按 Unicode 码点计数，前端用 `Array.from` 按码点截取，emoji 不会错位。
- **组装上下文**（`rag/composer.py`）：命中的块 → 带引用编号的上下文段落。

Day 6 计划：

- 子块生成 embedding，接上向量检索，检索时只查未删除的文档。
- **embedding 永远用平台的 key**：同一个知识库必须用同一个嵌入模型，跟着用户的 key 走的话，换服务商后旧的向量就作废了。用户的 key 只用于生成回答。

---

## 八、接口约定

### REST 资源

```
POST   /knowledge-bases                    创建                201
GET    /knowledge-bases                    我的列表
GET    /knowledge-bases/public             公开列表（最多 30 条）
GET    /knowledge-bases/{id}               详情
PATCH  /knowledge-bases/{id}               只改传了的字段
DELETE /knowledge-bases/{id}               软删除，级联文档     204
POST   /knowledge-bases/{id}/documents     上传               201；重复文件 200
GET    /knowledge-bases/{id}/documents     某个知识库的文档列表
GET    /documents/{id}                     单个文档（/content 原文、/chunks 切分结果）
POST   /documents/{id}/retry               重试（动作当子资源）  202
DELETE /documents/{id}                     软删除              204
POST   /knowledge-bases/{id}/ask           提问               SSE 流
GET    /me/llm-settings                    我的模型设置和今天的免费额度
PUT    /me/llm-settings/credential         保存自己的 key（先验证）
```

**浅嵌套（shallow nesting）**：文档的集合操作（上传、列表）挂在知识库下面，因为「属于哪个知识库」必须出现在路径里；单个文档直接用 `/documents/{id}`，因为文档 id 全局唯一。如果全部嵌套成 `/knowledge-bases/{kb_id}/documents/{doc_id}`，每个接口都要多检查一次「这个文档真的属于这个知识库」，漏了就是越权漏洞。

**router 按资源分，不按 URL 前缀分**：上传和列表的路径以 `/knowledge-bases` 开头，但它们创建、返回的都是文档，调的是 `documents/services/documents.py`，所以放在 `documents/router.py`（和 Rails 里 `/projects/:id/tasks` 归 `TasksController` 是同一个惯例）。文件里用两个带前缀的 router 区分两组路径：`kb_documents`（`prefix="/knowledge-bases/{kb_id}/documents"`）和 `documents`（`prefix="/documents/{doc_id}"`）。这样 routers → services → repositories 三层保持一一对应。

### 统一响应外壳

```jsonc
// 成功（HTTP 200 / 201）
{ "code": 0, "message": "ok", "data": { ... } }
// 列表
{ "code": 0, "message": "ok", "data": { "items": [...], "total": 3 } }
// 失败（HTTP 状态码 = 错误码前三位）
{ "code": 4040101, "message": "...", "data": null, "retryable": false, "details": {} }
```

- **HTTP 状态码照常用真实的**：前端的 openapi-fetch、浏览器开发者工具、线上监控都按它区分成功和失败，`code` 只是在 body 里再说一遍。
- **实现**：泛型模型 `Resp[T]`（`core/schemas.py`）。路由的返回类型写 `Resp[KnowledgeBase]`，函数体 `return ok(...)`，FastAPI 按返回类型生成响应和 OpenAPI。这比「自定义路由类自动包装」更直白，不依赖框架内部实现，mypy 还会检查每个接口都包了。
- **不包外壳的只有三种**：204 删除（没有 body）、SSE 流（事件有自己的格式）、`/health`（给平台探活用）。
- **失败一侧不用碰路由**：4 个全局异常处理器（领域异常、框架的 404 / 405、请求校验失败、未捕获的异常）统一生成失败的形状。业务代码只管 `raise`。

### 错误码

7 位 = HTTP 状态码（3 位）+ 模块（2 位）+ 序号（2 位），例如 `4090102` = 409 冲突 · 知识库 · 第 2 个。

- **状态码由错误码本身决定**，两者不可能对不上。
- **已发布的编号不改、不复用**。
- **`retryable`** 告诉前端要不要显示「重试」：同样是 409，「文档还在处理」可重试，「文档全部失败」不可重试。
- **给用户看的文案在前端按错误码维护**，后端的 `message` 只给开发者看。

### 前后端契约：一份来源，编译期保证

```
Pydantic 模型 → FastAPI 生成 OpenAPI → pnpm gen:api → api-types.ts + error-codes.ts → client.ts（openapi-fetch）
```

后端改了字段名，前端重新生成类型后，用到旧字段的地方直接编译报错；后端加一个错误码，前端缺了对应文案也编译不过。外壳只在前端 `client.ts` 的 `unwrap()` 里拆掉一次，页面拿到的直接是资源本身。

### 幂等

上传用**文件内容的 sha256 当天然的幂等键**：唯一索引 `(kb_id, sha256)` 兜底并发，捕获 `DuplicateKeyError` 后把已有那条原样返回。效果和 `Idempotency-Key` 一样，只是键由服务端从内容算出来，不由客户端生成。

---

## 九、安全与权限

- **防水平越权**：所有查询都把 `owner_id` 写进查询条件本身，而不是先查出来再判断。读和写拆成两个函数，调用方必须明确选一个：`get_readable`（主人，或公开的知识库）、`get_owned`（只有主人，写操作都用它）。
- **别人的私有知识库和不存在一样返回 404**：不泄露「这个 id 是真的」。连「先检查归属、再检查有没有文档」的顺序都很重要：顺序反了，别人的空知识库会先报 409，等于承认它存在。
- **只有主人能提问**：提问花的是主人的额度或钱，公开知识库的访客只能看。
- **上传**：扩展名白名单，不信任客户端的 `Content-Type`；去掉文件名里的路径（防 `../`）；只多读 1 个字节判断超限，不会把大文件整个读进内存。
- **密钥**：全部在环境变量里，`SecretStr` 打印出来是星号；用户的 API key 加密存储；Docker 里用普通用户运行，不用 root。
- **DTO 防批量赋值**：同一个资源拆成 `Create` / `Update` / 返回模型。客户端没法伪造 `owner_id`，因为请求模型里根本没有这个字段。

---

## 十、可观测性、部署和测试

- **错误追踪**：Sentry 收集异常，性能追踪按 10% 采样，关掉了个人信息上报。未捕获的异常只给前端一句固定的话，细节进 Sentry。
- **健康检查**：`/health` 只看进程活着没有；`/health/ready` 会 ping MongoDB。Railway 部署新版本时轮询 `/health/ready`，返回 200 才切流量，这是零停机部署的前提。
- **配置**：`pydantic-settings` 在启动时校验所有环境变量，配错了起不来，而不是运行到一半才发现。
- **后端测试**：pytest 连**真实的 MongoDB**，不 mock 数据库。索引、查询语义、并发去重这些最容易错的地方，mock 掉就等于没测。LLM 通过依赖注入换成假网关。共 139 个用例，包括权限矩阵（`test_visibility.py`）、队列并发和围栏（`test_jobs.py`）、额度和 BYOK（`test_llm_settings.py`）。
- **e2e 测试**：Playwright 在真浏览器里走完整链路，用 `AUTH_SECRET` 给测试用户签一个登录会话，绕过第三方授权页，覆盖新建 / 编辑 / 删除知识库、主题切换、设置页等。

---

## 十一、取舍和不足

### 有意没用的技术

| 没用 | 原因 | 什么时候会用 |
|---|---|---|
| Redis | 队列用 MongoDB 实现，也没有热点读 | 提问接口的限流（多实例下计数要共享） |
| 事务 | 单机 MongoDB 不支持跨集合事务，用写入顺序 + 幂等替代 | 换成副本集、有强一致需求时 |
| WebSocket | 问答是服务端单向推送，SSE 就够了，还能穿过 Vercel 和代理 | 协同编辑、聊天室这类双向场景 |
| Celery / BullMQ | 任务量小，不想多维护一个 Redis | 任务量大、需要多种队列和优先级时 |
| GraphQL | 调用方只有自家前端，REST + OpenAPI 生成类型够用 | 页面字段需求差异很大时 |
| 对象存储 | 单文件上限 4MB，存在 MongoDB 可以接受 | 支持大文件、PDF 时，数据库只存 key |

**worker 和 API 跑在同一个进程**：部署简单，前提是 worker 里只做等 I/O 的事。CPU 密集的解析（PDF）以后要放到 `asyncio.to_thread` 或独立进程。

### 不足和下一步（按优先级）

1. **Day 6 的检索主线**：embedding、向量检索、把检索结果接进问答。
2. **提问接口限流**：免费额度只管「每天几次」，还没有防止短时间内刷接口。
3. **列表改成游标分页**：现在一次返回全部。索引已经是 `(created_at, _id)` 双排序键，可以直接用。
4. **结构化日志 + 请求 id**：把一次请求在 Next.js 和 FastAPI 两边的日志串起来。
5. **MongoDB 显式超时**，重试退避加随机抖动。

---

## 十二、面试怎么讲

顺序：**一句话定位 → 架构 → 两条链路 → 挑两个亮点讲深 → 取舍 → 不足**。对方追问哪里就展开哪里。

### 三十秒版

> Askfolio 是一个 AI 知识库：用户上传文档，后台解析切分，然后可以针对自己的文档提问，回答流式返回。
> 前端 Next.js，后端 FastAPI + MongoDB，部署在 Vercel、Railway 和 Atlas 上。
> 后端我重点做了三件事：用 MongoDB 自己实现了一个可靠的任务队列；一个可以切换多家模型的 LLM 网关，支持用户自带 key 和每日免费额度；以及一条能把取消信号一路传到模型的流式问答链路。

### 两分钟版

1. **架构**：浏览器不直接访问后端。Next.js 管登录，带着服务间密钥和用户 id 调 FastAPI；FastAPI 内部分成接口层、服务层、存储层，模型调用单独封装成网关。
2. **上传链路**：请求里只做「安全地收下」，立刻返回 pending；后台 worker 从 MongoDB 实现的队列里领任务，解析、切分，失败按指数退避重试。
3. **问答链路**：先决定用谁的 key（平台的免费额度，还是用户自己的），再调模型；SSE 流式返回，用户点停止时取消信号一路传到模型。

### 亮点怎么展开（问题 → 做法 → 怎么证明）

- **任务队列**：讲第五节那张表。证明：「`tests/test_jobs.py` 测了并发领取和围栏。我把围栏条件故意删掉，确认测试会失败，说明它真的在守这条规则。」
- **没有事务的一致性**：讲第四节「崩在每一步之后会留下什么」。
- **LLM 网关**：讲 6.1 的接口抽象、6.2 的两种协议覆盖六家，再讲 6.4 的原子扣额度。证明：额度、BYOK、加密、平台切换都有测试，测试里用假网关，不联网。
- **索引设计**：以文档列表「某知识库、未删除、按时间倒序取 20 条」为例，按 ESR 排字段：等值（`kb_id`、`deleted`）在前，排序（`created_at`、`_id`）在后，所以索引是 `(kb_id, deleted, created_at, _id)`。等值字段先缩小到这个知识库那一段，这一段在索引里已经按时间排好，读够 20 条就停。证明：`scripts/explain_indexes.py` 造 1 万条数据，用 `explain()` 对比四种索引。无索引要读 1 万条并内存排序；排序字段在前也要扫 1 万条；只有等值字段读 40 条，但仍要内存排序；只有 ESR 顺序做到「扫 20、读 20、返回 20」，执行计划里没有 SORT。细节：`deleted` 固定等于 false，也算等值；`_id` 做决胜字段保证分页稳定；索引方向和排序方向一致。

### 常见追问

| 追问 | 回答要点 |
|---|---|
| 两个 worker 会不会领到同一个任务？ | 不会，`find_one_and_update` 是原子的。拆成「先查后改」才会有竞态 |
| 只有租约、没有围栏会怎样？ | 卡住的旧 worker 醒来后，会把新 worker 的结果覆盖掉 |
| 任务为什么要幂等？ | 队列只保证至少执行一次；至少一次 + 幂等处理 = 效果上恰好一次 |
| 重复上传怎么处理？ | 内容的 sha256 当幂等键，唯一索引兜底并发，已存在就返回原来那条（200） |
| 为什么要自己封装 LLM 网关，不直接用 SDK？ | SDK 的类型和异常会渗进业务和测试；换服务商、SDK 升级大版本时要改的地方就遍布全项目。现在只影响 `llm/` 一个目录，测试换个假网关就行 |
| 支持这么多家模型，代码会不会很多？ | 只有两种协议：Claude 原生和 OpenAI 兼容。大多数服务商都提供 OpenAI 兼容接口，加一家就是加一行配置 |
| 内存排序有什么问题？ | 每翻一页都要把整个知识库的文档排一遍，数据越多越慢；MongoDB 内存排序有 100MB 上限，超了要落盘或报错 |
| 任务队列的 `$or` 查询怎么建索引？ | `$or` 每个分支各自选索引，所以配了 `(status, run_after)` 和 `(status, lease_until)` 两个 |
| 免费额度怎么防并发超额？ | 带条件的 upsert，「检查 + 扣减」由 MongoDB 在一个文档上原子完成；用完时插入同一个 `_id` 撞唯一索引 |
| 额度为什么按天、按用户，不按会话？ | 按会话可以靠开新会话绕过；再加全平台每日上限防账单失控 |
| 模型调用失败了，用户的次数怎么办？ | 拿到第一段文字之前失败就退回；已经流出一部分再失败不退，用户已经拿到内容了 |
| 用户的 API key 怎么存？ | Fernet 加密，主密钥在环境变量里、和数据库分开；保存前先真请求一次验证；只回传后 4 位 |
| 为什么不让用户填自定义的服务地址？ | 用户填的地址由我们的服务器去请求，可以被用来探测内网（SSRF）；需要更多模型用 OpenRouter |
| 流式响应出错时状态码怎么办？ | 先等第一个事件再开始响应：开头的错误还能返回正常状态码，之后的错误走流里的 error 事件 |
| 用户点停止，模型还在生成吗？ | 不会。取消从浏览器传到 Next.js、FastAPI，再 `aclose()` 关掉和模型的连接，不再计费 |
| 文档接口为什么有的在 `/knowledge-bases/{id}/documents`、有的在 `/documents/{id}`？ | 浅嵌套：集合操作需要知道属于哪个知识库；单个文档 id 全局唯一，全嵌套反而要多一次归属校验，漏了就是越权。代码里 router 按资源分，两组路径各用一个带前缀的 router |
| 为什么问答走 Route Handler 不走 Server Action？ | Server Action 要等函数执行完才一次性返回，做不了流式；Route Handler 返回的响应可以一直不关闭 |
| FastAPI 为什么用异步？ | 大部分时间在等数据库和模型，异步下一个线程能同时挂很多个等待中的请求 |
| 用户直接请求 FastAPI 会怎样？ | 没有服务间密钥，401；`X-User-Id` 只能由 Next.js 服务端填 |
| 为什么统一响应外壳还保留 HTTP 状态码？ | 监控、开发者工具、HTTP 客户端都按状态码判断成败；`code` 只是 body 里的冗余表达 |
| embedding 为什么不用用户的 key？ | 同一个知识库必须用同一个嵌入模型，否则换服务商后旧向量全部作废 |

---

## 附录：和 NestJS 的对照（来自 Nest 背景时方便理解）

| NestJS | 本项目 | 位置 |
|---|---|---|
| Module / `main.ts` | 每个 `modules/<名字>/` 文件夹相当于一个 Module，`api.py` 相当于 `exports`（别的模块只能用它导出的）；`main.py` 相当于根模块：挂路由 + `lifespan`（连库、建索引、启动 worker） | `modules/`、`main.py` |
| Middleware | `CORSMiddleware` | `main.py` |
| Guard | `Depends(require_internal_key)` 挂在整组路由上；`CurrentUserId` 读用户 id | `deps.py` |
| Pipe / ValidationPipe | 参数的类型标注 + Pydantic，校验失败自动 422 | 各模块的 `schemas.py` |
| Controller | `router.py` | 各模块的 `router.py` |
| Service / Repository | `service.py` / `repository.py` | 各模块里 |
| DTO | `XxxCreate` / `XxxUpdate` / 返回模型 | 各模块的 `schemas.py` |
| Interceptor（统一包装响应） | 没有现成的拦截器，用泛型模型 `Resp[T]` + `ok()` 显式包装 | `core/schemas.py`、各模块的 `router.py` |
| Exception Filter | 4 个 `@app.exception_handler` | `main.py` |
| `@nestjs/swagger` | 不需要：类型标注本身就生成 OpenAPI | — |
