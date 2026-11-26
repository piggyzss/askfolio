# Askfolio —— AI 知识库与工作流平台

> 来源：`123.pdf`（AI 全栈 / 用增方向）
> 节奏：最初按 28 天 × 每天 2 小时规划。

> **2026-11-13 更新：实际执行已改为 10 天计划（2026-11-14 插入 LangGraph 两天后为 12 天），见 [`docs/architecture.md`](docs/architecture.md) 第三节，进度以那里为准。**
> 本文件里仍然有效的：第一节（项目定位、核心模块、用户旅程）、第四节（最终验收清单）。
> 已废弃、只作历史记录的：第三节的 28 天周期表，以及第五、六、七节里按 28 天编号的 Day（如 D15、D20）。第七节的部分决策后来也变了，比如 embedding 实际用的是 `gemini-embedding-001`（Day 6），以各天的 [`docs/log/`](docs/log/) 为准。
> 新方向的想法放在 [`docs/ideas/`](docs/ideas/)。

---

## 一、项目定位

**Askfolio**：面向独立开发者 / 小团队的「文档知识库 + AI 工作流」平台。

一句话价值：**上传资料 → 自动索引 → 带来源引用的问答 → 把重复的 AI 处理流程固化成可重跑的工作流。**

为什么选它（而不是再做一个聊天框 Demo）：
- 天然覆盖 JD 全部考点：数据建模 → 后端 API → 前端 → AI → 部署 → 埋点增长。
- 有真实的端到端用户旅程，才有漏斗可分析、有 A/B 实验可做。
- 异步任务（解析/切分/嵌入）天然需要状态机、重试、幂等 —— 这是后端面试的高分区。
- 可以把你过去的 BI 平台经验（指标、可视化、分群）迁移到「评估与成本看板」模块。

### 核心模块（7 个）

| # | 模块 | 覆盖的 JD 能力 |
|---|---|---|
| 1 | 认证与多租户隔离（user / workspace / kb） | Python 后端、权限、数据隔离 |
| 2 | 文档管理 + 异步索引任务 | MongoDB 建模、索引、任务状态机、幂等重试 |
| 3 | RAG 问答（流式 + 来源引用 + 拒答） | LLM 应用、检索质量、Prompt Injection 隔离 |
| 4 | 工作流 / 任务中心（进度、重试、历史） | 编排、失败恢复、人工介入（第一个具体形态：[学习链路](docs/ideas/learn/learning-loop.md)，最小版排在 Day 9–10） |
| 5 | 评估与可观测（评测集、延迟、Token 成本） | 质量度量、成本控制 |
| 6 | 增长埋点（PostHog 漏斗 + 一个 A/B 实验） | 用增方向加分项 |
| 7 | Agent 工程 Harness（规则、Hooks、CI、案例） | JD 明确要求的 Claude Code 深度使用 |

### 用户旅程与北极星指标

注册 → 创建知识库 → 上传文档 → **首次获得带引用的回答（Activation）** → 创建工作流 → 7 日留存

- Activation：注册后 24h 内完成一次「有引用、非拒答」的问答
- 关键漏斗：注册 → 建库 → 上传成功 → 首问 → 首次成功回答

---

## 二、技术栈与关键取舍

### 前端
| 选型 | 理由 / 面试说法 |
|---|---|
| Next.js 15 App Router + TypeScript strict | JD 核心；练 RSC / Server Actions / 缓存 / 鉴权边界 |
| Tailwind + shadcn/ui | 不在 UI 上花时间，把时间留给后端与 AI |
| TanStack Query（仅客户端交互区） | 明确「哪些数据走 RSC，哪些走客户端」的边界判断 |
| openapi-typescript + openapi-fetch | **JD 原文点名**：从 OpenAPI 生成 TS 客户端，保证前后端类型一致 |
| Vitest + Playwright | 单测 + 端到端，为 Agent 提供自动反馈信号 |

### 后端
| 选型 | 理由 / 面试说法 |
|---|---|
| Python 3.12 + FastAPI + Pydantic v2 | JD 核心（ASGI 异步框架） |
| Motor（原生异步驱动）而非 Beanie/ODM | ODM 会把建模和索引细节藏起来，第一轮学习要亲手写 |
| MongoDB Atlas（含 Vector Search） | 免费档就能做向量检索，**省掉一个独立向量库**，架构更简单 |
| uv + ruff + mypy | 依赖管理与质量门禁，同时是 Agent 的反馈工具 |
| pytest + pytest-asyncio + httpx AsyncClient | 接口级集成测试，测试库与开发库隔离 |
| 自建轻量任务队列（Mongo 作队列 + 乐观锁） | 比直接上 Celery 更能讲清幂等、租约、重试、死信；面试可对比取舍 |

### AI 层
| 选型 | 理由 |
|---|---|
| 自写 LLM 网关层（provider 抽象） | JD 要求「多模型 API 调用」；避免模型调用散落业务代码 |
| SSE 流式输出 | 断连、取消、超时、降级都要亲手处理一遍 |
| 混合检索（关键词 + 向量）+ Rerank + Query Rewrite | 对应面试题 C5「每一步解决什么问题」 |
| 自建 20–30 条评测集 | 对应面试题 C9「不能只看几个主观案例」 |

### 工程与增长
Docker Compose（本地 Mongo）· GitHub Actions（lint / type / test）· Vercel（前端）+ Railway 或 Fly.io（后端）+ Atlas（数据库）· Sentry（错误监控）· PostHog（埋点与实验）

### Agent Harness
`CLAUDE.md` 项目规则 · `.claude/hooks`（保存即格式化 / 提交前类型检查与测试）· MCP（只读 Mongo、PostHog）· `docs/devlog/` 记录 Plan→Implement→Test→Review→Fix 的真实案例

---

## 三、28 天周期表

> 已废弃：以 10 天计划为准，见 [`docs/architecture.md`](docs/architecture.md) 第三节。下面保留作历史记录。

每日 2 小时固定结构：
- **0–20 min** 复述昨日 + 今日概念（先自己讲，再查资料补）
- **20–90 min** 动手实现（核心逻辑自己写，脚手架交给 Agent）
- **90–105 min** 写当日学习日志 `docs/log/dayNN.md`
- **105–120 min** 让 Agent 做 code review，并把当日知识点转成面试问答写进 `docs/interview/`

> 每周最后一天（D7 / D14 / D21 / D28）是**整合日**：先不让 Agent 给完整实现，自己拆需求、设计接口与数据模型，再让它检查。

### 第 1 周 · 后端独立交付（产物：独立的任务管理 API —— 就是 JD 的现场编码题）

| Day | 交付物 | 今日知识点 | 复习 |
|---|---|---|---|
| 1 | 带类型的内存版 CRUD 服务，ruff + mypy 全绿 | uv 环境、类型标注、Pydantic v2 vs dataclass、异常体系、模块分层 | — |
| 2 | 并发抓取 + 超时重试小脚本 | async/await、事件循环、协程 vs 线程、TaskGroup/gather、取消与异常传播 | D1 类型标注 |
| 3 | `/tasks` CRUD（内存）+ 自动 OpenAPI 文档 | FastAPI 路由、请求/响应模型、依赖注入、lifespan、OpenAPI 生成 | D2 异步 |
| 4 | tasks 接入 MongoDB + 索引 + 分页 | 文档建模（嵌入 vs 引用）、Motor、复合索引字段顺序、explain、skip vs 游标分页 | D3 依赖注入 |
| 5 | 注册 / 登录 / JWT + 用户数据隔离 | 密码哈希、access/refresh token、`current_user` 依赖、越权防护、权限校验 | D4 建模与索引 |
| 6 | pytest 接口测试 + 统一错误响应 + 结构化日志 | pytest-asyncio、测试库隔离、异常处理器、幂等与唯一约束 | D5 鉴权 |
| 7 | **不看教程**独立重写整套任务管理 API | 整合 + 口头讲解（录音或写稿）：输入输出、数据模型、权限边界、测试策略 | 全周 |

**验收**：能完整解释每个接口的输入输出、数据模型、权限边界和测试策略。

### 第 2 周 · 全栈打通与上线（产物：Askfolio 可访问的线上骨架）

| Day | 交付物 | 今日知识点 | 复习 |
|---|---|---|---|
| 8 | Askfolio 仓库：后端分层（api/service/repo）+ 配置与密钥管理 + Docker Compose + CI 雏形 | pydantic-settings、12-Factor 配置、分层职责、GitHub Actions | D7 |
| 9 | user / workspace / kb / document / chunk / job / conversation 模型与索引 | 面向查询建模、反范式取舍、索引设计、集合初始化脚本 | D4 建模 |
| 10 | 登录页 + 知识库列表 + 文档列表（Next.js） | Server vs Client Components 边界、Suspense/Streaming、httpOnly cookie 会话 | Next.js App Router |
| 11 | openapi-typescript 生成 TS 客户端并全量接入 | 前后端类型契约、统一错误模型、Server Actions vs Route Handlers 取舍 | D3 OpenAPI |
| 12 | 加载/错误/空状态、乐观更新、幂等键防重复提交 | 缓存层次与 revalidate、错误边界、并发请求 | D10 RSC |
| 13 | 后端集成测试 + Playwright E2E（登录→建库→上传）+ CI 全绿 | 测试金字塔、E2E 稳定性、CI 反馈信号设计 | D6 测试 |
| 14 | **线上部署**：Vercel + Railway + Askfolio，Sentry 接入，冒烟通过 | 环境变量、CORS、健康检查、日志与错误监控、线上排查流程 | 全周 |

**验收**：能从页面操作一路追踪到 API、数据库写入和返回结果，并独立排查常见线上故障。

### 第 3 周 · AI 工程闭环（产物：可用的 RAG 问答 + 评估看板）

| Day | 交付物 | 今日知识点 | 复习 |
|---|---|---|---|
| 15 | LLM 网关层：provider 抽象 + 模型路由 + 用量记录 | 为什么模型调用不能散落业务代码、统一消息格式、超时预算 | D8 分层 |
| 16 | SSE 流式问答 + 重试退避 + 降级备用模型 | 流式协议、前端断连与取消、限流、错误提示分级 | D2 异步/超时 |
| 17 | 文档解析 → chunking → embedding → 向量索引（异步 job 管线） | chunk 策略与重叠、批量嵌入、向量索引、任务状态机与幂等 | D9 建模 |
| 18 | 混合检索 + Rerank + Query Rewrite，并用评测集对比效果 | 关键词与向量互补、重排序作用、top-k 调参、检索质量度量 | D17 |
| 19 | 带引用的回答 + 无答案拒答 + 权限过滤 | 引用 prompt 设计、结构化输出校验、Prompt Injection 与权限隔离 | D5 数据隔离 |
| 20 | 评估与成本看板：命中率 / 引用正确率 / P50-P95 延迟 / Token 成本 | 评测集构建、离线评估 vs 线上监控、成本归因 | BI 可视化经验 |
| 21 | **故障演练**：模型超时、限流、检索为空、流中断、工具失败 | 故障注入测试、降级策略、可恢复性设计 | 全周 |

**验收**：能完整讲解 RAG 流程，展示检索结果如何影响最终答案，并说明质量如何衡量。

### 第 4 周 · Agent 工程、增长与面试（产物：可演示的工程案例 + 面试材料）

| Day | 交付物 | 今日知识点 | 复习 |
|---|---|---|---|
| 22 | `CLAUDE.md` 项目规则 + 上下文工程约定 | 该读/不该读哪些文件、架构约束表达、权限与沙箱边界 | 项目全局 |
| 23 | 用 Plan→Implement→Test→Review→Fix 跑通一个真实需求（如文档批量删除 + 审计日志） | 任务拆分、修改范围控制、先 Plan 后改的时机 | D13 测试 |
| 24 | Hooks（格式化/类型检查/提交前测试）+ MCP 只读工具接入 | 自动反馈循环、凭证管理、不可信工具返回内容隔离 | D22 |
| 25 | 一个由 Agent 执行→测试失败→自主修复→验证通过的完整案例，并量化收益 | 收益度量（耗时、返工量、缺陷率），何时该人工接管 | D23 |
| 26 | PostHog 接入：注册 / 建库 / 上传 / 首问 / 成功回答 事件 | 事件命名规范、用户属性、identify 与合并、隐私处理 | 埋点经验 |
| 27 | 漏斗 + 留存分析 + 设计并上线一个 A/B 实验 | Activation/Conversion/Retention 定义差异、实验分组、样本量与可信度 | D26 |
| 28 | **模拟面试**：A–E 五组题自答 + 15 分钟项目讲解 + 验收清单打分 | 技术取舍叙事、失败处理、度量方式 | 全部 |

**验收**：能演示一个完整开发案例，并讲清技术取舍、失败处理、验证方式和产品指标。

---

## 四、最终验收清单（来自 JD 分析原文，做过且能解释才算通过）

- [ ] 1. 不依赖教程独立实现一个 FastAPI CRUD 模块
- [ ] 2. 能解释 async/await、依赖注入、MongoDB 索引和数据隔离
- [ ] 3. 能从 Next.js 页面追踪到后端 API 与数据库
- [ ] 4. 能解释 RSC、Server Actions、缓存与鉴权的关键设计
- [ ] 5. 能完成一个有来源引用和错误处理的 RAG 功能
- [ ] 6. 能处理模型超时、流式中断、重试与成本统计
- [ ] 7. 能演示 Claude Code / Codex 完成真实任务并通过验证
- [ ] 8. 能解释项目规则、MCP、Hooks、测试反馈循环和权限控制
- [ ] 9. 能设计 PostHog 事件、漏斗指标和一项可验证的增长实验
- [ ] 10. 能独立部署项目，并排查线上配置、接口或数据库问题

## 五、面试题库覆盖（docs/interview/）

| 组 | 主题 | 题量 | 主要在哪几天攒素材 |
|---|---|---|---|
| A | React / Next.js / TypeScript | 8 + 6 | D10–D12 |
| B | Python / FastAPI / MongoDB | 12 + 1 现场编码 | D1–D7、D9 |
| C | LLM 应用与 AI 工作流 | 12 | D15–D21 |
| D | Claude Code / Codex 深度使用 | 12 | D22–D25 |
| E | 增长、数据分析与产品交付 | 10 | D26–D27 |

## 六、风险与应对

| 风险 | 应对 |
|---|---|
| 28×2h ≈ 56h 交付一个 AI 全栈产品偏紧 | UI 用 shadcn 现成组件；脚手架/样板代码交给 Agent；**核心逻辑（建模、鉴权、检索、任务状态机）必须自己写** |
| 学了就忘 | 每天日志固定含「我踩的坑 + 面试怎么问 + 自测三问」；每周整合日不许看教程 |
| 项目做大做不完 | 每周结束必须是**可运行、可演示**状态，宁可砍功能不砍闭环 |
| AI 成本 | 开发期用小模型 + 缓存 embedding；成本统计本身就是 D20 的交付物 |

---

## 七、决策记录（2026-10-21 确认）

| 决策点 | 结论 | 影响 |
|---|---|---|
| Python 水平 | 看得懂基础语法，独立开发经验少 | 按原计划，Day1–2 快速过类型标注与 async 心智模型，重点在 FastAPI 与 Mongo 建模 |
| 项目主题 | 通用 AI 知识库 + 工作流（Askfolio） | 数据源为用户上传的 PDF/MD/TXT；漏斗与 A/B 实验按注册→建库→上传→首问设计 |
| 生成模型 | 主答 `claude-sonnet-5`；批量/重排 `claude-haiku-4-5`；对照 `claude-opus-5` | LLM 网关层的模型路由有真实业务理由，Day15 实现 |
| Embedding | **Day17 再定**（Voyage / OpenAI / 本地 BGE-m3） | 需与 Atlas Vector Search 索引维度一起决定 |
| Rerank | **Day18 对比三种方案**，用 Day20 评测集裁决 | 本身就是交付物与面试素材 |
| 凭证管理 | `ant auth login` 存 profile，不散落 env var | Day15 再配置；第 1–2 周零模型成本 |

### 本机环境基线
`uv 0.11.15` · `node v26.10.0` · `pnpm 10.11.0` · `docker 29.3.1` · `git 2.53.0`
系统 Python 3.9.6（不使用，项目用 uv 管理的 3.12）

### 第 1 周练习项目
`services/taskapi/` —— 独立的任务管理 API 练习仓，不与 Askfolio 主仓混用。
Day1–2 为纯 Python（内存版），Day3 起接 FastAPI，Day4 起接 MongoDB，Day7 推倒重写一遍。
