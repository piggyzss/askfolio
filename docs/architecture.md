# Askfolio 全景（先读这篇，再读任何一天的日志）

> 这篇是主干。每天的学习日志都是往这个主干上挂枝叶。

## 一句话

**把用户的资料变成可以问答的知识库。**

## 一、整个系统只有两条链路

所有功能都归属于这两条之一。想不清楚一段代码为什么存在时，先问它在哪条链路上。

### **链路 A · 写入（Ingest）—— 资料进系统**

```
用户建知识库 → 上传文档 → 解析 → 切分（父块 / 子块两层）→ 嵌入子块 → 存储
```

特点：**慢、可以异步、允许失败重试**。所以它天然需要任务队列和状态机。

### **链路 B · 读取（Query）—— 问题出答案**

```
用户提问 → 检索子块 → 重排 → Composer 组装父块上下文 → LLM 生成 → 流式返回 + 来源引用
```

特点：**用户在等、必须快、失败要当场降级**。所以它天然需要超时、重试、流式和拒答。

> 这两条链路的性格完全相反，这是整个架构里最重要的一条分界线。
> 讲解这个项目时，从这里开讲比从技术栈开讲清楚得多。

### 其余的一切都是支撑设施

埋点、监控、CI、测试、Agent 工作流 —— 它们**围着这两条链路转**，不是第三条链路。
别把它们和主干混在一起理解。

---

## 二、每条链路都穿过同样的五层

| # |  层   | 负责什么                           | **不**负责什么 | 代码位置 |
|---|-------|----------------------------------|---------------|--------|
| 1 | 展示层 | 渲染、交互、加载/错误/空状态          | 业务规则 | `apps/web/src/app/` |
| 2 | 传输层 | HTTP 契约：URL、方法、状态码、类型    | 业务规则 | `apps/web/src/lib/api/client.ts` ↔ FastAPI 的 OpenAPI |
| 3 | 接口层 | 收参、校验、鉴权、把领域异常翻译成状态码 | 持久化细节 | 各业务模块的 `router.py`（`services/api/app/modules/*/`）+ `deps.py` |
| 4 | 服务层 | 业务规则、数据隔离、任务编排           | HTTP、数据库方言 | 各业务模块的 `service.py`（规则、编排）+ `repository.py`（只有它碰数据库） |
| 5 | 存储层 | 持久化、索引、查询性能                | 业务规则 | MongoDB   |
| 6 | 外部依赖 | LLM / embedding / rerank         | 业务规则      | D4 起的 `app/llm/` |

### 判断「这段代码该放哪一层」的那把尺子

问一句：**换掉这一层，上面那层要不要跟着改？**

- MongoDB 换成 Postgres → 只有第 5 层和第 4 层的**实现**改，第 3 层的函数签名不动
- Next.js 换成别的前端 → 只有第 1、2 层改
- `X-User-Id` 换成真 JWT → **只有 `deps.py` 里一个函数改**，所有接口一行不动

第三条就是我们砍掉登录却保留 `X-User-Id` 替身的全部理由：分层正确时，换实现是局部手术。

---

## 三、检索链路的数据结构（阶段 A 的核心）

链路 A 切出来的不是一层块，而是**两层**。这是整条检索链路设计的地基。

### 为什么要两层

一个无法调和的矛盾：

- **块切小** → 向量匹配准（语义集中，不被无关内容稀释），但喂给模型时上下文不足
- **块切大** → 上下文够，但向量匹配变钝（一个 2000 token 的块里混了五个话题）

两层切分就是把这两件事拆开做：

|                 | ChildChunk          | ParentChunk       |
|-----------------|---------------------|--------------------|
| 大小             | 约 200–400 token    | 约 1500–2000 token |
| 做什么用         | **只用于向量匹配**    | **只用于喂给模型**    |
| 存不存 embedding | 存（向量索引建在这里） | 不存                 |

**检索时用 child 精确命中，然后把它的 parent 取出来送进 prompt。匹配精度和上下文完整性同时拿到。**

### 四个角色的职责边界

```js
Splitter   文档 → ParentChunk[] → ChildChunk[]
              只管切，不知道检索的存在

Retriever  query → 命中的 ChildChunk[]（带 score）
              只管召回，不管怎么组装

Composer   命中的 ChildChunk[] → 带锚点的上下文文本
              ① 映射到 ParentChunk
              ② 去重：多个 child 命中同一个 parent，只带一次
              ③ 按原文顺序排列（不是按 score 排）
              ④ 相邻 parent 合并
              ⑤ 按 token 预算裁剪
              ⑥ 给每段打上引用锚点

Answerer   上下文 + query → LLM → 回答 + 引用
```

**Composer 不负责**：检索、重排序（那是 Reranker 的事）、调用模型。

**Composer 必须是纯函数** —— 给定一组命中和一个 token 预算，输出确定的上下文。
这一条是刻意的：纯函数才能脱离数据库和模型单独测试，而阶段 C 的回归评估
依赖的正是「同样的检索结果，换一种组装策略，指标怎么变」这种可重复对比。

### 数据模型

```
documents       _id, kb_id, owner_id, filename, status, ...
parent_chunks   _id, doc_id, kb_id, owner_id, seq, text, char_start, char_end
child_chunks    _id, parent_seq, doc_id, kb_id, owner_id, seq, text,
                char_start, char_end, embedding[]
```

- 向量索引**只建在** `child_chunks.embedding`
- 块用 `(doc_id, seq)` 定位（自然键，唯一索引），子块用 `(doc_id, parent_seq)` 指向父块：
  写入时不用先拿父块的 `_id`，重复执行索引任务时按键覆盖，结果仍然只有一份
- `owner_id` / `kb_id` 冗余到每一层，是为了检索时能在**同一次查询里**完成权限过滤，
  而不是召回之后再过滤（后者会让 top-k 的 k 变得不可控）
- **引用锚点 = `doc_id` + `char_start`/`char_end`**，即原文中的字符区间。
  前端据此高亮原文片段。这是「引用准确性」能被量化的前提 ——
  引用对不对不是看模型说了什么，是看这个字符区间里是否真的包含答案依据。

---

## 三、12 天怎么往这个骨架上长（最初 10 天）

| Day | 动哪条链路 | 加厚哪几层 | 这一天的主题 |
|---|---|---|---|
| 1 | A、B 的**退化版** | 1→5 全部打通一次 | 先让骨架站起来 ✅ |
| 2 | A 的前半段 | 4、5 | 建模、上传、异步任务状态机 |
| 3 | 两条都搬到线上-部署 | 2、全部 | 前后端类型契约（OpenAPI）、部署、配置、监控 |
| 4 | B | **6**（新增）、3 | LLM 网关、流式 |
| 5 | A | 4、5 | 解析 + 父块/子块两层切分 + Composer |
| 6 | A → B | 4、5、6 | 嵌入、向量检索、父块组装、引用溯源、拒答 ✅ |
| 7 | 评估 | — | 标注评测集 + Recall@K / 引用准确性 评估脚本 ✅ |
| 8 | B 的质量 | 4、6 | Reranking + 切分策略对比矩阵，**用数据选型** ✅ |
| 9 | 新功能 | 3 | 学习链路的界面：知识库页三个标签 Documents › Ask › Learn，Learn 先用假数据（设计见 [`ideas/learn/learning-loop.md`](ideas/learn/learning-loop.md)） ✅ |
| 10 | 新功能 | 3、6 | LangGraph 线性图（设计见 [`ideas/agent/learn-graph.md`](ideas/agent/learn-graph.md)） ✅ |
| 11 | 支撑设施 + 新功能 | 2、3、5、6 | 驱动换成 PyMongo 异步客户端；`users` / `accounts` 集合；手机号验证码登录（阿里云短信认证）；LangGraph：interrupt + MongoDB checkpointer + 追问循环 + 三种题型 + 真模型出题批改 + 开始 / 作答 / 读取接口（设计讲解见 [`learn-loop.md`](learn-loop.md)） ✅ |
| 12 | 新功能 | 3、5、6 | 切节（有标题按标题，没标题由模型按段落分、代码检查）+ 学习链路的评测（`eval/learn/`） ✅ |
| 13 | 新功能 | 3、5 | 学习链路接上界面：作答记录、软状态、总览和章节接口，前端换成真接口（一轮由后端驱动）；题型设置按知识库存（2026-11-27 改成每个人一份，设置页里改）；Ask 的建议问题从文档里出（检索验证过） ✅ |
| 14 | 新客户端 | 1 | 桌面端（Electron 外壳加载网页；GitHub / Google 在系统浏览器里登录，再交回桌面窗口）（设计见 [`ideas/platform/multi-platform.md`](ideas/platform/multi-platform.md)） ✅ |
| 15 | 支撑设施 | 2、3、5 | 给手机端铺路：后端令牌登录（手机号；GitHub / Google 在网页登录后用一次性登录码 + PKCE 交回 App；Apple 验身份令牌；刷新令牌轮换 + 被偷检测）；前端改成 pnpm 工作区，共享包 `packages/core`（接口类型、错误文案、中英文案、Learn 规则、格式化）和 `packages/tokens`（设计变量） ✅ |
| 16–18 | 新客户端 | 1 | 手机端（Expo：iOS + 安卓一套代码）：登录、Learn、Ask，界面单独打磨得更精致。Day 16 骨架 + 登录 ✅；Day 17 视觉定稿（11-19 换成「学习笔记本」）+ 开屏 / 欢迎 / 学习 / 提问 / 知识库 / 我的 ✅；Day 18 做题 ✅ |
| 19 | 支撑设施 | — | 故障处理、成本统计、Agent 工程与 CI 回归基线（一起覆盖 RAG 和 LangGraph）。11-19 定：这天做成本统计 ✅、CI 静态检查 ✅（H4–H6）、故障演练 ✅（见 `engineering/fault-drills.md`）；链路追踪、e2e 进 CI、截图对比、组件库 lint 留在 `harness-plan.md` 慢慢做 |
| 20 | 新功能 | 3、6 | 自适应辅导：从学习报告进入，模型决定下一步（出题 / 讲一讲），代码判断目标和上限；先做网页 + 桌面（设计见 [`ideas/agent/adaptive-tutor.md`](ideas/agent/adaptive-tutor.md)，实现讲解见 [`learn-loop.md`](learn-loop.md) 十二点六） ✅ |
| 21 | 验收 | — | 整体复盘与讲解演练。2026-11-30 检查全部通过、讲解材料备好（[`interview/walkthrough.md`](interview/walkthrough.md)，日志 [`log/day21.md`](log/day21.md)）；讲解演练 12-01 由作者做 🟡 |
| 22 | 工程化 | 3、5、6 | 上架后的并发和成本：共享状态（MongoDB / Redis 二选一）、检索缓存（按知识库内容版本号作废）、全局模型闸门、提示词缓存、每日 Agent 多实例安全、拆成 api / worker 两种实例、解析放进子进程、假模型压测、智能体防原地打转（[`ideas/engineering/production-readiness.md`](ideas/engineering/production-readiness.md)「做了什么（2026-11-29）」，日志 [`log/day22.md`](log/day22.md)） ✅ |
| 23 | 工程化 | 4、5 | 每人能存多少：30 份 / 约 1,500 页的上限（按子块数算）、向量改成二进制存、Atlas 向量索引压缩、记录最后活跃时间（[`ideas/engineering/storage-limits.md`](ideas/engineering/storage-limits.md)，日志 [`log/day23.md`](log/day23.md)） ✅ |

这张表是项目的实际计划（`PLAN.md` 里最初的 28 天周期表已废弃）。
最初是 10 天；2026-11-14 在 Day 8 和工程化之间插入了两天 LangGraph（原 Day 9、10 顺延为 Day 11、12）；
2026-11-15 定下学习链路的产品形态后，LangGraph 部分拉长成 Day 9–14（先界面，再一步一步做 LangGraph，方便学清楚），工程化和验收顺延为 Day 15、16：
先把 RAG 收尾（Day 8 可能改切分，测试要引用块的位置，切分先定下来才不返工），
工程化放在后面，故障演练、成本统计和 CI 能一起覆盖 LangGraph。
2026-11-17 Day 11 插入了「用户表 + 手机号登录」（作者决定先做），原定 Day 11、12 的 LangGraph 内容（interrupt、存档器、追问、题型、真模型）也都并进了 Day 11，所以后面的天数往前收了一天，共 15 天。
2026-11-18 作者决定先做多端（桌面端、手机端），插在工程化之前：Day 14 桌面端，Day 15 给手机端铺路（令牌登录 + 共享包），Day 16–18 手机端；原 Day 14、15 顺延为 Day 19、20。手机端的天数是估计，做的时候按进度调。
2026-11-19 作者决定在验收前加一天自适应辅导（第一个真正由模型决定流程的智能体，和学习报告接起来），验收顺延为 Day 21。
2026-11-29 iOS 1.0 提审期间，作者决定先把上架后要用的并发、缓存、压测做掉（Day 22）；Day 21 的验收还没做。

### 上架前要做的（2026-11-27 定）

| 顺序 | 做什么 | 设计 |
|---|---|---|
| 1 | 上架前必做的五项：越权测试、平台模型每日花费熔断 + 短信防刷、每人同时在出的回答数上限、确认备份并恢复一次、花费和出错率报警 | [`ideas/engineering/production-readiness.md`](ideas/engineering/production-readiness.md) |
| 2 | 分享链接先关掉（作者想清楚要不要再开）；入库时只拦违法内容 | [`ideas/platform/content-safety.md`](ideas/platform/content-safety.md) |
| 3 | 网页文档导入（单页、llms.txt、GitHub 文档目录）：只进自己的知识库，安全、合法地存（见文档里「版权怎么规避」） | [`ideas/rag/web-docs-source.md`](ideas/rag/web-docs-source.md) |

用户多起来以后每个阶段要提前做什么：[`engineering/scale-checklist.md`](engineering/scale-checklist.md)。

### 上架后的目标

- **把数据攒起来，训练以后再说**（2026-11-27 定）：现在就存好数字类的行为信号（点开了哪个出处、哪道题被标「出得不好」、复习记没记住），在出题 / 批改 / 出处上加「不对」的反馈按钮，用作者自己的使用和许可证允许的公开文档扩充评测集；上架 2–3 个月后看数据量，再决定加「帮助改进」开关（要改隐私政策）、做 FSRS 个人参数等训练。见 [`ideas/rag/data-flywheel.md`](ideas/rag/data-flywheel.md)

**Day 1 做的是这两条链路的最简退化版**：
链路 A 退化成「建一个空知识库」（没有文档、没有切分、没有嵌入），
链路 B 退化成「把列表读出来」（没有检索、没有 LLM）。

骨架虽然退化，但五层**一层都没少**。后面九天都是在往这个已经跑通的骨架上长肉，
而不是重新搭架子 —— 这是「先主干后枝叶」在工程上的具体含义。
