# 12 月每日清单（2026-12-01 起）

> 2026-12-01 写。每天一节，做完一项把 `[ ]` 改成 `[x]`；每天最后一项是复盘。原文档不动，细节以它们为准：
> 上架节点 [`marketing.md`](marketing.md)「定下来的时间安排」· 视频 [`video-catalog.md`](video-catalog.md) 第九节 · 社交 [`social/daily-social.md`](social/daily-social.md) · 账号 [`social/social-accounts.md`](social/social-accounts.md) · X 关注 [`social/x-follow-list.md`](social/x-follow-list.md) · Reddit [`social/reddit-daily.md`](social/reddit-daily.md) · 学习笔记 [`../learning/README.md`](../learning/README.md) · 面试题 [`../interview/questions.md`](../interview/questions.md)

## 怎么用

**每天的时间**：学习 2–3 小时（最重要）· 开发 1–2 小时（和 Claude Code 讨论方案、做决定）· 社交 30 分钟 · 发视频 5 分钟

**学习的三步**：读 → 看代码 → 讲出来

```
┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐
│ read  60-80 min  │ ─▶ │ code  40-60 min  │ ─▶ │ explain 20 min   │
│ only listed part │    │ find it in repo  │    │ record, replay   │
└──────────────────┘    └──────────────────┘    └──────────────────┘
```

- **读**：只读列出的那几节，读完合上
- **码**：打开列出的文件，找到笔记里讲的那段逻辑（代码在 `services/api/app/` 下，找不到查 `docs/codemap.md`）
- **讲**：不看笔记，对着手机录音讲列出的问题，回听一次。讲不顺的记进文末「卡点」表，第二天第一件事先补

**发视频的时间**：日历用美东时间（ET）。**ET 19:00 = 北京次日 08:00，ET 11:00 = 北京次日 00:00，ET 12:00 = 北京次日 01:00**。所以每条视频都在北京时间当天晚上用平台的「定时发布」设好：Instagram / Threads 用 Meta Business Suite，TikTok 用网页版的定时，YouTube 上传时选「Schedule」。品牌号还没开的平台，那条先跳过。

**每天的复盘（3 分钟）**：数一下勾了几项；没做完的写原因，挪到明天还是删掉；卡点记进文末。

**学习顺序**：RAG 收尾 → SSE 与异步 → LangGraph → Agent 核心 → 后端可靠性 → 面试准备（12 月下旬开始找工作，12/20 前把主线学完）。

---

## 第 1 周：上架前（12/1–12/7）

### 12/1 周二 ✅

- [x] App 审核通过（构建版本 7，停在 Pending Developer Release）
- [x] `hello@askfolio.net` 转发测通
- [x] 个人号：X、Reddit、LinkedIn、Hacker News、Indie Hackers、Product Hunt
- [x] 番茄钟宣传素材（新设计）、LinkedIn 横幅
- [x] 写好社交功课、12 月清单
- [ ] ~~发视频 K9~~（品牌号还没开，跳过）
- [x] 复盘

### 12/2 周三

**🚀 上架 / 账号**
- [ ] Apple 账号：看邮箱和短信里的审核结果，按通知恢复；**先只登 iPhone**（关掉代理、直连），成功后隔几个小时再登 Mac
- [ ] 品牌号 X：`@askfolioapp`，用 `hello@askfolio.net` 注册；名字 Askfolio、头像 App 图标、简介和链接照 `social-accounts.md`；开两步验证
- [ ] 品牌号 Instagram：`askfolioapp`（网页版注册），切成 Creator 或 Business；同一个账号开 Threads
- [ ] 试登 `doudoucoding@gmail.com`（用注册那天的同一个节点），记下结果

**💻 开发**
- [ ] `askfolio-quota`（额度提示）分支：和 Claude Code 过一遍改动，列出还差什么

**📚 学习 · RAG 检索**
- [ ] 读：`learning/rag/rag.md` 第四部分 1–4（查询向量化、向量检索、先过滤还是后过滤、相似度阈值）
- [ ] 码：`modules/documents/services/retrieval.py`，找到「问题 → 向量 → 子块 → 父块」和 0.60 的阈值
- [ ] 讲：「一个问题进来到拿到子块，经过哪几步？阈值为什么是 0.60，调高调低各有什么后果？」

**📣 社交（30 分钟）**
- [ ] X 关注：`@karpathy` `@hwchase17` `@LangChainAI` `@jerryjliu0` `@simonw`
- [ ] X 回复 2 条（挑今天关注的人的帖子）
- [ ] Reddit：加入 `reddit-daily.md` 里的 7 个版块，读每个版的 Rules；回答 2 个问题
- [ ] Product Hunt：逛今天的新产品，点赞 + 留 1 条评论
- [ ] LinkedIn：评论 1 条

**🎬 视频**
- [ ] S3 How Folio writes your questions（ET 12/2 19:00 = 北京 12/3 08:00）：Instagram 定时发布，品牌 X 发同一条

- [ ] **复盘**

### 12/3 周四

**🚀 上架 / 账号**
- [ ] 确认 Apple 账号已恢复，能登 App Store Connect
- [ ] App Store Connect → Business：**付费 App 协议状态是 Active**（不是的话 12/8 点了 Release 也上不了）
- [ ] 版本状态是「Pending Developer Release」
- [ ] TestFlight 内部测试：建群组、加自己、选构建版本 7，iPhone 上装好（步骤见 [`testflight.md`](testflight.md)）
- [ ] TestFlight 外部测试：建 `Friends` 群组、填测试信息、提交 Beta 审核

**💻 开发**
- [ ] `askfolio-quota` 收尾，测完合回 main

**📚 学习 · RAG 生成**
- [ ] 补：昨天的卡点
- [ ] 读：`rag.md` 第四部分 5–11（组装上下文、上下文预算、拼 prompt、注入、流式、引用、拒答）
- [ ] 码：`rag/composer.py`（先按分数挑、再按原文排）、`modules/ask/services/ask.py`（先发 sources 再发回答）
- [ ] 讲：「回答里的 [n] 是怎么对应回原文的？拒答有哪两道关？」

**📣 社交**
- [ ] X 关注：`@HamelHusain` `@eugeneyan` `@jxnlco` `@lilianweng`
- [ ] X 回复 2 条
- [ ] Reddit 回答 2 个问题（r/LangChain 按 New 排序）
- [ ] Product Hunt 1 条评论
- [ ] LinkedIn 评论 1 条

**🎬 视频**：今天没有

- [ ] **复盘**

### 12/4 周五

**🚀 上架 / 账号**
- [ ] 按 `checklist.md`「真机测试清单」用 TestFlight 的正式包走一遍，问题记下来
- [ ] 生成各平台的追踪链接（`marketing.md` 第一节），填进各账号简介

**💻 开发**
- [ ] `askfolio-public`（公共资料库）分支：过一遍改动，定还差什么

**📚 学习 · RAG 进阶**
- [ ] 补：昨天的卡点
- [ ] 读：`rag.md` 第五部分全部（评测这把尺子、Top-K、问题改写、重排、回到切分、成本和速度）
- [ ] 码：`services/api/eval/matrix.md`（每种改法的评测结果）
- [ ] 讲：「检索不准时，你按什么顺序排查？每一步看哪个指标？」

**📣 社交**
- [ ] X 关注：`@levelsio` `@marc_louvion` `@tdinh_me` `@arvidkahl` `@ProductHunt`
- [ ] X 回复 2 条
- [ ] Reddit 回答 2 个问题（r/GetStudying）
- [ ] Product Hunt 1 条评论
- [ ] LinkedIn 评论 1 条

**🎬 视频**：今天没有

- [ ] **复盘**

### 12/5 周六

**🚀 上架 / 账号**
- [ ] 外部测试 Beta 审核过了的话：打开 Public Link，发给朋友群（人数上限设 30）
- [ ] 收 TestFlight 反馈（App Store Connect → TestFlight → Feedback）

**💻 开发**
- [ ] `askfolio-public` 继续

**📚 学习 · RAG 评测（上）**
- [ ] 补：昨天的卡点
- [ ] 读：`learning/rag/eval.md` 第一至四部分（为什么评测、Cranfield 范式、分层指标、LLM 当裁判）
- [ ] 码：`services/api/eval/`（评测怎么跑）、`eval/baseline.json`（基线）
- [ ] 讲：「Recall@K 和 MRR 分别量什么？改了切分之后，怎么证明是变好了？」

**📣 社交**
- [ ] X 关注：`@AndrewYNg` `@jeremyphoward` `@rasbt` `@ylecun`
- [ ] X 回复 2 条
- [ ] Reddit 回答 2 个问题
- [ ] Product Hunt 1 条评论

**🎬 视频**
- [ ] S1 Answers with sources（ET 12/5 11:00 = 北京 12/6 00:00）：定时发布

- [ ] **复盘**

### 12/6 周日

**🚀 上架 / 账号**
- [ ] App Store Connect「价格表」排好 1/12 涨价（照 `pricing.md`）
- [ ] 回复 TestFlight 朋友的反馈

**💻 开发**
- [ ] 修 TestFlight 反馈里的问题（只修小的；大的记进 1.0.1）

**📚 学习 · RAG 评测（下）+ 模拟面试**
- [ ] 补：本周所有卡点
- [ ] 读：`eval.md` 第五至八部分（样本量、成对比较、留出集、智能体的轨迹评测）
- [ ] 码：`services/api/eval/agent/trajectory.py`（打分和失败归因）
- [ ] **模拟面试**：从本周的讲题里随机抽 3 道，每题计时 3 分钟

**📣 社交**
- [ ] X 关注：`@AnthropicAI` `@OpenAI` `@GoogleDeepMind` `@huggingface`
- [ ] Reddit 回答 2 个问题
- [ ] **每周**：X 发 1 条自己的帖子（这周做了什么 / 一个教训，配截图）
- [ ] **每周**：Hacker News、Indie Hackers 各认真评论 1 条
- [ ] **每周**：无痕窗口检查 Reddit 评论还在不在；`daily-social.md` 填一行记录

**🎬 视频**：今天没有

- [ ] **复盘**（周复盘：这周勾了多少，下周要调什么）

### 12/7 周一

**🚀 上架 / 账号**
- [ ] 上架前检查：Vercel 的 `NEXT_PUBLIC_APP_STORE_URL`、`NEXT_PUBLIC_LAUNCH_PRICE_UNTIL=2027-01-12` 准备好（还不设）
- [ ] 写好上架帖草稿：个人 X、LinkedIn（照 `launch-media.md`）
- [ ] 写好 Product Hunt 产品页和 Show HN 的草稿（12/9 发）
- [ ] 通知朋友群：明晚上架，请大家装正式版、留评分

**💻 开发**
- [ ] `askfolio-public` 收尾，测完合回 main（来不及就放进 1.0.1）

**📚 学习 · SSE**
- [ ] 补：昨天的卡点
- [ ] 读：`learning/backend/sse.md` 第一、二、七部分（原理和格式、为什么不用 EventSource、轮询 / SSE / WebSocket 怎么选）
- [ ] 码：`core/sse.py`（后端拼事件）、`packages/core/src/sse.ts`（前端解析）
- [ ] 讲：「问答的流为什么先发来源再发回答？连接断了怎么办？」

**📣 社交**
- [ ] X 关注：`@_akhaliq` `@swyx` `@dotey` `@op7418`
- [ ] X 回复 2 条
- [ ] Reddit 回答 2 个问题
- [ ] Product Hunt 1 条评论

**🎬 视频**：今天没有

- [ ] **复盘**

---

## 第 2 周：上架（12/8–12/14）

### 12/8 周二 🚀 上架日

**🚀 上架**
- [ ] 白天：确认付费 App 协议仍是 Active
- [ ] **北京时间 21:00–22:00：App Store Connect 点 Release this version**
- [ ] Vercel 设 `NEXT_PUBLIC_APP_STORE_URL`、`NEXT_PUBLIC_LAUNCH_PRICE_UNTIL=2027-01-12`，部署；打开 askfolio.net 确认下载按钮
- [ ] App Store 搜得到之后（最多 24 小时）：发给朋友群，请大家装正式版、评分
- [ ] 个人 X 发上架帖（App Store 链接放在第一条回复里），置顶
- [ ] LinkedIn 发上架帖（链接放第一条评论）
- [ ] 品牌号发 F2、K1（见下）

**💻 开发**
- [ ] 盯线上：Sentry、后端日志、App Store Connect 的崩溃

**📚 学习 · asyncio（今天只学 1 小时）**
- [ ] 读：`learning/backend/asyncio.md` + `base.md`
- [ ] 讲：「FastAPI 里一个 async 函数里写了同步的阻塞调用，会发生什么？」

**📣 社交**
- [ ] 回复上架帖下面的每一条评论

**🎬 视频**
- [ ] F2 完整版竖屏（ET 12/8 12:00 = 北京 12/9 01:00）
- [ ] K1 Launch Price（ET 12/8 19:00 = 北京 12/9 08:00）

- [ ] **复盘**

### 12/9 周三

**🚀 运营**
- [ ] Product Hunt 发布 Askfolio（maker 是自己；当天回复每条评论；不发消息求票）
- [ ] Hacker News 发「Show HN: Askfolio – …」（标题平实，不加感叹号）
- [ ] 回复 App Store 评论、各平台评论
- [ ] 记下用户反馈的问题

**💻 开发**
- [ ] 整理 1.0.1 清单：评分弹窗 + 第一批问题 + 没赶上的分支功能，排优先级

**📚 学习 · LangGraph 基础**
- [ ] 补：卡点
- [ ] 读：`learning/agent/langgraph-agent.md` 第一至四部分（为什么需要、最小例子、状态和合并函数、节点和边、`Command`）
- [ ] 码：`modules/learn/graph/` 的 `state.py`、`graph.py`
- [ ] 讲：「合并函数解决什么问题？两个节点同时改一个字段会怎样？」

**📣 社交**
- [ ] X 回复 2 条；Reddit 回答 2 个问题；LinkedIn 评论 1 条

**🎬 视频**
- [ ] C1 Paper Plane（ET 19:00 = 北京次日 08:00）

- [ ] **复盘**

### 12/10 周四

**🚀 运营**
- [ ] 回评论；看各平台数据（App Store Connect 的下载、PH 排名、HN 评论）

**💻 开发**
- [ ] 1.0.1：评分弹窗，和 Claude Code 定方案（`docs/ideas/platform/review-prompt.md`）

**📚 学习 · LangGraph 执行**
- [ ] 补：卡点
- [ ] 读：`langgraph-agent.md` 第五至七部分（按步执行、并行、智能体和工作流）
- [ ] 码：`modules/ask/agent/graph.py`（agent ⇄ tools 循环）
- [ ] 讲：「智能体式检索的循环怎么停下来？为什么最多 6 次工具调用？」

**📣 社交**
- [ ] X 回复 2 条；Reddit 回答 2 个问题；Product Hunt 1 条评论

**🎬 视频**
- [ ] K10 Deck the Tree（ET 19:00）

- [ ] **复盘**

### 12/11 周五

**🚀 运营**
- [ ] 回评论

**💻 开发**
- [ ] 1.0.1：修第一批问题

**📚 学习 · LangGraph 进阶（上）**
- [ ] 补：卡点
- [ ] 读：`learning/agent/langgraph-runtime.md` 第一至三部分（流式推给页面、重试放在哪一层、节点缓存）
- [ ] 码：`modules/learn/rounds/services/prepare.py`、`events.py`
- [ ] 讲：「重试为什么不全放在节点上？三层重试各管什么？」

**📣 社交**
- [ ] X 回复 2 条；Reddit 回答 2 个问题；LinkedIn 评论 1 条

**🎬 视频**
- [ ] S4 Explain it in your own words（ET 19:00）

- [ ] **复盘**

### 12/12 周六

**🚀 运营**
- [ ] 回评论
- [ ] Indie Hackers 发「上架第一周」帖（数据 + 教训）

**💻 开发**
- [ ] 1.0.1 继续

**📚 学习 · LangGraph 进阶（下）**
- [ ] 补：卡点
- [ ] 读：`langgraph-runtime.md` 第四至八部分（图外的后台工作、存档时机、时间旅行、`Send`、压缩历史）
- [ ] 码：`modules/learn/graph/checkpoint.py`、`modules/learn/rounds/services/rest.py`
- [ ] 讲：「服务重启后，一轮练习怎么接着跑？」

**📣 社交**
- [ ] X 回复 2 条；Reddit 回答 2 个问题；Product Hunt 1 条评论

**🎬 视频**
- [ ] C2 Highlighter（ET 11:00 = 北京次日 00:00）

- [ ] **复盘**

### 12/13 周日

**🚀 运营**
- [ ] 回评论

**💻 开发**
- [ ] 休息，或补 1.0.1

**📚 学习 · Agent 入门 + 模拟面试**
- [ ] 补：本周所有卡点
- [ ] 读：`learning/agent/agent-basics.md` 全篇
- [ ] **模拟面试**：LangGraph + SSE 抽 3 道

**📣 社交**
- [ ] **每周**：X 发 1 条自己的帖子；HN、IH 各评论 1 条；检查 Reddit；填记录

**🎬 视频**
- [ ] S5 Flashcards（ET 11:00）

- [ ] **复盘**（周复盘）

### 12/14 周一

**🚀 运营**
- [ ] 回评论

**💻 开发**
- [ ] 1.0.1 继续

**📚 学习 · 上下文工程**
- [ ] 补：卡点
- [ ] 读：`learning/ai/context-engineering.md` + `prompt-caching.md`
- [ ] 码：`modules/ask/services/conversation.py`（追问改写、历史压缩、2000 token 预算）
- [ ] 讲：「多轮对话的历史为什么不能全塞进去？你是怎么压缩的？」

**📣 社交**
- [ ] X 回复 2 条；Reddit 回答 2 个问题；LinkedIn 评论 1 条

**🎬 视频**
- [ ] C3 2 a.m.（ET 19:00）

- [ ] **复盘**

---

## 第 3 周：1.0.1 送审 + Agent 核心（12/15–12/21）

### 12/15 周二

**🚀 运营**
- [ ] 回评论

**💻 开发**
- [ ] 1.0.1 继续

**📚 学习 · 记忆**
- [ ] 补：卡点
- [ ] 读：`learning/agent/memory.md`
- [ ] 码：`modules/memory/`（`service.py` 整理、`for_prompt` 读取）
- [ ] 讲：「记忆什么时候写、什么时候读？用户怎么看到和删除？」

**📣 社交**
- [ ] X 回复 2 条；Reddit 回答 2 个问题；Product Hunt 1 条评论

**🎬 视频**
- [ ] K7 Finals Week（ET 19:00）

- [ ] **复盘**

### 12/16 周三

**🚀 运营**
- [ ] 回评论

**💻 开发**
- [ ] 1.0.1 测试

**📚 学习 · 后台 Agent + 人工介入**
- [ ] 补：卡点
- [ ] 读：`learning/agent/background-agents.md` + `agent-basics.md` 第五部分
- [ ] 码：`modules/agenda/`（每日三步、幂等、断点续跑、扫描锁）
- [ ] 讲：「每日 Agent 怎么做到不重复跑、跑一半能接着跑、多个实例不抢？」

**📣 社交**
- [ ] X 回复 2 条；Reddit 回答 2 个问题；LinkedIn 评论 1 条

**🎬 视频**
- [ ] S2 How Folio finds the answer（ET 19:00）

- [ ] **复盘**

### 12/17 周四

**🚀 运营**
- [ ] 回评论

**💻 开发**
- [ ] 1.0.1 打包，TestFlight 自测

**📚 学习 · 可观测 + 轨迹评测**
- [ ] 补：卡点
- [ ] 读：`learning/agent/observability.md` + `eval.md` 第八部分
- [ ] 码：`core/tracing.py`、`services/api/eval/agent/`
- [ ] 讲：「一次回答出错了，你怎么找到是哪一步出的问题？」

**📣 社交**
- [ ] X 回复 2 条；Reddit 回答 2 个问题；Product Hunt 1 条评论

**🎬 视频**
- [ ] K2 Less Than a Latte（ET 19:00）

- [ ] **复盘**

### 12/18 周五

**🚀 运营**
- [ ] **1.0.1 送审**（必须在 12/22 前；苹果约 12/23–27 圣诞停审）
- [ ] 回评论

**💻 开发**
- [ ] 送审材料：更新说明（What's New）

**📚 学习 · MCP + 沙箱 + 多 Agent**
- [ ] 补：卡点
- [ ] 读：`learning/agent/mcp.md` + `sandbox.md` + `langgraph-runtime.md` 第七部分（`Send`）
- [ ] 码：`mcp/server.py`、`modules/tools/`
- [ ] 讲：「工具层为什么让问答的智能体和 MCP 共用一份？」

**📣 社交**
- [ ] X 回复 2 条；Reddit 回答 2 个问题；LinkedIn 评论 1 条

**🎬 视频**
- [ ] S8 A tutor that adapts（ET 19:00）

- [ ] **复盘**

### 12/19 周六

**🚀 运营**
- [ ] 用 1.0.1 提第二次推荐：类型 App Enhancements，时间点 1/5，主题「新年计划 / 新学期」
- [ ] 回评论

**💻 开发**
- [ ] 1.0.1 审核有问题就处理

**📚 学习 · 后端分层**
- [ ] 补：卡点
- [ ] 读：`learning/backend/backend.md` 第二、三、五、六部分（分层、角色、依赖注入、请求经过的层）
- [ ] 码：`services/api/pyproject.toml` 的分层规则（lint-imports）、`app/modules/` 任意一个模块
- [ ] 讲：「模块之间为什么只能通过 api.py 来往？这样做的代价是什么？」

**📣 社交**
- [ ] X 回复 2 条；Reddit 回答 2 个问题；Product Hunt 1 条评论

**🎬 视频**
- [ ] C4 Copycat（ET 11:00）

- [ ] **复盘**

### 12/20 周日

**🚀 运营**
- [ ] 回评论

**💻 开发**
- [ ] 休息

**📚 学习 · 后端可靠性 + 模拟面试**
- [ ] 补：本周所有卡点
- [ ] 读：`learning/backend/backpressure-locks-semaphores.md` + `caching-and-redis.md`
- [ ] 码：`llm/gate.py`（全局模型闸门）、`core/kv`（共享状态）
- [ ] 讲：「模型闸门怎么防止被打爆？缓存怎么作废？」
- [ ] **模拟面试**：Agent 核心抽 3 道

**📣 社交**
- [ ] **每周**：X 发 1 条自己的帖子；HN、IH 各评论 1 条；检查 Reddit；填记录

**🎬 视频**
- [ ] K11 Winter Break（ET 11:00）

- [ ] **复盘**（周复盘）

### 12/21 周一

**🚀 运营**
- [ ] 回评论；1.0.1 过审就发布

**💻 开发**
- [ ] 看上架两周的数据，定 1 月的方向

**📚 面试准备 1 · 简历**
- [ ] 重写简历：AI 方向放前面，Askfolio、番茄钟写成代表作品
- [ ] 对照 `interview/job.md` 两个岗位，逐条要求写下「我在哪里做过」
- [ ] 讲：「用 2 分钟介绍 Askfolio」

**📣 社交**
- [ ] X 回复 2 条；Reddit 回答 2 个问题；LinkedIn 评论 1 条

**🎬 视频**
- [ ] S7 Your study report（ET 19:00）

- [ ] **复盘**

---

## 第 4 周：开始找工作（12/22–12/31）

### 12/22 周二

- [ ] 运营：回评论（苹果停审前最后一天）
- [ ] 面试准备：打磨 `interview/project-intro.md`（2 分钟版、10 分钟版）
- [ ] 讲：`system.md` 里「一次提问的完整旅程」，不看文档讲一遍
- [ ] 社交：X 回复 2 条；Reddit 回答 2 个问题
- [ ] 视频：C5 Snooze（ET 19:00）
- [ ] **复盘**

### 12/23 周三

- [ ] 运营：回评论
- [ ] 学习 · 可靠性专题：幂等、重试、任务取消、服务重启（job1 第 3 条要求）
- [ ] 码：`modules/documents/index/repositories/chunks.py`（覆盖写）、`modules/learn/rounds/services/round.py`（防重复提交）
- [ ] 讲：「重复提交、事件乱序、进程重启，你各怎么处理？」
- [ ] 社交：X 回复 2 条；Reddit 回答 2 个问题
- [ ] 视频：S6 Level up to a gold star（ET 19:00）
- [ ] **复盘**

### 12/24 周四

- [ ] 运营：回评论
- [ ] **开始投递**：先投 3 家练手的
- [ ] 学习：`learning/backend/load-testing.md` + `errors.md`
- [ ] 社交：X 回复 2 条
- [ ] 视频：K12 Secret Santa（ET 11:00）
- [ ] **复盘**

### 12/25 周五

- [ ] 学习：`interview/ai-roadmap.md` 第五部分「还没做的」，每项写一句「如果面试问到，我会怎么做」
- [ ] 投递 2 家
- [ ] 视频：C6 Letter Rain（ET 19:00）
- [ ] **复盘**

### 12/26 周六

- [ ] 运营：回评论
- [ ] 学习：job2 方向速览（代码检索、仓库级理解，`ai-roadmap.md` 第 6 层）
- [ ] **模拟面试**：全部主题抽 3 道
- [ ] 视频：K3 Pay Once（ET 11:00）
- [ ] **复盘**

### 12/27 周日

- [ ] 复盘本周面试和投递，补弱点
- [ ] **每周**：X 帖子；HN、IH 评论；检查 Reddit；填记录
- [ ] 视频：C17 Snowball（ET 11:00）
- [ ] **复盘**（周复盘）

### 12/28 周一

- [ ] 运营：回评论；看 1.0.1 上线后的数据
- [ ] 投递 + 补卡点表里的弱点
- [ ] 社交：X 回复 2 条；Reddit 回答 2 个问题
- [ ] 视频：S9 Day and night, iPhone and iPad（ET 19:00）
- [ ] **复盘**

### 12/29 周二

- [ ] 运营：回评论
- [ ] 投递 + 补弱点
- [ ] 社交：X 回复 2 条；Reddit 回答 2 个问题
- [ ] 视频：C8 Gold Star（ET 19:00）
- [ ] **复盘**

### 12/30 周三

- [ ] 运营：回评论
- [ ] 投递 + 补弱点
- [ ] 社交：X 回复 2 条；Reddit 回答 2 个问题
- [ ] 视频：C13 Chef Bot（ET 19:00）
- [ ] **复盘**

### 12/31 周四

- [ ] 月度复盘：各平台数据、下载和收入、学习进度、面试情况
- [ ] 写一篇「12 月复盘」，发 LinkedIn / Indie Hackers
- [ ] 视频：K8 New Year（ET 19:00）
- [ ] 排 1 月的清单

---

## 卡点（讲不顺的地方，第二天先补）

| 日期 | 主题 | 卡在哪 | 补了吗 |
|---|---|---|---|
| | | | |

## 待定（还没定日期的事）

- [ ] 品牌号 YouTube：用 `doudou.lookstar@` 建「品牌账号」频道，名字 Askfolio
- [ ] 品牌号 TikTok：等手机能稳定翻墙（外区 Apple 账号 + 客户端）以后再开
- [ ] 外区 Apple 账号：只在 App Store 里登录，iCloud 一直用主账号
- [ ] `doudoucoding@gmail.com` 解锁后：X、Reddit 等改绑邮箱
- [ ] 头像白底版（400×400），各平台统一
