# Day 02 · 链路 A 的前半段：上传 + 异步任务状态机

> 先读 [`docs/architecture.md`](../architecture.md)，再读这篇。
> 日期：2026-10-22 ｜ 阶段 A ｜ 加厚第 4、5 层
> 开发内容：文档上传（知识库详情页 + 4 个文档接口）、用 MongoDB 实现的任务队列 + 后台 worker
> 学习重点：理解任务队列 + 状态机

---

## 第 0 层 · 今天在全景里的位置

```
链路 A · 写入   建库 ✅ → 【🟡上传】 → 【🟡解析】（最简：UTF-8 解码、记字符数）→ 切分 ❌ → 嵌入 ❌ → 【🟡存储】（原文 + 文档记录 + 任务队列）
链路 B · 读取   提问 ❌ → 检索 ❌ → 重排 ❌ → 组装上下文 ❌ → LLM 生成 ❌ → 流式返回 ❌
```

Day 1 链路 A 只到「建一个空知识库」。今天让它真正收进资料，并且把架构文档里说的
「慢、可以异步、允许失败重试」落成代码：**任务队列 + 状态机**。

**解析、切分、嵌入**以后都长在同一个位置 —— `app/modules/documents/index/services/indexing.py` 的 `index_document`。
今天把这个位置的外壳（谁调用它、失败了怎么办、崩了怎么办）一次做对，后面只往里填内容。

两个集合：knowledge_bases知识库 + documents文档

**今天新增的文件**

| 层 | 文件 | 职责 |
|---|---|---|
| 1 展示层 | `apps/web/src/app/kb/[id]/` | 知识库详情页：上传表单、文档列表 + 状态、失败重试、自动刷新 |
| 2 传输层 | `apps/web/src/lib/api/client.ts` | 新增 `ApiError`（带状态码）和 4 个函数 |
| 3 接口层 | `documents/router.py` | 4 个接口；`main.py` 新增领域异常 → 状态码的统一翻译 |
| 4 领域层 | `documents/services/documents.py` | 上传的编排：校验 → 存字节 → 写元数据 → 入队 |
| 4 领域层 | `documents/jobs/worker.py` | 领任务、执行、按错误类型决定重试还是放弃 |
| 4 领域层 | `documents/index/services/indexing.py` | 任务本身干的活（今天：解码 + 计数） |
| 4 领域层 | `errors.py` | 领域异常，不知道 HTTP 的存在 |
| 4/5 | `documents/repositories/documents.py`、`documents/jobs/repository.py` | 两个新集合的存取与索引 |
| — | `scripts/explain_indexes.py` | 索引顺序实验 |
---

重点：
documents/services/documents.py - 它负责把多个 repository 组合成一个完整的业务动作
documents/jobs/repository.py - 它是「任务队列 + 状态机」这个主题的核心
documents/jobs/worker.py - 它是jobs.py文件的使用者：一个循环不停地「领单 → 执行 → 按失败类型决定重试还是放弃」

## 第 1 层 · 主干：一次上传的完整生命周期

和 Day 1 最大的区别：**一次上传被劈成了两半**，中间靠 `jobs` 集合里的一条任务交接：

- **前半：收下文件**（在请求里同步完成，几十毫秒）：校验 → 去重 → 存原始文件（blob）→ 存文档元数据 → 知识库文档数 +1 → 入队一条任务 → 返回 201。用户拿到的是「已收到」，不是「已处理好」。
- **后半：索引**（后台 worker 异步完成）：解析成文本 → 切成父块 / 子块 → 存块 → 文档标为 ready。把原文加工成之后检索要用的数据，这整个过程在 RAG 里叫**索引**（indexing），对应代码里的 `index_document`。Day 6 又往里加了一步嵌入（给子块算向量）。

```ts
═══════════════════ 前半：请求内（同步，几十毫秒）═══════════════════

【3 接口层】POST /knowledge-bases/{kb_id}/documents（multipart）
    ①  file.read(max + 1)          只多读 1 字节就能判断超限，不把 2GB 读进内存
【4 领域层】documents/services/documents.py 的 upload
    ②  校验上传是否合法             知识库不归你 → 404；扩展名不在白名单 → 415；超过大小 → 413
    ③  sha256 → 同库已有同内容？    是 → 再入队一次（幂等），返回已有的 → 200
    ④  写 document_blobs           原始字节
    ⑤  写 documents                status=pending        撞唯一索引 → 并发重复上传，返回赢家
    ⑥  knowledge_bases.document_count  $inc 1
    ⑦  jobs upsert                 status=queued
【3 接口层】
    ⑧  返回 201 + status=pending   用户此刻拿到的是「已收到」，不是「已处理」

═══════════════════ 后半：后台 worker（异步，同一个事件循环）═══════════════════

    // worker 做的是后面的「索引」：把这份原文加工成之后检索要用的数据
    // 它包括读blob->parse：把原始字节解析成纯文本->split：把文本切成父块和子块->把这些块写进 parent_chunks、child_chunks 两个集合->把文档状态改成 ready，记下字数和块数
    // 由于这个过程又慢不稳定（可能中途某一步失败），因此需要放在worker中处理
    ⑨  claim：find_one_and_update   queued → running，写租约 lease_until，attempts+1
    ⑩  documents.status = processing
    ⑪  handler：读 blob → 解析成文本 → 切成父块 / 子块 → 存块，status = ready - 重要
    ⑫  mark_succeeded（带围栏）     running → succeeded

═══════════════════ 用户怎么知道结果 ═══════════════════

    ⑬  轮询：知识库页有文档还在处理时，浏览器每 2 秒请求 GET /api/kb/{id}/documents/status
         （Next.js 的 Route Handler，调后端「列出文档」，只返回所有文档状态压成的一个指纹）
         指纹和页面当前的一样 → 什么都不做；不一样（处理完 / 失败 / 新上传）→ router.refresh() 整页重新渲染
         代码：features/documents/components/auto-refresh.tsx、app/api/kb/[id]/documents/status/route.ts
    ⑭  失败了 POST /documents/{id}/retry（只允许 failed → queued，返回 202）
```


**对于 ⑨ claim 的展开说明 - documents/jobs/repository.py**
claim 就是 worker 去 jobs 集合里「领一张任务单」。这一步会同时做三件事：找到一张能领的单子，把它标成「我在做了」，再把这张单子交给 worker

领之前，jobs 里有这样一条记录（第 ⑦ 步「jobs upsert」插入）：
```js
{
  "kind": "index_document",
  "doc_id": "6720...",
  "status": "queued",
  "attempts": 0,
  "run_after": "16:00:00"
}
```
worker 来领，领完之后这条记录变成：
```js
{
  "kind": "index_document",
  "doc_id": "6720...",
  "status": "running",
  "attempts": 1,
  "worker_id": "macbook:4411",
  "lease_until": "16:01:05"
}
```
`claim：find_one_and_update   queued → running，写租约 lease_until，attempts+1` 对应的就是这几处变化：

- queued → running：状态从「排队中」改成「处理中」，别的 worker 就不会再领它。
- 写租约 lease_until：领取时间加 60 秒。意思是这张单子归我到 16:01:05，过了这个时间我还没做完，就当我崩了，别人可以重新领。
- attempts + 1：这是第几次尝试。每领一次加 1，超过上限就不再重试，直接标成失败

为什么用 `find_one_and_update`?

这是 MongoDB 的一个方法：「找到一条符合条件的，改掉它，再把改后的结果返回给我」，三步在数据库里一次完成。
如果拆成两步写：
```py
job = await db.jobs.find_one({"status": "queued"})            # 先找
await db.jobs.update_one({"_id": job["_id"]}, {"$set": {"status": "running"}})  # 再改
```
两个 worker 同时执行，可能都在第一步找到同一张单子，然后都去改，结果同一个文档被处理了两遍。find_one_and_update 在数据库里一步完成，同一时刻只有一个 worker 能改到这条记录，另一个会领到下一张，或者什么都领不到。

**为什么要劈两半？** 如果在请求里直接解析 + 切分 + 嵌入，一个 200 页的 PDF 就要几十秒，
请求会超时，用户刷新一下又重新上传一遍。劈开之后，**请求只负责「安全地收下」**，
慢活交给可以重试、可以排队、可以崩了再接着干的后台。

**今天的验收**：合上文档，把 ①→⑬ 复述一遍，并回答「④ 和 ⑤ 能不能交换顺序」。

---

## 第 2 层 · 逐个展开

上传要依次操作四个集合：查 knowledge_bases，写 document_blobs 和 documents，给 knowledge_bases 计数加一，写 jobs。

为什么一定要按这个顺序？详见 2.4 节

总流程图
```ts
documents/router.py   （HTTP：收参数、定状态码）
        │
        ▼
documents/services/documents.py  （编排：先做什么、后做什么、出错怎么办）
        │
        ├──► knowledge_bases/repository.py   knowledge_bases 集合
        ├──► documents/repositories/documents.py         documents + document_blobs 集合
        └──► documents/jobs/repository.py              jobs 集合
```

### 2.1 建模：三个决定

建模时反复要回答的，其实是同一个问题：平时在哪些页面被读？读记录的时候需不需要这个字段？，其实就是在问**设计数据库时，某个字段该放在哪里？**
下面三个决定都是从「具体哪个页面要用」推出来的。

**决定一：文件内容和文件信息分开存**

blob = Binary Large Object，即「一大块原始二进制数据」，就是文件本身的字节。
用户上传文件，本质上是把一串字节（blob）发给后端。
用户上传一个 `test.md`，要存两样东西：文件内容（字节，即 blob）和文件信息（文件名、大小、状态，即元数据）。

- 谁要用文件信息：文档列表页、详情页、前端每 2 秒的状态轮询 —— **非常频繁**。
- 谁要用文件内容：后台 worker 解析时读**一次**；用户在新标签页打开原文件（比如 PDF）时再读。文档列表和状态轮询从来不需要文件内容。

为什么要分开存？如果字节和描述信息存在一起（叫「嵌入」），列表页每查 20 条记录，就要把 20 个文件的内容一起从数据库搬出来。
所以分开存（叫「引用」）：信息放 `documents`，内容放 `document_blobs`，两边用同一个 `_id` 关联。

**决定二：每个文档上都多存一份 `owner_id`**

文档属于知识库，知识库属于用户。按理说，只要文档上记着 `kb_id`，就能顺藤摸瓜查到它属于谁，
文档上再存一份 `owner_id` 是重复的（叫「冗余」）。

但看具体场景：打开 `GET /documents/{id}` 时，如果文档上没有 `owner_id`，就得先查文档、拿到 `kb_id`、
再查知识库、才知道是不是你的 —— 两次查询，而且任何一个接口忘了第二步，就是越权漏洞。
文档上直接存 `owner_id`，一次查询 `{_id: ..., owner_id: 当前用户}` 就完成了权限过滤。
Day 6 的向量检索更依赖这一点：检索时要在**同一次查询里**只搜你自己的数据。

**决定三：知识库上直接存一个 `document_count`**

首页知识库列表，每一项都要显示「N 个文档」。

- 不存（叫「现算」）：首页有 10 个知识库，就要额外跑 10 次「数一数这个知识库有几个文档」。
- 存一个计数：首页一次查询就拿到了，上传时给它 +1 即可。+1 用的是 Mongo 的 `$inc`，由数据库原子执行，两个并发上传不会互相覆盖。

**冗余的代价**：决定二和决定三都是「多存一份」，换来读得快。代价是**写的时候要记得同步更新**，
而 Mongo 单机没有跨集合事务，写到一半崩了，几份数据可能对不上 —— 所以 2.4 要专门讲写入顺序。

**用户状态 vs 系统状态分开**：

```
documents.status   pending → processing → ready / failed          给用户看
jobs.status        queued  → running    → succeeded / failed      给系统看（含 attempts、租约、退避）
```

用户不需要知道「第 2 次重试正在退避」，只需要知道「处理中」。

### 2.2 索引：用 explain() 实测字段顺序

explain() 就是让 MongoDB 交代「这条查询你是怎么执行的、干了多少活」。它不改变结果，只返回一份执行报告，相当于 SQL 里的 EXPLAIN。

`uv run python scripts/explain_indexes.py`脚本在一个临时库里自己造数据、自己建索引、自己写查询，跑完就删

脚本测的是临时库 askfolio_explain 里的 documents 集合
依次换四种索引做对比：
- 不建索引；
- (owner_id, kb_id, created_at, _id)；
- (created_at, owner_id, kb_id)；
- (owner_id, kb_id)。
运行的实验报告：
```js
■ 无索引
  计划: SORT → COLLSCAN
  扫描索引键      0   读取文档  10000   返回 20   内存排序 是

■ ESR 正确顺序 (owner_id, kb_id, created_at, _id)
  计划: LIMIT → FETCH → IXSCAN
  扫描索引键     20   读取文档     20   返回 20   内存排序 否

■ 排序字段在前 (created_at, owner_id, kb_id)
  计划: SORT → FETCH → IXSCAN
  扫描索引键  10000   读取文档  10000   返回 20   内存排序 是

■ 只有等值字段 (owner_id, kb_id)
  计划: SORT → FETCH → IXSCAN
  扫描索引键     40   读取文档     40   返回 20   内存排序 是
```
报告怎么读？
「计划」就是 MongoDB 执行这条查询时实际做了哪几步，比如 LIMIT → FETCH → IXSCAN，要从右往左读，最右边是最先执行的那一步：
阶段	     意思
COLLSCAN	不用索引，把整个集合从头翻到尾
IXSCAN	  在索引里找
FETCH	    按索引里记的位置，去取完整的文档
LIMIT	    只取前 N 条，够了就停
SORT	    在内存里排序：说明索引没帮上排序的忙

**读法**：理想状态是 `扫描键 ≈ 读取文档 ≈ 返回数`，且计划里没有 `SORT`（）。

**ESR 规则**：复合索引的字段按「等值 → 排序 → 范围」的顺序排。对照脚本里的查询
`find({owner_id: "u7", kb_id: "kb3"}).sort({created_at: -1, _id: -1}).limit(20)`：

- **E（Equality，等值）放最前**：`owner_id`、`kb_id`（查询里要求等于某个值的字段）。
  索引先按它们排，查询能直接跳到「u7 的 kb3」这一段（40 条）。
- **S（Sort，排序）紧跟其后**：`created_at`、`_id`（sort 里的字段）。
  这 40 条在索引里已经按时间倒序排好，从头读 20 条就停，不用再排序。
- **R（Range，范围）放最后**：这条查询没有范围条件，实验里没测这一项。
  如果再加一个「大于某个值」的条件（比如 `size > 1MB`），`size` 要放在排序字段后面。

怎么定某个字段属于哪类？看这个字段在查询里怎么被用：

- 写的是「等于某个值」（owner_id: "u7"）→ E
- 出现在 sort 里 → S
- 写的是「大于、小于、不等于」（$gt、$lt、$gte、$ne）→ R

**ESR 是建索引的人用的，MongoDB 并不知道**：

- **建索引时**：开发者根据将来的查询，想好哪些字段是 E、S、R，按这个顺序写进 `create_index`。
  索引里只记下字段的先后顺序和方向，没有「这是等值字段」之类的标记：

  ```python
  await db["documents"].create_index(
      [("kb_id", 1), ("deleted", 1), ("created_at", -1), ("_id", -1)]   # E, E, S, S
  )
  ```

- **查询时**：MongoDB 不需要知道 ESR，只是照着查询条件，在排好序的索引里跳到对应的位置、顺着读下去。
  顺序设计对了，就能「跳到一段、顺着读、读够就停」；设计得不好（比如把按范围查的日期放到了等值字段前面），照样能用，只是多扫、多读，或者要在内存里排序。
- **怎么知道设计得好不好**：用 `explain()` 验证，也就是下面这份报告。

所以 ESR 管设计，`explain()` 管验证。

**报告解读**（数字依次是扫描键 / 读取文档）

- **ESR 正确顺序**：20 / 20，不用排序。理想状态。
- **排序字段在前**：10000 / 10000，还要排序，比不建索引还糟。「u7 的 kb3」散落在整个索引里，只能全扫；索引里又没有 `_id`，排序也帮不上。
- **只有等值字段**：40 / 40，要排序。范围收窄了，但这 40 条没按时间排好。现在只排 40 条看不出问题，知识库到 1 万篇时，每翻一页都要排 1 万条。

**实际工作中怎么用这套方法**

`explain()` 不会告诉你该建什么索引，它只负责**验证**一个方案好不好。完整的流程是：

```js
找出要优化的查询   高频、而且数据会一直增长的查询
                  上线前：看每个接口里有哪些查询，估计频率和数据量
                  上线后：看慢查询日志、Atlas 的 Query Insights
  → 设计索引      按 ESR，看每个字段在这条查询里是等值、排序还是范围
  → 验证         对这条查询跑 explain()：扫描键 ≈ 读取文档 ≈ 返回数，并且没有 SORT
                数据量要有代表性：只有几十条时，建没建对索引都很快，看不出差别
  → 持续监控     发现新的慢查询，回到第一步
```

### 2.3 任务状态机：四个机制，每个解决一个具体的坏事

上传请求只负责「安全地收下文件」，真正的处理（解析、切分、嵌入）交给后台 worker。
两边靠 jobs 集合里的一张任务单交接。
`documents/jobs/repository.py`这个文件就是管任务单的：怎么开单、怎么领单、怎么结单。

一张任务单长这样：
```json
{
    "_id": ...,
    "kind": "index_document",     # 任务类型
    "doc_id": "doc1",             # 要处理哪个文档
    "status": "queued",           # queued 排队中 / running 执行中 / succeeded 成功 / failed 失败
    "attempts": 0,                # 第几次领取
    "max_attempts": 3,            # 最多试几次
    "run_after": ...,             # 什么时间之后才能领（用于失败后等一会儿再试）
    "lease_until": ...,           # 租约：领走的 worker 最晚什么时候要干完
    "last_error": None,
}
```

状态机：任务单的一生
```yml
             claim领走                  handler 成功
   queued ─────────────────► running ──────────────────▶ succeeded
     ▲                          │
     │      可重试的失败          │ 永久失败 / 次数用完
     └──────────────────────────┤
     │  （等 run_after 到了再领） │
     │                          │
     │ queued                   ▼
     └───────── 用户点重试 ──  failed
   
   特殊情况：running 但租约过期 ──▶ 认为 worker 死了，允许别人重新领走
```

这个文件的核心，是用 4 个机制防止 4 种具体的坏事。

#### 1. 机制一：幂等入队（enqueue），防止同一个文档有两张任务单

坏事：同一个文件被上传两次，或者两个请求同时上传，结果开了两张任务单，同一个文档被处理两遍。

**幂等的三层**（面试常问「怎么保证不重复处理」，答案不是一句话）：

1. **入口幂等**：`(kb_id, sha256)` - 同一个文件不重复存
  场景：用户把同一个文件上传了两次，或者手一抖连点了两下上传按钮，两个请求同时到达。
  做法：
  - 用文件内容算出 sha256 指纹。内容相同，指纹就相同，和文件名无关。
  - 先查一次：这个知识库里有没有指纹相同的文档（find_by_hash）？有的话，直接返回已有的那份，不再存。大多数重复上传在这一步就挡住了。
  - 唯一索引兜底：(kb_id, sha256) 上有一个唯一索引。两个请求同时到达时，可能都查到「不存在」，然后都去插入。数据库只会让第一个插入成功，第二个会撞上唯一索引，抛出 DuplicateKeyError。代码接住这个错误：删掉自己刚存的原始文件，返回先插入的那一份。

2. **入队幂等**：`(kind, doc_id)` - 同一个文档只有一张任务单
  场景：上面的去重分支里，对已有的文档也会再调用一次 enqueue，确保它有任务可以处理。
  做法：
  - upsert + $setOnInsert：按 (kind, doc_id) 查找，找不到才插入一张新任务单；已经有了就什么都不改，所以正在执行的任务也不会被改回 queued。
  - (kind, doc_id) 唯一索引兜底，并发时撞上了就忽略。

3. **处理幂等**：同一个任务执行两遍，结果和一遍一样
  场景：任务执行到一半失败了，重试时从头再来；或者 worker A 卡住，租约过期后 worker B 接手，然后 A 又醒了过来。这时两个 worker 可能同时在写同一个文档的结果。

  做法：处理函数里的每一次写入，都是「覆盖成某个值」，而不是「在原来的基础上加」。

  | 写什么 | 怎么写 | 代码位置 |
  |---|---|---|
  | 规范文本 | 按文档 id `replace_one`（整条替换），没有就插入 | `documents/index/repositories/texts.py` 的 `save` |
  | 父块 / 子块 | 每个块按 `(doc_id, seq)` `ReplaceOne`，没有就插入；然后删掉序号超出这次块数的旧块 | `documents/index/repositories/chunks.py` 的 `replace_for_document` |
  | 向量 | 按 `(doc_id, seq)` `$set` 写到对应的子块上 | `chunks.py` 的 `set_embeddings` |
  | 文档状态和统计 | `$set` 成 ready、`$set` 统计数字 | `documents/repositories/documents.py` 的 `set_status` |

  **为什么覆盖是安全的，累加不安全**
  - 覆盖：「把块数设成 12」，执行两遍，结果还是 12。
  - 累加：「把块数加 12」，执行两遍，结果就变成 24。

  **为什么块要「按键覆盖」，而不是「先删后插」**
  「先删掉这个文档的所有块，再插入新的」看起来更简单，但两个 worker 同时执行时会出错：

  ```
  A 删除旧块 → B 删除旧块 → A 插入 12 个块 → B 插入 12 个块 → 每个块都有两份
  ```

  按 `(doc_id, seq)` 覆盖时，第 5 号块不管谁写、写几次，都只会有一份，后写的覆盖先写的。两边内容本来就一样，所以结果是对的。`replace_for_document` 的注释里也写了这个对比。

  最后那步「删掉序号超出这次块数的旧块」，是为了处理重新索引的情况：比如上次切出了 15 个块，这次只切出 12 个，第 12–14 号就是多余的旧块，要删掉。

为什么不能省：队列只能做到**至少一次**（at-least-once）。worker 写完结果、还没标记成功时崩了，
任务就会被再跑一遍。**至少一次投递 + 幂等处理 = 效果上的恰好一次。**

#### 2. 机制二：原子领取（claim），防止两个 worker 领到同一张单

坏事：如果分两步写（找和改是两次独立的请求），先查出一张 queued 的单，再把它改成 running (即先 `find` 再 `update`)：
```ts
时间   worker A                    worker B
 1     查到 job1 是 queued
 2                                 查到 job1 是 queued   ← A 还没来得及改
 3     把 job1 改成 running
 4                                 把 job1 改成 running   ← 同一个任务被执行两次
 ```
这是经典的 **check-then-act 竞态**。

做法：用 find_one_and_update，只发一个请求，找和改都在数据库服务器内部连续完成。数据库在修改这条记录时会锁住它，中间不会被别的写操作插进来。
同一时刻只有一个 worker 的更新能命中这条记录，另一个只会找到下一张单，或者什么也找不到。

```python
doc = await db[COLLECTION].find_one_and_update( ... )
```

#### 3. 机制三：租约（lease_until）- 防止 worker 崩了任务永远卡在 running
坏事：worker 领走任务，状态改成 running，然后进程崩溃了。如果没有别的手段，这张单会永远停在 running：没人在执行它，也没人能再领它。

做法：领取时写一个截止时间 lease_until = now + lease，意思是「这张单借给你到几点」：
- worker 正常结单时，会把 lease_until 清空。
- worker 崩溃了，就没人清它，时间一到就过期。这时 claim 的第二个分支会把它当作无主任务重新领走。

可以类比图书馆借书：借书时写上归还日期，过期不还，图书馆就当作这本书可以再借给别人。

**租约 + 心跳**（Day 6 加的心跳，代码在 `documents/jobs/worker.py` 的 `_run_with_heartbeat`）：

租约只有 60 秒，但一个大 PDF 可能要处理好几分钟。如果只有租约，worker 明明还活着，60 秒一到任务就会被别人领走，同一个文档被处理两遍。所以 worker 一边执行处理函数，一边每 20 秒（1/3 个租约）续一次租，把 `lease_until` 往后延。

续租的代码和处理函数跑在同一个 worker 进程里，所以两者是一起活、一起死的：

- **worker 活着、在干活**：一直续租，任务保持 running，不会被别人抢走。这是对的：它确实还在处理。
- **worker 崩了**：续租也跟着停了，`lease_until` 停在最后一次续租的时间，最多 60 秒后过期，别人接手。

所以心跳不会让任务「永远卡在 running」，它只让**活着的** worker 继续占着任务。分工是：

- 租约：worker 死了，任务能被别人接手；
- 心跳：worker 活着、只是做得久，任务不会被误抢。

唯一可能一直卡住的情况是：进程活着，但处理函数卡死了（某一步永远等不到返回），心跳照样在续租。所以每一步都要有超时：调 embedding 有 60 秒超时，解析文件有 120 秒超时（`parse_timeout_seconds`），超时就按失败处理，任务会结束。详见 [`day06.md`](./day06.md) 6.1。

#### 4. 机制四：围栏（_finish）- 防止「过期的 worker」写错结果
租约带来一个新问题：worker 不一定真的死了，可能只是卡住了很久。

坏事：
```ts
时间      worker A                                     worker B
t=0      领走 job1（attempts=1）
         开始处理……然后卡住（GC、网络、被调试器断住）
t=60     A卡住了……租约过期
t=70                                                  B 重新领走 job1（attempts=2），开始处理
t=80    A 醒了，写「job1」               ←              A 的结果已经作废，却覆盖了 B 的状态
```
做法：结单时，条件里带上「我领取时的 attempts」：
```python
result = await db[COLLECTION].update_one(
    {"_id": ObjectId(job.id), "status": "running", "attempts": job.attempts},
    {"$set": {**fields, "lease_until": None, "updated_at": datetime.now(UTC)}},
)
```
A 拿着 attempts=1 来结单，但数据库里已经是 attempts=2 了，条件不匹配，A 的写入就作废了。函数返回 False，worker 只记一条日志。

所以 attempts 一个字段有两个用途：既用来数「试了几次」，又充当「这是第几次领取」的凭证。这个凭证在术语里叫围栏令牌（fencing token）。

`attempts` 用途有 2 个：既用来数「试了几次」，又充当「这是第几次领取」的凭证。
这个凭证在术语里叫围栏令牌（fencing token）。

### **重试策略**：

- **永久错误 vs 临时错误**分开：编码不对重试一万次也不对，直接 `failed`；网络抖动等一会儿就好，重试。
  `test_bad_encoding_...` 断言了永久错误只消耗 1 次 attempts。
- **指数退避**：2s、4s、8s……封顶 60s。立刻重试 = 在下游最难受的时候再补一刀。生产还要加随机抖动。
- **上限**：`max_attempts=3`。用完进 `failed`，等人看。

### 2.4 为什么上传要依次按顺序操作四个集合？

上传要写三个集合，当前的 MongoDB 单机部署没有跨集合事务：这四次写入不是「要么全成功、要么全不做」，中途进程崩溃，前面写进去的数据就留在那里了。

所以要逐个推演「崩在每一步之后，会留下什么」：
```ts
崩在哪一步之后	    留下了什么	                      后果
④ 写完 blob       一份没有文档引用的blob             浪费一点空间，无害
⑤ 写完元数据       文档卡在 pending，但没有任务       用户再传一次同一个文件 → 走「已存在」分支 → 重新enqueue，自愈
⑥ 计数加一之后     计数对了，但没有任务                同上，再传一次就能自愈
```
反过来，如果先写元数据、后写 blob，崩溃后会留下一条「指向不存在内容」的文档，后台任务去读文件时必然失败。

原则：**先写被引用的，后写引用者**；让中途崩溃只留下「垃圾」，不留下「错误」。

PS：（第 ⑤、⑥ 步之后崩溃靠用户重传自愈，这不完美。Day 9 会加一个启动时的对账：找出「pending 但没有任务」的文档补入队。）

### 2.5 worker 为什么能和 API 跑在同一个进程
在 `main.py` 文件中，`lifespan` 里 worker 和api请求处理共享**一个事件循环**。

uvicorn app.main:app 会依次做这几件事：
- 创建事件循环（uvicorn就是执行 asyncio.run 手动让事件循环跑起来，而Node 进程一启动，事件循环就在跑，这一点二者不太一样）
- 导入 app/main.py，找到名为 app 的对象
- 运行 lifespan 到 yield
- 开始在 8000 端口接请求


它们是这样串起来的：
- 事件循环只有一个，是 uvicorn 建的。 
你运行 uvicorn app.main:app 时，**uvicorn 创建一个事件循环，把整个应用放在上面运行，包括 lifespan 和之后所有接口函数**。
项目里没有任何地方自己创建线程或第二个事件循环。
- **create_task 把 worker 挂到当前正在运行的那个循环上**。 它没有参数指定挂到哪个循环，默认就是当前这个。
lifespan 本身就在 uvicorn 的循环里执行，所以 worker 和后面每个请求都挂在同一个循环上。
- 接口函数是 async def
就是用 @router.get / @router.post / @app.get 这类装饰器注册的函数
uvicorn 收到请求后同样作为一个协程放进这个循环里运行。
每个请求触发的依赖函数（`get_db`、`get_current_user_id`、`require_internal_key`）和异常处理函数，也是这次请求的一部分，同样跑在这个循环上。

成立的前提：worker 的任务处理函数（如 `index_document`）和接口函数都必须全程 `await` I/O，**不做长时间的 CPU 计算**。
一旦其中有一段 3 秒的同步计算（比如解析大 PDF），这 3 秒里所有 API 请求都卡住 ——
事件循环是单线程的，没人 `await` 就没人让出控制权。Day 5 解析 PDF 时会用 `asyncio.to_thread`。

关闭时的顺序：**先取消 worker，再断数据库**。被取消的任务保持 `running`，租约过期后被重新领取。
这依赖一个细节：`asyncio.CancelledError` 继承自 `BaseException` 而不是 `Exception`，
所以 `except Exception` 不会把「应用要关了」误当成「任务失败了」去消耗一次重试。

PS：「handler」是什么？
「handler」就是「处理函数」，泛指接到一件事后负责处理它的那个函数
1. 后台任务的 handler（worker.py 里的 handler 就是这个意思）
2. 请求的 handler，也就是上面说的接口函数
各模块 router.py 里那些 create_knowledge_base、upload_document 等。英文里也常叫 route handler

### 2.6 前端：让链路在页面上串起来

流程
```yml
首页点击知识库名 → /kb/[id]

选文件点上传 → uploadDocumentAction（Server Action）→ lib/api.ts uploadDocument → FastAPI
  → 返回 pending → revalidatePath，列表里出现「排队中」
  → AutoRefresh 每 2 秒 router.refresh() → 「处理中」→「已就绪」，然后停止刷新

传一个 GBK 编码的 .txt → 「失败：文件不是 UTF-8 编码的文本」+ 重试按钮

传一个 .pdf → 表单下方提示 415，页面不崩
```

三个值得记住的点：

- **预期内的错误返回，意外错误抛出**
  415/413 是用户能自己解决的，action 返回 `{error}` 给 `useActionState` 显示；500 才 throw 给错误边界。全 throw 的话，传错一个文件整页就变错误页
- **传 FormData 不能手写 Content-Type**
  multipart 需要 `boundary=...`，只有 fetch 自己生成才带得上。手写 `application/json` 或 `multipart/form-data` 都会让后端解析失败 |
- **Server Action 的请求体默认上限 1MB**
  超了 Next.js 直接拒绝，根本到不了 FastAPI。`next.config.ts` 里放到 6MB，让「太大」由后端统一判断

进度展示用的是**轮询**：最简单、无状态，代价是浪费一些请求。为了少浪费，轮询的是一个只返回「状态指纹」的小接口，指纹变了才重新渲染整页（见上面第 ⑬ 步）。Day 4 做流式问答会用 SSE，到时对比两者。

---

## 第 3 层 · 今天额外捡到的工程常识

**① 一个通过的测试不等于它在守你以为的东西。** 写完围栏后，我把 `_finish` 里的 `attempts` 条件**故意删掉**，
测试居然还是全绿。原因：测试里 B 已经把任务标成 `succeeded` 了，A 的写入被 `status: running`
这个条件挡掉了 —— 根本没轮到围栏出场。危险场景是「B **还在跑**时 A 来写」，测试改成这个场景后，
删掉围栏立刻变红。

> 验证测试有效的最便宜方法：**把被测代码弄坏，看测试红不红**（这就是 mutation testing 的思路）。
> 原子领取也这样验了：把 claim 改成不检查 status，两个相关测试立刻变红。

**② 时间要能注入。** `run_once(now=...)` 让测试可以直接「跳到 10 秒后」，测退避和租约过期不用 `sleep`。
`sleep` 写的测试又慢又不稳定（CI 机器一忙就超时）。

**③ 越权统一 404，格式不对的 id 也是 404。** `parse_object_id` 返回 `None` 而不是抛异常，
调用方把它当「不存在」。对客户端来说，一个格式不对的 id 和一个不存在的 id 没有区别，
而返回 500 会在日志里制造噪音，返回 403 会承认这个 id 真实存在。

**④ 不信任客户端的任何元数据。** 文件类型按扩展名决定，不看请求里的 `Content-Type`；
文件名用 `PurePath(name).name` 去掉路径部分（防 `../../etc/passwd` 这种文件名）。

---

## 自测（明天开始前回答，不许翻文档）

> 所有问题已汇总到 [`docs/interview/questions.md`](../interview/questions.md)（Day 2 共 17 题）。

1. 把上传的 ①→⑬ 复述一遍。为什么上传接口返回时文档还是 `pending`？页面又是怎么知道它变成 `ready` 的？
2. 两个 worker 同时 `claim`，为什么不会领到同一个任务？换成先 `find` 再 `update` 会怎样？
3. 只有租约、没有围栏，会出什么问题？画出时间线。
4. 复合索引 `(created_at, owner_id, kb_id)` 为什么对列表查询几乎没用？用 explain 的哪几个数字证明？

---

## 我踩的坑

| 现象 | 原因 | 怎么定位的 | 结论 |
|---|---|---|---|
|  |  |  |  |

---

## 明日预告

**Day 3 · 前后端类型契约 + 两条链路搬到线上**

- 第一部分：从 OpenAPI 生成前端类型（代码 Day 2 已写好，Day 3 专门消化）。
- 第二部分：Vercel（前端）+ Railway（后端 + worker）+ MongoDB Atlas。
  知识点：环境变量与密钥、CORS、健康检查、Sentry、线上排查流程。
今天的 worker 跑在 API 进程里 —— 部署时会遇到「多实例 = 多个 worker」，
到时你会发现今天的原子领取和围栏正是为这一刻准备的。



