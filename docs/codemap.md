# Askfolio 代码地图（主干与枝叶）

> `architecture.md` 讲**为什么**这样分层；这篇讲**代码具体在哪**、先读哪个文件。
> 每天长出新文件后，回来更新「枝叶」那一节。
> 所有用到模型的流程（问答的研究智能体、练习一轮、自适应辅导、记忆、每日 Agent、图谱、编程题、MCP）从头到尾怎么走，见 [`agents.md`](agents.md)。
>
> 最后更新：Day 15（令牌登录、共享包）；之前一次大改在 Day 6 之后（嵌入 + 向量检索 + 引用溯源 + 拒答；审查后的修正：任务心跳续租、配置默认按线上处理）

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
   │         packages/core/src/api/errors.ts   错误的唯一入口：ApiError、isApiError、给用户看的文案（共享包，手机 App 也用）
   │ 
   │  ─ ─ ─ ─ ─ ─ ─ HTTP + X-Internal-Key + X-User-Id ─ ─ ─ ─ ─ ─ ─
   │ 
 ③ 接口层   services/api/app/modules/*/router.py   收参数、调 service、定状态码；不碰 repository
   │         services/api/app/deps.py             身份（Next.js：X-User-Id + 密钥；手机 App：访问令牌，见 authenticate）、db 注入
   │
 ④ 服务层   services/api/app/modules/*/service.py  业务规则；权限只在 knowledge_bases/service.py 判断
   │         services/api/app/modules/documents/jobs/worker.py  后台循环：领取 → 执行 → 记录结果
   │         （③④⑤ 按业务模块放在一起：modules/auth、documents、ask、learn……模块之间只通过对方的 api.py 来往）
   │
 ⑤ 存储层   services/api/app/modules/*/repository.py（或 repositories/）  唯一直接操作 Mongo 的地方；对外只用字符串 id
             MongoDB：knowledge_bases / documents / document_blobs / jobs（都是软删除）
                      parent_chunks / child_chunks（派生数据，删除时硬删）

    纯函数   services/api/app/rag/                parser / splitter / composer：不碰数据库、不调模型，可以单独测试
    编排     services/api/app/modules/learn/graph/              学习一轮的 LangGraph 图（讲解见 docs/learn-loop.md）：state（状态）/ ports（取原文、出题、批改的接口）/ nodes（节点）/ graph（搭图）/ checkpoint（MongoDB 存档器，单独的同步客户端）/ tutor + prompts（调模型出题、批改、追问；出处定位并换算成文档里的位置）/ progress（软状态规则）/ demo（开发环境 e2e 用户的演示版出题批改）/ adaptive（D20 从报告开的自适应的一轮：模型决定下一步，代码判断练熟和收尾）

 ⑥ 外部依赖 services/api/app/llm/                 LLM 网关：服务层通过它调模型，不直接用 SDK
```

### 旅程一：上传文档（链路 A，慢、异步）

```
features/documents/components/upload-form.tsx → documents/actions.ts uploadDocumentAction → lib/api/client.ts uploadDocument()
  → documents/router.py（kb_documents：/knowledge-bases/{kb_id}/documents 这一组）
    → documents/services/documents.py upload()
        ├ knowledge_bases/service.py require_owned()   只有主人能传
        ├ documents/services/storage.py require_room() 每人 30 份 / 约 1,500 页的上限（同一个文件再传不占额度）；存满了 403 STORAGE_LIMIT_REACHED
        ├ documents/repositories/documents.py         存原文（document_blobs）+ 文档记录（documents）
        ├ knowledge_bases/repository.py   $inc 文档计数
        └ documents/jobs/repository.py enqueue()    放一个 index_document 任务
  ← 立刻返回 status = pending

（另一条时间线，后台）
documents/jobs/worker.py run_forever
  → jobs.claim()                     原子领取 + 租约（处理期间每 1/3 个租约续一次：心跳）
  → documents/index/services/indexing.py index_document
      ├ rag/parser/ parse_isolated()   原始文件（md / txt / pdf / docx）→ 规范文本，存进 document_texts（PDF / DOCX 在子进程里，超时杀掉）
      ├ llm/moderation.py              入库审核（2026-11-27）：只拦违法内容（涉及未成年人的性内容），拍照的原图也看；拦下就删原文件、文档失败，一个块都不进库
      ├ rag/splitter.py split()        纯文本 → 父块[]，每个父块里有子块[]，都带原文区间
      ├ documents/index/repositories/chunks.py         按 (doc_id, seq) 覆盖写入两个集合（重复执行也只有一份）；写块 / 删块时知识库的内容版本号加一（versions.py，检索缓存跟着作废）
      ├ llm/embeddings.py              子块 → 向量，写回子块（被限流就等）
      └ 再确认一次文档还在             用户中途删了 → 删掉刚写的块，不留孤儿
  → jobs.mark_succeeded()            带围栏：确认这次领取仍然有效
  → documents/repositories/documents.py        这时才写文档 ready + stats（过期的 worker 改不了文档状态）
  → jobs.mark_succeeded / schedule_retry / mark_failed
                                      ↓
features/documents/components/auto-refresh.tsx 每 2 秒问一次状态指纹（lib/use-polling.ts），变了才 router.refresh() → 页面看到「已就绪」（文档抽屉开着时暂停，免得反复重取原文）
```

### 旅程二：提问（链路 B，快、流式）

```
features/ask/components/ask-panel.tsx（界面 + 输入框）→ use-ask-stream.ts（状态机 + 对话的轮次）→ fetch /api/kb/{id}/ask
  → app/api/kb/[id]/ask/route.ts      Route Handler，原样转发流，不解析
  → lib/api/client.ts askStream()     parseAs: "stream"，带上 request.signal
  → ask/router.py                    把事件写成 SSE：step*（只有研究智能体那条路）→ sources → delta* → done | error
    → ask/services/ask.py start_answer()
        ├ require_owned()             只有主人能问（花的是主人的钱）
        ├ 至少一份文档已就绪
        ├ settings/services/llm_access.py acquire()   用谁的 key：免费额度（扣一次）/ 用户自己的 / 都没有 → 429（免费次数用完、平台熔断）或 503（平台没配模型）；多轮时这一步在检索之前（改写追问要调模型）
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
| `services/api/app/modules/knowledge_bases/service.py` | **权限的唯一入口** | `require_readable`（看：主人、公开、分享的读者）、`require_usable`（问：主人或添加了这个公共知识库的人）、`require_learnable`（练：能看就能练，公共库要先添加）、`require_owned`（写：只有主人）；删除时为什么先发通知让各模块删自己的数据，最后才删知识库（`core/cleanup.py`） |
| `services/api/app/modules/documents/services/documents.py` | 链路 A 的业务核心 | `upload` 的写入顺序，以及为什么这样排（没有事务时如何保证一致性） |
| `services/api/app/modules/documents/jobs/repository.py` | 任务队列 | `claim` 的原子领取、租约、fencing token、幂等入队。**全项目技术含量最高的文件** |
| `services/api/app/modules/documents/jobs/worker.py` | 后台执行器 | `run_once` 的三个分支：成功 / 永久失败 / 可重试失败（指数退避） |
| `services/api/app/modules/ask/services/ask.py` + `ask/router.py` | 链路 B | 为什么先「偷看」第一个事件；流开始前和流开始后的错误为什么走两条路 |
| `services/api/app/modules/documents/index/services/indexing.py` + `app/rag/splitter.py` | 链路 A 的切分 | 解析 → 切分 → 存储三步；切分的「递归切开 + 贪心合并」；为什么 `text == 原文[char_start:char_end]` 必须成立 |
| `services/api/app/modules/documents/index/repositories/chunks.py` | 切块的存储 | 子块用 `(doc_id, parent_seq)` 指向父块；为什么按自然键覆盖写而不是先删后插 |
| `apps/web/src/lib/api/client.ts` | 前后端契约 | 开头的 `import "server-only"`：读服务间密钥，被客户端组件误引用时构建直接报错；为什么所有请求都从这里出去；用户身份怎么从会话放进 `X-User-Id`；`unwrap` 怎样把错误变成 `ApiError` |

### ⭐⭐ 常读：规则与约定

| 文件 | 看什么 |
|---|---|
| `services/api/app/core/errors.py` + 各模块的 `schemas.py` | 7 位错误码的编号规则；对外的数据形状（Pydantic → OpenAPI → TS 类型） |
| `services/api/app/modules/learn/services/report.py` + `learn/repositories/reports.py` | 学习报告：数字由程序从章节状态、作答记录、提问记录算出来，平台模型只写两三句点评；每次生成存一份快照，下一份和它比（设计见 `docs/ideas/learn/learning-report.md`） |
| `services/api/app/modules/learn/services/milestones.py` + `learn/repositories/milestones.py` | 里程碑：一轮练完时（`rounds/services/round.py` 的 `answer()`）检查答满 100 / 500 / 1,000… 题、练满 30 / 100 / 365 天、一份资料每节都到最高一档；一轮最多一个，同一个只给一次（唯一索引）；给出签了名的分享卡网址。开关 `ASKFOLIO_MILESTONES_ENABLED`（设计见 `docs/ideas/learn/milestone-share.md`） |
| `services/api/app/core/logs.py` | 运行日志：所有日志事件登记在 `LogEvent` 一张表里（编号 L + 模块 + 序号，级别跟着事件走），只通过 `log_event()` 打出去；给开发者排查用，用户看不到 |
| `services/api/app/deps.py` | 依赖注入：身份、密钥、db 从哪来；`authenticate` 认两种调用方（Next.js 的密钥 + `X-User-Id`，手机 App 的 `Authorization: Bearer`） |
| `services/api/app/core/soft_delete.py` | 软删除的四件事：`ALIVE` 过滤、部分唯一索引、worker 跳过、TTL 清理 |
| `services/api/app/modules/documents/repositories/documents.py` | 索引设计（ESR、部分唯一索引）、reference vs embed |
| `services/api/app/rag/composer.py` | 命中 → 带引用编号的上下文：先按分数挑、再按原文排；Day 6 接上检索 |
| `services/api/app/llm/` | 外部模型层：`chat/`（对话）、`embeddings.py`（向量）、Day 8 的 rerank 并列。`chat/` 是 `LLMGateway` 协议 + `AnthropicGateway` / `OpenAIGateway` 两种实现；SDK 的异常怎么翻译成三种领域异常 |
| `packages/core/src/api/errors.ts` | `isApiError(e, ...codes)`；`MESSAGES` 按错误码给文案（后端新增错误码不补文案会编译失败）；`autoRetryDelay`：模型那边人多、后端说了几秒后再试时，问答自动重试一次（网页和手机共用） |
| `packages/core/src/api/limits.ts` | 超过上限 / 额度用完的错误三端同一种解读：`limitOf` 读后端的 `details.quota`，`limitMessage` = 主句 + 一句补充（几点重置 / 这份有多少字，时间由字典按语言格式化），`limitNotice` = 这句话 + 要不要带「升级」（网页各处的错误提示），`leftToday` 入口上的「今天还剩 7 / 10」，`showUpgrade` 按后端开关 `upgrade_offer` 决定显不显示「升级 Pro」，`documentFailure` 失败文档的错误码（见 `docs/ideas/platform/quota-notice.md`） |
| `packages/core/src/stars.ts` + `star-art.ts` | 星星（2026-12-02）：`spendable` / `starsChip`（右上角胶囊：不够练一轮才出现）/ `dailyShare`/ `untilRefill` / 加油包 `STAR_PACKS` 和 `packSaving`；`star-art.ts` 把胖圆角五角星的轮廓和右半暗面算成路径（手机的插画渲染不支持遮罩），网页 `components/illustrations/star.tsx` 和手机 `src/ui/star.tsx` 各自画；星星不够的错误 `limits.ts` 的 `starsMessage` |
| `apps/web/src/components/about-you/` | 关于你（2026-11-28）：`parts.tsx` 身份贴纸卡（C1：`RoleFolioArt` 学士帽 / 领带 / 眼镜和小芽）/ 细分 / 用途胶囊（B1 圆形图标底，和手机端同一套样子），`about-you-dialog.tsx`「先认识一下你」对话框（首次 / 修改），`first-visit.tsx` 登录后还没回答时由 `app/(site)/layout.tsx` 放上去；保存动作从调用方传进来（`features/settings/actions.ts` 的 `saveLearnerProfileAction`），设置页「偏好」最上面的卡在 `features/settings/components/about-you.tsx`，知识库表单的「用来做什么」也用 `PurposeChips` |
| `apps/web/src/lib/auth/` | 登录：`config.ts` 是 Auth.js 配置（GitHub / Google / 手机号；用户 id 在登录那一刻问后端要），`backend.ts` 是登录时调后端的客户端（不带用户 id），`actions.ts` 是登录 / 发验证码 / 扫码登录的 Server Action，`qr.ts` 是扫码登录的纯函数（PKCE、cookie、设备描述），`session.ts` 取当前用户 / `isOwner`，`redirect.ts` 的 `safeRedirect` 防开放重定向；界面在 `components/auth/`（`SignInOptions` = 手机号表单 + GitHub / Google 按钮；`QrSignIn` = 扫码登录，登录页宽屏左栏和解锁说明里用；`AppLocked` = 「这个功能随 App 提供」的解锁说明（插画 + 说明 + 宽屏扫码），Learn 和设置页「连接」共用） |
| `apps/web/src/app/(site)/kb/[id]/page.tsx` + `src/features/*/actions.ts` | Server Component 与 Server Action 的分工；页面只取数并选布局（主人 `KbWorkspace` / 访客 `ReadOnlyDocuments`）；预期内的错误返回给表单，意外的错误抛出 |
| `.claude/skills/askfolio-ui-style/SKILL.md` | 界面规范：颜色 token、字号、圆角、**有哪些基础组件**（改界面前必读） |

### ⭐ 用到再看

| 文件 | 什么时候看 |
|---|---|
| `services/api/app/core/config.py` | 有哪些配置项；环境变量都以 `ASKFOLIO_` 开头 |
| `services/api/app/core/db.py` | 连接与 `ObjectId` 解析 |
| `services/api/app/modules/*/router.py` | 很薄，只做转发；查某个接口的 URL 和状态码 |
| `services/api/tests/` | **测试是最好的用法说明**。公共的身份、`make_kb`、`upload`、`FakeLLM` 都在 `conftest.py`；几个文件共用的小工具单独放：`ask_helpers.py`（建能提问的知识库、发一次提问、解析流式返回），`learn_fakes.py`（假的原文 / 出题 / 批改、假模型包成的 LLMTutor、存档器）；测试文件之间不互相导入；`test_jobs.py` 演示并发领取和 fencing，`test_visibility.py` 是权限矩阵 |
| `apps/web/src/lib/marketing.ts` | 落地页和页脚的营销配置：App Store 链接（`NEXT_PUBLIC_APP_STORE_URL`，没设时下载按钮是「即将上架」）、价格（首发价到哪天由 `NEXT_PUBLIC_LAUNCH_PRICE_UNTIL` 决定，过了自动只显示原价）、社交媒体链接（填了的才在页脚显示）。落地页的视频和配图在 `public/assets/landing/` |
| `apps/web/src/lib/routes.ts` | 站内所有路径（链接、跳转、`revalidatePath`）。**不手写 `"/kb/..."` 这种字符串**，改路由只改这里；打开文档抽屉的链接一律 `replace` |
| `apps/web/src/lib/api/load-page.ts` | 页面取数：找不到 → 404，没登录 → 去登录页 |
| `packages/core/src/documents.ts` | 文档的规则（网页和手机共用）：`isInFlight` / `summarizeDocuments`「文档准备好了没」、`libraryBlocker` 不能提问 / 练习的原因（空的 / 处理中 / 都失败）、`statusKey` 自动刷新的指纹、`documentCounts` 头部统计、`failureReason` 失败原因归成几种、`groupDocuments` 没读成功的单独放最上面、`onboardingStep` 上手引导到第几步 |
| `packages/core/src/consent.ts` | 用 AI 之前的同意：现在这一版的版本号 `AI_CONSENT_VERSION`（说明变了就加一）、`hasAiConsent`；同意记在账号上（后端 `GET / PUT /me/profile/ai-consent`），手机进 App 前一整页（`app/ai-consent.tsx`），网页第一次用到 AI 时弹窗（`components/consent/ai-consent.tsx` 的 `useAiConsentGate`：发问、开练习、上传、导入网页、生成报告前 `await ensure(...)`） |
| `apps/web/src/components/stars/stars-dialog.tsx` | 网页的星星弹窗（定稿 V3：左栏紫色圆环 = 今天送的还剩多少 / 用完时睡着的星星，右栏怎么花、怎么多拿、只用网页的人看到「在 App 里每天 20 颗」）；`useStarsDialog()` 打开：顶栏胶囊、设置页星星卡、星星不够时（学习页、提问页）。数据在打开时由 `features/stars/actions.ts` 取 |
| `packages/core/src/ask.ts` | 提问页的规则：建议问题三个一组 `suggestionGroups`、「换一批」`suggestionGroup` |
| `packages/core/src/settings.ts` | 设置里的几组选项：每轮题数、回答长短 / 语言、回答长度上限的几档 |
| `packages/core/src/learn/model.ts` + `learn/scope.ts` | Learn 的规则（网页和手机共用，有测试）：软状态、下一节、主角大卡片 `learnHero`（接着做 / 下一节 / 都熟了混合练习）、知识库卡片的一句 `libraryStatus` 和表情 `libraryMood`、文档列表顺序 `learnDocumentList`、按钮文字 `againLabel` / `continueLabel`、章节编号 `sectionNumber`、最后一题 `isLastQuestion`、自适应一轮的目标 `goalsResult`、里程碑文案 `milestoneText`、「今天要复习」`hasDueReviews`、学习报告的结论 `reportHeadline` 和数字 `reportFigures`（五档顺序 `STATE_ORDER`）、一轮结束页的结果卡 `roundOutcome`、复习 `reviewDueFor` / `reviewTally`；`scope.ts` 是一轮练习的范围怎么拼、收获页的下一步 `nextAfter` |
| `apps/web/src/features/documents/utils/upload-rules.ts` | 上传格式、大小和每人存储上限的说明文字（数字在 `packages/core/src/formats.ts`，后端改规则时同步改那里） |
| `apps/web/src/lib/sse.ts` | 极简 SSE 解析器：`pipeThrough` 串起"字节→文字→事件"两段转换流（为什么不用 EventSource） |
| `apps/web/src/lib/kb-tab.ts` | 知识库页的三个标签（documents / ask / learn）和「上次停在哪个标签」：打开哪个（`?tab=` → cookie → 空知识库 Documents，否则 Ask）；cookie 的 path 是知识库自己的地址，每个知识库各一份 |
| `packages/core/src/api/endpoints.ts` | 网页和手机共用的接口封装 `createEndpoints(client, { fresh })`：一个接口只写一遍（36 个）；上传、流式回答这种和平台有关的留在各自的 client.ts |
| `packages/core/src/sse.ts` | SSE 解析（`createSseParser`，网页和手机共用）；提问流的事件（`readAskEvent`）；学习一轮的准备推送（`readRoundEvent`、`watchRound`：连推送接口、推来进度就回调、准备好了返回这一轮，断了或等太久自己重连；有测试） |
| `packages/core/src/app-version.ts` | App 版本按数字比大小（1.0.10 比 1.0.9 新），认不出来的版本号一律当成「不旧」（有测试）：手机 App 和后端的最低版本门槛比 |
| `packages/core/src/playback.ts` | 流式回答匀速打字的速度规则（纯函数，有测试）：网页和手机的 `use-typewriter` 共用 |
| `packages/core/src/code.ts` | 代码块高亮的共用规则：语言名统一（py → python）、Prism 词类对应哪种代码色、``` 后面的语言；网页 `components/markdown/code-highlight.tsx` 和手机 `features/source/code-block.tsx` 都用 |
| `packages/core/src/concept-map/` | 知识点图谱（第二版）三端共用的部分：哪些联系要画（跨领域且有出处）、知识点多重要、领域之间几条联系（model.ts）、几何小工具（geometry.ts）、图模式全图的星团排版（stars.ts：每团一棵放射树、有联系的团在圈上挨着；网页的全图和手机的小星团都用它）、点旁边的名字放哪（labels.ts：按顺序试几个位置，第一个不重叠的就用；名字按量出来的宽度截短）、镜头（camera.ts：外框、放进一个框、绕一点缩放）；测试在 concept-map.test.ts，测试用的小图谱 sample.ts（`@askfolio/core/concept-map/sample`，只给网页和手机的图谱测试用） |
| `packages/core/src/public-libraries.ts` / `contact.ts` | 公共知识库目录：`browseLibraries` 一步做完（按「关于你」把相关的标签和库排前面 + 搜索 / 标签筛选），零件是 `filterLibraries` / `preferredTags` / `rankTags` / `rankLibraries`（网页目录页和手机目录页同一条规则，后端一次给完整个目录）；对外的联系邮箱 `CONTACT_EMAIL` 和 `mailto(subject, body?)`（网页页脚、隐私政策，两端「申请收录」；手机「我的 → 发送反馈」在信里带上 App 版本和系统） |
| `packages/core/src/format.ts` | 时间和大小的格式化（时区固定为东八区，大小用十进制单位）；单复数用 `plural` / `pluralWord` |
| `services/api/Dockerfile`、`railway.json` | 部署出问题时 |

### 不用读

| 文件 | 原因 |
|---|---|
| `packages/core/src/api/` 下的 `api-types.ts`、`openapi.json`、`error-codes.ts` | `pnpm gen:api` 自动生成，**不要手改** |
| `uv.lock`、`pnpm-lock.yaml` | 依赖锁文件 |
| `apps/web/src/app/globals.css` | 颜色和字体 token，规则见样式规范 |

---

## 三、枝叶：已经长出来的，和之后会长在哪里

```
services/api/app/                 按「业务模块」组织：每个模块自带 router / service / repository / schemas；
│                                 分层规则：接线（main / deps / indexes / mcp）→ modules → llm / rag → core，下层不引用上层；
│                                 模块之间只通过对方的 api.py（公开函数）和 schemas.py（接口数据结构）来往（lint-imports 检查，规则在 pyproject.toml）
│                                 模块内部从上到下 router → api → service(s) → repository/repositories/clients，下层不能用上层（同样由 lint-imports 检查）；
│                                 放法：根目录只放入口（router / api / schemas）；每一层一个文件就平铺（service.py），多个就用目录（services/）；
│                                 纯函数放在用它的那一层旁边；clients/ 是调外部服务（短信、Apple），和 repositories/ 同在最下层；
│                                 大模块先按子领域分目录（documents/index、photos、jobs，learn/rounds、exams、review、coding），子目录里同样这么放；
│                                 子目录有接口的，自己写 router.py，由上一级的 router.py 用 include_router 挂上（main.py 只挂模块的 router）。
│                                 新加模块或子目录要登记进 pyproject.toml 的规则，漏了 tests/test_import_contracts.py 会失败
├── main.py                       ✅      应用入口：挂路由、异常处理器、启动 worker 和每日 Agent（ASKFOLIO_ROLE=api 时不启动，只接请求；2026-11-29）；登记删除时的连带清理（谁跟着删）
├── deps.py                       ✅      依赖注入：身份（authenticate）、密钥、db；client_ip（X-Forwarded-For 从右往左数第 ASKFOLIO_CLIENT_IP_HOPS 个：最左边那个客户端能随便填，按 IP 限制时不能信）
├── indexes.py                    ✅      启动时建所有集合的索引（ensure_all_indexes，各 repository 的 ensure_indexes）
├── mcp/server.py                 ✅      MCP 服务端（2026-11-25）：/mcp 上七个只读工具给 Claude Code / Cursor，认个人访问令牌：list_knowledge_bases + modules/tools 的六个（四个查文档、两个查知识点图谱），每个多一个 kb_id（设计见 docs/ideas/agent/mcp.md）；认完令牌先看主人是不是 App 用户（不是回 403 app_required，记 L0513，2026-12-01）；每个工具函数先过 _admit（限流 + 记用量，2026-12-01），超了作为工具错误返回
├── core/                         ✅      基础设施，不依赖任何业务模块
│   ├── config.py / db.py / errors.py / logs.py   配置、数据库连接、错误码、运行日志
│   ├── schemas.py                ✅      响应外壳 Resp / ok()、分页 Page、错误响应体 ErrorResponse
│   ├── soft_delete.py            ✅      软删除的公共部分
│   ├── days.py                   ✅      按天算的额度用的「今天」(utc_day: 今天的日期、零点、重置时间)，拍照页数、网页导入次数都按它切
│   ├── cleanup.py                ✅      删除时的连带清理：被删的一方只发通知（知识库要删了 / 文档删掉了），谁跟着删由 main.py 登记，模块之间不互相调用
│   ├── crypto.py                 ✅      用户 API key 的加密（Fernet）
│   ├── sse.py                    ✅      SSE 的两个小工具（2026-11-29 从问答的接口里提出来）：sse(event, data) 拼一个事件、EventStreamResponse；问答和学习一轮的准备推送共用
│   ├── tracing.py                ✅      链路追踪（2026-11-25）：OpenTelemetry 打点，发到 console / Langfuse / 任意 OTLP；span()、start_root/use（流式回答的根）、traced 装饰器；内容开关（线上默认不记）
│   ├── kv/                       ✅      共享状态（2026-11-29）：多个实例都要看到同一份的缓存 / 锁 / 信号量。base.py 接口；mongo.py 默认（带 TTL 索引的 kv_cache / kv_locks / kv_semaphores 三个集合）；redis.py 配了 ASKFOLIO_REDIS_URL 时用（SET EX / SET NX / 有序集合 + Lua 脚本）；__init__.py 的 get() 按配置选，cached_get / cached_set 出错当没命中（L0003）
│   └── faults.py                 ✅ D19 故障演练开关（ASKFOLIO_FAULTS，只许开发环境）：让某一步失败 / 变慢、短信返回欠费；记录见 docs/engineering/fault-drills.md
├── llm/                          ✅ D4  外部模型（对话、向量、rerank 并列；只有这一层 import 模型 SDK）
│   ├── providers.py              ✅      服务商目录：加一家 = 加一行（Claude 原生 + OpenAI 兼容协议）
│   ├── chat/                     ✅      对话网关：base.py 是接口；anthropic.py 给 Claude，openai.py 给 OpenAI / Gemini / DeepSeek / 通义千问 / OpenRouter；两种方法：stream（流式回答）和 tool_turn（带工具调用一次，智能体用；模型的回复原样存下、下一轮原样发回）
│   ├── embeddings.py             ✅ D6  embedding（平台固定 gemini-embedding-001，768 维，归一化；后台被限流时等一等接着算）
│   ├── gate.py                   ✅      全局模型闸门（2026-11-29）：平台的 key 所有实例加起来同一时刻最多 ASKFOLIO_LLM_GATE_LIMIT 个请求（共享状态的信号量）；with background() 标出后台任务，最多占一半名额；用户的请求排 8 秒排不上回 503（L0004，带 retry_after，前端自动重试一次）；主模型和便宜一档的模型各一个池；get_llm() / get_light_llm() 返回的网关外面套着它
│   ├── fake.py                   ✅      压测用的假模型（ASKFOLIO_FAKE_LLM_SECONDS，只许开发环境）：每次回答花 N 秒、分段吐字，在闸门里面；见 services/api/loadtest/
│   ├── rerank.py                 ✅ D8  重排：Reranker 接口 + 两种实现（专用 rerank 接口 Jina / Cohere / Voyage；让 LLM 打 0–10 分）
│   ├── timing.py                 ✅ D19 timed()：包住一次调用的流，在最后的 Completion 上补上「哪一步」和首字 / 总耗时
│   ├── structured.py             ✅      ask_json()：调一次模型要一个 JSON 回来（出题、批改、切节、建议问题、校对、报告点评都走它）；用户在等的步骤有时限（DEADLINES）；回复不是合法 JSON 自动再问一次（JSON_ATTEMPTS）
│   ├── pricing.py                ✅ D19 模型单价（美元 / 百万 token，含缓存读的单价），只用来估算成本
│   └── moderation.py             ✅      入库内容审核（2026-11-27）：OpenAI 审核接口，只拦违法类别（sexual/minors），文字分段、图片逐张；接口不可用就报错让任务重试（不当成没问题放过）；没配 ASKFOLIO_MODERATION_API_KEY 不审核，线上报警 L0208
├── sandbox/                      ✅      沙箱（2026-11-25）：运行不可信的代码。base.py 接口 CodeRunner；local.py 本机子进程 + 资源上限（不安全，只在开发环境）；e2b.py E2B 的 Firecracker 微虚拟机（线上）
├── rag/                          ✅ D5  纯函数，不碰数据库、不调模型
│   ├── web/                      ✅      网页 → Markdown（2026-11-27，网页导入）：rules.py 网站让不让存（robots.txt、noai / noarchive、TDM 保留、许可证）；fetch.py 安全请求（只许 http/https 默认端口，自己解析域名、只连公网地址并直接连检查过的 IP 防 DNS 重绑定，每一跳都查，大小和超时上限）；extract.py 抽正文（trafilatura，GitHub 文件页换原始文件；再清一遍：去掉只有按钮文字的行如「Copy page」、去掉代码以外的转义反斜杠）；mediawiki.py 维基百科这类页面抽正文之前先去掉导航表格、[edit]、引用编号、参考文献，公式换成 $TeX$；site.py 整站找页（llms.txt → GitHub 目录 → sitemap → 顺着链接，或给定的列表页 / 精选清单）；page.py 串起来，不能导入就抛 WebImportError(原因)
│   ├── parser/                   ✅ D5  原始文件 → 规范文本；唯一知道文件格式的地方
│   │                             ✅ D8  格式登记表 FORMATS（加格式只加一行）+ pdf.py（pypdf，纯文本）+ docx.py（python-docx，转 Markdown）
│   │                             ✅      parse_isolated（2026-11-29）：PDF / DOCX 在子进程里解析（child.py：标准输入给字节、标准输出回一行 JSON），超时杀掉，Linux 上限 1GB 内存；md / txt 在进程里
│   ├── splitter.py               ✅ D5  父块 / 子块两层切分；D8 大小由配置决定（chunk_*_max_tokens），用评测矩阵对比
│   ├── headers.py                ✅ D8  上下文标签：子块算向量前拼上「文件名 > 各级标题」（只改向量，不改存的块）
│   ├── keyword.py                ✅ D8  关键词检索 BM25；中文按二元组切词
│   ├── fusion.py                 ✅ D8  RRF：几路排名合成一个（只看名次，不看分数）
│   ├── ranking.py                ✅ D8  候选 → 门槛（按子块 / 按问题）→ 融合 → 按重排分数排 → 交给 composer 的 Hit
│   ├── sections.py               ✅ D12 切节（纯函数）：按标题分 / 检查不变量 / 按段落均匀分
│   └── composer.py               ✅ D5  命中的子块 → 带引用编号的上下文段落；D6 已接上检索
└── modules/
    ├── auth/                     ✅ D11 登录和账号；users 集合归它（profile、settings 各自读写自己那几个字段，是登记过的例外）
    │   ├── api.py                ✅      对外：signed_in（给界面看的当前用户）、is_app_user（在手机 App 里登录过没有）、app_unlocked（App 用户才有的功能开不开：网页版的 Learn、连接 AI 工具）
    │   ├── router_auth.py        ✅ D11 /auth/*：登录那一刻 Next.js 来问「这个账号 / 手机号是哪个用户」（不带 X-User-Id）；D15 + /auth/app-codes（网页替手机 App 要一次性登录码）；/auth/qr（扫码登录：网页要二维码、问状态）
    │   ├── router_sessions.py    ✅ D15 /session/*：手机 App 的登录（手机号 / 登录码 + PKCE / Apple → 令牌）、续期、退出，不要服务间密钥；GET /me；DELETE /me 注销账号（网页和手机都走它）；/me/access-tokens（个人访问令牌：看和生成只给 App 用户，require_app_user_for_tokens；撤销谁都能做）；/qr/{id}/scan|approve|reject（App 扫码、确认、取消，只认 App 的令牌）
    │   ├── services/auth.py      ✅ D11 第三方账号 / 手机号 → 用户（找不到就建）；发验证码和核对的次数限制
    │   ├── services/sessions.py  ✅ D15 四种登录换成同一种结果（一对令牌）；刷新令牌轮换，旧令牌再出现 = 整串作废；发令牌时记下「App 用户」（users.app_since）
    │   ├── services/qr.py        ✅      扫码登录网页：二维码绑 PKCE 的 code_challenge，App 确认后发一次性登录码，网页拿 verifier 兑换（流程和防骗说明在文件开头）
    │   ├── services/methods.py   ✅      账号绑定（2026-11-25）：列出 / 绑定（手机号、GitHub / Google）/ 解绑登录方式；属于空账号的并过来，属于有数据的拒绝；至少留一种
    │   ├── services/access_tokens.py ✅  个人访问令牌（afp_ 开头，给 MCP 用）：生成（原文只返回一次）、列出（带最近 7 天用量 usage_7d）、撤销（连用量一起删）、令牌 → TokenCaller（令牌 id + 用户 id）；每人最多 10 个
    │   ├── services/app_access.py ✅     app_unlocked：App 用户 / 请求来自 App / 开发环境的 e2e 用户 → 放行。网页版 Learn 和连接 AI 工具（令牌接口 + /mcp）的门都用它（2026-12-01）
    │   ├── services/token_calls.py ✅    MCP 工具调用的限流、星星和用量（2026-12-01；星星 2026-12-02）：每个令牌每分钟 / 每天两道闸 + 总量（星星关着：每人每天 1000 次；开着：每 10 次花 1 颗，settings.api.add_quota 数今天第几次、spend_stars 扣），没过就还回前面扣的，放行的记一笔用量（含花了几颗星星）；被挡下记 L0512
    │   ├── services/account.py   ✅      注销账号：删掉这个用户的全部数据（怎么删见 repositories/user_data.py），记一条 L0504 日志
    │   ├── services/identity.py  ✅      登录身份：数据库里的用户资料 → 接口返回的「当前用户」；登录、/me、设置页都用它，一个口径
    │   ├── services/tokens.py    ✅ D15 纯函数：访问令牌（JWT，算法写死 HS256）的签发和校验、刷新令牌和登录码的生成与哈希、PKCE 核对
    │   ├── clients/apple.py      ✅ D15 通过 Apple 登录：用 Apple 的公钥验身份令牌（签名、aud、过期、nonce）
    │   ├── clients/sms.py        ✅ D11 手机号验证码：SmsVerifier 接口 + FakeSms（开发，验证码 000000）+ AliyunSms（阿里云短信认证）；发码前的防刷（2026-11-27，services/auth.py）：每个号码每天、每个 IP 每小时 / 每天、每个号段（前 7 位）每天、全平台每小时 / 每天各有上限（ASKFOLIO_SMS_*），全平台上限到了报警 L0510。网页的 IP 由 Next.js 转过来（apps/web/src/lib/client-ip.ts）
    │   └── repositories/
    │       ├── users.py          ✅ D11 users：每人一份（名字、头像、手机尾号 + 设置）；不存邮箱；启动时把旧的 user_settings 并进来；
    │       │                            last_active_at（2026-11-30）：最近用过的那天，deps.get_current_user_id 每个请求顺手记（api.note_active，一个进程里一人一天只写一次库）
    │       │                            自己设的 nickname / avatar 和登录方式带来的 name / image 分开存，显示时自己设的优先
    │       ├── qr_logins.py      ✅      qr_logins：网页登录页上的二维码（pending / scanned / approved / rejected），2 分钟过期，不存用户 id
    │       ├── accounts.py       ✅ D11 accounts：登录方式 → 用户（_id = "github:1" / "phone:138…" / "apple:…"，天然唯一）
    │       ├── refresh_tokens.py ✅ D15 refresh_tokens：刷新令牌的哈希、family（同一次登录续出来的一串）、used_at（用过不马上删，才认得出被偷）
    │       ├── access_tokens.py  ✅      access_tokens：个人访问令牌的哈希、名字、开头几位、最近一次使用（5 分钟内用过不再写）
    │       ├── access_token_usage.py ✅  access_token_usage：每个令牌每个 UTC 日每个工具调了几次、花了几颗星星（$inc upsert，只存次数），30 天过期
    │       ├── sign_in_codes.py  ✅ D15 sign_in_codes：网页交给手机 App 的一次性登录码（哈希 + code_challenge，60 秒，取出即删）
    │       └── user_data.py      ✅      一个用户的全部数据在哪（按用户 id / 按知识库 / 按文档三类），注销时全部硬删，身份最后删；用量账本只抹掉是谁；
    │                                    测试检查每个集合都登记过（新加集合要决定注销时怎么处理）。要知道所有模块的集合名，是登记过的例外
    ├── agenda/                   ✅      每日后台 Agent（2026-11-25，learner-agent.md 第 3 项）：service.py 每天三步（整理记忆 → 算今天到期 → 写一句提醒），daily_plans 记进度（幂等、断点续跑）；多个实例时有扫描锁和每人锁（共享状态 core/kv），一次 4 个人并行，模型调用走闸门的后台名额（2026-11-29）；后台循环出了意外记 L0902 日志、不退出；router.py /me/today、/me/today/refresh
    ├── knowledge_graph/          ✅      知识点图谱 / GraphRAG（2026-11-25，learner-agent.md 第 4 项；原名 graph/，和 LangGraph 的「图」撞名才改）：第二版（2026-11-26，docs/ideas/rag/concept-map-v2.md）：pipeline.py 用 LangGraph 串起 分批抽取 → 按名字合并（merge.py）→ 整理（一次模型：中心主题、同义合并、分团 + 主干、团间关系）→ 检查 ⇄ 修正（最多两轮）→ 落成知识架构（organize.py，纯函数；apply 分四步：同义合并 → 分团 → 加团间联系 → 兜底归团）→ 给每条联系找原文出处并逐字核对（evidence.py）；整理失败退回第一版（communities.py 标签传播分组 + service.py 每组写摘要）；shapes.py 流程里传的几种数据（概念、关系、团、证据）的 TypedDict 标注，运行时还是普通 dict；service.py 后台生成入口（抽取那一步每批原文的结果按指纹存进共享缓存 core/kv，重建时没变的批不再调模型，remembering）；prompts.py 抽取、整理、修改（fix_message）、核对证据、摘要的提示词；api.py 给智能体工具（modules/tools/knowledge_graph.py 的 list_topics、concept_relations）用的查询
    ├── memory/                   ✅      学习者记忆（2026-11-25，设计见 docs/ideas/agent/learner-agent.md 第 2 项）：service.py 整理（作答 + 提问 + 已有记忆 → 一次调用输出增改删，校验后写库；由每日后台 Agent 的 memory 那一步或设置页的「现在整理」触发，没有自己的后台循环；读作答和提问的函数由 main.py 用 use_activity 登记进来，memory 不 import ask / learn）和 for_prompt（问答、自适应辅导读取）；repository.py 两个集合 memories / memory_settings；router.py /me/memories、/me/memory-settings
    ├── learner_profile/          ✅      关于你（2026-11-28，设计见 docs/ideas/learn/learner-profile.md）：身份 + 细分 + 主要用途；router.py /me/learner-profile；repository.py 集合 learner_profiles；service.describe 写成给模型看的一段英文，api.for_prompt / prompt_block 给问答、出题、自适应辅导、报告点评放进系统提示词（知识库的 purpose 字段优先于这里的用途）
    ├── memory/                   ✅      学习者记忆（2026-11-25，设计见 docs/ideas/agent/learner-agent.md 第 2 项）：service.py 整理（作答 + 提问 + 已有记忆 → 一次调用输出增改删，校验后写库；由每日后台 Agent 的 memory 那一步或设置页的「现在整理」触发，没有自己的后台循环；读作答和提问的函数由 main.py 用 use_activity 登记进来，memory 不 import ask / learn）和 for_prompt（问答、自适应辅导读取）；repository.py 两个集合 memories / memory_settings；router.py /me/memories、/me/memory-settings
    ├── profile/                  ✅      /me/profile：昵称、头像（上传 / 移除照片）、取上传的图片；网页设置页和手机「我的」共用
    │   ├── service.py            ✅      昵称为空 = 恢复登录方式带来的名字；上传只收 300KB 以内的 PNG / JPEG / WebP（看文件头，不信扩展名）
    │   └── repository.py         ✅      user_avatars：上传的头像图片（_id = 用户 id，每人一张，换一次 version 加一）
    ├── settings/                 ✅      /me/llm-settings：自己的 key、模型、先用谁、今天的免费额度；/app/config（不用登录）：手机 App 的最低版本（ASKFOLIO_MIN_APP_VERSION）和拍照上传开没开
    │   ├── api.py                ✅      对外：选 key（acquire / refund）、记用量（UsageRecorder：每调一次模型记一条、数调了几次，问答、练习、出卷、编程题共用；platform_usage 是平台的后台小调用）、读设置、扣 / 退免费次数
    │   ├── services/settings.py  ✅      保存 key 前先验证；只回传后 4 位
    │   ├── services/llm_access.py ✅     每次提问用谁的 key + 每日免费额度（原子扣减、失败退回）；开着星星（features.stars）时免费额度换成花星星
    │   ├── services/stars.py     ✅      （2026-12-02）星星：问答、练习、拍照共用一个余额。三份：赠送（quota 计数器 stars:<人>:<日期>，每天回满）→ 奖励 → 购买（star_wallets，不过期），按这个顺序花，失败按原样退回；grant 同一个来源只加一次（star_grants）；redeem_purchase 验 App Store 交易后加进「购买」
    │   ├── clients/app_store.py  ✅      验 StoreKit 2 交易的 JWS（苹果官方库，根证书在 app/assets/apple/）；正式和沙盒都收（TestFlight、审核走沙盒）
    │   ├── services/app_users.py ✅      「在 App 里登录过没有」的判断（入口交过来）：免费问答次数和每天送几颗星星都按它分两档
    │   ├── services/platform_budget.py ✅ 平台模型的每日花费熔断（2026-11-27）：平台 key 今天一共用了多少 token（每次记用量时原子加一），超过预算（ASKFOLIO_PLATFORM_DAILY_TOKEN_BUDGET，默认 500 万，2026-11-27 从 2000 万调低）就不再发新的免费调用（429 PLATFORM_BUDGET_EXHAUSTED，自己有 key 的照常）；到 80% 和熔断各报一次警（L0401 / L0402，Sentry）
    │   ├── services/answer_slots.py ✅  每人同时在出的回答数上限（默认 2，2026-11-27）：问答流、开一轮、交答案、出卷、出编程题先占一个名额，结束 / 出错 / 断开都归还；名额带到期时间，进程崩了也会自动作废（429 TOO_MANY_ANSWERS）
    │   └── repositories/
    │       ├── user_settings.py  ✅      用户设置（存在 users 文档里）：加密的 key、模型、prefer_own_key、回答偏好；读出来就是带类型的 UserSettings
    │       ├── quota.py          ✅      每日计数器：带条件的 upsert，并发也不会超额（当天第一次并发撞唯一索引时重试一次）；一次可以扣 / 退好几个（星星）
    │       ├── star_wallets.py   ✅      （2026-12-02）不过期的星星：奖励 / 购买两个数（每人一个文档）+ 每一笔来源（star_grants，_id 唯一 = 不会加两次）
    │       ├── star_purchases.py ✅      App Store 买的加油包，一笔交易一条（_id = transactionId，全局唯一：别人的交易签名拿来也领不了）
    │       ├── answer_slots.py   ✅      answer_slots 集合：每人一条，正在出的回答名额和到期时间（TTL 索引自动清理）
    │       └── llm_usage.py      ✅      用量流水：每调一次模型一条——谁、用谁的 key、哪个模型、哪一步（step）、多少 token、首字和总耗时（D19）
    ├── knowledge_bases/          ✅      知识库的增删改查（也存公共知识库：catalog 字段 + library_members 谁添加了哪个）
    ├── search/                   ✅      顶栏搜索（2026-12-02）：GET /search?q= 按名字找知识库（自己的 + 添加着的公共库）、按文件名找文档（documents.api.search_titles），不搜正文；见 docs/ideas/platform/global-search.md
    ├── public_libraries/         ✅      公共知识库（平台收录的开源文档，2026-12-01）：目录 / 添加 / 移除（GET /public-libraries、PUT|DELETE …/membership），services/build.py 建库和更新（许可证闸、按抓取设置 FetchPlan 找页、按原网址认同一页），给 scripts/public_library.py 用（精选清单等参数在 scripts/public_libraries/）；公共库的数据和添加记录都经过 knowledge_bases 的 service；见 docs/ideas/rag/web-docs-source.md
    │   ├── api.py                ✅      对外：权限入口 require_readable / require_owned、文档计数
    │   ├── service.py            ✅      权限入口 + 修改设置；删除时先发「知识库要删了」的通知，各模块删掉自己的数据，最后软删知识库；分享链接（2026-11-27 起由 ASKFOLIO_SHARE_LINKS_ENABLED 关掉，默认关：接口 404 SHARE_LINKS_UNAVAILABLE；2026-11-25：share_token + readers 存在知识库记录上，读者只读）
    │   └── repository.py
    ├── documents/                ✅      文档：上传、索引（链路 A）、检索
    │   ├── api.py                ✅      对外：检索 retrieve、章节（list_sections 返回带类型的 Section）、按节取文字（section_texts / ready_sections / read_section_texts，出卷、编程题、图谱、一轮练习共用）、原文、建议问题、按知识库删除（delete_for_kb）、注销时硬删原文件（purge_blobs）
    │   ├── router.py / schemas.py               上传、列表、删除的接口
    │   ├── services/             ✅      业务层（2026-11-25 从顶层收进来）
    │   │   ├── documents.py      ✅      上传、列表、删除（删除后发「文档删掉了」的通知）（原 service.py）；首页卡片的文件名 recent_files（GET /recent-files：自己每个知识库最新的 10 个文件名，一次分组查完）
    │   │   ├── storage.py        ✅      每人能存多少（2026-11-30）：加新文档（上传、网页导入、拍照）之前 require_room；按子块数限（每个子块一个向量，是数据库成本的来源），对用户换算成页（÷2）；上限在配置 max_documents_per_user / max_chunks_per_user。为什么这样定见 docs/ideas/engineering/storage-limits.md
    │   │   ├── web_import.py     ✅      从网页导入（2026-11-27，POST /knowledge-bases/{id}/documents/web）：先查知识库归属 → 每人每天限次（ASKFOLIO_WEB_IMPORTS_PER_DAY）→ app/rag/web 抓取 → 开头写明来源、存成 .md 走普通上传；文档记着 source（原网址、抓取时间、许可证）。不能导入时 422 WEB_PAGE_NOT_IMPORTABLE，details.reason 说明原因；正文超过字数上限当场 413 DOCUMENT_TOO_LONG
    │   │   ├── quotas.py         ✅      拍照和网页导入今天还剩多少（GET /import-quotas，只读，入口上显示「今天还剩 7 / 10」；见 docs/ideas/platform/quota-notice.md）
    │   │   └── retrieval.py      ✅ D6  问题 → 向量 → 最相近的子块（相似度 < 0.60 不要）→ 父块 → composer → 带编号和文件名的段落
    │   │                         ✅ D8  两路候选（向量 + 关键词）→ 门槛（+ 标识符放行）→ 融合 → 重排（失败就退回原顺序）→ 前 top_k 个；
    │   │                                各项由配置开关，默认只开标识符放行（评测结论见 eval/matrix.md）
    │   ├── repositories/         ✅      数据层
    │   │   ├── documents.py      ✅      documents 集合（原 repository.py）
    │   │   └── blobs.py          ✅      原文件存在哪：BlobStore 接口（存、取、删、软删、注销时硬删），现在只有 MongoDB 一种（document_blobs 的读写全在这里）；以后接 R2 只加一个实现（2026-11-25）
    │   ├── photos/               🟡      拍照上传（docs/ideas/rag/photo-upload.md）：images.py 读图、转正、缩到 2000 像素、量清晰度（纯函数）；service.py 一页一页识别成草稿 → 用户确认后拼成文档（规范文本在这里定下，索引时不重新识别）；repository.py 照片页（photo_pages：草稿到期自动清，确认后跟着文档走）。识别本身在 app/llm/vision.py（平台的 Gemini，一页一次，检查截断和原地打转）。线上默认关（photo_upload_enabled），升级 Gemini 付费层后再开
    │   ├── jobs/                 ✅ D2  后台任务队列（现在只有索引一种任务）
    │   │   ├── repository.py     ✅      jobs 集合：入队（upsert 去重）、原子领取 + 租约、带围栏收尾；JobKind 登记任务类型
    │   │   └── worker.py         ✅      领取 → 执行（心跳续租）→ 带围栏收尾；claim 只领 JobKind 里还登记着的类型
    │   └── index/                ✅      索引流水线和它产出的派生数据
    │       ├── services/         ✅      业务层（2026-11-25 从 index/ 下平铺的文件收进来）
    │       │   ├── indexing.py   ✅ D5  解析 → 切分 → 存块；返回统计，ready 由 worker 写；D6 + 嵌入子块；写完复查文档还在
    │       │   ├── cleanup.py    ✅      一份文档的派生数据（块、原文、章节、建议问题）统一删除（原 index_data.py）
    │       │   ├── section_texts.py ✅    按节取文字：每份文档的规范文本只读一次；先按字数截短再去首尾空白，记下文字在全文里的起点（出处换算位置靠它）
    │       │   ├── sectioning.py ✅ D12 切节的调模型部分（索引时在后台任务里跑）：没标题的文档让模型按段落编号分，出错退回均匀分
    │       │   └── suggestions.py ✅ D13 Ask 的建议问题：文档骨架 → 模型出题 → 检索验证 → 留 6 道；各文档轮流显示
    │       └── repositories/     ✅      数据层
    │           ├── chunks.py     ✅ D5  parent_chunks / child_chunks；D6 子块加 embedding，检索两种实现：本地在 Python 里算（vector_search=local），
    │           │                        线上 Atlas $vectorSearch（=atlas，启动时自动建向量索引）；D8 + search_keyword（BM25，本地和线上同一个实现）；
    │           │                        2026-11-30：向量存成 BSON 二进制（float32，9.9 KB → 3.1 KB；pack / unpack，旧的数组两种都认），
    │           │                        索引打开压缩（vector_quantization=scalar，内存约 1/4），定义变了启动时自动更新，Atlas 不支持就记 L0211 继续用旧的
    │           ├── versions.py   ✅      kb_content_versions（2026-11-29）：知识库的内容版本号，写块 / 删块时加一；检索缓存的键里带它，版本一变旧缓存自然用不上
    │           ├── texts.py      ✅ D8  document_texts：每份文档解析出的规范文本（派生数据，覆盖写、和块一起硬删）；查看页读它
    │           ├── sections.py   ✅ D12 document_sections：每份文档的 5-12 节（字符区间 + 标题），派生数据，随文档硬删
    │           └── suggestions.py ✅ D13 document_suggestions：每份文档的建议问题，随文档硬删
    ├── ask/                      ✅ D4  问答（链路 B）
    │   ├── router.py             ✅ D4  问答接口，SSE 流式返回；GET …/history 问答历史（只给主人）
    │   ├── services/ask.py       ✅ D6  校验 → 检索 → 选 key → 判断难度 →（复杂的交给 agent/ 查）→ LLM；先发 sources 再发回答，结束时记用量和历史
    │   ├── services/prompt.py    ✅ D6  系统提示词（只依据文档、[n] 引用、找不到就说、隔离文档里的指令）+ 回答偏好、user 消息（段落 + 问题）、模型参数；评测也用它
    │   ├── services/history.py   ✅      问答历史列表（引用的文档删了标 deleted）
    │   ├── services/answer_cache.py ✅   回答缓存（2026-11-29）：发给模型的输入（模型、提示词、每条消息、参数）一字不差时一天之内直接回放上一次的回答；键就是输入的哈希，不用作废；只对平台的 key、只存正常说完的（ASKFOLIO_ANSWER_CACHE_SECONDS）
    │   ├── services/conversation.py ✅   多轮对话（2026-11-25，设计见 docs/ideas/agent/learner-agent.md 第 1 项）：追问先改写成独立问题再检索、最近 3 轮原样 + 更早的攒够 3 轮压缩成摘要、历史预算 2000 token；会话 id 和摘要记在 ask_history 每一条上
    │   ├── agent/                ✅      智能体式检索（2026-11-25，设计见 docs/ideas/agent/agentic-rag.md）：route.py 判断难度（规则，不调模型）；graph.py 是 LangGraph 的 agent ⇄ tools 循环，最多 6 次工具调用（同一轮要了几个就同时跑，一模一样的不再执行），每步发一个 step 事件（「查找过程」）；prompts.py
    │   ├── repository.py         ✅      问答历史：问题 + 回答全文，completed / stopped；按 _id 游标翻页
    │   └── api.py                ✅      对外：最近的问题（学习报告用）、按知识库删除
    ├── tools/                    ✅      工具层（2026-11-25）：一次定义，问答的智能体和 MCP 服务端共用。base.py（ToolSpec、Evidence…）、documents.py（search / list_documents / get_outline / read_section，只用 documents、knowledge_bases 的公开函数）、knowledge_graph.py（list_topics / concept_relations：查知识点图谱，没生成过图谱时让模型改用 search）、api.py（REGISTRY + open_context 先过权限）
    └── learn/                    ✅ D11 学习链路（讲解见 docs/learn-loop.md）
        ├── router.py             ✅ D11 学习接口的总入口：总览、章节、题型偏好、学习报告；把下面四个子目录的 router 挂进来，整组先过 require_app_user（网页那条路只给 App 用户，规则在 auth.api.app_unlocked）
        ├── api.py                ✅      对外：按知识库 / 按文档删除学习数据
        ├── schemas.py            ✅      总览、章节、报告的接口模型，以及几个子目录共用的出处 LearnSource
        ├── services/overview.py  ✅ D13 Learn 的总览 (文档 → 节 → 软状态, 没做完的一轮) 和章节详情 (原文 + 答过的题)
        ├── services/report.py    ✅      学习报告：数字全由程序算，模型只写两三句点评
        ├── services/passages.py  ✅      取要考的原文（一轮练习的 PassageSource 真实现）：按章节取、均匀挑、算每节的软状态；要读数据库，所以放服务层，不放 graph/
        ├── services/models.py    ✅      LearnModels：一轮练习、出卷、编程题共用的「平台模型 / 用户 key / 是不是演示用户」和选 key（new_lease 扣次数、lease_again 不扣）；演示用户在路由组装依赖时决定一次，服务里不再判断
        ├── rounds/               ✅ D11 一轮练习（2026-11-25 从 services/ 收进来）：router.py 开一轮 / 交答案 / 读一轮 / 语音纠错，get_learning 组装外部依赖；schemas.py 一轮的接口模型
        │   ├── services/round.py ✅ D11 一轮的开始 / 作答 / 读取：权限、防重复提交、出错后接着来
        │   ├── services/setup.py ✅      一轮的装配：Learning（外部依赖，继承 LearnModels）、建图、记用量（round_usage：每次调模型还给这一轮的调用次数加一）、调用次数上限
        │   ├── services/prepare.py ✅    自适应的一轮：后台准备下一步（模型决定下一题 / 讲解卡 / 结束，练完生成新报告）；用 astream(stream_mode="custom") 跑图，decide 报的每一步交给 events.py
        │   ├── services/events.py ✅     自适应的一轮（2026-11-29）：后台准备的进度在进程里的「广播站」（begin / push / finish），推送接口 GET /learn/rounds/{id}/events 跟着读；不在同一个实例上时推送接口退回每半秒读一次状态
        │   ├── services/rest.py  ✅      固定的一轮（2026-11-29）：开局只写前两道，这里在后台写其余的，写好存在索引卡上（learn_rounds.rest）；RoundRest.take 给图的 make_question 取（还在写就等，写失败了返回 None 由节点当场写）
        │   ├── services/view.py  ✅      存档里的状态 → 给前端的一轮（交答案前题目不带答案、讲解、出处）
        │   └── services/dictation.py ✅  语音作答的纠错：让模型对照题目和原文把听错的字改回来
        ├── review/               ✅      间隔重复复习（2026-11-25）：schedule.py 包 py-fsrs（第一次排期、复习后排下一次）；service.py 答过的题 → 复习卡片、到期的卡、复习一张，每评一次分追加一条复习记录；repositories/cards.py review_cards（每张卡只存最新状态）、repositories/logs.py review_logs（复习记录：每次的评分、复习前的状态、隔了几天，2026-11-30，以后给 FSRS 优化器拟合个人参数用）；router.py / schemas.py 复习的接口
        ├── coding/               ✅      编程题（2026-11-25）：writer.py 出题（参考答案 + 6 条测试）和提示；harness.py 判题脚本（和用户代码一起进沙箱，结果行带随机 nonce）；service.py 出题前先用参考答案验证测试、交代码判分；router.py / schemas.py 编程题的接口
        ├── exams/                ✅      按样卷出题（模拟卷，2026-11-25）：service.py 读样卷格式、并发出各部分、交卷；material.py 挑原文、grading.py 判分（都是纯函数，只依赖 schemas.py 里的数据形状，比如 Grade）；writer.py + prompts.py 调模型；router.py / schemas.py 卷子的接口
        ├── graph/                ✅      一轮的 LangGraph 图（留在 learn/ 根下：总览算掌握程度也用 progress，存档器的集合删账号时要清）：state / ports / nodes / graph / checkpoint / tutor + prompts / progress / demo；
        │                                只管编排、不碰数据库和服务层（取原文的真实现在 services/passages.py），pyproject.toml 的 import-linter 规则四检查
        │   └── adaptive.py       ✅ D20 自适应的一轮（从学习报告开）：每一步由模型决定出题 / 讲一讲，代码判断练熟、收尾、动作合不合规则；讲解见 docs/learn-loop.md 十二点六
        └── repositories/
            ├── rounds.py         ✅ D11 learn_rounds：每一轮的「索引卡」（谁的、哪个知识库、停在哪一步 `waiting`、交了几道 `recorded`、调了几次模型）；完整状态在存档器里
            ├── answers.py        ✅ D13 learn_answers：每答一题一条 (哪一节, 对没对, 题目, 讲解, 出处)；软状态和答过的题按节查它
            ├── preferences.py    ✅ D13 learn_preferences：学习设置（题型 + 每轮题数 + 讲漏了要不要追问），每个人一份、所有知识库通用（2026-11-27 前按知识库存，读的时候兜底）；接口 GET / PUT /me/learn-settings
            └── reports.py        ✅      learn_reports：生成过的学习报告

services/api/eval/agent/      ✅      智能体轨迹评测（2026-11-25）：questions.jsonl 8 道跨文档题；trajectory.py 打分和失败归因（纯函数）；run.py 真的跑一遍（花钱）→ report.md / baseline.json；uv run python -m eval.agent.run
services/api/eval/learn/      ✅ D12 学习链路评测：切节、出题有没有依据、批改金标集（grading.jsonl）、追问泄露；uv run python -m eval.learn.run
services/api/eval/graph/      ✅      知识点图谱评测（2026-11-26）：metrics.py 算指标（领域大小、联系留下几条、两头都有证据、跨文档、各文档读了几节；纯函数）；run.py 用知识库的快照（inputs/）跑一遍生成流程，模型回答按指纹缓存在 .cache/（同样的调用不再花钱）；uv run python -m eval.graph.run <名字> [--snapshot <kb_id> | --offline | --save-baseline]
services/api/scripts/learn_replay.py      ✅      （2026-11-29）把学习的一轮按存档一步步打印出来（aget_state_history，只读，只许开发环境）：排查「这题批错了」
services/api/scripts/llm_costs.py         ✅ D19 按步骤汇总 llm_usage：调用次数、首字 / 总耗时（p50、p90）、平均 token、估算成本（--days、--user）
services/api/scripts/pack_embeddings.py    ✅      （2026-11-30）把以前存成数字数组的向量转成二进制，一次性迁移，可以重复跑（不加 --apply 只数一数）
services/api/scripts/embedding_models.py   文本块的向量是哪个模型算的：各多少块、有没有过期（换 embedding 模型前后跑）；--backfill 给以前没记模型的块补上
services/api/loadtest/        ✅      压测（2026-11-29）：ask_load.py 一波一波加大同时提问的人数，量首字时间、成功 / 被闸门挡回 / 出错；后端用假模型（ASKFOLIO_FAKE_LLM_SECONDS）不花钱；怎么跑和结果见它的 README
services/api/eval/            ✅ D7  评测：corpus/（8 篇文档快照）+ questions.jsonl（33 题）+ metrics.py（纯函数）+ run.py；compare.py 和基线比（Recall@3、MRR、上下文、拒答，任何一项掉 3 个点以上算退步；`.github/workflows/eval.yml` 每周一在 CI 里只评检索、跑完比一次，要配 EVAL_GEMINI_API_KEY）
                                     运行：cd services/api && uv run python -m eval.run [--answers]；结果写到 report.md / baseline.json
                              ✅ D8  + 16 道难题（单独统计）；pipeline.py（评测和线上走同一套检索函数）；
                                     matrix.py：切分 × 检索方案的对比矩阵 → matrix.md / matrix.json
.github/workflows/            🌱 D9  CI：测试 + lint + 评估回归基线
（D7–8 之后）                 🌿      文档状态从轮询改成 EventSource：快照 + 增量、change streams（设计见 docs/learning/backend/sse.md 第六部分）

apps/web/src/features/        每个功能：actions.ts（Server Action）+ components/ + hooks/ + utils/（纯逻辑，测试放旁边）
├── ask/                      ✅ D4  问答放在知识库页顶部（没有单独的问答页）
│   ├── actions.ts            ✅      取历史的 Server Action
│   ├── components/
│   │   ├── exchange.tsx      ✅      一问一答的样子 (问题气泡 + 回答气泡 + 下面一行说明), 主区域和历史抽屉共用
│   │   ├── history-drawer.tsx ✅     问答历史抽屉：最新的在最上，按天分组，每次打开现取最新一页，「Show earlier questions」往后接更早的
│   │   ├── composer.tsx      ✅      提问框：输入框随内容长高、Enter 发送 / 输入法确认不发送、发送 / 停止键
│   │   ├── blockers.tsx      ✅      能不能提问（没有文档 / 还在处理 / 都失败）和对应的文案
│   │   └── citations.tsx     ✅ D6  回答里的 [n] → 角标；被引用的来源胶囊；点了打开文档抽屉并高亮原文那一段（?doc=&from=&to=）；数引用用 components/markdown/syntax.ts 的 citedNumbers（和渲染同一条规则，代码里的 [n] 不算）
│   ├── hooks/
│   │   ├── use-ask-stream.ts ✅ D6  一段对话的状态：流式请求的状态机 + 这段对话的轮次（当前这一问、之前答完的几轮；追问时把上一轮挪进去，「新对话」清掉）；第一个事件 sources 存下来，给角标和来源用；新提问先中断上一次；回答结束后 router.refresh() 更新免费额度。ask-panel.tsx 只管画和输入框
│   │   ├── use-typewriter.ts ✅      回答匀速打字：先攒一点再播，按平均来字速度匀速吐，把网络的忽快忽慢抹平
│   │   └── use-follow-scroll.ts ✅   回答生成时整页跟着新字往下滚，用户往上翻了就不打扰
│   └── utils/
│       └── stream-pace.ts    ✅      开发环境在控制台打出收字节奏（首字、块数、最长停顿），和后端日志 "ask pace" 对照
├── settings/                 ✅      设置页（左侧分组导航 components/ui/side-nav.tsx，窄屏换成一排标签：Account = profile / model，Study = preferences / memory / connect（connect 由后端开关 features.mcp 决定显不显示，只给 App 用户：不是的话换成 components/connect-locked.tsx 的解锁说明）；?tab= 记在地址里，旧的 answers / parameters 跳到 preferences；preferences 分 Ask、Learn 两段；memory 是「Folio 记得的事」components/memories.tsx）：个人资料（components/profile-form.tsx：
│                                    头像在浏览器里先裁成 256px 再上传，改完写回登录会话）；免费额度、自己的 key 和模型、先用谁；
│                                    这个月的用量（components/usage.tsx）；回答长度（components/answer-preferences.tsx，回答语言先隐藏）；
│                                    temperature / 回答长度上限（components/model-parameters.tsx，Ask 段里收起来的「高级」）；题型、每轮题数、追问开关（components/learn-preferences.tsx）；改了就存（hooks/auto-save.ts）；
│                                    连接 Claude Code / Cursor / VS Code（components/access-tokens.tsx，2026-12-02 方案 A）：三张一样大的卡片（软件自己的图标 tool-logos.tsx），点按钮在后台生成以工具命名的令牌，再复制 Claude Code 的命令 / 打开 Cursor、VS Code 的一键安装链接，下面给一份填好令牌的配置；「已连接的工具」是令牌列表，每个下面一行最近 7 天的调用次数，可以断开
├── documents/                ✅      列表、上传、删除；之后加新格式（utils/upload-rules.ts）；从网页导入（components/web-import.tsx，共用 useWebImport：有文档时「上传文件」左边的淡天蓝「添加网页」按钮 + 小窗；空知识库时和上传拖放区并排的一张卡片，网址直接贴，2026-12-02；文档抽屉头部显示「来自 xxx · 抓取于某天 · 许可证」）
│   ├── actions.ts            ✅      上传、重试、删除的 Server Action
│   ├── components/
│   │   ├── panel-drop.tsx    ✅      文件拖到整块文档卡片上都能上传（拖着文件时才盖一层遮罩）
│   │   ├── document-stats.tsx ✅     页面头部概况里的文档统计（7 documents · 255 chunks；有没就绪的是 2 of 7 ready），数字用 MetaFigure
│   │   ├── documents-panel.tsx ✅    主人工作区 Documents 标签的内容：搜索框 + Upload file + 一行一个文档的列表（带表头；空知识库是拖放区）
│   │   ├── read-only-documents.tsx ✅ 访客看公开知识库：只读的文档列表（「公开」在界面上收起来了，现在走不到，代码留给以后的分享链接）
│   │   ├── document-drawer.tsx ✅    在知识库页上用抽屉查看文档（地址带 ?doc=<id>），不跳页
│   │   ├── document-search.tsx ✅    窄版列表上方的搜索框（按文件名过滤，行仍由服务端渲染）
│   │   ├── retry-document-button.tsx ✅ 失败文档的重试图标（提交中转圈）
│   │   ├── document-detail.tsx ✅    抽屉里的内容（服务端渲染）：原文 + Copy；切分结果不给用户看
│   │   ├── status-pill.tsx   ✅      文档状态胶囊（排队 / 处理中 / 就绪 / 失败；进行中的圆点呼吸），样子是 components/ui/pill.tsx
│   │   └── viewers/          ✅ D8  抽屉正文的查看器：每种格式一个（策略模式），index.ts 是登记表 viewerFor(格式)
│   │                                每种格式都是同样两个视图：Preview（看文档的样子：渲染后的 Markdown、docx-preview 排版、浏览器自带的 PDF 阅读器）
│   │                                和 Indexed（被索引的规范文本，引用的段落在这里标亮；PDF 还能查出第几页）；从引用点过来时 Markdown / 纯文本默认打开 Preview，被引用的段落框进卡片（cited-preview.tsx，切分规则和手机共用 @askfolio/core/source-blocks），Word / PDF 默认打开 Indexed；
│   │                                shell.tsx 是共用的外壳（吸顶栏、视图切换、复制），text-view.tsx 画带高亮的规范文本
│   │                                「Open in new tab」：PDF 直接打开原文件，其他格式打开 app/(viewer)/documents/[docId]（同一套查看器，周围深色，没有站点顶栏）
│   │                                查看器专用的逻辑（pages.ts）和类型跟着放在这里，不拆到 utils/
│   └── utils/
│       ├── summary.ts        ✅      页面头部和提问框共用的「文档准备好了没」（有单元测试）
│       └── upload-rules.ts   ✅      上传格式、大小和每人存储上限的说明文字
├── knowledge-base/           ✅      表单、设置 / 删除、首页「你的知识库」区块（browser.tsx 搜索 + grid.tsx 网格；网格可以接页面做好的卡片）
│   ├── actions.ts            ✅      新建、修改、删除知识库的 Server Action
│   ├── components/
│   │   ├── kb-tabs.tsx       ✅      主人工作区的标签栏 Documents / Ask / Learn（和设置页同一种 LinkTabs），当前标签记进 cookie
│   │   └── kb-workspace.tsx  ✅      标签栏 + 白色卡片：三块内容（页面在服务端渲染好传进来）一直挂着、只切显示；换标签只改地址（history.replaceState），不回服务器
│   └── utils/form-schema.ts  ✅      表单字段的校验规则
├── search/                   ✅      顶栏搜索（components/global-search.tsx：⌘K 弹窗，知识库 / 文档 / 使用说明三组，不搜正文；actions.ts 问后端 /search）；入口由 app/(site)/layout.tsx 作为 slot 交给 SiteChrome
├── home/components/          ✅      首页的演示卡片、「怎么用」、首屏左边的文案 hero-copy.tsx（登录前后共用，只有按钮不同）；landing/ 没登录时的落地页（首屏手机里的循环短片、App Store 按钮、宣传片、卖点、价格、常见问题）
└── learn/                    ✅ D13 学习链路的 Learn 标签，接着真接口（actions.ts → 后端 /knowledge-bases/{id}/learn…）；一轮由后端驱动，见 docs/learn-loop.md 第十二节
    ├── components/           按「哪一块界面」分子目录；几块都用的放在最上面
    │   ├── learn-panel.tsx   🚧      四层之间切换（每一层只回答一个问题）：首页 → 文档页（章节是叠在上面的抽屉）→ 一轮 → 收获；只管显示哪一层
    │   ├── parts.tsx         🚧      文档图块、软状态胶囊（五档）、细进度条、带角标的讲解、原文引用（各子目录共用）
    │   ├── library-card.tsx  ✅      首页「你的知识库」的卡片 LibraryProgressCard（2026-12-02）：淡色色块 + Folio、一直有的下一步胶囊、前两个文件名小标签（+N 悬停列出其余的）、贴底一行几份文档 · 几节在学 / 待巩固 / 金星、分段进度条；数据是这个知识库的 Learn 总览 + GET /recent-files 的文件名
    │   ├── learn-locked.tsx  ✅      网页版 Learn 只给 App 用户：后端回「需要 App」时 Learn 标签、报告页、复习页、模拟卷页都换成这一块（共用的 components/auth/app-locked.tsx + Learn 的插画和文案）
    │   ├── home/             Learn 标签的首页和文档页
    │   │   ├── home.tsx      🚧      「我现在该练什么」：一个主角（Continue 或 Next up）+ 混合练习链接 + 文档列表（进度一句话 + 细进度条）+ 角落去题型设置的齿轮
    │   │   ├── question-types.tsx ✅ 「Your documents」旁的齿轮：跳到设置页的 Learn 段（题型、每轮题数在那里改）
    │   │   ├── more-tools.tsx ✅     最下面的「更多练法」：学习报告 / 知识点图谱 / 编程练习 / 模拟卷的入口（两列白卡）
    │   │   ├── doc-view.tsx  🚧      「学到哪了」：进度 + Next up + 按文档顺序编号的章节目录（带搜索）；悬停一行，编号变成开练的小三角
    │   │   └── section-drawer.tsx 🚧 章节抽屉「掌握得怎样」：状态的依据、答过的题（点出处，文档抽屉盖在上面并高亮那一句）；只看，手机上底部才有 Practice
    │   ├── round/            一轮练习：开局等待 → 一题一题 → 收获
    │   │   ├── preparing.tsx ✅      开一轮时的等待画面（后端出题要几秒）：插画 + 按经验时间亮起的三步
    │   │   ├── round.tsx     🚧      一次一道题；题型在一轮开始前定好（系统按掌握程度选、标 auto，或首页设置里固定一种），一轮里不能换；快速检查 / 用自己的话讲（追问一次）/ 闪卡
    │   │   ├── type-row.tsx  🚧      一轮里题目上方的一行：这一轮的题型 · auto · 为什么（只是说明，不能点）
    │   │   ├── adaptive-parts.tsx ✅ D20 从学习报告开的自适应的一轮：目标条（代替题号进度）、Folio 说一句（模型为什么出这道题）、讲解卡、「正在想下一题」（后台准备时 round.tsx 订阅推送，文案跟着推来的进度换）
    │   │   ├── choice-step.tsx / explain-step.tsx / card-step.tsx  🚧  三种题型各一个文件；共用的题目块、讲解、底部按钮在 step-parts.tsx
    │   │   ├── mic-button.tsx ✅     语音作答的麦克风：浏览器自带的识别（Chrome / Safari），桌面 App 和不支持的浏览器里不出现
    │   │   └── summary.tsx   🚧      「What you picked up」：收获、值得再看的点、软状态变化、下一步、Done；自适应的一轮多一行目标结果，主按钮是「看更新后的报告」；全对彩蛋之后弹里程碑（头图是分享卡，分享 / 下载）
    │   ├── review/           每日计划和间隔复习
    │   │   ├── today-card.tsx ✅     网站首页的「今天」：到期几张复习卡片、大约几分钟、后台 Agent 写的一句提醒、各知识库去复习的入口；「刷新」让 Agent 重做今天的三步
    │   │   └── review-session.tsx ✅ 复习页 /kb/{id}/review：到期的卡片一张一张练（FSRS 排期），选择题按对错评分，闪卡 / 用自己的话讲自己评四档；不调模型
    │   ├── report/           学习报告页的内容
    │   │   ├── report-view.tsx ✅    一份报告：大数字 + 和上一份比、模型写的点评、每节在哪一档、值得再看看、金星 · 下一步 · 你问过
    │   │   └── report-generate.tsx ✅ 「生成报告 / 重新生成」按钮：等几秒时转圈，失败把原因留在按钮下面
    │   ├── exam/             模拟卷
    │   │   ├── exam-setup.tsx ✅     第一步 /kb/{id}/exam：选样卷 → 读格式（蓝图）→ 改格式 → 出卷
    │   │   └── exam-paper.tsx ✅     一套卷子 /kb/{id}/exam/{examId}：作答（计时只是提醒，作答存在浏览器里；选择题是 RadioCards，简答是 Textarea）/ 交卷后的分数和每题解析
    │   └── coding/
    │       └── coding.tsx    ✅      编程练习：「出一道题」→ 题目 + 例子 → 写代码（Tab 插四个空格）→ 在沙箱里跑测试 → 每条测试过没过、提示或解题思路
    ├── hooks/
    │   └── use-learn-session.ts ✅   Learn 标签的状态和动作：现在在哪一层、总览、题型设置；开一轮 / 接着做 / 练一节 / 离开；地址带来的 ?quiz= / ?report= 也在这里开一轮
    └── utils/
        ├── scope.ts          ✅      练习范围（Scope）：一节 / 一份文档 / 混合 / 报告怎么拼，接着做时的范围，收获页的「下一步」，一节出自哪（有单元测试）
        └── text.ts           ✅      章节编号、按钮文字（Continue · 2/10、Try again）（有单元测试）；出处原文去掉 Markdown 符号用 @askfolio/core/citations 的 plainQuote
                                     软状态、Next up、没做完的一轮这些规则手机端也用，在 packages/core/src/learn/
packages/core/src/locales/                    ✅      界面文案（网页和手机 App 共用）：en/（基准）和 zh/，按功能分文件；packages/core/src/i18n.ts 选语言，apps/web 的 lib/i18n-server.ts 的 getT() 给服务端用
apps/web/src/app/(site)/                      ✅      普通页面（首页、知识库、登录、设置、出错页）：布局套上站点外壳（components/layout/site-chrome.tsx：顶栏 + 内容区 + 页脚）
apps/web/src/app/(site)/blog/                 ✅      博客（2026-11-29，不用登录）：列表页 + 文章页 blog/[slug]（结尾一块 App Store 按钮和网页版入口，带 canonical 和给搜索引擎的结构化数据）。文章是 apps/web/content/blog/<网址名>.md（开头三行 title / description / date，日期在今天之后的不显示，_ 开头是草稿），features/blog/ 读文件（posts.ts）和解析文件头（frontmatter.ts + 测试）；正文用 components/markdown 的 article 样式（站内链接本页打开，只显示 /assets/blog/ 下的配图）。部署时文章要打进服务端的包：next.config.ts 的 outputFileTracingIncludes。写文章的步骤见 docs/release/blog.md
apps/web/src/app/sitemap.ts、robots.ts       ✅      /sitemap.xml（公开页面 + 每篇文章）和 /robots.txt（登录后的页面不收录）；正式地址 SITE_URL 在 lib/site.ts
apps/web/src/app/(site)/docs/                 ✅      文档站（2026-11-30）：/docs 目录页 + /docs/<slug> 一页（左边目录 SideNav、上一页 / 下一页），不用登录；正文在 content/docs/<语言>/*.md（en 是全集，zh 有同名文件就用中文的），
                                                     文件头和规则在 features/docs/meta.ts（纯函数 + 测试：分组、排序、按后端开关藏页、填 {{MCP_URL}}），读文件在 features/docs/pages.ts；文件头的通用拆分在 lib/frontmatter.ts（博客共用）。怎么写一页见 docs/release/docs-site.md
apps/web/src/app/(site)/privacy|terms|support/ ✅     隐私政策、用户协议、帮助与支持：不用登录（App Store Connect 填的就是这三个网址，手机「我的」也链过来）；排版在 features/legal/，文案在 locales 的 legal.ts（写的是代码实际的做法，代码改了要跟着改）；
                                                     联系邮箱在 @askfolio/core/contact（手机也用），更新日期在 lib/contact.ts；页脚最下面一行链到这三页。设置页「个人资料」最下面是注销账号（features/settings/components/delete-account.tsx）
apps/web/src/app/(viewer)/                    ✅ D8  单独看文档的页面 /documents/{id}：没有站点外壳，只有中间的文档，周围深色
                                                     分组名带括号，不出现在网址里；404 页（app/not-found.tsx）必须在根目录，自己套 SiteChrome
apps/web/src/app/api/kb/[id]/ask/             ✅ D4  流式响应用 Route Handler 转发，而不是 Server Action
apps/web/src/app/api/learn/rounds/[id]/events/ ✅      （2026-11-29）自适应一轮的准备推送：和提问一样原样转发 SSE
apps/web/src/app/desktop/                     ✅ D14 桌面端登录的交接（Route Handler）：sign-in（系统浏览器里发起 GitHub / Google 登录）→ handoff（问后端要一次性登录码，和桌面 App 的 PKCE 绑定，跳回它在本机开的端口）→ exchange（桌面窗口里拿码 + verifier 去后端兑换出用户，写会话）
apps/web/src/app/(site)/kb/[id]/graph/        ✅      知识点图谱页。组件在 features/knowledge-base/components/concept-map/：concept-map.tsx（状态、生成按钮、各领域标题和摘要；第二版 MapView = 画布 + 说明卡，第一版退回时 legacy-diagram.tsx）、knowledge-map.tsx 的 KnowledgeMap（画布：状态、镜头、拖动缩放、Esc、右上角「图 / 卡片」切换）、map-layers.tsx（一层层 SVG：星团的树和联系、卡片和标签、点、名字、横竖折线）、map-details.tsx（说明卡：领域介绍 / 知识点 / 联系的证据，浮在图的右侧）、colors.ts。排版全是纯函数：三端共用的（星团、几何、哪些联系要画、名字放哪、镜头）在 packages/core/src/concept-map/；只有网页用的在 features/knowledge-base/utils/concept-map/（有测试 layout.test.ts）：zoom.ts（图模式领域视图：这一团放大、邻居排右边一列）、cards.ts（卡片模式：全图一圈领域卡片、领域视图的卡片和标签、横竖折线的走法）、names.ts（标哪些名字、每个名字试哪几个位置）、camera.ts（镜头放进说明卡左边的地方）；坐标只在浏览器里算。生成中每 3 秒刷新一次页面（lib/use-polling.ts）。点说明卡里的文档或出处不离开图谱，地址带 ?doc=（和高亮区间）在右侧抽屉里打开（routes.graphDocument，和知识库页同一个 DocumentDrawer）
apps/web/src/app/(site)/kb/[id]/report/       ✅      学习报告页（桌面 App 里同一页）：最近一份 + 生成 / 重新生成；「下一步」旁边的「按这份报告练一轮」（D20，去 Learn 标签 ?report=）；组件在 features/learn/components/report/；不是 App 用户时整页换成解锁说明（learn-locked.tsx，Learn 标签也用它），生成报告的 Server Action 和 Learn 的其他动作一起在 features/learn/actions.ts
apps/web/src/lib/auth/avatar.ts               ✅      后端的头像 → 会话里的一个字符串（图片地址 / /api/me/avatar?v=3 / 没有 = null）；components/ui/avatar.tsx 照它画，没有图片或加载失败画默认头像（浅灰圆底 + 浅紫色带表情的 Folio）
apps/web/src/app/api/me/avatar/               ✅      转发自己上传的头像图片（浏览器不直接连后端）
apps/web/src/components/illustrations/star.tsx ✅    （2026-12-02）星星（大号带表情 / 小号）和「已掌握」的奖章；形状在 @askfolio/core/star-art（手机同一份）
apps/web/src/features/settings/components/star-balance.tsx ✅ 开着星星时设置页「模型和用量」里代替「免费回答」那张卡
apps/web/src/components/layout/stars-chip.tsx ✅  星星快用完时顶栏的小胶囊（网页顶栏 / 桌面紫色顶栏，Server Component，点了去「模型和用量」）
apps/web/src/app/api/milestone-card/          ✅      （2026-12-02）里程碑分享卡 PNG（next/og）：后端签名的网址，验过签名再画，不用登录；插画 art.ts 由手机端 `pnpm gen:art` 生成，字体放在旁边 fonts/
apps/web/src/lib/auth/desktop.ts              ✅ D14 桌面端登录交接的说明和检查：只允许跳回 127.0.0.1、code_challenge 的格式（和手机 App 同一套后端一次性码）
apps/web/src/app/mobile/                      ✅ D15 手机 App 的 GitHub / Google 登录交接：sign-in（系统浏览器里发起登录）→ handoff（问后端要一次性登录码，跳回 askfolio://auth）
apps/web/src/lib/auth/mobile.ts               ✅ D15 回跳地址只认 askfolio://（开发时多认 Expo Go 的 exp://）、code_challenge 的格式
apps/web/src/app/tokens.css + tokens.test.ts  ✅      网页的颜色：由 @askfolio/tokens 生成（pnpm gen:tokens），globals.css 引入它、自己不写颜色值；测试检查生成的文件是不是最新的

apps/mobile/                                  🌱 D16 Expo 手机 App（iOS + 安卓），直接调后端；怎么跑见 apps/mobile/README.md
├── app/                                            页面（Expo Router）：_layout.tsx 字体 + 开屏 + 按登录状态分组（Stack.Protected）；index.tsx 只分流（已登录 → 学习；没登录 → 介绍或登录页）；
│                                                   ai-consent.tsx（登录后第一次进 App：用 AI 前征得同意，同意记在本机，见 src/features/consent/ai-consent.tsx）、about-you.tsx（关于你：C1 Folio 换装身份贴纸卡 + 细分 + B1 圆底图标用途胶囊；同意 AI 之后还没回答就自动打开（src/features/about-you/bridge.tsx），?edit=1 从偏好页进来改；零件在 src/features/about-you/parts.tsx，偏好页的卡片 card.tsx）、welcome.tsx（三页介绍，第一次没登录时看）、login.tsx（登录；进过一次以后没登录就直接到这）、phone.tsx（手机号）、new-library.tsx（新建知识库：只填名字等，建好跳到知识库标签再上传）、edit-library.tsx（知识库设置：改名字和描述，和新建同一张表单）、learn-doc/[id].tsx（一份文档的学习页：进度、下一节、章节目录，点一节看章节详情；和看原文的 document/[id].tsx 是两页）、model.tsx（模型和用量，最下面是模型参数）、preferences.tsx（偏好：「我的」→ Preferences 进来，最上面「关于你」一张卡，再分 Ask（回答长度）和 Learn（题型、每轮题数；追问开关第一版先不显示，后端开关 features.follow_up_switch）两段，最下面一张卡片进记忆页，和网页设置页的 Preferences 同一套接口）、memory.tsx（记忆：Folio 记得的事，开关、现在整理、按类别列出，能改能删，和网页设置页的 Memory 同一套接口）、practice.tsx（做题：一轮默认 10 道，题型和题数按学习设置，D18）、report.tsx（学习报告）、more.tsx（更多练法：学习页右下角的方块点进来，现在只有知识点图谱能点，模拟卷 / 编程练习写「即将推出」）、graph/index.tsx + graph/[area].tsx（知识点图谱：全图 = 白卡里的小星团 + 两列领域方块，领域页 = 介绍、知识点标签、每条联系一张白卡，点了从底部升起出处；生成只在网页上）、graph/map.tsx（全屏地图：点小星团进来，双指缩放和拖动用自带的 PanResponder，越放大写得越细，点团名进联系图）、graph/cluster.tsx（一团的联系图：放射树在上、关系名一条带子、有联系的别的领域的知识点排在下面；点关系名看出处）、document/[id].tsx（文档详情：预览 / 索引文本，和网页文档抽屉同一套；PDF 在 iOS 上直接显示，拍照的看原照片；切换旁边「练习」；从回答 / 讲解的出处点进来带 from / to，引用的那几段框成卡片并高亮 features/source/cited-indexed.tsx：Markdown / Word / 纯文本默认停在排好版的预览，PDF / 拍照默认停在索引文本，以前单独的 source.tsx 合进来了）、photos.tsx（拍照上传：扫描 / 从相册选 → 一页一页认字 → 逐页对照照片改 → 放进知识库）、share.tsx（从别的 App 分享进来 / 用其他应用打开的文件：放进哪个知识库 → 上传）、+native-intent.ts（系统打开 App 时给的地址先过一遍：分享扩展的地址、file:// / content:// 都改成 /share）、scan.tsx + qr/[id].tsx（扫码登录网页：四个标签页右上角的扫码图标进扫码页，扫到或用 iPhone 相机扫 askfolio://qr/<id> 都进确认页）；
├── assets/icon.png + icon.svg                      App 图标（1024×1024，svg 是源文件）
├── app.json、eas.json、locales/                    App 的配置（iPhone + iPad 竖屏、加密声明、版本号、开发语言英文，第一版只声明英文；locales/zh-Hans.json 是中文的权限说明，先不挂进 app.json，恢复中文时加回）；EAS 打包的三套配置（development / preview / production），线上地址在 EAS 的环境变量里，见 docs/release/checklist.md
├── design/                                         D17 的设计稿截图（「学习笔记本 + Folio」，2026-11-19）；已被 2026-11-20 的「彩色方块 + Folio 陪你学」取代，规则见样式规范 12.5
├── src/art/                                        D17 网页插画的数据（web-art.json，scripts/gen-art.mjs 生成，pnpm gen:art）+ art.tsx 照着画，零件能动
├── src/features/                                   app-config/（后端 GET /app/config 给的最低版本和功能开关：打开时问、回到前台隔 30 分钟再问，问不到当成不拦；update-required.tsx 版本太旧时盖住所有页面的「请更新」整屏）、splash（开屏：三张随机挑一张）、welcome/（intro-art.tsx 介绍页三张出血大图 + 登录页头图，只给这两处用；seen.ts 看过介绍的本机记录）、graph/（知识点图谱：store.ts 每个知识库一份图谱数据、几个图谱页共用，点进去的页面存着就直接用、没有才取；parts.tsx 领域颜色、文档色块、知识点胶囊、联系卡；mini-map.tsx 小星团（core 的 starLayout 缩进手机宽度）；link-sheet.tsx 一条联系的抽屉；map-layout.ts 全屏地图在某个镜头下画什么（适配屏幕、团名、名字）、cluster-layout.ts 一团的联系图怎么排（树、关系名带子、下面的知识点），都是纯函数，测试在 layout.test.ts；pan-zoom.ts 双指缩放和拖动的换算 + 测试，use-pan-zoom.ts 接手势的 hook）、home/（home-model.ts：学习页紫色大方块，规则是 core 的 learnHero；有到期的复习卡片时大方块先是复习，app/review.tsx 是复习页）、learn/（store.ts 学习模块自己的数据：每个知识库一份学习总览（和图谱一样用 api/keyed-store.ts），useLearnLibrary 按知识库取、已就绪文档数变了重新取；summary.ts 一个知识库的学习概况 + 测试；section-sheet.tsx 章节详情抽屉、question-types.tsx 题型的四张卡片（偏好页用）+ 学习页大方块右上角去偏好页的小圆钮）、ask/（提问的状态机 use-ask.ts、markdown.ts 回答排版 + 测试、answer.tsx 回答正文和出处胶囊（提问页和历史共用）、history.tsx 问答历史抽屉）、libraries/（web-import-sheet.tsx 从网页导入的底部抽屉（知识库标签「扫描页面」下面那一行进来，2026-11-27）；library-form.tsx 知识库表单，新建和设置共用；doc-actions.tsx 文档的删除和重试 + 失败提示卡片；store.ts 四个标签页共用的知识库数据：知识库 + 文档（文件名、大小、上传和索引状态），**不含学习数据**，取一次大家用，上传 / 新建后 reloadLibraries；boundaries.test.ts 守依赖方向：这个目录不引用 features/learn、@askfolio/core/learn 和学习接口（学习模块可以引用这里，反过来不行）；use-current.ts 三个标签页共用的当前知识库、建议问题、处理中的轮询；upload.ts 选文件 + 上传；current.ts 共用的当前知识库）、documents/（pdf-view.tsx 文档详情里直接显示 PDF：iOS 用 WebView 带令牌取原文件，安卓和显示不了时退回「打开 PDF」；preview.ts 把原文件下载到本机交给系统预览）、learn/documents-list.tsx（学习标签的「学习进度」：进度圆环 + 数字）、libraries/library-card.tsx（知识库标签上当前知识库的一张卡：名字、简介、几份文档、「···」编辑 / 删除）、photos/（capture.ts 拍照 + 相册 + 统一成 JPEG；page-camera.tsx 自己的拍书页相机（按快门才拍、连拍、缩略图点掉，2026-11-27 换掉系统文档扫描：iOS 上画面一稳就自动拍）；pages.ts 一页一页送去识别的小队列，pages-model.ts 状态和规则 + 测试）、share/（incoming.ts：从别的 App 进来、等着上传的文件，传完或取消删掉临时副本）、source/（原文查看：切段落、引用框哪几段的规则在 @askfolio/core/source-blocks（和网页共用），format.ts 段落里的 Markdown 排成格式且记着原文位置，都有测试；cited-indexed.tsx 带引用卡片的正文）、practice/（三种题型 + 共用零件：紫色题卡、批改是对话；adaptive.tsx 从学习报告开的自适应一轮：目标小卡条、Folio 说一句、讲解卡、在想下一题；celebrate.tsx 全对通关的整屏彩蛋，动图在 assets/celebrate/；milestone.tsx（开着星星时标题上面「+20 颗星星」） 里程碑的整屏庆祝：分享卡放大当主角，下载 PNG 交给系统分享）、stars/（星星，features.stars：store.ts 余额几页共用、花了星星的地方 refreshStars；tile.tsx「我的」最上面的方块；sheet.tsx 星星抽屉 + 用完时「星星在休息」；intro.tsx 第一次见到的介绍；top-chip.tsx 快用完时右上角的小胶囊（四个标签页都有，经 ui/header-slot.tsx 放进头部）；iap.ts App 内购买（expo-iap / StoreKit 2：买成了把交易交给后端，后端成功才 finishTransaction，没处理完的下次打开重放）；加油包页面是 app/packs.tsx）、review/（请用户在 App Store 评分：rule.ts 什么时候问（一轮全对、或累计做完第 3 轮；每个版本最多一次）+ 测试，prompt.ts 记数和弹系统的评分弹窗，1.0.1 起）
├── src/api/client.ts                               调后端的唯一出口：带访问令牌，收到 4010502 续一次再重发；和网页共用的接口封装从 @askfolio/core/api/endpoints 取，这里只剩手机自己的和多做一步的（改资料通知页面、注销清令牌）
├── e2e/ + playwright.config.ts                     端到端测试：在网页预览上用 Playwright 跑主流程（知识库和文档、新建、开关、请更新、练一轮），`pnpm test:e2e`；原生部分（相机、分享进来）还按真机清单
├── src/api/use-load.ts、keyed-store.ts              取数据的两种方式：页面自己取一份（useLoad：没取到给「再试一次」，换了参数清掉旧的、只认最后一次请求）；几个页面共用、按知识库 id 存的（createKeyedStore：同一个 id 同时只有一个请求，再取失败留着旧数据，有测试）
├── src/api/tokens.ts                               令牌管理：续期同一时间只有一个（single-flight）+ 单元测试
├── src/crash.ts                                    崩溃上报（Sentry）：只在正式包里、配了 EXPO_PUBLIC_SENTRY_DSN 才开，只带用户 id
├── src/auth/                                       刷新令牌存系统安全存储；GitHub / Google（系统浏览器 + PKCE）；Apple
└── src/ui/、src/theme.ts、src/i18n.tsx              按钮 / 输入框 / 文字 / 头像 / star.tsx（星星和「已掌握」奖章）/ blocks.tsx（2026-11-20 新风格的零件：彩色方块、紫色题卡、和网页一样的对话气泡、原文引用、状态胶囊、文件图块）/ load-state.tsx（数据还没到：转圈 / 没取到 +「再试一次」）/ marks.tsx（分段进度条、默认头像）/ round-button.tsx（返回 / 关闭的圆形按钮，所有页面共用）/ screen.tsx（一整页的外壳）/ doc-row.tsx（文档列表的一行 + 上传和索引的状态胶囊 StatusPill）/ tab-header.tsx + library-picker.tsx + header-button.tsx（标签页头部：左边标题 + 当前知识库，右边图标按钮，扫码固定在最右）/ sheet.tsx（底部抽屉，换知识库和问答历史共用；`footer` 把表单的按钮固定在底部、内容滚动）/ tokens.test.ts（样式档位守门：间距、圆角、字号行高、图标大小、透明度、按下、边框只能用 theme.ts 的档位，扫源码拦住写死的数字）/ theme-button.tsx（头部扫码旁边的浅色 / 深色切换）/ divider.tsx（卡片里的分隔线，左右和内容对齐）/ menu-sheet.tsx（一个对象的几项操作，从底部抽屉里选：知识库的编辑 / 删除）/ segmented.tsx（分段按钮，选中的白色小胶囊滑过去；文档详情的预览 / 索引文本，模型设置的温度用撑满一行的 fill）/ on-tile.tsx（彩色方块上的颜色：方块两种模式都是浅色的粉彩，上面的字、按钮、插画用浅色模式的值）/ swipe-row.tsx（左滑露出删除）/ confirm-sheet.tsx（删除这类操作的确认）/ tab-icons.tsx（标签栏图标）/ motion.tsx（全 App 共用的动效：时长和曲线、页面转场 transition、切标签 tabTransition、内容的出现 / 更换 / 增删 Appear · Swap · Reveal · Item · Layout（Reanimated 布局动画）、开屏淡出 Fader、弹层出现消失 usePresence）；
                                                    颜色来自 @askfolio/tokens（打开时按系统选浅色 / 深色），圆角只用 theme.ts 的 radius 几档，iPad 上内容居中成一栏（theme.ts 的 column）；文案来自 @askfolio/core（locales 的 mobile.ts）；界面语言跟系统，「我的」里改过就记在本机

packages/core/（@askfolio/core）              ✅ D15 三端共用的逻辑层，TypeScript 源码直接给 Next / Metro 编译（不依赖 React / Next / React Native）
├── src/api/                                        后端生成的类型（pnpm gen:api 写到这里）+ 常用数据形状 + ApiError / errorMessage（错误码 → 文案）
├── src/locales/、src/i18n.ts                       中英文案、选语言
├── src/math.ts                                      回答里的 LaTeX 公式 → 普通文字（CO₂、→、²），网页和手机的回答排版都先过一遍（有单元测试）
├── src/offsets.ts                                  后端的字符区间（Python 码点）→ JS 下标（网页高亮出处、手机看原文共用）+ 测试
├── src/source-blocks.ts                            看原文时把规范文本切成段落（标题、``` 代码块各自成段），引用的区间框住哪几段、在哪一节（网页的文档查看器和手机的文档详情共用）+ 测试
├── src/format.ts                                   日期（固定东八区）、大小、单复数、网址的站点名 urlHost + 测试
├── src/formats.ts                                  上传的规则（网页和手机共用）：接受哪些文件格式、单个文件多大（4 MB）、每人一共能存多少（MAX_DOCUMENTS_PER_USER 30 份 / MAX_PAGES_PER_USER 约 1,500 页，照着后端 core/config.py 的默认值写，后端改了要跟着改）
├── src/concept-map/                                知识点图谱三端共用的数据规则和排版（见上面「共享包」那一行）
├── eslint.config.mjs                               lint 守「不依赖 React / Next / Expo / React Native / Electron」（依赖都装在仓库根，import 了也能编译过，只能靠 lint 拦）；tsconfig 不带浏览器类型（window、localStorage 在手机上没有）
└── src/learn/model.ts                              Learn 的规则（软状态、Next up、状态的依据）+ model.test.ts
packages/tokens/（@askfolio/tokens）          ✅ D15 颜色（浅色 / 深色，每个颜色的用途写在旁边），三端只有这一份：手机直接用，网页的 CSS 由 src/css.ts 生成。圆角、阴影两端档位不同，各写各的
apps/web/src/lib/sentry.ts                    ✅      网页错误上报的配置（2026-11-29）：只在线上、配了 NEXT_PUBLIC_SENTRY_DSN 才开，不带个人信息、不做性能追踪；src/instrumentation.ts（服务端：Node 和 Edge 启动时开，onRequestError 报服务端异常）和 src/instrumentation-client.ts（浏览器）都用它；app/(site)/error.tsx 把页面级的错误也报上去
apps/web/src/lib/desktop.ts                   ✅ D14 桌面 App 注入的 window.askfolioDesktop 的类型；登录按钮在桌面窗口里改走系统浏览器
apps/web/src/lib/desktop-server.ts            ✅ D14 服务端从 User-Agent 认出桌面窗口（和平台），选桌面外壳
apps/web/src/components/layout/desktop-chrome.tsx  ✅ D14 桌面外壳：紫色顶栏（能拖动窗口；语言、主题、设置、头像、退出）+ 侧栏框 + 自己滚动的白色工作区；app/(site)/layout.tsx 按平台选它或 SiteChrome
apps/web/src/features/knowledge-base/components/desktop-nav.tsx  ✅ D14 侧栏：搜索框（输入即筛选，⌘K 聚焦）+ 知识库列表（文件夹插画两行）+ 底部新建角
apps/desktop/                                 ✅ D14 桌面端（Electron 外壳，窗口里加载网页；设计见 docs/ideas/platform/multi-platform.md）
├── src/main.ts                                      主进程：只开一个实例、站外链接交给系统浏览器、接收网页的登录请求
├── src/preload.ts                                   网页和桌面 App 之间的桥（contextBridge 只暴露 signIn）
├── src/sign-in.ts                                   在 127.0.0.1 上临时开端口，打开系统浏览器登录，生成 PKCE 的 verifier，核对 state 后拿到后端发的一次性登录码
├── src/window-state.ts                              记住窗口大小和位置
├── src/config.ts                                    加载哪个网址（package.json 的 askfolio.url，环境变量 ASKFOLIO_URL 可覆盖）
└── e2e/                                             Playwright 启动真的 Electron：窗口、桌面桥、站外链接、整条登录交接
```

✅ = 已完成　🌱 = 新文件　🌿 = 现有文件加厚

### 枝叶怎么长：七条规律

1. **新功能 = 一个业务模块（`app/modules/<名字>/`）：router + service + repository + schemas，要给别的模块用的再加 api.py。**
   接口层负责翻译，服务层负责规则，存储层负责持久化。路由只调 service，不直接碰 repository。
   别的模块只能 import 你的 `api.py` 和 `schemas.py`；每个集合只归一个模块。删除时要连带清理的，在 `api.py` 写一个「按知识库 / 按文档删除」，到 `main.py` 登记（`core/cleanup.py`）。`uv run lint-imports` 会检查。

2. **涉及知识库的操作，先选权限：** 读用 `require_readable`，写用 `require_owned`（都在 `knowledge_bases/service.py`）。
   不要在别处再写一遍「查知识库 → 不存在就 404」。新接口记得在 `tests/test_visibility.py` 的权限矩阵里加一行；`tests/test_access_sweep.py`（2026-11-27）会自动列出所有带 id 的接口，用 B 的身份拿 A 的 id 逐个调，全部要 404（不需要归属检查的接口要写进它的白名单并写明原因）。

3. **新的后台任务 = 在 `documents/jobs/repository.py` 的 `JobKind` 加一个类型，再在 worker 的 handler 表里注册一个函数。**
   `documents/jobs/worker.py` 的 `DEFAULT_HANDLERS = {INDEX_JOB: index_document}`，按 `job.kind` 分发。
   处理函数只负责算并返回结果，文档状态由 worker 在带围栏的收尾之后写。
   下线一种任务类型时，从 `JobKind` 里删掉即可：`claim` 只领还登记着的类型，库里残留的旧任务不会被领走。
   D5、D6 的索引流水线都是在加厚 `index_document` 这个 handler，队列和 worker 循环本身不用改。

4. **新接口接到前端 = 后端改完 → `pnpm gen:api` → 两端都用就加进 `packages/core/src/api/endpoints.ts`（只写一遍），只有一端用就加进那一端的 `client.ts`。**
   类型自动跟上，字段对不上的话编译直接报错；新增的错误码要在 `packages/core/src/api/errors.ts` 的 `MESSAGES` 里补文案，否则同样编译失败。
   错误判断一律用 `isApiError(e, ErrorCode.X)`，页面取数用 `loadPage()`。

5. **新界面先找基础组件，再按目录规则放文件。** `components/ui/` 里有 Button、Dialog、ConfirmDialog、Alert、EmptyState、BackLink、Card / `panelClasses`、Toast 等，
   清单和用法在样式规范第 11 节。新组件放哪见下面的「前端目录规则」。

6. **唯一新增的一层是 `llm/`（第 6 层，外部依赖）。**
   它和存储层平级：服务层通过它调用模型，就像通过 repository 访问数据库一样，不在业务代码里直接使用 SDK 或 HTTP 客户端。

7. **前端：网页和手机只各自维护界面，数据和业务规则放 `packages/core`（2026-12-02 定）。**
   分三层：数据形状（接口类型、错误码，`core/api`，自动生成）→ 业务规则（什么时候显示什么、怎么排序分组、比例和阈值、下一步给什么：`core` 里的纯函数，带单元测试）→ 界面（组件、样式、动画、平台能力，各端一份）。
   组件里要写条件判断、排序、算比例之前，先看 core 有没有；没有就加到 core（写测试），两端都调它。只有一端用、但另一端以后也会有的规则（比如「今天要复习」），也先放 core。
   取数据和页面状态（加载中、重试）暂时各写各的：网页多在服务端取、手机在组件里用 hook，写法不同。

### 前端目录规则（`apps/web/src/`）

```
src/
├── middleware.ts      Next.js 只认项目根目录或 src/ 下的这个文件
├── app/               只放路由：page / layout / route。取数 + 组装，不写组件
├── features/          按功能分组，每个功能目录里按文件类型再分一层（参考 bulletproof-react）：
│   │                 actions.ts   Server Action（写操作），一个功能一个，留在根目录
│   │                 components/  组件（.tsx）
│   │                 hooks/       自定义 Hook（use-*.ts）
│   │                 utils/       纯逻辑、规则、常量（不含 JSX），单元测试放在被测文件旁边
│   │                 没有的类型就不建对应的子目录；功能内部互相导入用相对路径
│   ├── knowledge-base/   卡片、表单、设置 / 删除、新建入口
│   ├── documents/        列表、上传、删除、状态汇总、上传规则、文档查看器
│   ├── ask/              问答面板 + 流式状态机
│   ├── settings/         设置页
│   ├── learn/            学习链路（Learn 标签）
│   └── home/             首页的演示卡片
├── components/        跨功能共享、有 JSX 的组件
│   ├── ui/               基础组件，和业务无关（只认样子，不认知识库、文档这些概念；比如状态胶囊 Pill 只管形状，颜色由用的地方给）
│   ├── cards/            library-card.tsx：知识库卡片 KnowledgeBaseCard（示例想法、首页的公共知识库、没有学习数据的知识库共用；知识库和公共知识库两个功能都用，所以放在这里）
│   ├── markdown/         Markdown 渲染和引用（回答 + 文档预览共用）：source-chip.tsx（来源文档胶囊：引用序号 + 文件名，问答、首页演示、Learn 收获页共用）、markdown.tsx（react-markdown + remark-gfm，不渲染原始 HTML；传 cite 时 [n] 变成引用角标，代码里的不动）、syntax.ts（纯处理：[n] 引用的识别、流式时按块切分，有单元测试）、code-highlight.tsx（语法高亮，按需下载）、prism-setup.ts（补 bash / java / prisma）
│   ├── layout/           顶栏、页脚、字标（滚动条用原生的细滚动条，样式在 globals.css）；kb-nav.tsx：知识库页换标签不回服务器（KbTabLink 跨标签链接，useTabActive 告诉面板自己是否正被看着）
│   │                 locale-provider.tsx / locale-toggle.tsx：界面语言（中 / 英），cookie 记住选择，useT() 取文案
│   │                 features-provider.tsx：客户端组件读功能开关 useFeatures()（根布局在服务端取好传下来）
│   └── auth/             登录弹窗、登录按钮
└── lib/               没有 JSX 的通用逻辑
    ├── api/              API 客户端（client.ts：和手机共用的接口封装从 @askfolio/core/api/endpoints 取，这里只剩网页自己的）、页面取数（load-page.ts）；接口类型 / 错误码是生成的，在 packages/core/src/api/
    ├── features.ts       界面开关 getFeatures()：问后端 GET /app/config 的 features（每个服务端实例最多 60 秒问一次，问不到当成全关）；所有开关都在后端，改开关不用重新部署网页
    ├── auth/             Auth.js 配置、会话、跳转检查、登录 / 退出的 Server Action；desktop.ts / mobile.ts 桌面和手机 App 的登录交接
    ├── routes.ts         站内所有路径
    ├── sse.ts            流式回答的解析
    ├── file-types.ts     文件格式 → 扩展名、图块颜色
    ├── action-result.ts  Server Action 的返回形状 ActionResult 和 attempt()（把后端的错误变成 { ok: false, error: { code… } }）
    ├── use-polling.ts    usePolling：每隔一段时间做一件事（问状态、刷新、秒表），上一次做完才等下一次（有单元测试）
    ├── features.ts       功能开关；kb-tab.ts 知识库页的标签（有单元测试）；theme.ts 主题；i18n-server.ts 服务端取文案
    └── desktop.ts / desktop-server.ts  桌面 App 的桥的类型 / 从 User-Agent 认出桌面窗口
    （日期、大小、单复数的格式化在 packages/core/src/format.ts）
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
cd apps/desktop && pnpm dev                                   # 可选：桌面端窗口（加载 :3001）
```

后端配置默认按线上处理：本地的 `services/api/.env` 必须写 `ASKFOLIO_ENVIRONMENT=development`，否则没设 `ASKFOLIO_INTERNAL_API_KEY`，或者没有 embedding 的 key，都会拒绝启动。
开发环境下不设这个密钥，后端也就不检查；本地和线上是两个独立的数据库。
开发环境可以不配 embedding 的 key：文档照常切块，只是不算向量，检索什么也找不到；线上必须有（没有的话文档显示 ready，却永远检索不到，用户看不出问题）。
问答需要平台的 LLM key（`ASKFOLIO_LLM_PROVIDER` / `ASKFOLIO_LLM_MODEL` / `ASKFOLIO_LLM_API_KEY`，换服务商只改这三个），或者在设置页填自己的 key；登录需要 `apps/web/.env.local` 里的 `AUTH_*`（见 `docs/learning/backend/auth.md`）。

**改完代码的检查**（看退出码，不要接 `| tail`，管道会吞掉失败）：

```bash
cd services/api && uv run pytest && uv run mypy app && uv run ruff check .
cd apps/web && pnpm typecheck && pnpm lint && pnpm test   # test: vitest, 只测纯函数 (*.test.ts 和被测文件放在一起)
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

详细步骤与排错见 `docs/log/day03.md` 第三部分（3.1 一步步部署、3.2 线上排查流程）；登录的 OAuth 配置见 `docs/learning/backend/auth.md`。

---

## 六、跟着代码走两条流程（学习路径）

按编号顺序打开文件读就行。每一步写的是「文件 → 函数：这一步做什么」。前端路径相对 `apps/web/src/`，后端路径相对 `services/api/app/`。原理先看 [`docs/learning/rag/rag.md`](./learning/rag/rag.md)。

### 流程 1 · 上传一份文档，直到它能被检索（链路 A）

**前端：把文件交给后端**

1. `features/documents/components/upload-form.tsx` → `UploadForm`：`<form action={formAction}>`，选文件或拖文件进来都提交这个表单。
2. `features/documents/actions.ts` → `uploadDocumentAction`：Server Action，在 Next.js 服务端执行。可预期的错误（类型不对、太大、重复）返回给表单，用 Toast 显示。
3. `lib/api/client.ts` → `uploadDocument`：把文件装进 `FormData`，`POST /knowledge-bases/{kb_id}/documents`。`onRequest` 给每个请求加上 `X-User-Id`（当前登录用户）和 `X-Internal-Key`。

**后端：收下文件，排一个任务**

4. `documents/router.py` → `upload_document`：HTTP 入口。`deps.py` 的 `CurrentUserId` 取出当前用户（网页：`X-User-Id`；手机 App：访问令牌）。
5. `documents/services/documents.py` → `upload`：
   - `require_owned`：检查知识库属于这个用户。
   - 检查类型和大小，算 sha256。同一个文件已经传过就直接返回已有的文档。
   - `blobs.store().save` 存原文件（`documents/repositories/blobs.py`），`doc_repo.insert` 建文档记录（状态 `pending`）。
   - `job_repo.enqueue(INDEX_JOB)`：往任务队列里排一个索引任务。到这里请求就返回了，用户看到 Queued。

**后台 worker：真正的索引**

6. `main.py` → `lifespan`：服务启动时用 `asyncio.create_task` 把 `worker.run_forever` 放进事件循环，和 API 跑在同一个进程里。
7. `documents/jobs/worker.py` → `run_forever` → `run_once`：
   - `job_repo.claim`：领一个排队中的任务（带租约，防止两个 worker 抢同一个）。
   - `doc_repo.set_status(..., "processing")`。
   - 按任务类型从 `DEFAULT_HANDLERS` 找到处理函数 `index_document`，运行期间定时续租（`_run_with_heartbeat`）。
8. `documents/index/services/indexing.py` → `index_document`：链路 A 的主干，下面 9–14 步都由它依次调用。开头先确认文档还在、原文件还在，不在就是永久错误（不重试）。
9. `rag/parser/__init__.py` → `parse_isolated` → `parse`：原始文件 → 规范文本（md / txt 按 UTF-8 解码，pdf 逐页抽文字，docx 转 Markdown）。PDF / DOCX 在子进程里跑（`rag/parser/child.py`），超时就杀掉；读不出来转成永久错误。解析完先存进 `document_texts`（`documents/index/repositories/texts.py` 的 `save`），后面块的字符区间、查看页都基于这份文本。
10. `rag/splitter.py` → `split`：纯文本 → 父块（≤ 2000 token），每个父块内部再切子块（≤ 400 token）。上限来自 `config.py` 的 `chunk_parent_max_tokens` / `chunk_child_max_tokens`。内部：`_chunk_spans` = `_split`（第 1 步：按标题、空行、换行、句末、空格递归切开，保证不超上限）→ `_pack`（第 2 步：贪心合并，装回接近上限）→ `_trim`（去掉首尾空白）。一个块都没有（只有空白）= 永久错误。
11. `documents/index/repositories/chunks.py` → `replace_for_document`：父块写进 `parent_chunks`，子块写进 `child_chunks`（还没有向量）。按「文档 + 序号」覆盖写，重跑结果一样（幂等）。
12. 算向量（没配 embedding 的 key 就跳过：文档照常 ready，只是检索不到）：
    - `llm/embeddings.py` → `get_embedder`：按配置建好 `OpenAICompatEmbedder`（默认 Gemini `gemini-embedding-001`，768 维）。
    - 上下文标签（`config.py` 的 `chunk_context_headers`，现在关着：评测里单独打开时难题略差）：打开时用 `rag/headers.py` 的 `headings` / `path_at` / `with_header` 在子块前面拼上「文件名 > 各级标题」再算向量，存进库的块不变。
    - `embed(texts, patient=True)` → `_embed_batch`：分批调用 `embeddings.create`。被限流时等一等再算（后台任务不着急）。`normalize` 把每个向量缩放成长度 1，之后点积就等于余弦相似度。
    - `documents/index/repositories/chunks.py` → `set_embeddings`：向量按子块的序号依次写回。
13. `documents/index/services/indexing.py` → `index_sections`（Learn 和 Ask 用，不影响检索）：
    - `documents/index/services/sectioning.py` → `split_document`：整篇切成 5–12 节。有标题按标题分，不调模型；没标题用平台的模型分，模型用不了就均匀分。存进 `document_sections`。
    - `documents/index/services/suggestions.py` → `generate`：用这几节做骨架让模型出建议问题，再用检索验证，存进 `document_suggestions`。失败不影响文档。
14. 写完再查一次文档还在不在：用户可能在索引期间删了它。已经删了就把刚写的块、文本、节、建议问题都删掉，按永久错误结束。最后返回统计（字数、父块数、子块数）。`index_document` 自己**不写** ready。
15. 回到 `documents/jobs/worker.py` → `run_once`：先 `job_repo.mark_succeeded`（带围栏：确认这次领取还有效），成功了才 `doc_repo.set_status(..., "ready")`，附带统计。永久错误直接标成 `failed`；其他错误按 `backoff` 排下一次重试，次数用完也标成 `failed`。

**前端：看到状态变化**

16. `features/documents/components/auto-refresh.tsx` → `AutoRefresh`：有文档还没处理完时，每 2 秒（`lib/use-polling.ts` 的 `usePolling`）请求一次很轻的状态接口（`routes.api.documentStatus`，只回一个「各文档状态的指纹」）；指纹变了（有文档处理完或失败了）才 `router.refresh()` 重新渲染页面，列表从 Queued → Processing → Ready。

### 流程 2 · 提一个问题，流式拿到带出处的回答（链路 B）

**前端：发出问题**

1. `features/ask/components/composer.tsx` → `Composer`：Enter 提交（中文输入法选词时不提交），调用 `onSubmit(question)`。
2. `features/ask/components/ask-panel.tsx` → `AskPanel`：把 `onSubmit` 接到 `useAskStream(kbId).ask`。
3. `features/ask/hooks/use-ask-stream.ts` → `ask`：`fetch` `POST /api/kb/{id}/ask`（打到 Next.js 自己的路由），带上 `AbortController` 的 `signal`，用于停止。

**Next.js：只做转发**

4. `app/api/kb/[id]/ask/route.ts` → `POST`：校验问题非空，调用 `askStream`，把拿到的流原样放进 `Response` 返回，头里加 `text/event-stream`、`no-transform`、`X-Accel-Buffering: no`。浏览器断开时 `request.signal` 会一路传下去。
5. `lib/api/client.ts` → `askStream`：`POST /knowledge-bases/{kb_id}/ask`，`parseAs: "stream"`，不解析响应体，直接拿到 `ReadableStream`。

**后端：检查 → 检索 → 选模型 → 生成**

6. `ask/router.py` → `ask`：HTTP 入口，调用 `ask_service.start_answer`，把它返回的事件流交给 `_to_sse` 编码，用 `EventStreamResponse`（继承 `StreamingResponse`）返回。
7. `ask/services/ask.py` → `start_answer`：链路 B 的主干，下面 8–13 步都在这里。
   - `require_owned`、`_require_ready_documents`：知识库是你的、至少有一份 ready 的文档。不满足就抛错，返回 404 / 409 的 JSON，这时流还没开始。
8. `documents/services/retrieval.py` → `retrieve`：**问题变成向量、找到原文**：
   - 先查缓存（2026-11-29，共享状态 `core/kv`）：键是「主人 + 知识库 + 内容版本号（`index/repositories/versions.py`）+ 检索配置的哈希 + 问题的哈希」，命中就直接返回下面整套的结果。没命中才往下走，走完存 6 小时
   - `embed_query`：问题的向量也先查缓存（按向量模型 + 文字哈希，存 float32 二进制）；没有才 `embeddings.get_embedder().embed([question])`：和流程 1 第 12 步同一个模型。这里没传 `patient`，被限流就直接报忙，不让用户干等。
   - `chunk_repo.search_local` 或 `search_atlas`（由 `ASKFOLIO_VECTOR_SEARCH` 决定）：只在这个知识库、这个用户的子块里找最相近的 8 个（`retrieval_top_k`）。
   - 丢掉相似度 < 0.60（`retrieval_min_score`）的；问题里的标识符（错误码、配置名）在知识库里原样出现时不看阈值（`rag/keyword.identifiers` + `chunk_repo.mentions_any`，D8）。
   - （D8，默认关）混合检索 `chunk_repo.search_keyword` + `rag/fusion.rrf`；重排 `llm/rerank.py`。排序的纯函数在 `rag/ranking.py`。
   - `chunk_repo.get_parents`：取出命中子块所在的父块。
   - `rag/composer.py` → `compose`：换成父块 → 去重 → 按 8000 token 预算挑 → 按原文排序 → 合并相邻 → 编号。
   - 返回 `Context`：`sources`（编号 → 文档、字符区间）和 `texts`（原文）。
9. `settings/services/llm_access.py` → `acquire`：**选用谁的 key**：用户自己的 key（`_user_lease`），或者平台的 key（先扣一次免费额度 `quota_repo.try_consume`）。返回 `Lease`，里面的 `gateway` 就是这次要用的 LLM。
10. **LLM 网关层**（`llm/`，只有这一层 import 模型 SDK）：
    - `llm/__init__.py` → `get_llm`（平台的 key）或 `build_gateway`（用户的 key）：按服务商选择具体实现。平台的网关外面套着全局闸门 `llm/gate.py` 的 `GatedGateway`：先排队拿名额，回答写完（或出错、用户断开）再还。
    - `llm/chat/base.py` → `LLMGateway`：统一接口 `stream(system, messages, options)`，产出 `TextDelta`（一段文字）和最后一个 `Completion`（停止原因、token 用量；调用方再用 `llm/timing.py` 的 `timed()` 补上哪一步和耗时）。类型定义在 `llm/types.py`。
    - `llm/chat/anthropic.py` → `AnthropicGateway.stream`：`messages.stream(...)`，把 `text_stream` 的每一段翻译成 `TextDelta`。系统提示词带 `cache_control`（提示词缓存）；用量换算成「输入总数 + 其中命中缓存的」。
    - `llm/chat/openai.py` → `OpenAIGateway.stream`：`chat.completions.create(stream=True)`，把每个 chunk 的 `delta.content` 翻译成 `TextDelta`。兼容 OpenAI 协议的服务商（Gemini 等）都走它。
    - 服务商列表在 `llm/providers.py`。
11. 回到 `ask/services/ask.py` → `start_answer`：
    - `build_system_prompt`：`SYSTEM_PROMPT`（只依据资料、标 [n]、找不到就说）加上用户的回答偏好。
    - `build_user_message`：`<documents>[1] …[2] …</documents>` 加上问题。
    - `lease.gateway.stream(...)` 得到事件流，先 `anext` 拿到第一块。模型一开始就报错时，这里还能返回正常的错误状态码，并退回扣掉的免费次数（`llm_access.refund`）。
12. `ask/services/ask.py` → `_forward`：
    - 先产出 `Sources`，再逐个转发 `TextDelta`。
    - 收到 `Completion` 时记用量（`llm_access.record_usage`：写 `llm_usage`，平台 key 的还加进当天的 token 总量）和问答历史（`history_repo.record`，连同来源）。
    - `StreamPace` 记录出字节奏，结束时打一行日志。
13. `ask/router.py` → `_to_sse`：**把事件编码成 SSE**：`Sources` → `event: sources`，`TextDelta` → `event: delta`，`Completion` → `event: done`。生成中途出错 → `event: error`（这时状态码已经是 200，只能放在流里）。`_sse` 负责拼出 `event: …\ndata: …\n\n`。

**前端：读流、显示**

14. `lib/sse.ts` → `readSse`：`res.body` → `TextDecoderStream`（字节 → 文字）→ `SseParserStream`（文字 → 事件），逐个产出 `{ event, data }`。
15. `features/ask/hooks/use-ask-stream.ts` → `ask` 的 `for await` 循环：
    - `sources` → `setSources`
    - `delta` → `setAnswer(prev + text)`
    - `done` → 结束
    - `error` → 按错误码提示
    - 循环走完却没收到 `done` / `error` → 连接中途断了
    - `stream-pace.ts`：开发环境下统计收字节奏，和后端的 `StreamPace` 对照，判断卡顿出在哪一层。
16. `features/ask/hooks/use-typewriter.ts` → `useTypewriter`：把一块块到达的文字匀速「打」出来，每帧露出几个字。速度由共享包 `@askfolio/core/playback` → `playbackSpeed` 算（欠得越多吐得越快；手机端 `features/ask/use-typewriter.ts` 用同一个）。
17. `features/ask/components/exchange.tsx` → `Exchange` / `AnswerText`：生成中用 `StreamingMarkdown`，完成后用 `Markdown` 渲染（`components/markdown/markdown.tsx`）。`remarkCitations`（`components/markdown/syntax.ts`）把正文里的 `[n]` 交给 `cite`。
18. `features/ask/components/citations.tsx`：
    - `CitationMark`：`[n]` 变成角标，链接到 `?doc=…&from=…&to=…`。
    - `CitedSources`：回答下面列出真正被引用的来源。
19. `features/documents/components/viewers/`：文档抽屉按格式选一个查看器（`viewerFor`），Markdown / 纯文本在排好版的 Preview 里把 `from`–`to` 碰到的段落框进卡片（`cited-preview.tsx`），Word / PDF 在规范文本里用 `<mark>` 高亮（`text-view.tsx` 的 `TextView`），都滚动到那里；PDF 还会用 `pages` 查出这段在原文件第几页。
