# Research Agent 手动回归评测

本文说明 Askfolio 如何通过 GitHub Actions 手动运行真实 Research Agent，并检查检索证据、工具轨迹和 Agent 决策。它与自动 CI、RAG 检索评测是不同的工作流。

## 1. 评测边界

| 流程 | 是否运行真实 Research Agent | 是否调用模型 | 主要目的 |
|---|---:|---:|---|
| 单元测试 / CI | 否 | 否，使用 fake model | 验证代码契约和确定性评分器 |
| RAG Retrieval Eval | 否 | Embedding（可能命中缓存） | 检查检索排序与文档命中 |
| Research Agent Regression Eval | 是 | LLM + Embedding（缓存未命中时） | 检查 Agent 多步研究、证据池和工具行为 |
| `--answers` / `--judge` | 是 | 额外调用回答模型 / Judge | 评估最终答案和语义质量 |

本 Workflow 只运行 Research Agent 和确定性评估器，不启用 `--answers` 或 `--judge`。因此它不会评估最终自然语言答案的正确性。

## 2. 数据集

数据集位于 `services/api/eval/agent/`：

- `questions.jsonl`：10 条固定 Baseline，覆盖跨文档研究、单文档定位、概念比较、错误处理、认证、异步任务重试、SSE 等场景，并带有文档、工具策略和事实 / 原文区间标注。当前这 10 条均为可回答样本；无答案 / 拒答场景尚未加入 Baseline。
- `bad_cases.json`：真实问题经脱敏、复现、根因分析和人工复核后的回归注册表。当前为空，不使用虚构案例。
- `dataset.py`：按 `baseline`、`bad_cases`、`all` 选择样本；样本顺序稳定，`max_samples` 取前 N 条。

数据集不是唯一工具调用路径的脚本。只要不同工具路径能得到充分证据且符合样本约束，都应被允许。

## 3. 指标定义

### 3.1 轨迹质量（Trajectory）

| 指标 | 计算口径 | 说明 |
|---|---|---|
| Success Rate | 成功样本数 / 总样本数 | 成功要求找到全部预期文档且未触发工具上限；拒答样本要求证据池为空 |
| Efficient Rate | 高效率样本数 / 总样本数 | 成功、工具数不超过样本预算、无工具错误、无重复调用 |
| Document Recall | 命中文档标注数 / 全部 expected_docs 标注数 | Micro average；不对每题召回率简单平均 |
| Average Tool Calls | 全部工具调用尝试数 / 样本数 | 包含被拦截的重复调用 |
| Tool Error Rate | 非重复分发尝试中的工具错误数 / 非重复分发尝试数 | 包含未知工具名；重复调用不算真正分发 |
| Repeat Call Rate | 被识别为重复的调用数 / 全部工具调用尝试数 | 用于观察无效循环 |
| Limit Rate | 触发工具预算上限的样本数 / 总样本数 | 预算上限默认由 Agent 自身约束，样本也可设置更严格的 max_tools 评分目标 |

失败分类包括无工具调用、工具错误、循环、达到上限、漏掉预期文档和拒答样本出现意外证据。

### 3.2 决策质量（Decision）

| 指标 | 计算口径 | 边界 |
|---|---|---|
| Tool Policy Compliance | 符合 allowed_tools 的已评样本数 / 已评样本数 | 样本级可接受工具集合，不代表全局最优 |
| Tool Policy Call Rate | 允许的工具调用数 / 全部已评工具调用数 | 不要求唯一工具路径 |
| Argument Schema Validity | Pydantic Schema 校验有效数 / 可校验调用数 | 不代表 doc_id 等资源在业务上下文中有效 |
| Stop Decision Accuracy | 自然结束且证据满足要求的样本数 / 可评估的自然结束样本数 | 预算耗尽和模型异常不进入分母；是基于证据覆盖的代理指标 |

没有标注 `allowed_tools` 的样本不进入工具策略符合率分母。未知工具名不进入参数 Schema 有效率分母，但会作为非重复分发尝试参与工具错误率统计。

### 3.3 证据质量（Evidence）

| 指标 | 计算口径 | 边界 |
|---|---|---|
| Supporting Document Coverage | 至少命中一份 supporting_docs 的事实数 / 已标注事实数 | 文档级代理指标，不证明内容蕴含事实 |
| Evidence Span Coverage | 完整覆盖 supporting_spans 的事实数 / 提供原文区间标注的事实数 | 检查同一文档的字符区间包含关系，不证明语义蕴含 |

未标注原文区间的事实不进入 Evidence Span Coverage 分母。

### 3.4 可选答案指标（不由本 Workflow 运行）

现有运行器支持显式 `--answers` 和 `--judge`：

- Citation Reference Validity：答案引用编号有效次数 / 全部引用编号次数。
- Citation Coverage：至少含一个有效引用的正文段落 / 列表项数 ÷ 全部正文段落 / 列表项数。
- LLM Judge：Correctness、Completeness、Faithfulness、Citation Accuracy 分别按 1–5 分评估。

引用结构正确不代表引用语义支持论断；Judge 未经人工校准，不应作为绝对真值或直接合成为单一总分。启用这些模式会额外调用模型并产生费用。

## 4. 手动触发 GitHub Actions

Workflow 文件：`.github/workflows/research-agent-eval.yml`。

### 配置 Secrets

在 GitHub 仓库 Settings → Secrets and variables → Actions → Repository secrets 中配置：

- `AGENT_EVAL_LLM_API_KEY`：Research Agent 使用的模型 Provider API Key。
- `AGENT_EVAL_EMBEDDING_API_KEY`：Embedding Provider API Key。若 LLM 与 Embedding 使用同一 Provider，可不单独设置，Workflow 会回退使用 LLM Key。

可选 Repository variables：

- `AGENT_EVAL_LLM_PROVIDER`、`AGENT_EVAL_LLM_MODEL`
- `AGENT_EVAL_EMBEDDING_PROVIDER`、`AGENT_EVAL_EMBEDDING_MODEL`

默认配置为 Anthropic `claude-sonnet-5-5` 和 Gemini `gemini-embedding-001`。若使用不同 Provider，必须分别设置对应 Key。密钥只通过 Actions Secrets 注入环境变量，不写入仓库。

### 启动步骤

1. 打开仓库 **Actions**。
2. 选择 **Research Agent Regression Eval**。
3. 点击 **Run workflow**，选择要运行的分支。
4. 选择数据集：`baseline`、`bad_cases` 或 `all`。
5. 设置 `max_samples`（1–20，默认 3）。
6. 确认运行。该 Workflow 只有 `workflow_dispatch`，不会随普通 Push 或 PR 自动运行。 GitHub 只允许对默认分支中已存在的 `workflow_dispatch` Workflow 进行手动派发；因此当前 PR #33 仍是 Draft 且未合并时，可以先审查和验证这份 Workflow，但 Actions 页面上的手动运行入口要等它进入默认分支后才能使用。触发时仍可在 Run workflow 中选择要评测的分支。

注意：运行真实 Agent 会调用 LLM；构建测试知识库时还可能调用 Embedding。Embedding 缓存可以减少重复调用，但首次运行或语料 / 模型变化后仍可能产生费用。样本数越多，模型调用成本和运行时间通常越高。

## 5. 报告与 Artifact

运行器将报告写入 `services/api/artifacts/research-agent-eval/`：

```text
research-agent-eval/
├── summary.json
├── baseline.json       # summary.json 的兼容副本
├── report.md
└── cases/
    ├── a1.json
    └── a2.json
```

- `summary.json`：聚合指标、数据集 / 模型 / Commit / Workflow Run 元数据，以及每个 Case 文件索引。
- `report.md`：适合直接阅读的总体指标和逐题表格。
- `cases/*.json`：单题评分、Evidence 事实覆盖详情和 Agent 工具轨迹。

每完成一个样本就写入该 Case 文件；即使后续样本失败，Workflow 的 `always()` Artifact 步骤仍会尽力上传已经生成的文件。Artifact 保留 14 天。

## 6. 回归结果的使用原则

第一阶段只积累可比较的基线，不设置未经观察验证的硬阈值。比较不同提交时，至少同时核对：

- 数据集版本和样本数；
- 模型 Provider / Model 与 Embedding Provider / Model；
- 语料和检索配置；
- 成功率、文档召回、证据覆盖、工具错误、重复调用和预算上限；
- 失败样本的具体轨迹，而不只看总体百分比。

只有在同一数据集、模型和配置下积累足够稳定的历史结果后，才考虑将部分指标设为回归门槛。该 Workflow 当前不自动评论 PR，也不修改仓库基线文件。
