# 想法总索引

> 按 [`docs/interview/ai-roadmap.md`](../interview/ai-roadmap.md) 的分层归类：层号越小越基础，**从下往上补**。和 AI 能力无关的放 `product/`（产品体验）和 `infra/`（基础设施、上线）。**完全做完的挪进 `done/`**；第一版做完、还有没做的部分的，留在原来的目录。
> 新想法先登记在这里，再放进对应的目录。分类看「这篇主要在补哪种能力」，不看「它属于哪个功能」：自适应辅导是学习功能，但补的是 Agent 能力，所以放 `4-agent/`。
> 状态：🟡 做了一部分 / 设计中　⬜ 没做

## 第 2 层 · RAG（`2-rag/`）

- ⬜ [检索调优清单](2-rag/retrieval-tuning.md)：评过的和还能试的检索手段（改写问题、`task_type`、换模型、专用重排……），每项单独开、单独评

## 第 3 层 · 编排（`3-workflow/`）

- 暂无（学习链路的 LangGraph 设计稿已做完，在 `done/`）

## 第 4 层 · Agent 核心（`4-agent/`）

- 🟡 [智能体式检索](4-agent/agentic-rag.md)：问答从「检索一次」变成「Agent 自己查」，含工具层的目录规划。**补齐顺序第 1 步，下一个要做的**

## 第 5 层 · 工程化（`5-engineering/`）

- 暂无。补齐顺序第 2 步「链路追踪 + 轨迹评测」的设计稿以后放这里

## 第 6 层 · 方向分支（`6-branches/`）

- ⬜ [MCP](6-branches/mcp.md)：把知识库开放给 Claude Code / Cursor。补齐顺序第 5 步

## 产品（`product/`）

- 🟡 [学习报告 · 语音作答](product/learning-report.md)：第一版已做；「提交后批改慢」还在待优化
- ⬜ [按样卷出题](product/exam-from-sample.md)：给一份样卷，按它的格式用自己的资料出一整套题
- ⬜ [分享链接](product/share-link.md)：把一个知识库分享给指定的人（代替收起来的「公开」）

## 基础设施（`infra/`）

- ⬜ [账号绑定](infra/account-linking.md)：同一个人的几种登录方式算一个账号
- ⬜ [大文件上传](infra/upload-storage.md)：浏览器直传存储桶，突破 4MB 上限
- ⬜ [上线前清单](infra/release.md)：账号、签名、发布渠道；App Store 先上国外区

## 已做完（`done/`）

- [学习链路的 LangGraph 主流程](done/learn-graph.md)（第 3 层）：动手前的设计稿，现在的实现以 `docs/learn-loop.md` 为准
- [学习链路](done/learning-loop.md)（产品）：基于文档知识库的学习助手，产品形态
- [多端：桌面端和手机端](done/multi-platform.md)（基础设施）
- [自适应辅导](done/adaptive-tutor.md)（第 4 层）：从学习报告进入、由模型决定下一步的一轮；网页、桌面、手机都已做

## 补齐顺序（Agent 方向）

和 `ai-roadmap.md` 第三部分一致：

1. 智能体式检索（`4-agent/`）
2. 链路追踪 + 轨迹评测（`5-engineering/`，待写）
3. 长期记忆 + 人工审批（`4-agent/`，待写）
4. 多 Agent（`4-agent/`，待写）
5. MCP 服务端（`6-branches/`）
6. 代码智能（`6-branches/`，可选，待写）
