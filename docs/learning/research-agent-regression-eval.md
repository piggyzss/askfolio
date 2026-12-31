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

- `questions.jsonl`：11 条固定 Baseline，包含 10 条可回答样本，以及 1 条无答案 / 拒答样本（2026 年世界杯信息不在评测语料中）。可回答样本带有文档、工具策略和事实 / 原文区间标注；拒答样本使用 `should_abstain: true` 和空 `expected_docs`。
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

### 3.3 拒答与提前停止（Abstention）

报告额外输出 `abstention` 专项统计：

| 指标 | 计算口径 | 能说明什么 |
|---|---|---|
| Correct Abstention Rate | 无答案样本中，自然结束且最终证据池为空的比例 | Agent 是否在没有证据时正确停止 |
| Abstentions With Evidence | 无答案样本中，最终证据池非空的数量 | 无答案问题是否错误地召回了证据 |
| Abstentions Not Completed | 无答案样本中，没有证据但未自然结束的数量 | 是否因工具上限或模型异常而未完成拒答 |
| Answerable Stop Evaluation Rate | 可回答样本中，自然结束并进入停止决策评估的数量 / 全部可回答样本数 | 有多少可回答样本真正评估了模型的自然停止行为；工具上限和模型异常不计入分子 |
| Skipped Stop Reasons | 未进入停止决策评估的可回答样本，按 stop_reason 分类计数 | 区分 tool_limit、model_error 等退出原因，解释评估覆盖率为何不足 |
| Premature Stop Rate | 已评估的可回答自然停止样本中，仍缺少预期文档的比例 | Agent 是否在证据不足时过早停止；不把工具上限和模型异常误算为模型主动停止 |

注意：这些指标只覆盖检索证据和 Agent 停止决策。**“已经拿到证据，但最终答案没有回答问题”属于答案生成质量**，不能从工具轨迹推断。当前默认 Workflow 不生成最终答案，因此不会报告这一项；需要显式启用答案生成和语义 Judge，并结合人工抽查。

### 3.4 证据质量（Evidence）

| 指标 | 计算口径 | 边界 |
|---|---|---|
| Supporting Document Coverage | 至少命中一份 supporting_docs 的事实数 / 已标注事实数 | 文档级代理指标，不证明内容蕴含事实 |
| Evidence Span Coverage | 完整覆盖 supporting_spans 的事实数 / 提供原文区间标注的事实数 | 检查同一文档的字符区间包含关系，不证明语义蕴含 |

未标注原文区间的事实不进入 Evidence Span Coverage 分母。

### 3.5 可选答案指标（不由本 Workflow 运行）

现有运行器支持显式 `--answers` 和 `--judge`：

- Citation Reference Validity：答案引用编号有效次数 / 全部引用编号次数。
- Citation Coverage：至少含一个有效引用的正文段落 / 列表项数 ÷ 全部正文段落 / 列表项数。
- LLM Judge：Correctness、Completeness、Faithfulness、Citation Accuracy 分别按 1–5 分评估。

引用结构正确不代表引用语义支持论断；Judge 未经人工校准，不应作为绝对真值或直接合成为单一总分。启用这些模式会额外调用模型并产生费用。

### 3.6 Judge 人工校准（独立于常规回归）

Judge 的四维分数目前只是试点评分，不能直接当作质量基线。正式使用前，需要抽样进行人工对照：

1. 先由人工阅读问题、参考答案、候选答案和 Evidence，按同一 Rubric 独立给四个维度打 1–5 分；尽量在看 Judge 分数前完成，减少锚定偏差。
2. 在获得人工评分后，再对同一批样本运行 `--judge`，从每题结果中取出四个维度分数。
3. 将一题一条记录写入 `services/api/eval/agent/judge_calibration.json` 的 `records` 数组。每条记录包含 `sample_id`、`human_scores` 和 `judge_scores`；两个分数字典都必须包含四个维度，取值为 1–5 的整数。
4. 运行确定性对照脚本：

```bash
cd services/api
uv run python -m eval.agent.calibration eval/agent/judge_calibration.json
```

脚本分别报告每个维度的 exact agreement、within-one agreement 和 mean absolute error，不合成为总分。样本不足或尚未填入人工 / Judge 评分时，不应声称 Judge 已校准。

当前模板的 `records` 为空：没有人工分数，也没有真实 Judge 运行结果。不要自行填入推测分数。首次校准建议先选少量覆盖不同问题类型的样本，由人工独立评分，再显式授权并运行 Judge；`--judge` 会生成答案并额外调用 Judge，产生模型费用。校准结果应连同 Judge 模型、Rubric 版本和样本 ID 一起保存。

## 4. 手动触发 GitHub Actions

Workflow 文件：`.github/workflows/research-agent-eval.yml`。

### 4.1 首次运行前：确认 Workflow 已进入默认分支

GitHub 的 `workflow_dispatch` 有一个容易忽略的限制：**Workflow 文件必须先存在于仓库默认分支**，Actions 页面才会显示可手动启动的入口。

因此，当前 PR 处于 Draft / 尚未合并时：
- 可以在 PR 中审查 Workflow 文件和代码；
- 不能指望从 Actions 页面直接启动这个尚未进入默认分支的 Workflow；
- 等 PR 经审查并进入默认分支后，再按下面步骤操作。启动时仍可在分支下拉框中选择要评测的代码分支。

### 4.2 配置模型凭据（只需配置一次）

进入 GitHub 仓库：

`Settings → Secrets and variables → Actions → Repository secrets → New repository secret`

添加：

| Secret 名称 | 用途 | 是否必需 |
|---|---|---|
| `AGENT_EVAL_LLM_API_KEY` | Research Agent 调用 LLM 的 API Key | 必需 |
| `AGENT_EVAL_EMBEDDING_API_KEY` | 构建评测知识库时调用 Embedding 的 API Key | 当 Embedding Provider 与 LLM Provider 不同时必需 |

如果两个 Provider 相同，可以只配置 LLM Key，Workflow 会将它回退用于 Embedding。若 Provider 不同，则必须分别配置各自兼容的 Key。

可选配置位于同一页面的 **Variables** 标签页（Repository variables）：

| Variable | 默认值 | 说明 |
|---|---|---|
| `AGENT_EVAL_LLM_PROVIDER` | `anthropic` | LLM Provider |
| `AGENT_EVAL_LLM_MODEL` | `claude-sonnet-5-5` | LLM 模型名 |
| `AGENT_EVAL_EMBEDDING_PROVIDER` | `gemini` | Embedding Provider |
| `AGENT_EVAL_EMBEDDING_MODEL` | `gemini-embedding-001` | Embedding 模型名 |

如果沿用默认 Provider，需要分别准备 Anthropic 和 Gemini 的 Key；如果使用同一个 Provider，则将两个 Provider Variable 设置成相同值，并确保该 Key 同时具备对应模型的调用权限。

**不要把 Key 写进代码、Workflow 文件或提交到 Git。** GitHub Actions 会在运行时将 Secrets 注入环境变量。修改 Secret 后无需改代码。

### 4.3 从 Actions 页面启动

1. 打开 GitHub 仓库主页：`https://github.com/piggyzss/askfolio`。
2. 点击顶部 **Actions**。
3. 在左侧 Workflow 列表中选择 **Research Agent Regression Eval**。
4. 点击右侧 **Run workflow**。
5. 在分支下拉框中选择要评测的分支。通常选择本次准备验证的功能分支；不要误选其他开发分支。
6. 设置两个输入项：

| 输入项 | 可选值 | 建议 |
|---|---|---|
| `dataset` | `baseline` / `bad_cases` / `all` | 首次先选 `baseline` |
| `max_samples` | 1–20，默认 3 | 首次用 3 条做小规模验证 |

7. 再次确认分支、数据集和样本数，然后点击 **Run workflow**。

建议的运行顺序：

- **第一次验证：** `baseline` + `3`，确认凭据、数据库、模型调用和报告上传链路正常。
- **正式基线：** `baseline` + `11`，运行完整固定数据集（包含 1 条拒答样本）。
- **加入 Bad Case 后：** 选择 `bad_cases` 或 `all`，并将样本数调整到覆盖所需案例的数量（上限 20）。

`bad_cases` 当前为空，因此现在选择它不会产生有效的 Bad Case 样本评测；在加入经过脱敏和人工复核的案例后再使用。

### 4.4 查看运行过程与结果

1. 启动后，GitHub 会打开该次 Workflow Run 页面；也可以从 **Actions → Research Agent Regression Eval** 的运行列表中重新进入。
2. 点击运行记录，进入 Job **Run Research Agent regression evaluation**。
3. 展开步骤查看日志。重点关注：
   - **Validate evaluation credentials and sample limit**：检查 Secret 是否配置、样本数是否在 1–20；
   - **Install API dependencies**：依赖安装是否成功；
   - **Run Research Agent and deterministic evaluators**：真实 Agent 是否完成逐题运行；
   - **Upload report and per-case trajectories**：Artifact 是否上传成功。
4. Job 结束后，在该次运行页面底部的 **Artifacts** 区域下载 `research-agent-eval-<run_id>`。
5. 解压 Artifact，先阅读 `report.md` 看总体结果，再查看 `summary.json` 和 `cases/<sample_id>.json` 定位具体失败样本及工具调用轨迹。

Artifact 默认保留 14 天。即使 Agent 在中途失败，Workflow 也会通过 `always()` 尝试上传已经生成的部分报告；如果没有生成任何文件，Artifact 可能不会出现，需要先查看失败步骤日志。

### 4.5 如何判断一次运行是否有效

不要只看 GitHub 的绿色勾选。确认以下条件：

- Workflow 和 Agent 执行步骤成功完成；
- 实际运行样本数与所选数据集 / `max_samples` 相符；
- 报告中的 Provider、Model、Commit SHA、Workflow Run ID 与本次运行一致；
- `report.md` 和逐题 JSON 已上传；
- 对失败样本检查工具轨迹，区分模型决策问题、工具执行错误、数据集标注问题和环境 / 凭据问题。

CI 通过只代表代码测试通过；一次真实 Agent 回归运行才会提供当前模型和配置下的行为数据。比较不同 Commit 时，应尽量固定数据集、模型、Embedding 模型和评测语料版本。

### 4.6 费用与安全提醒

这是真实模型评测，不是纯单元测试：
- 每个样本会运行 Research Agent，产生 LLM 调用费用；
- 首次构建评测知识库、Embedding 缓存未命中或语料 / 模型变化时，可能产生 Embedding 费用；
- Workflow 有 45 分钟超时；样本数越多，通常耗时和费用越高；
- 首次建议只跑 3 条，确认配置和报告正常后再跑完整 11 条；
- 不要为了验证报告而重复触发完整评测。

本 Workflow 不启用 `--answers` 或 `--judge`，所以不会额外生成最终答案或调用 Judge。需要评估答案语义时，应单独确认预算后再设计和触发相应流程。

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
