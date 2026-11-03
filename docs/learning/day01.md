# Day 01 · 让骨架站起来

> 先读 [`docs/architecture.md`](../architecture.md)，再读这篇。
> 日期：2026-10-21 ｜ 阶段 A ｜ 预计 60–75 分钟
> 开发内容：前后端骨架打通 —— Next.js 首页（知识库列表 + 创建表单）、FastAPI 知识库接口（创建、列表）、MongoDB 存储
> 学习重点：一次请求的完整生命周期

---

## 第 0 层 · 今天在全景里的位置

今天做的是两条链路的**最简退化版**：

- **链路 A（写入）** 退化成「建一个空知识库」—— 没有文档、没有切分、没有嵌入
- **链路 B（读取）** 退化成「把列表读出来」—— 没有检索、没有 LLM

退化的是**内容**，不是**结构**：五层一层都没少。后面九天都是往这个已经跑通的骨架上长肉。

---

## 第 1 层 · 主干：一次请求的完整生命周期

先总体叙述：Next.js（Node 进程，端口 3001）当客户端，发一个 HTTP 请求；FastAPI（Python 进程，端口 8000）收到请求，先做好准备工作，再调用路由函数。

这是今天唯一必须背下来的东西。在浏览器里点「创建」，列表里出现新的一项 —— 中间发生了这些。

**先记骨架**：请求从第 1 层一路往下走到第 5 层（去程），结果再从第 5 层一路往上返回（回程）。
全程有**两次 HTTP**：浏览器 → Next.js（Server Action），Next.js → FastAPI（fetch）。

```ts
════════════════════════ 去程：请求往下走 ════════════════════════

【1 展示层】浏览器 + Next.js 服务端 - apps/web/app/
   ①  表单提交 <form action={createKnowledgeBaseAction}>
        ── 第 1 次 HTTP：浏览器 → Next.js
           POST 到当前页面 /，请求头带 Next-Action（标识要执行哪个 action） - 见Q&A-2
   ②  serverAction - Next.js 服务端执行 createKnowledgeBaseAction          actions.ts
        读出表单里的 name，调用 createKnowledgeBase(name, "")
                │  同一进程内的普通函数调用
                ▼
【2 传输层】Next.js → FastAPI - apps/web/lib/api.ts - 发请求的一方
   ③  createKnowledgeBase 用 fetch 发请求
        ── 第 2 次 HTTP：Next.js → FastAPI
           POST http://localhost:8000/knowledge-bases
           X-User-Id: demo-user
           {"name": "我的知识库", "description": ""}
                │
                ▼
【3 接口层】FastAPI - main.py / routers/ / deps.py - 收请求的一方
   ④  路由匹配：POST /knowledge-bases → create_knowledge_base     找不到 → 404
   ⑤  准备参数（调用路由函数之前）：
        payload  ← Pydantic 校验请求体                             不合法 → 422
        db       ← 依赖注入 get_db()
        owner_id ← 依赖注入 get_current_user_id() 读 X-User-Id     缺失 → 401
   ⑥  调用 create_knowledge_base，转交 repo.create(db, owner_id, payload)
                │
                ▼
【4 领域层】Repository - repositories/knowledge_bases.py
   ⑦  组装 Mongo 文档：owner_id + name + description + document_count + created_at
        通过 Motor 调用 insert_one
                │
                ▼
【5 存储层】MongoDB
   ⑧  写入 knowledge_bases 集合，生成 _id

════════════════════════ 回程：结果往上走 ════════════════════════

【4 领域层】
   ⑨  insert_one 把 _id 回填到 doc 上；_to_model 把 _id 转成字符串 id，
        组装成 KnowledgeBase（Pydantic 模型）
【3 接口层】
   ⑩  FastAPI 按 response_model 序列化成 JSON，返回 201
【2 传输层】
   ⑪  fetch 拿到响应，检查 res.ok（不 ok → throw）
【1 展示层】
   ⑫  action 调 revalidatePath("/")，标记首页数据已过期
   ⑬  Next.js 在服务端重新渲染 HomePage：await listKnowledgeBases()
        → 再走一遍 ③~⑪ 的「读取版」（GET /knowledge-bases，repository 用 find 查列表）
   ⑭  新的 RSC Payload 作为第 1 次 HTTP 的响应返回，浏览器原地更新列表，不用手动刷新
```

**每层一句话**：

| 层 | 在这次请求里干了什么 | 步骤 |
|---|---|---|
| 1 展示层 | 收表单、执行 action、请求结束后刷新页面数据 | ①② ⑫⑬⑭ |
| 2 传输层 | 把函数调用变成 HTTP 请求，再把 HTTP 响应变回结果 | ③ ⑪ |
| 3 接口层 | 找路由、校验、鉴权、拿依赖；把结果序列化成 JSON | ④⑤⑥ ⑩ |
| 4 领域层 | 组装文档、补 created_at；把 Mongo 文档转回模型 | ⑦ ⑨ |
| 5 存储层 | 真正写盘，生成 _id | ⑧ |

Q&A：

1、为什么第二步既说Next.js 服务端，又说api 客户端？
之所以叫「客户端」，是相对 FastAPI 来说的：在这次通信里，Next.js 服务端是发请求的一方（客户端），FastAPI 是收请求的一方（服务端）。同一个程序在不同的关系里可以扮演不同角色：
- 对浏览器来说，Next.js 是服务端。
- 对 FastAPI 来说，Next.js 是客户端。

所以完整的流程里其实有两次 HTTP 请求：
- 浏览器 → Next.js：提交表单时，浏览器向 Next.js 自动生成的 Server Action 端点发一个 POST。这就是文档第①到②步「看起来是函数调用，实际是 POST 端点」。
- Next.js → FastAPI：Next.js 服务端执行 action，action 调用 lib/api.ts，里面的 fetch 再向 FastAPI 发一个 POST。这就是文档第②到③步的「fetch，带上 X-User-Id」。

第二次请求（Next.js 到 FastAPI）是两个服务端进程之间直接通信。

2、Server Action 没有自己的 URL，那么浏览器提交表单时，请求该发到哪里？Next.js 又怎么知道要执行哪个函数？
Next.js 的做法分三步
- 第一步：构建时给每个 action 编一个 ID
Next.js 会给每个标了 "use server" 的函数生成一个唯一 ID（一串哈希），并在服务端记下一张对照表：
`"7f3a9c..."  →  createKnowledgeBaseAction`

- 第二步：浏览器拿到的只是一个「代号」，不是函数代码
create-form.tsx 是客户端组件，它 import 了 createKnowledgeBaseAction。但这个函数的真实代码不会被打包到浏览器里，浏览器拿到的只是一个带着 ID "7f3a9c..." 的替身。

第三步：提交表单时，浏览器带着 ID 发请求
```ts
POST http://localhost:3001/          ← 发到你当前所在的页面
Next-Action: 7f3a9c...               ← 告诉 Next.js 要执行哪个函数
Content-Type: multipart/form-data
name=我的知识库                        ← 表单数据，就是 action 收到的 formData
```
Next.js 服务端收到请求后：
1. 看到请求头里有 Next-Action，就知道这不是普通的页面访问，而是要执行一个 action。
2. 拿着 ID 去对照表里查，找到 createKnowledgeBaseAction。
3. 把表单数据作为 formData 传进去，执行这个函数。

为什么发到「当前页面」，而不是某个固定地址？
因为 action 执行完之后，Next.js 要在同一个响应里把这个页面的最新数据一起返回（也就是新图里的 ⑫→⑭：revalidatePath 之后重新渲染页面）。请求发到当前页面，Next.js 就知道该重新渲染哪个页面。这样浏览器只需要发一次请求，列表就能直接更新。


**今天的验收**：合上这份文档，把 ①→⑭ 复述一遍，每一步说出「在哪一层、谁负责什么」。
这是验收清单第 1 条，也是整个 10 天的主线。

---

## 第 2 层 · 逐层下沉

每层只问三个问题：**这层负责什么 / 今天的实证 / 该想清楚的问题**。

### 2.1 展示层（`apps/web/app/`）

**负责**：渲染、交互、加载与错误状态。不碰业务规则。

**今天的实证**：`page.tsx` 没有 `"use client"`，它直接 `await listKnowledgeBases()` —— 没有
useEffect、没有 useState、没有 loading 三件套。因为它只在服务端跑，取数就是普通的 await。

**核心认知**：`"use client"` 是一条**边界**，不是一个开关。
`create-form.tsx` 标了 `"use client"`，但它**仍然会在服务端预渲染一次**，生成首屏 HTML，然后才在浏览器 hydrate。
「客户端组件」= 它会在客户端运行，不是它只在客户端运行。


### 2.2 传输层（`apps/web/lib/api.ts` ↔ FastAPI 的 OpenAPI）

**负责**：HTTP 契约 —— URL、方法、状态码、数据形状。不碰业务规则。

**今天的实证**：`listKnowledgeBases` 里必须手写 `if (!res.ok) throw`。
因为 **fetch 在 HTTP 500 时不会 reject** —— 只有网络层失败（DNS、连接被拒、超时）才抛。
服务端返回 4xx/5xx 时 fetch 认为「我成功拿到了一个响应」。漏掉这个检查，
错误会在几层之外以「undefined 不是对象」的形式炸出来。

**这一层明天会变**：D2 接 `openapi-typescript`，这个文件从手写改成从 OpenAPI 规范生成。
今天手写一遍，是为了让你知道生成器到底替你省了什么。

### 2.3 接口层（`services/api/app/routers/` + `deps.py`）

**负责**：收参、校验、鉴权、把领域异常翻译成 HTTP 状态码。不碰持久化细节。

**今天的实证**：看 `create_knowledge_base` 的三个参数，来源各不相同，全靠类型标注区分：

| 参数 | 从哪来 | 谁解析的 |
|---|---|---|
| `payload: KnowledgeBaseCreate` | 请求体 JSON | Pydantic，失败自动 422 |
| `db: Db` | 依赖注入 | `Depends(get_db)` |
| `owner_id: CurrentUserId` | 依赖注入（内部读 `X-User-Id` 头） | `Depends(get_current_user_id)` |

**核心认知**：依赖注入解决的是「每个接口都要数据库连接、当前用户、权限校验，怎么复用」。
它能嵌套、同一请求内只求值一次、可以抛异常中断请求 —— 所以鉴权天然就是一个依赖。
真正的价值在于：换成真 JWT 时，只改 `get_current_user_id` 这一个函数，
下游所有接口一行不动。

**一个安全认知**：Server Action 看起来像本地函数调用，实际上 Next.js 给它生成了一个公开的 POST 端点，任何人都能构造请求直接打。所以鉴权和校验必须在 action 内部自己做。

### 2.4 领域层（`services/api/app/repositories/`）

**负责**：业务规则、数据隔离。不碰 HTTP，也不把数据库泄露出去。

**今天的实证**：
- `list_by_owner` 的查询条件必须带 `owner_id`。漏了不会报错 —— 接口会安静地返回
  所有人的数据。这是最常见的越权漏洞，`test_users_cannot_see_each_others_data` 就是守这个的。
- `_id` → `id` 的转换收口在 `_to_model` 一个函数里。不收口的话，前端迟早会收到
  `{"$oid": "..."}` 这种东西。

### 2.5 存储层（MongoDB）

**负责**：持久化、索引、查询性能。不碰业务规则。

**今天的实证**（这三个是真的在验证时踩出来的，不是教科书例子）：

**① Mongo 的日期只有毫秒精度。** 实测输出：

```
create 返回: "created_at":"2026-10-21T09:59:32.465570Z"   ← 微秒
list   返回: "created_at":"2026-10-21T09:59:32.465000Z"   ← 被截成毫秒
```

连续插入很容易落在同一毫秒，这时只按 `created_at` 排序结果**不确定**，测试会偶发失败 ——
最难查的那种 bug。所以排序加了 `_id` 做决胜字段（ObjectId 单调递增），
索引也跟着是 `(owner_id, created_at, _id)`。

**② Motor 默认返回 naive 时间。** 不加 `tz_aware=True`，读回来的 datetime 丢了时区，
前端 `new Date("2026-10-21T09:59:32")` 会按**本地时区**解析，白白差 8 小时。

**③ `datetime.now(UTC)` 而不是 `utcnow()`。** 后者返回「数值是 UTC 但 tzinfo 为 None」
的 naive 时间，和带时区的时间一比较就抛 TypeError。

**明天展开**：复合索引的字段顺序为什么重要，用 `explain()` 实测索引有没有生效。

---

## 第 3 层 · 今天额外捡到的两个工程常识

**① 两个进程可以同时「监听 3000」。** 你原有的 Vite 应用绑在 `[::1]`（IPv6 回环），
我们的 Next 绑在 `*:3000`。`curl localhost` 优先解析 IPv6，所以打到了对方那里。
排查端口冲突时，`lsof -nP -iTCP -sTCP:LISTEN` 看的是**绑定地址**，不只是端口号。
（已把前端固定到 3001）

**② dev 和 prod 的输出不一样。** 开发模式下 `localhost:8000` 会出现在 RSC Payload 里
（Next 的 fetch 埋点，给 devtools 用），生产构建里没有：

```
dev   HTML 38KB，含 {"url":"http://localhost:8000/knowledge-bases",...}
prod  HTML 5.5KB，localhost:8000 / ATLAS_API_URL / demo-user 全部 0 次
```

**判断「有没有泄露」必须以生产构建为准。**

---

## 自测（明天开始前回答，不许翻文档）

> 所有问题已汇总到 [`docs/interview/questions.md`](../interview/questions.md)（Day 1 共 20 题）。

1. 把 ①→⑭ 的请求生命周期复述一遍。
2. Atlas 的两条链路分别是什么？它们的「性格」有什么相反之处？这导致了什么设计差异？
3. 如果要把 `X-User-Id` 换成真 JWT 鉴权，需要改几个文件？为什么？
4. `list_by_owner` 漏写 `owner_id` 过滤，接口会报错吗？什么会发现这个问题？

---

## 我踩的坑

| 现象 | 原因 | 怎么定位的 | 结论 |
|---|---|---|---|
|  |  |  |  |

---

## 明日预告

**Day 2 · 链路 A 的前半段**（加厚第 4、5 层）：
知识库 / 文档 / 任务三个实体建模、文档上传、异步索引任务的状态机。
知识点：嵌入 vs 引用、复合索引字段顺序、`explain()` 实测、任务幂等与重试。
