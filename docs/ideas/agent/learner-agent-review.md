# 回看清单：会记住你的学习 Agent（六项）

> 2026-11-25 整理。六项的设计和「做了什么」在 [`learner-agent.md`](./learner-agent.md)，这里只列**怎么回看、怎么在本地试、要你做什么**。
> 用法：有时间就挑一项，按「读 → 看 → 试 → 做」走一遍，做完的勾上。顺序建议从第 1 项往下（后面的会用到前面的）。
> 💰 = 会调真模型或外部服务，花钱（每处标了大概的量）。

---

## 开始之前（一次就好）

- [ ] 本地起环境：仓库根目录 `./scripts/dev.sh`（MongoDB + API :8000 + 网页 :3001）
- [ ] `services/api/.env` 里有平台模型的 key（`ASKFOLIO_LLM_API_KEY`）：第 2、3、4 项的「整理 / 生成」要用
- [ ] 准备一个**有几份文档**的知识库（问答、记忆、图谱用）；第 5 项另外要一份**编程资料**（比如一篇 Python 教程的 Markdown）
- [ ] 注意：复习、编程题属于 Learn，网页版只给「在手机 App 里登录过」的账号。页面提示要用 App 解锁时，用 App 登录一次，或者用开发环境的 e2e 账号

---

## 第 1 项 · 上下文工程（多轮对话）

**读**
- [ ] `docs/learning/ai/context-engineering.md`（全篇，约 15 分钟）：重点是第二部分「追问为什么卡在检索那一步」和第三部分「压缩」

**看**
- [ ] 截图 `img/learner-agent-multi-turn.png`：追问时上一问一答留在上面，回答上方显示「按『…』查找」
- [ ] 代码：`services/api/app/modules/ask/services/conversation.py`（改写、压缩、历史预算，文件开头有整体说明）

**试**（💰 每问一次模型调用，追问多一次改写）
- [ ] 知识库页 → 问答：先问一个问题，再追问「那它的……呢？」，看回答上方的「按『…』查找」改写得对不对
- [ ] 连着问 7 问以上，看回答是否还接得上（第 7 问开始会压缩旧的轮次）
- [ ] 点「新对话」，再追问，确认它不再记得前面的

**做**
- [ ] 觉得改写或压缩的效果不对，记下例子告诉我（要补多轮评测题再调）

---

## 第 2 项 · 记忆

**读**
- [ ] `docs/learning/agent/memory.md`：重点是第三部分「什么时候写」（热路径 vs 后台整理）和第六部分「用户看得见、改得了」

**看**
- [ ] 截图 `img/learner-agent-memory-settings.png`：设置页「记忆」
- [ ] 代码：`services/api/app/modules/memory/service.py`（整理和读取）、`memory/prompts.py`（整理的提示词：只记反复出现的、不记敏感信息）

**试**（💰 每次「现在整理」一次模型调用）
- [ ] 在一个知识库里练一两轮（故意答错同一类题两次），再问几个问题
- [ ] 设置 →「记忆」→「现在整理」，看记下了什么、准不准；改一条、删一条
- [ ] 再去问答问一个问题，看回答有没有照记忆调整（比如记了「喜欢先看例子」）
- [ ] 关掉记忆开关，确认问答不再用它

**做**
- [x] ~~上线时设记忆的定时整理~~：记忆整理已经并进每日后台 Agent（见下面第 3 项的 `ASKFOLIO_DAILY_AGENT`），不用单独设

---

## 第 3 项 · 后台 Agent + FSRS 间隔重复

**读**
- [ ] `docs/learning/learn/spaced-repetition.md`：重点是第二部分 FSRS 的三个变量
- [ ] `docs/learning/agent/background-agents.md`：重点是第三部分「每一步记进度：幂等 + 断点续跑」

**看**
- [ ] 截图 `img/learner-agent-today-card.png`（首页「今天」）、`img/learner-agent-review-choice.png`（复习页）
- [ ] 代码：`services/api/app/modules/learn/review/schedule.py`（FSRS 怎么排期，很短）、`services/api/app/modules/agenda/service.py`（每天三步）

**试**（复习本身不花钱；💰 首页「刷新」会整理一次记忆 + 写一句提醒）
- [ ] 在 Learn 里练一轮（答错一两道）
- [ ] 等 1–10 分钟（答错的 1 分钟后到期，答对的 10 分钟后），回首页看「今天」卡片
- [ ] 点知识库的按钮进复习页：选择题自动评分，闪卡自评；看「下次复习：…」的间隔
- [ ] 首页「今天」点「刷新」，看后台 Agent 写的那句提醒

**做**
- [ ] 上线时设 `ASKFOLIO_DAILY_AGENT=true`（每天自动跑三步）
- [ ] 想清楚要不要手机推送（要做 App 的推送注册，现在只在首页显示）

---

## 第 4 项 · GraphRAG（知识点图谱）

**读**
- [ ] `docs/learning/rag/graphrag.md`：重点是第一部分「普通 RAG 答不好的两类问题」和第二部分「建图四步」

**看**
- [ ] 截图 `img/learner-agent-concept-map.png`
- [ ] 代码：`services/api/app/modules/knowledge_graph/`（抽取 → 合并 → 标签传播分组 → 摘要）、`services/api/app/modules/tools/knowledge_graph.py`（智能体的两个工具）

**试**（💰 生成一次：每批几节一次调用 + 最多 8 组摘要；一份二三十节的资料大约十几次调用）
- [ ] 知识库标题旁「知识点图谱」→「生成」，等一两分钟
- [ ] 看概念抽得准不准、分组合不合理；点几个概念看关系和出处
- [ ] 去问答问「这些资料讲了哪些主题？」或「A 和 B 是什么关系？」，展开「查找过程」，看智能体有没有用「看知识点图谱里的主题」

**做**
- [ ] 概念图的样子（布局、颜色、大小）是我定的，你看过觉得不合适就告诉我
- [ ] 中英文同一个概念（「优惠券」和「Coupon」）会是两个点，要不要做更强的合并

---

## 第 5 项 · 沙箱（编程题自动判分）

**读**
- [ ] `docs/learning/agent/sandbox.md`：重点是第二部分「隔离的五个层级」和第四部分「用沙箱判编程题」

**看**
- [ ] 截图 `img/learner-agent-coding.png`
- [ ] 代码：`services/api/app/sandbox/`（一个接口、两种实现）、`services/api/app/modules/learn/coding/harness.py`（判题脚本）

**试**（💰 出一道题一次模型调用；判题在本机沙箱里跑，不花钱）
- [ ] 上传一份编程资料，知识库标题旁「编程题」→「出一道题」
- [ ] 故意写错交一次，看哪条没过和提示；改对再交
- [ ] 试一下死循环（`while True: pass`），看会不会超时停下

**做**
- [ ] 注册 E2B（e2b.dev，有免费额度），在 `services/api/.env` 设 `ASKFOLIO_SANDBOX=e2b` 和 `ASKFOLIO_E2B_API_KEY`，重新出一道题、交一次，确认真的连上了
- [ ] 上线前定每人每天能运行几次（E2B 按用量计费）

---

## 第 6 项 · 可观测 + 轨迹评测

**读**
- [ ] `docs/learning/agent/observability.md`：重点是第二部分「一条轨迹长什么样」和第三部分第 4 节「流式回答怎么接上父子关系」
- [ ] `docs/learning/rag/eval.md` 第八部分「智能体的评测」

**看**
- [ ] 代码：`services/api/app/core/tracing.py`（打点和内容开关）、`services/api/eval/agent/trajectory.py`（打分和失败归因，纯函数）

**试**
- [ ] 不花钱的先试：`services/api/.env` 设 `ASKFOLIO_TRACING=console`，重启 API，问一个问题，在 API 的终端里看 span 输出
- [ ] 注册 Langfuse 云端（免费），设 `ASKFOLIO_TRACING=langfuse` 和两个 key，再问几个问题（包括一个复杂的），去 Langfuse 里一步步点开轨迹
- [ ] 💰 跑一次智能体评测（8 道题，每题约 3–6 次模型调用）：`cd services/api && uv run python -m eval.agent.run`，看 `eval/agent/report.md` 里的成功率和失败分布

**做**
- [ ] 线上要不要开追踪、选哪个区（Langfuse 有欧洲和美国两个区）。线上默认不记内容，确认你认可这个默认

---

## 都看完以后

- [ ] 用真模型把各项的质量问题记下来（改写、记忆、图谱、出题），我们一项项调
- [ ] 决定哪些要做手机端（现在六项里记忆页手机也有了，其余的只有网页）
- [ ] 知识库标题旁的入口已经有 7 个，要不要收进一个「学习工具」菜单（先出两三个方案截图给你挑）
