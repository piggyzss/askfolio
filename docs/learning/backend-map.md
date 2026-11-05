# 插曲 · 对照《后端完整知识体系》梳理本项目后端

> 日期：2026-11-05
> 内容：把 `study/docs/后端完整知识体系.md` 的 21 章逐章对到 `services/api` 的代码上
> 学习重点：同一套后端概念，在 FastAPI + MongoDB 里长什么样；哪些做了、哪些有意不做、哪些还缺

后端是 **FastAPI + MongoDB（Motor）+ 自建 Mongo 任务队列 + Claude LLM 网关 + SSE 流式问答**，用 Docker 部署在 Railway。

对照 21 章，大致分三类：

- **落地得比较深**：HTTP 与 REST、请求链路、参数校验、索引、异步任务、授权、错误处理、超时与重试。
- **有意没用**：GraphQL、Redis、WebSocket、对象存储、搜索引擎。每个都有替代做法，见第九部分。
- **还缺**：限流、真正的分页、结构化日志。

---

## 零、全景

一次请求的完整路径：
```yml
浏览器 ──► Next 服务端（Server Action，或问答的 Route Handler-route.ts）
                      │
                      └─ client.ts 加上 X-User-Id、X-Internal-Key
                              │
                              └──► FastAPI（密钥对得上，就按 X-User-Id 当作用户）──► MongoDB 或 Claude
```

处理上传文档的后台 worker 和 API 跑在同一个进程里。
对于流式问答的这部分请求，相当于走了一次路由转发，而表单提交直接通过server action调用fastapi提供的接口

`services/api/app/` 的分层：

| 目录或文件 | 职责 | 对应 NestJS |
|---|---|---|
| `main.py` | 启动、挂路由、中间件、全局异常处理、健康检查 | `main.ts` + `AppModule` |
| `routers/` | HTTP 层：收参数、定状态码 | Controller |
| `services/` | 业务编排，协调多个集合 | Service |
| `repositories/` | 一个集合怎么存取 | Repository |
| `deps.py` | 依赖注入：数据库连接、当前用户、服务密钥 | providers + Guard |
| `models.py` | Pydantic 模型 | DTO |
| `errors.py` | 错误码和领域异常 | 业务异常 + 错误码表 |
| `llm/` | 外部依赖 Claude 的网关 | utilities 模块 |

---

## 一、HTTP 和 REST（第一、二章）

### 资源设计

基本符合第 2.1、2.2 节：

```
POST   /knowledge-bases                    创建
GET    /knowledge-bases                    我的列表
GET    /knowledge-bases/public             公开列表
GET    /knowledge-bases/{id}               详情
PATCH  /knowledge-bases/{id}               改名称、描述、可见性
DELETE /knowledge-bases/{id}               删除
POST   /knowledge-bases/{id}/documents     上传（子资源）
POST   /documents/{id}/retry               重试（把动作当子资源，第 2.1 节的写法）
POST   /knowledge-bases/{id}/ask           提问（SSE 流）
```

PATCH 只改传了的字段，靠的是 `model_dump(exclude_none=True)`（`repositories/knowledge_bases.py` 的 `update`）。这就是第 2.2 节说的 PATCH 和 PUT 的区别。

### 状态码

第 1.3 节的状态码用得比较细：

- 201 创建成功。重复上传同一个文件时返回 200，表示「已存在，没有新建」。
- 202 重试已受理，但工作还没做完。204 删除成功，没有响应体。
- 404 同时表示「不存在」和「存在但不属于你」，即第 1.3 节说的「故意用 404 代替 403」。
- 409 状态冲突，413 文件太大，415 类型不支持，422 校验失败。
- 502 表示 Claude 拒绝了请求，503 表示 Claude 暂时不可用。

### 响应体

第 2.3 节：成功时直接返回资源，不包信封；失败时统一是 `{"error": {code, message, retryable, details}}`。

错误码 7 位 = HTTP 状态码（3 位）+ 模块（2 位）+ 模块内序号（2 位），例如 `4090102`。规则写在 `errors.py` 顶部。

### POST 的幂等

第 2.6 节在项目里有一个现成的例子，只是没用 `Idempotency-Key`，而是**用文件内容的 sha256 当天然的幂等键**：

1. 同一个文件上传两次，服务端算出的 sha256 一样。
2. 数据库上有唯一索引 `(kb_id, sha256)`，第二次插入会被拒绝。
3. 代码捕获 `DuplicateKeyError`，把已有的那条原样返回。

结果和第 2.6 节描述的一样：重试多少次都只有一条记录，客户端拿到的也是同一个 id。

区别只在「键」由谁生成：`Idempotency-Key` 是客户端生成的随机编号，这里是服务端从内容算出来的。代码在 `services/documents.py` 的 `upload`。

### 接口合同

第 2.7 节的链路和文档里讲的 FastAPI 做法一模一样：

```
pnpm gen:api
  → services/api/scripts/export_openapi.py 导出 apps/web/src/lib/api/openapi.json
  → openapi-typescript 生成 apps/web/src/lib/api/api-types.ts
  → apps/web/src/lib/api/client.ts 用 openapi-fetch 发请求
```

项目多做了一步：错误码也导出成 `apps/web/src/lib/api/error-codes.ts`。后端加一个错误码，前端 `lib/errors.ts` 的文案表缺了对应项就编译不过。

### 还缺的

- **分页**：返回结构是 `Page{items, total}`，但实际一次性返回全部（公开列表只限制了 30 条）。数据多了要按第 2.2 节改成游标分页。现有索引已经是 `(created_at, _id)` 双排序键，游标分页可以直接用。
- **版本**：没有版本号。符合第 2.4 节说的「内部前端和后端一起发版，可以不设版本」。

---

## 二、请求链路和校验（第三、四章）

### FastAPI 和 NestJS 的对应

FastAPI 没有 Nest 那么多层，但每一层都有对应：

| NestJS | 本项目 | 位置 |
|---|---|---|
| Middleware | `CORSMiddleware` | `main.py` 的 `add_middleware` |
| Guard | `Depends(require_internal_key)` 挂在整组路由上；`CurrentUserId` 读用户 id | `main.py` 的 `include_router`，`deps.py` |
| Pipe / ValidationPipe | 参数的类型标注 + Pydantic，校验失败自动返回 422 | `models.py` |
| Controller | `routers/*.py` 里的函数 | `routers/` |
| Interceptor | 没有：成功时直接返回资源，不需要包信封 | — |
| Exception Filter | 4 个 `@app.exception_handler` | `main.py` |
| `bootstrap()` | `lifespan`：连数据库、建索引、启动 worker | `main.py` |

### 全局注册

第 3.4 节：`app.include_router(..., dependencies=[Depends(require_internal_key)])` 给三组业务路由统一挂上服务密钥检查，相当于全局 Guard。`/health` 没挂，因为平台的探活请求不会带密钥。

### 异常过滤器

第 3.4 节：4 个处理器分别接住四类异常：

1. 自己的领域异常 `DomainError`
2. 框架抛的 404 和 405（路由不存在、方法不对）
3. 请求校验失败
4. 所有未捕获的异常：只返回一句固定的话，细节交给 Sentry

所以业务代码只管 `raise KnowledgeBaseNotFoundError(...)`，和第 3.4 节「业务代码只管抛」是一个思路。

### DTO 防批量赋值

第 4.1 节：`models.py` 里同一个资源拆成三个模型：

- `KnowledgeBaseCreate`：客户端能传什么，只有 name、description、visibility。
- `KnowledgeBaseUpdate`：PATCH 用，字段全部可选。
- `KnowledgeBase`：服务端存什么、返回什么，多了 id、owner_id、created_at。

客户端没法伪造 `owner_id`，因为请求的模型里根本没有这个字段。

### 校验分层

第 4.4 节：

- 格式校验放在 Pydantic：名字长度不超过 80、问题不超过 2000 字。
- 业务校验放在 service：文件类型、大小、知识库是否属于你、有没有可用的文档。

环境变量也用 `pydantic-settings` 在启动时校验（`config.py`），和「外部来的数据都不可信」是同一个原则。

---

## 三、数据库（第七、八章）

用的是**文档数据库 MongoDB**，不是关系数据库。四个集合：`knowledge_bases`、`documents`、`document_blobs`、`jobs`。

### 建模决策

写在 `repositories/documents.py` 顶部：

- **文件内容引用而不嵌入**：元数据放 `documents`，原始字节单独放 `document_blobs`。列表页只需要文件名和状态，不该把 20 个文件的内容都读出来。
- **`owner_id` 冗余到每条记录上**：数据隔离在同一次查询里就能完成，不依赖调用方先查过知识库。
- **`document_count` 冗余计数**：用 `$inc` 原子加减，不是读出来加一再写回。对应第 8.3 节说的「用数据库自己的原子更新」。

### 索引

第 7.2 节的 ESR 规则、唯一索引防并发、TTL 都用上了。按当前代码：

| 集合 | 索引 | 服务于 |
|---|---|---|
| `knowledge_bases` | `(owner_id, deleted, created_at↓, _id↓)` | 我的列表 |
| `knowledge_bases` | `(visibility, deleted, created_at↓, _id↓)` | 公开列表 |
| `documents` | `(kb_id, deleted, created_at↓, _id↓)` | 文档列表 |
| `documents` | `(kb_id, sha256)` 唯一，部分索引：只约束 `deleted: false` 的记录 | 去重；删掉的文件可以重新上传 |
| `jobs` | `(kind, doc_id)` 唯一 | 入队幂等 |
| `jobs` | `(status, run_after)`、`(status, lease_until)` | worker 领取任务、回收卡住的任务 |
| 四个集合 | `deleted_at` 上的 TTL 索引 | 软删除满 30 天后自动清理 |

> 注意：知识体系文档第 7.2 节第 9 小节那张「项目全部索引一览」是旧版本，列表索引里少了 `deleted`，去重索引写成了 `author`。以这张表为准。

### 事务

第 7.4、7.6 节：**项目没有用事务**。本地 MongoDB 是单机模式，用不了跨集合事务。

替代办法是**安排好写入顺序，再让每一步都幂等**：

- **上传**：先写文件字节，再写元数据，再计数加一，最后入队。代码注释逐步推演了「崩在每一步之后会留下什么」，结论是最坏情况只会留下一点垃圾，或者用户再传一次就能自愈，不会出现「文档指向不存在的内容」。
- **删除**：反过来，先删子数据，最后删知识库本身。崩在中途时知识库还在，用户再点一次删除即可。

这是 ACID 那套保证的「穷人版」，面试时很好讲。

### 软删除

第 8.5 节：打两个标记 `deleted` 和 `deleted_at`，再配一个 TTL 索引自动清理（`repositories/soft_delete.py`）。

第 8.5 节说的风险，「查询忘了带条件，删掉的数据就复活」，项目用统一的 `ALIVE` 常量加 `tests/test_soft_delete.py` 来防。

### 迁移

第 8.2 节：没有 Prisma 那样的迁移文件，启动时由 `ensure_indexes` 建索引。
老数据不做兼容：改了数据形状就清掉旧数据。

小项目够用，缺点是表结构的演变没有可追溯的迁移记录；等线上有了不能丢的数据，再补迁移脚本。

---

## 四、异步任务（第十一章）

这是项目最扎实的部分。上传接口只负责把文件存下来并入队，立刻返回 `status=pending`；真正的处理由后台 worker 做。

**队列是用一个 Mongo 集合自己实现的**，没有用 BullMQ，目的是把难点都摆在明面上。每个机制都能对上第十一章：

| 第十一章的概念 | 本项目的实现 | 位置 |
|---|---|---|
| 至少一次投递 + 消费者幂等 | 处理函数覆盖写 `char_count`，跑两遍结果一样 | `services/indexing.py` |
| 入队去重 | `upsert` + `$setOnInsert`，加 `(kind, doc_id)` 唯一索引 | `repositories/jobs.py` 的 `enqueue` |
| 一个任务只被一个 worker 领走 | `find_one_and_update` 一步完成「找到并改状态」 | `jobs.claim` |
| 「取走」不等于「做完」 | 领取时写租约到期时间；worker 崩了，租约过期后别人可以重新领 | `jobs.claim` 的第二个 `$or` 分支 |
| 迟到的写入要丢弃 | `attempts` 兼当围栏令牌，收尾时条件里带上它 | `jobs._finish` |
| 退避和上限 | 等待时间按 2^n 秒增长，封顶 60 秒；最多 3 次 | `services/worker.py` 的 `backoff` |
| 死信 | 次数用完进 `failed`，用户手动点重试 | `jobs.requeue_failed` |
| 区分能不能重试 | `PermanentJobError`（比如文件坏了）直接失败，不浪费重试次数 | `errors.py` |

worker 在 `lifespan` 里用 `asyncio.create_task` 启动，和 API 共用一个事件循环。关闭时先停 worker，再断数据库。

### 还可以补的

- **退避加随机抖动**：注释里已经写了「生产环境还会加 jitter」，代码还没加。
- **CPU 密集的解析**：解析 PDF 这类重活会卡住事件循环，到时要用 `asyncio.to_thread`，或者拆成独立进程。

---

## 五、认证与授权（第十二章）

认证见 [auth.md](./auth.md)：登录发生在 Next.js（Auth.js），FastAPI 只认 Next.js。这正是第 12.4 节说的「服务之间的调用用单独的服务密钥」。

### 授权

第 12.5 节是项目的强项。

**防水平越权**：所有查询都把 `owner_id` 写进查询条件本身，而不是先查出来再判断。`repositories/knowledge_bases.py` 把读和写拆成两个函数，每个调用方必须明确选一个：

- `get_readable`：主人能读，或者知识库是公开的。
- `get_owned`：只有主人。写操作（上传、删除、重试、提问、改设置）都用它。

**别人的私有知识库和不存在一样，都返回 404**，不泄露「这个 id 是真的」。`tests/test_visibility.py` 按「主人 / 其他用户」逐个接口检查这条规则。

---

## 六、错误、日志、健康检查（第十四章）

- **错误分类**（第 14.1 节）：领域异常带着各自的 4xx 错误码，再加一个 `retryable` 标记，前端据此决定要不要显示「重试」按钮。未捕获的异常一律返回 500 加一句固定的话。LLM 的错误分三类：未配置（503）、暂时不可用（503，可重试）、请求被拒（502）。
- **追踪**（第 14.3 节）：Sentry 收集异常，性能追踪按 10% 采样，并关掉了个人信息上报。
- **健康检查**（第 14.4 节）：`/health` 只看进程活着没有；`/health/ready` 会 ping 一下 MongoDB。Railway 部署新版本时轮询 `/health/ready`，返回 200 才把流量切过去，这是零停机部署的前提。
- **还缺的**：日志是普通的 `logging` 文本，不是结构化日志，也没有请求 id，跨 Next.js 和 FastAPI 串不起来一次请求的所有记录。

---

## 七、接口安全（第十五章）

### 已经做了的

- **注入**：Mongo 查询都用字典构造，用户输入只作为字符串值传进去，不拼进查询语句。
- **固定时间比较**（第 15.2 节）：比较服务密钥用 `secrets.compare_digest`，防时序攻击。
- **上传**（第 15.6 节）：
  - `file.read(max + 1)`：只多读一个字节就能判断超没超限，不会把超大文件整个读进内存。
  - `PurePath(filename).name`：去掉客户端带的路径，防 `../`。
  - 按扩展名白名单判断类型，不信任客户端传的 `Content-Type`。
- **密钥**：都放在环境变量里；Claude 的 key 用 `SecretStr`，打印出来是星号。
- **部署**：Docker 里用普通用户跑，不用 root。

### 缺口和值得注意的

- **没有限流**（第 15.4 节）。提问接口每次都在花 Claude 的钱，最需要限流。多实例下限流计数要放 Redis，这会是项目第一次真正用到 Redis 的地方。
- **转发头信任范围**：Dockerfile 里是 `--forwarded-allow-ips='*'`，信任任何来源的 `X-Forwarded-*` 头。第 15.5 节说过只该信任自己网关写的。在 Railway 上请求必然先经过平台代理，问题不大，但要知道这是一个放宽了的设置。
- **CORS**（第 15.3 节）：写了具体的允许域名，同时开了 `allow_credentials`，是正确写法。不过浏览器从不直接调 FastAPI，所以它实际上很少起作用。

---

## 八、超时与重试（第十八章）

- **连接池**（第 18.1 节）：Motor 客户端自带连接池，在 `lifespan` 里建一次，全局共享（`db.py`）。
- **调 Claude 的超时**：连接超时 5 秒；流式读取超时 60 秒，指的是「两块数据之间最多等多久」，不是整个回答的总时长（`llm/claude.py`）。
- **调 Claude 的重试**（第 18.3 节）：`max_retries=2`，只在流还没开始时重试；429 和 5xx 算可重试，其他 4xx 不重试。流一旦开始就不能自动重试，否则前半段文字会重复发给用户。
- **取消传递**：用户关掉页面或点 Stop 时，取消信号一路从浏览器传到 Next.js、FastAPI、Claude，模型停止生成，后面的 token 不再计费（`services/ask.py` 的 `_prepend`）。
- **还缺的**：MongoDB 没有显式设置超时，用的是驱动默认值。按第 18.2 节「每一跳都要有超时」的原则，应该补上。

---

## 九、没用到的章节，以及用了什么替代

| 章节 | 现状 | 原因或替代 | 什么时候会用到 |
|---|---|---|---|
| GraphQL（第五、六章） | 没用 | 调用方只有自家前端，接口少，REST + OpenAPI 够用 | 页面字段需求差异很大时 |
| Redis（第九章） | 没用 | 队列用 Mongo 实现；没有热点读，不需要缓存 | 限流、热点缓存 |
| 缓存事故（第十章） | 不涉及 | 没有缓存层 | 同上 |
| WebSocket（第十三章） | 没用 | 问答是单向推送，用 SSE；文档处理状态靠前端轮询 | 协同编辑、聊天室这类双向场景 |
| 对象存储（第十六章） | 文件存在 Mongo 的 `document_blobs` | 单个文件上限 5MB，现阶段可以接受 | 支持更大的文件、PDF 时，改存对象存储，数据库只存 key |
| 搜索（第十七章） | 还没有 | 计划 Day 6 做向量检索，对应第七章开头的向量数据库 | Day 5、6 |


## Q&A
### 1、为何流式问答需要Route Handler这一层？

因为问答要的是一根还没结束的水管，Route Handler 返回的是一个可以不立刻关闭的 HTTP 响应。FastAPI 每推来一块 SSE，route.ts 就原样交给浏览器。

Server Action 只能等函数全部跑完，把返回值序列化成一份完整数据，再一次性交给浏览器。流还在生成时函数还没返回，页面就一个字也拿不到。
---

## 小结

### 可以拿去面试讲的三个点

1. 用 Mongo 集合自己实现任务队列：原子领取、租约、围栏、退避、幂等。
2. 没有事务时，靠写入顺序加幂等来保证一致性。
3. 授权条件写进查询本身，越权访问统一返回 404，并有专门的测试兜底。

### 按优先级排的缺口

1. 提问接口限流，直接关系到花钱。
2. 列表改成游标分页。
3. 结构化日志加请求 id。
4. 给 MongoDB 加显式超时。
5. 重试退避加随机抖动。
6. 大文件改存对象存储。
