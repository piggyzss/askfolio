# Atlas 代码地图（主干与枝叶）

> `architecture.md` 讲**为什么**这样分层；这篇讲**代码具体在哪**、先读哪个文件。
> 每天长出新文件后，回来更新「枝叶」那一节。
>
> 最后更新：Day 3（部署上线 + 页面改版）

---

## 一、主干：一个请求穿过五层

整个项目的主干只有一句话：**请求从页面出发，穿过固定的五层，最后到达数据库。**
之后每一天加功能，都是往某一层上**挂新文件**，层本身不变。

```
 浏览器
   │
 ① 展示层   apps/web/app/**/page.tsx          Server Component：取数并渲染
   │         apps/web/app/**/actions.ts        Server Action：处理表单（写操作）
   │
 ② 传输层   apps/web/lib/api.ts               唯一出口：带密钥，类型来自 OpenAPI
   │  ─ ─ ─ ─ ─ ─ ─ HTTP + X-Internal-Key ─ ─ ─ ─ ─ ─ ─
 ③ 接口层   services/api/app/routers/*.py      收参数、翻译状态码
   │         services/api/app/deps.py          身份（X-User-Id）、密钥、db 注入
   │
 ④ 领域层   services/api/app/services/*.py     业务规则：校验、去重、入队
   │         services/api/app/services/worker.py   后台循环：领取 → 执行 → 记录结果
   │
 ⑤ 存储层   services/api/app/repositories/*.py     唯一直接操作 Mongo 的地方
             MongoDB：knowledge_bases / documents / document_blobs / jobs
```

### 一条最典型的旅程：上传文档

```
upload-form.tsx → actions.ts uploadDocumentAction → api.ts uploadDocument()
  → routers/documents.py
    → services/documents.py upload()
        ├ repositories/documents.py         存原文（document_blobs）+ 文档记录（documents）
        ├ repositories/knowledge_bases.py   $inc 文档计数
        └ repositories/jobs.py enqueue()    放一个 index_document 任务
  ← 立刻返回 status = pending

（另一条时间线，后台）
services/worker.py run_forever
  → jobs.claim()                     原子领取 + 租约
  → services/indexing.py index_document
  → jobs.mark_succeeded / schedule_retry / mark_failed
                                      ↓
auto-refresh.tsx 每 2 秒 router.refresh() → 页面看到「已就绪」
```

**这两条时间线读通，主干就通了。**

---

## 二、重点文件（按优先级）

### ⭐⭐⭐ 必读：主干本身

| 文件 | 一句话职责 | 读的时候盯住 |
|---|---|---|
| `services/api/app/main.py` | 应用入口与组装 | lifespan 的启动和关闭顺序；路由挂载时带的密钥依赖；领域异常 → HTTP 状态码 |
| `services/api/app/services/documents.py` | 链路 A 的业务核心 | `upload` 的写入顺序，以及为什么这样排（没有事务时如何保证一致性） |
| `services/api/app/repositories/jobs.py` | 任务队列 | `claim` 的原子领取、租约、fencing token、幂等入队。**全项目技术含量最高的文件** |
| `services/api/app/services/worker.py` | 后台执行器 | `run_once` 的三个分支：成功 / 永久失败 / 可重试失败（指数退避） |
| `apps/web/lib/api.ts` | 前后端契约 | 为什么所有请求都从这里出去；`unwrap` 怎样把错误变成 `ApiError` |

### ⭐⭐ 常读：规则与约定

| 文件 | 看什么 |
|---|---|
| `services/api/app/deps.py` | 依赖注入：身份、密钥、db 从哪来。以后换成真登录，**只改这里** |
| `services/api/app/errors.py` + `models.py` | 领域错误有哪几种；对外的数据形状（Pydantic → OpenAPI → TS 类型） |
| `services/api/app/repositories/documents.py` | 索引设计（ESR、唯一索引）、reference vs embed |
| `apps/web/app/kb/[id]/page.tsx` + `actions.ts` | Server Component 与 Server Action 的分工；预期内的错误返回给表单，意外的错误抛出 |

### ⭐ 用到再看

| 文件 | 什么时候看 |
|---|---|
| `services/api/app/config.py` | 想知道有哪些配置项、环境变量叫什么 |
| `services/api/app/db.py` | 连接与 `ObjectId` 解析 |
| `services/api/app/routers/*.py` | 很薄，只做转发；查某个接口的 URL 和状态码 |
| `services/api/tests/` | **测试是最好的用法说明**。`test_jobs.py` 演示了并发领取和 fencing 场景 |
| `services/api/Dockerfile`、`railway.json` | 部署出问题时 |
| `apps/web/lib/format.ts` | 时间和大小的格式化（时区固定为东八区，见文件注释） |

### 不用读

| 文件 | 原因 |
|---|---|
| `apps/web/lib/api-types.ts`、`lib/openapi.json` | `pnpm gen:api` 自动生成，**不要手改** |
| `uv.lock`、`pnpm-lock.yaml` | 依赖锁文件 |
| `apps/web/app/globals.css` | 纯样式 |

---

## 三、枝叶：之后会长在哪里

对照 `architecture.md` 的 10 天计划（文件名是预期，到时以实际为准）：

```
services/api/app/
├── llm/                      🌱 D4  新的第 6 层：LLM 网关（超时、重试、流式、计费）
│                                 D6  + embedding      D8  + rerank
├── routers/
│   └── chat.py / ask.py      🌱 D4  问答接口，SSE 流式返回
├── services/
│   ├── indexing.py           🌿 D5  从「解码文本」长成：解析 → 切分 → 存块
│   │                             D6  + 嵌入子块
│   ├── parsers/              🌱 D5  PDF / Markdown 解析
│   ├── splitter.py           🌱 D5  父块 / 子块两层切分
│   ├── composer.py           🌱 D5  纯函数：命中的子块 → 带引用锚点的上下文
│   ├── retriever.py          🌱 D6  向量检索（权限过滤在同一次查询里完成）
│   └── answerer.py           🌱 D6  上下文 + 问题 → LLM → 回答 + 引用；拒答
└── repositories/
    └── chunks.py             🌱 D5  parent_chunks / child_chunks 两个新集合
                                  D6  Atlas Vector Search 索引

eval/                         🌱 D7  评测集 + Recall@K、引用准确性脚本
                                  D8  切分策略和 rerank 的对比矩阵
.github/workflows/            🌱 D9  CI：测试 + 评估回归基线

apps/web/app/kb/[id]/
├── ask/ 或 chat/             🌱 D4  问答页：流式显示回答
│                                 D6  引用角标 → 点击高亮原文片段
└── （Route Handler）          🌱 D4  流式响应用 Route Handler 转发，而不是 Server Action
```

🌱 = 新文件　🌿 = 现有文件加厚

### 枝叶怎么长：四条规律

1. **新功能 = router + service + repository 三件套。**
   接口层负责翻译，领域层负责规则，存储层负责持久化。
   `chat.py → answerer.py → chunks.py` 和今天的 `documents.py` 三件套是同一个形状。

2. **新的后台任务 = 在 worker 的 handler 表里注册一个函数。**
   `services/worker.py` 里的 `DEFAULT_HANDLERS = {"index_document": index_document}`，
   按 `job.kind` 分发。D5、D6 的索引流水线都是在加厚 `index_document` 这个 handler，
   队列和 worker 循环本身不用改。

3. **新接口接到前端 = 后端改完 → `pnpm gen:api` → `api.ts` 加一个函数。**
   类型自动跟上，字段对不上的话编译直接报错。

4. **唯一新增的一层是 `llm/`（第 6 层，外部依赖）。**
   它和存储层平级：领域层通过它调用模型，就像通过 repository 访问数据库一样，
   不在业务代码里直接使用 HTTP 客户端。

---

## 四、本地启动

完整命令在根目录 [`README.md`](../README.md) 的「启动」一节。前提：**先打开 Docker Desktop**。

**一键启动**（在项目根目录执行）：

```bash
./scripts/dev.sh
```

它依次做三件事：启动 MongoDB 并等到能 ping 通 → 并行启动后端和前端，日志用 `[api]` / `[web]` 前缀合并输出 →
Ctrl+C 时连同子进程一起停掉后端和前端（MongoDB 继续在后台运行，`docker compose stop mongo` 停掉它）。
任何一个服务启动失败（比如端口被占用），整个脚本都会退出，不会留下半套环境。

**分开启动**（三个终端）：

```bash
docker compose up -d mongo                                    # 终端 1：数据库（后台运行）
cd services/api && uv run uvicorn app.main:app --reload       # 终端 2：后端 :8000（/docs 看接口）
cd apps/web && pnpm dev                                       # 终端 3：前端 :3001
```

本地不设 `ATLAS_INTERNAL_API_KEY`，后端也就不检查密钥；本地和线上是两个独立的数据库。

| 现象 | 原因 |
|---|---|
| 页面「取数失败 fetch failed」 | 后端没启动 |
| 后端启动卡住约 30 秒后报 `ServerSelectionTimeoutError` | Mongo 没启动 |
| `Cannot connect to the Docker daemon` | Docker Desktop 没打开 |
| 端口被占用 | 旧进程还在：`lsof -i :8000` 找到后结束它 |

---

## 五、线上部署对应关系（Day 3 起）

```
浏览器 ──► Vercel（apps/web）──X-Internal-Key──► Railway（services/api + 进程内 worker）──► MongoDB Atlas
            ATLAS_API_URL                         ATLAS_MONGO_URL
            ATLAS_INTERNAL_API_KEY                ATLAS_INTERNAL_API_KEY（同一个值）
```

| 平台 | 部署的目录 | 配置文件 | 健康检查 |
|---|---|---|---|
| Vercel | `apps/web` | `next.config.ts` | — |
| Railway | `services/api` | `Dockerfile`、`railway.json` | `/health/ready`（会 ping 数据库） |
| Atlas | — | Network Access `0.0.0.0/0` | — |

详细步骤与排错见 `docs/learning/day03.md` 第三部分（3.1 一步步部署、3.2 线上排查流程）。
