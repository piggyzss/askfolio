# Askfolio Agent Evaluation & Observability 实施方案

> 目标：在现有 Agent 轨迹评测与 OpenTelemetry Trace 基础上，逐步建立完整的 Agent 质量工程体系：可重复的离线评测、Logging / Tracing 可观测性、必要的 Checkpoint 状态恢复，以及线上 Bad Case 回归闭环。除“当前已有”明确标注外，其余均为建设计划。

## 1. 当前基础与缺口

### 已有基础

| 能力 | 现状 | 代码位置 |
| --- | --- | --- |
| Research Agent 轨迹事件 | 已有 plan / tool / check / limit 等事件 | services/api/app/modules/ask/agent/graph.py |
| Agent 轨迹离线评测 | 真实运行 Research Agent，按预期文档、工具次数和失败原因评分 | services/api/eval/agent/run.py、trajectory.py |
| Agent 评测样本 | 已有 10 条检索任务样本 | services/api/eval/agent/questions.jsonl |
| OpenTelemetry Trace | 有 ask、agent.turn、tool 等 Span 及 Token / 错误属性；ask 根 Span 汇总 Agent 轮数、工具尝试 / 执行 / 重复 / 错误数、证据量、停止原因和 Agent Token 总量 | services/api/app/core/tracing.py、Agent graph |
| Trace 内容控制 | 可配置是否记录问题、Prompt、回答等内容 | tracing 配置与 ASKFOLIO_TRACE_CONTENT |
| 自动化测试 | 覆盖 Span、Token、错误、内容开关和轨迹评分 | services/api/tests/test_tracing.py、test_agent_trajectory.py |

### 主要缺口

1. **Task Quality**：已接入最终答案引用结构检查和试点 LLM Judge；10 条样本均已补充人工参考答案与必需事实标注；Judge 尚未校准，不能作为正式质量基线。
2. **Decision Quality**：已实现工具策略、参数 Schema 和停止决策的初版确定性评估；参数业务语义仍待补充。
3. **Trajectory Quality**：已有工具次数、重复调用和文档召回等指标，但测试集覆盖和指标解释仍可加强。
4. **Reliability & Cost**：学习流程已有 MongoDB Checkpoint 与中断恢复；Research Agent 是单请求短流程，暂不需要持久化。Research Agent 与最终答案阶段已分别统计 Token；最终答案支持首字 / 总耗时及基于已知单价表的估算费用。全 API 统一成本、超时、取消仍待补齐。
5. **Online Feedback Loop**：需要把线上异常轨迹筛选为 Bad Case，经人工复核后进入固定回归集。

## 2. 评测对象与指标

不要把所有 Agent 类型混成一套指标。第一阶段先聚焦 Research Agent；后续再为学习 Workflow 和自适应辅导设计专属评测器。

### 2.1 Research Agent 指标矩阵

| 评测层 | 核心问题 | 第一批指标 | 实现方式 |
| --- | --- | --- | --- |
| Task / Evidence | 是否找到了回答所需证据？ | 预期文档 Recall、证据覆盖率、无答案任务正确停止 | Python 确定性评分 + 标注样本 |
| Decision | 每一步决策是否合理？ | 工具选择正确率、参数有效率、停止决策准确率 | 规则评分 + 人工标注；必要时 LLM Judge |
| Trajectory | 整条路径是否高效？ | 工具调用数、重复调用率、无效步骤率、达到上限比例 | Python 确定性评分 |
| Reliability | 执行是否稳定？ | 工具成功率、异常率、超时率、取消率 | Trace / Metrics |
| Performance / Cost | 体验和成本如何？ | P50/P95 延迟、模型调用数、Token、单任务成本 | Trace / Metrics |

### 2.2 最终答案质量（接入外层 QA 后）

| 指标 | 评价重点 | 推荐方式 |
| --- | --- | --- |
| Correctness | 关键结论是否正确 | 参考答案 / LLM Judge + 人工抽样 |
| Completeness | 是否覆盖关键子问题 | 关键点清单评分 |
| Faithfulness | 是否忠于检索证据 | 答案声明与证据逐项核对 |
| Citation Accuracy | 引用是否支持对应结论 | 引用片段匹配 + 人工抽样 |
| Abstention | 证据不足时是否正确说明不知道 | 无答案样本上的确定性检查 |

LLM-as-a-Judge 需要固定 Rubric、记录 Judge 模型版本，并用人工抽样校准。Judge 分数不能直接作为绝对真值。

## 3. 测试集设计

当前评测集已扩展到 10 条真实语料问题，覆盖跨文档、多步检索、异步任务恢复和 SSE 流式解析。后续继续补充模糊问题、无答案和工具异常场景：

| 场景 | 目的 | 预期行为 |
| --- | --- | --- |
| 单文档简单问题 | 检查基础检索 | 少量调用即可找到证据 |
| 多文档综合问题 | 检查多轮探索 | 找到多个必要来源 |
| 模糊问题 | 检查澄清或探索策略 | 不盲目重复相同查询 |
| 无答案问题 | 检查停止与拒答 | 不编造文档或证据 |
| 同义改写问题 | 检查检索鲁棒性 | 不因表面词汇变化明显退化 |
| 工具异常 | 检查容错 | 记录错误，必要时换工具或有限重试 |
| 重复调用诱发问题 | 检查循环约束 | 识别重复并终止无效路径 |
| 达到工具上限 | 检查预算边界 | 带着已有证据安全结束 |

样本可逐步增加字段：

```json
{
  "id": "research-001",
  "question": "问题文本",
  "expected_docs": ["guide.md"],
  "required_facts": ["关键事实 A", "关键事实 B"],
  "expected_tools": ["search", "read_section"],
  "forbidden_behaviors": ["重复相同查询", "无证据编造"],
  "should_abstain": false,
  "max_tools": 4,
  "tags": ["multi_document", "reasoning"]
}
```

标注原则：优先标注可客观验证的事实和行为，不要过早要求唯一工具路径。只要不同路径都能找到充分证据，就应允许多种合理轨迹。

## 4. 评估器设计

第一阶段优先使用确定性代码，减少评测成本和评分波动：

- **Trajectory Evaluator**：扩展现有 trajectory.py，增加重复调用率、工具错误率、达到上限率、平均 / 最大步骤数等聚合指标。
- **Evidence Evaluator**：比较预期文档、必需事实与最终证据池，区分文档命中和事实覆盖。
- **Decision Evaluator**：分别评估样本级 `allowed_tools` 策略符合率、工具参数 Pydantic Schema 有效率，以及自然结束时的证据覆盖情况。参数 Schema 有效不代表资源 ID 存在或业务语义正确；停止决策准确率是基于预期文档覆盖的代理指标，不等同于对所有探索策略的最优性判断。
- **Answer Evaluator**：接入外层问答链路后，评价正确性、完整性、Faithfulness 和引用准确性。Research Agent 只返回 Evidence，不能直接当作最终答案评测对象。
- **LLM Judge**：仅用于难以规则化的开放式质量维度；使用结构化 Rubric，记录 Judge 模型和版本，并定期人工抽样。

## 5. Observability 设计

### 5.1 Trace 结构

目标结构示意：

```text
ask (root)
├── retrieve
├── agent.turn
├── tool.search
├── tool.read_section
└── llm.answer
```

这是目标结构示意。当前代码中部分 agent.turn 和 tool.* Span 是 ask 根 Span 下的兄弟节点；不要把目标结构误述为当前已经实现的父子层级。后续若调整 Span 父子关系，应先确认异步并发工具执行下的 Context 传播行为，再补充测试。

### 5.2 必要属性

| 类别 | 建议字段 |
| --- | --- |
| 关联信息 | OpenTelemetry trace_id / span_id（日志自动附加）；异步任务另带 task_id；用户标识匿名化 |
| Agent | route、turn_index、结束原因、工具调用计数 |
| LLM | provider、model、input_tokens、output_tokens、duration_ms |
| Tool | tool_name、参数摘要、成功 / 失败、duration_ms、错误类型 |
| 任务结果 | success / failure category、证据数量、是否达到预算上限 |
| 成本 | 模型调用次数、Token、估算成本（价格配置可靠时） |

不要默认记录原始用户文档、完整 Prompt 或完整回答。延续现有内容开关；日志内容要做长度限制、脱敏和访问控制。

### 5.3 Metrics 与告警

- Agent 请求量、成功率和失败分类；
- 工具调用量、工具成功率和错误率；
- Agent 平均工具调用数、重复调用率、上限触发率；
- 端到端延迟及 P50 / P95；
- 模型 Token 与估算成本；
- 用户取消、超时和下游异常。

告警阈值先通过基线观测确定，不在没有真实流量数据时臆造固定阈值。

## 6. 分阶段实施路线

### Phase 0：基线与契约（先做）

1. 固定当前代码版本、模型配置、评测语料和 10 条基线样本。
2. 为每个指标写清楚定义、计算方式、分母和失败语义。
3. 记录一次可重复的基线报告。
4. 明确 Research Agent 的评测边界：评估检索与证据轨迹，不等同于最终答案质量。

**验收：** 相同代码、语料和配置重复运行时，指标口径一致；报告可追溯到模型和数据版本。

### Phase 1：增强确定性轨迹评测

1. 扩充样本，增加无答案、模糊问题、工具异常、重复调用和预算上限场景。
2. 扩展 trajectory.py 的指标和失败分类。
3. 将 Evidence Recall 与事实覆盖分开统计。
4. 为新增指标补齐纯函数单元测试。
5. 生成结构化 JSON 报告，便于版本间比较。

**验收：** 样本覆盖主要成功与失败路径；指标均有单元测试；可以对比 baseline。

### Phase 2：补充决策与最终答案评测

1. 为代表性样本标注可接受工具集合；允许多种合理检索路径，不把某一条工具序列当作唯一标准。
2. 实现规则型 Decision Evaluator：工具选择策略、参数 Schema 有效性和基于证据覆盖的停止决策分别统计。
3. 接入外层问答 service，保存最终答案与引用信息。
4. 为 Correctness、Completeness、Faithfulness、Citation Accuracy 建立评分 Rubric。
5. 只在规则无法覆盖的维度引入 LLM Judge，并做人工校准。

**验收：** 能分别报告检索证据质量、Agent 决策质量和最终回答质量，避免一个总分掩盖问题。

#### Phase 2 当前进度

- [x] 新增 `decisions.py`：按样本级 `allowed_tools` 评估工具选择策略。
- [x] 为现有 10 条 Research Agent 样本增加可接受工具集合，避免要求唯一工具路径。
- [x] 将工具策略符合率和调用级符合率写入离线评测 JSON / Markdown 报告。
- [x] 新增纯函数测试，覆盖允许 / 不允许工具、重复调用、未标注样本和空汇总。
- [x] 参数 Schema 有效性评测：工具 Step 记录 `arguments_valid`，基于工具定义中的 Pydantic Schema 校验；未知工具不进入分母。
- [x] 停止决策评测：Found 结果记录 `stop_reason`，区分模型自然结束、工具预算耗尽和模型异常；只对自然结束的任务按预期文档覆盖评估是否过早停止。
- [ ] 更细粒度的参数语义评测：例如引用的 doc_id / section_id 是否来自当前知识库的有效上下文；当前工具执行错误仍单独记录，不与 Schema 无效混为一谈。
- [x] 初版引用结构评测纯函数与单测：`answers.py` 检查答案引用编号是否存在于本次 `Sources`，并统计正文段落 / 列表项的有效引用覆盖；不判断来源是否真正支持论断。
- [x] 将引用结构评测接入 Research Agent 离线运行器的可选 `--answers` 模式：使用 Agent 最终 Evidence 生成答案，按实际 `Sources` 编号评分，并写入 JSON / Markdown 报告。
- [x] 为全部 10 条问答样本（a1–a10）补充人工标注的 `expected_answer`、`required_facts` 和逐事实 `supporting_docs`。
- [x] 新增 `judge.py`：定义 Correctness、Completeness、Faithfulness、语义级 Citation Accuracy 的 1–5 分 Rubric，并校验 Judge 输出中的必需事实和引用编号。
- [x] 运行器新增显式 `--judge` 模式：只对已标注样本生成答案并调用 Judge，输出各维度分数与答案事实覆盖率；默认运行不产生额外 Judge 调用。
- [x] 新增 `evidence.py`：按 `supporting_docs` 统计文档级覆盖；新增 `supporting_spans`，按原文字符区间检查标注片段是否被最终 Evidence 完整覆盖；目前 10 道题均有区间标注，共覆盖 39 条事实。
- [ ] 进一步建设语义蕴含评估；区间命中只能证明目标原文被取回，不证明它在语义上足以支持事实。
- [ ] 用人工评分校准 Judge，分析一致性与系统性偏差；校准完成前，Judge 分数仅作为辅助信号。

**指标边界：** `allowed_tools` 只代表人工标注的可接受工具范围。符合策略不等于工具选择在所有维度上最优，也不代表参数正确、证据充分或最终答案正确；不符合策略表示违反当前样本约束，仍需结合 Bad Case 人工复核。

### Phase 3：完善 Logging & Tracing（Observability）

1. 梳理现有应用日志，统一结构化字段、级别和错误分类；避免重复记录敏感内容。
2. 已为活动 Span 内的应用日志自动附加 trace_id 和 span_id；异步任务 task_id 与 Trace 的跨生命周期关联仍需按具体任务链路补充。
3. 规范现有 OpenTelemetry Span 属性和 Span 父子关系。
4. 已为 Research Agent 增加可选 OpenTelemetry Metrics：运行数、总工具调用尝试数、非重复分发尝试数、实际分发数、重复调用数、工具错误数，以及运行耗时 / 工具数 / 证据量分布；同时记录 Agent 单次运行输入、输出和缓存输入 Token 总量。最终答案生成阶段独立记录 Token、首字 / 总耗时，并在模型单价表存在时记录估算费用；缓存回答以 0 Token 计入，不重复计算模型成本。估算费用仅依赖手动维护的模型价格表，未知模型不估价。通过 `ASKFOLIO_METRICS` 独立启用。工具错误率的分母使用非重复分发尝试数（包含未知工具名），重复调用率的分母使用全部工具调用尝试数。当前仍未覆盖全 API 成本、取消与超时，也没有仪表盘或告警。
5. 检查异步并发工具的 Span 关联关系。
6. 在有真实流量和稳定数据后，再建立仪表盘和告警阈值。

**验收：** 从一次失败请求可以通过关联 ID 找到对应日志和 Trace，并定位到具体阶段、工具、错误类型；Metrics 能聚合观察运行量、工具调用和证据 / 耗时分布。当前成本、取消与超时指标仍待补齐。

### Phase 4：Checkpoint & Recovery（状态持久化与恢复）

<badge label="核心能力已实现" color="success" />

#### 当前实现

- [x] 学习流程使用官方 MongoDBSaver，将 LangGraph 状态写入 MongoDB 的 `learn_checkpoints` / `learn_checkpoint_writes` 集合。
- [x] 固定练习和自适应练习都在编译图时注入 Checkpointer；以一轮练习的 `round_id` 作为 `thread_id`。
- [x] 在等待用户作答 / 确认的位置使用 interrupt；后续请求通过同一个 `thread_id` 和 `Command(resume=...)` 恢复。
- [x] Checkpoint 设置 30 天 TTL；删除知识库、文档或用户数据时同步清理关联存档。
- [x] 使用独立同步 MongoClient 和专用线程池执行 MongoDBSaver 的同步 I/O，避免占用应用默认线程池。
- [x] 学习轮次索引卡通过原子 claim 防止同一步被重复提交；认领过期后会重新对照 Checkpoint 判断真实等待位置，避免把旧答案提交到新题目。
- [x] 自适应流程在交答案后将下一步放到后台准备；进程重启后，读取状态时可以重新认领并继续准备。
- [x] 集成测试覆盖：重启后继续作答、busy 认领过期后恢复、过期认领的旧步骤冲突、Checkpoint 过期、知识库 / 文档删除时清理存档。

主要代码：
- `services/api/app/modules/learn/graph/checkpoint.py`：MongoDBSaver 生命周期、TTL 和专用线程池。
- `services/api/app/modules/learn/graph/graph.py`、`adaptive.py`：图构建与 Checkpointer 注入。
- `services/api/app/modules/learn/rounds/services/setup.py`：统一装配和 `thread_id` 配置。
- `services/api/app/modules/learn/rounds/services/round.py`：作答恢复、状态读取与冲突处理。
- `services/api/app/modules/learn/repositories/rounds.py`：轮次索引卡、原子认领、过期恢复和存档清理。
- `services/api/tests/test_learn_api.py`、`test_learn_graph.py`：持久化与恢复测试。

#### 不同 Agent 流程的持久化边界

- **学习 Workflow：需要 Checkpoint。** 一轮跨多个 HTTP 请求，中间要等待用户输入，进程也可能重启；持久化是业务正确性的一部分。
- **Research Agent：当前不需要 Checkpoint。** 它在一次问答请求内运行，工具调用上限为 6，工具只读，结束后只返回证据池；没有人工暂停 / 恢复需求。进程中断时本次请求失败，由用户重新发起即可。若未来变成长时间后台研究任务，再重新评估持久化。

#### 已知风险与后续验证

- 轮次认领目前使用 120 秒的 `busy_until` 过期时间；作答执行期间没有独立 heartbeat。若一次模型调用或下游操作超过认领期限，理论上可能出现旧执行者仍在运行、另一个请求重新认领的并发窗口。
- 当前恢复逻辑会在认领后重新读取 Checkpoint 并校验题号 / 等待步骤，但这不等同于完整的 fencing token。后续应评估为长操作续租，或引入单调递增的认领版本，并验证旧执行者不能覆盖新执行者的状态。
- 还应验证 Checkpoint 写入与作答记录、复习卡片等外部副作用之间的幂等性；Checkpoint 只能恢复图状态，不能自动保证跨 MongoDB 集合的业务副作用恰好执行一次。
- 当前未实现 Checkpoint schema 迁移 / 版本兼容策略；若未来改变 `RoundState` 结构，需要明确旧存档的兼容或失效策略。

**结论：** Phase 4 的核心持久化与基础恢复能力已经落地，不应重复建设。剩余工作集中在长操作认领续租 / fencing、跨集合副作用幂等和状态版本兼容；这些风险应结合真实运行时长与故障场景逐项验证。

### Phase 5：Bad Case 与 CI 回归闭环

#### 已实现：人工复核注册表与回归运行器接入

- [x] 新增 `services/api/eval/agent/bad_cases.json`，作为人工复核样本注册表；初始为空，不虚构线上故障样本。
- [x] 新增 `bad_cases.py` 加载与校验：只允许 `status=reviewed`、`sanitized=true` 的样本进入回归；校验来源、失败类型、日期、根因、期望行为、样本契约和 ID 唯一性。
- [x] Research Agent 运行器自动合并 `questions.jsonl` 与 Bad Case 注册表；报告区分 Baseline / Bad Case，并单独输出 Bad Case 数量和成功率。
- [x] 新增纯函数测试，覆盖空注册表、有效样本、未复核 / 未脱敏样本、无效元数据、重复 ID 和拒答样本契约。
- [ ] 尚无经过确认的线上 Bad Case 样本；注册表保持空，等待真实案例经脱敏和人工复核后加入。
- [x] 新增 `dataset.py`：支持 baseline / bad_cases / all 选择与 max_samples 限制，并有纯函数测试。
- [x] 扩展真实 Research Agent Runner：支持数据集选择、样本数限制、输出目录；每题保存评分、Evidence 覆盖详情和工具轨迹 JSON，生成 summary.json 与 report.md。
- [x] 新增独立的 `.github/workflows/research-agent-eval.yml`：仅 `workflow_dispatch` 手动触发，不挂在 push / pull_request / schedule；使用专用 Secrets、MongoDB 服务和 Embedding 缓存，上传 14 天 Artifact。
- [x] 新增 `docs/learning/research-agent-regression-eval.md` 与 `services/api/eval/agent/README.md`，说明数据集契约、指标公式、费用边界、手动操作和报告结构。
- [ ] 尚无经过确认的线上 Bad Case 样本；注册表保持空，等待真实案例经脱敏和人工复核后加入。
- [ ] 尚未执行手动 Workflow 的真实模型评测；CI 只能验证代码和确定性测试，不代表 Agent 质量基线已经运行。
- [ ] 关键指标的回归阈值、PR 评论反馈尚未建设；首版先积累可比较结果，不设置未经校准的硬门槛。

#### 新增案例的准入流程

1. 从 Trace / 用户反馈中筛选候选问题，只保留完成定位所需的最少信息；删除 user_id、trace_id、原始对话、访问令牌和其他可识别信息。
2. 人工复现并确认根因，写清 `failure_mode`、`root_cause` 和 `expected_behavior`；不能确认预期行为的案例暂不入集。
3. 将可重复的最小问题写入 `bad_cases.json`，设置 `status=reviewed` 与 `sanitized=true`，样本 ID 使用 `bc-` 前缀。
4. 运行确定性单测与 CI；需要真实 Agent 检索验证时，显式运行 Agent eval。涉及最终答案或语义 Judge 时，必须单独授权模型调用和费用。
5. 新增样本先观察指标变化；只有人工确认后，才考虑纳入硬性回归门槛。

**验收：** 已复核案例能被评测运行器自动加载，并与固定基线分开报告；未经复核、未脱敏或标注不完整的案例无法进入回归集。

## 7. 推荐代码组织（目标结构）

```text
services/api/eval/
├── answering.py          # 复用线上 Prompt 的离线答案生成
└── agent/
    ├── questions.jsonl   # 固定测试样本与标注
    ├── bad_cases.json    # 人工复核、已脱敏的回归案例注册表
    ├── bad_cases.py      # 注册表校验与加载
    ├── dataset.py        # baseline / bad_cases / all 选择
    ├── README.md         # 数据集说明
    ├── run.py            # Research Agent 轨迹评测；自动合并 Bad Case
    ├── trajectory.py     # 轨迹确定性评分（已有）
    ├── decisions.py      # 工具策略、参数 Schema、停止决策评分
    ├── answers.py        # 最终答案引用结构检查与汇总
    ├── evidence.py       # 文档覆盖 + 原文区间覆盖（10 题 / 39 条事实已标注）
    ├── report.py         # 结构化报告（后续）
    ├── baseline.json     # 基线结果
    └── report.md         # 可读报告
```

目录中的 `evidence.py` 已实现文档级覆盖和原文区间覆盖；a1–a10 均有区间标注，共 39 条事实。运行报告已按问题列出区间覆盖率；区间使用规范文本的 Python 字符索引，并保存 `quote` 原文，测试逐字校验标注区间与规范语料一致。语义蕴含评估仍未实现。`report.py` 与 `datasets/` 仍为后续规划。


## 9. 本分支实施记录

### 已完成（代码变更）

- 扩展 `trajectory.py`：增加工具错误数、重复调用数、是否触发上限等单题指标；区分工具调用尝试数和实际执行数。
- Research Agent 对被拦截的重复调用发出 `repeated=true` 轨迹事件；Web 端过滤该事件，不把未执行的工具调用展示成已执行步骤。
- Research Agent 结束时将聚合属性写入 `ask` 根 Span：`agent.turns`、`agent.tool_calls`、`agent.tool_calls.executed`、`agent.tool_calls.repeated`、`agent.tool_errors`、`agent.evidence.count`、`agent.evidence.chars`、`agent.stop_reason`、`agent.limited`；这些是 Trace 属性，不是独立的 Metrics 时序存储、Dashboard 或告警。
- `log_event()` 在当前 Span 有效时自动追加 32 位 `trace_id` 与 16 位 `span_id`；无活动 Span 的日志保持原格式。一次 ask 的根 Trace 可作为请求级关联键，不额外生成重复的 request_id。
- 扩展汇总指标并明确分母：`tool_error_rate = 非重复分发尝试中的错误数 / 非重复分发尝试数`（包含未知工具名）；`repeat_call_rate = 重复调用数 / 全部工具调用尝试数`；`doc_recall` 按全部 expected-doc 标注做 micro average；空评测集和无文档召回分母时安全返回。
- 明确无答案样本契约：`should_abstain=true` 且 `expected_docs=[]`，要求最终证据池为空；该逻辑已用纯函数单元测试覆盖。
- 新增 `decisions.py`：根据样本标注的 `allowed_tools` 统计工具选择策略符合率；评测结果纳入 `baseline.json` 和 `report.md`。
- 工具 Step 增加 `arguments_valid`，记录工具参数是否通过对应 Pydantic Schema 校验；不记录原始参数内容。
- Found 结果增加 `stop_reason`，区分模型自然结束、工具预算耗尽和模型异常。
- 离线报告增加参数 Schema 有效率、停止决策准确率、过早停止数和跳过评测数。
- 10 条 Research Agent 样本已增加可接受工具集合；`tests/test_agent_decisions.py` 覆盖策略、参数 Schema、停止决策和各指标分母。
- 扩充评测样本到 10 条，并为样本增加 tags，便于按场景分组。
- 扩展运行报告，展示工具错误、重复调用和预算上限指标。
- 新增 `tests/test_agent_trajectory.py`，覆盖成功/效率、重复调用、工具错误、上限、缺失文档、无答案和汇总边界。

### 尚未执行 / 后续工作

- 尚未运行真实模型评测脚本：`uv run python -m eval.agent.run` 会调用配置的 LLM、向量模型并产生费用；`uv run python -m eval.agent.run --answers` 会在此基础上为每道成功完成检索的题额外生成一次答案并评估引用结构。
- 已新增 `answers.py` 纯函数、汇总指标和单测，并接入 `eval.agent.run --answers`：Research Agent 结束后，使用其最终 Evidence 生成最终答案，检查引用编号有效性与正文引用覆盖率。答案生成复用线上 `build_system_prompt` / `build_user_message`，但使用默认回答偏好，不经过用户额度、缓存、对话历史和问答历史写入；这是离线单轮评测，不是完整线上请求回放。该检查也不等于语义级 Citation Accuracy。
- 新增 `eval/answering.py`，供离线评测复用线上 Prompt 构造；增加 `tests/test_eval_answering.py` 验证 Prompt 和流式文本拼接。
- 为 a1–a10 增加人工参考答案、必需事实和支持文档标注，覆盖文档处理、错误处理、RAG 上下文、认证、架构、Prompt Injection、Worker 重试与 SSE。
- 新增 `eval/agent/judge.py`：定义四个独立评分维度、逐事实答案覆盖判断、未支持声明记录和结构化结果校验；`--judge` 显式触发额外 Judge 模型调用，默认流程不调用 Judge。
- 新增 `eval/agent/calibration.py` 与 `judge_calibration.json`：提供人工评分 / Judge 分数逐维度对照模板，统计 exact agreement、within-one agreement 和 MAE；当前模板为空，尚无人工校准结果，也未运行真实 Judge。
- 新增 `eval/agent/evidence.py`：默认运行时统计支持文档覆盖；新增原文区间覆盖率，a1–a10 共 39 条事实已标注来源字符区间；单测会校验字符区间仍指向规范语料，并覆盖每题的评分接入。报告明确区分文档级覆盖、区间覆盖与语义蕴含。
- Judge 尚未与人工评分做一致性校准；目前 10 条样本均有答案标注，但样本规模和主题覆盖仍有限，尚不能据此形成有代表性的模型质量基线。
- 文档级 Evidence 覆盖仍是粗粒度代理；原文区间覆盖目前覆盖 a1–a10 的 39 条事实；后续仍需扩展题目规模，并通过真实检索运行验证覆盖表现。两种确定性指标都不等同于语义蕴含；a1–a10 均已补齐必需事实与支持文档标注。
- Metrics 已覆盖 Research Agent 基础运行量、工具调用、证据 / 耗时 / Token，以及最终答案阶段 Token、延迟和已知模型的估算费用；仪表盘、告警、全 API 成本、取消 / 超时覆盖仍未完成。Bad Case 自动回流也尚未实现。学习流程的 Checkpoint / Recovery 已实现，剩余风险见 Phase 4。
- CI 已由用户确认全部通过。后续本轮 Evidence Evaluator 与相关测试仍需 CI 验证；真实模型评测脚本尚未运行，不产生真实 Agent 质量基线。建议执行：

  ```bash
  cd services/api
  uv run pytest -q tests/test_agent_trajectory.py tests/test_agent_decisions.py tests/test_agent_evidence.py tests/test_agent_answers.py tests/test_agent_judge.py tests/test_eval_answering.py tests/test_tracing.py
  uv run ruff check app/modules/ask/agent/graph.py eval/agent/trajectory.py eval/agent/decisions.py eval/agent/evidence.py eval/agent/answers.py eval/agent/judge.py eval/agent/run.py eval/answering.py tests/test_agent_trajectory.py tests/test_agent_decisions.py tests/test_agent_evidence.py tests/test_agent_answers.py tests/test_agent_judge.py tests/test_eval_answering.py
  uv run mypy eval
  ```

## 8. 实施优先级

推荐顺序：**先把已有轨迹评测做扎实 → 补决策与证据质量 → 接入最终答案评测 → 完善 Logging / Tracing 与 Metrics → 按真实需求建设 Checkpoint / Recovery → 建立 Bad Case 与 CI 回归闭环。**

Phase 0–3 的评测与基础可观测能力已落地，Phase 4 的学习流程 Checkpoint / Recovery 核心能力也已存在；当前不应重复实现存档器。Phase 5 已具备专用数据集选择、真实 Agent Runner、确定性指标、手动 Workflow 和 Artifact 报告；下一步是配置仓库 Secrets 后由用户手动触发一次真实评测，并将确认过的线上 Bad Case 沉淀为固定回归样本。同时择机补齐 Phase 4 的认领续租 / fencing 与副作用幂等性验证，以及 Phase 3 尚缺的超时、取消、Token 成本指标。不要一开始就引入多套 Observability 平台或复杂的多 Agent 评测框架。

## 10. 评测知识学习入口与口径约定

本文件负责记录 Askfolio 的**项目现状、架构设计和实施路线**。如果需要系统学习 Agent Evaluation 的原理、指标公式、数据集设计、评估器和 Bad Case 分析，请先阅读：

- [Agent Evaluation：原理、指标与实践指南](../learning/agent-evaluation.md)
- [Research Agent 手动回归评测：数据集、指标、Workflow 与报告](../learning/research-agent-regression-eval.md)

两份文档的分工：

| 文档 | 主要回答的问题 |
| --- | --- |
| `docs/learning/agent-evaluation.md` | Agent 评测是什么、为什么这样评、指标如何计算、评测结果如何解释 |
| 本文 | Askfolio 当前有什么、缺什么、代码在哪里、下一步如何实施 |
| `docs/interview/mainshi/Askfolio_Agent.md` | 面试时如何简洁解释概念并结合项目实践 |

### 指标口径补充

后续增加指标时，必须同时记录：指标定义、计算公式、分子、分母、统计粒度（step / task / dataset）、空值语义、适用任务范围和已知局限。尤其注意：

- Document Recall 不等于 Fact Coverage；
- Research Agent 的证据检索成功不等于最终答案正确；
- 工具调用尝试数不等于实际执行数；
- 被拦截的重复调用不应计入工具执行错误；
- 触发预算上限不一定等于任务失败，需要结合任务是否完成判断；
- LLM Judge 分数必须与 Rubric、模型版本和人工校准结果一起解释。

### 当前验证状态

截至提交 `3388e41`，CI 的 Frontend / Contract / API 三个 Job 均通过，Eval Workflow 也通过。真实模型评测脚本尚未运行，因此没有真实模型生成的正式质量 baseline；CI / Eval Workflow 通过不等同于真实模型质量评测通过。



### Phase 3 Metrics 实施记录

- [x] 新增 `app/core/metrics.py`，用 OpenTelemetry Counter / Histogram 记录 Research Agent 运行数、工具调用尝试 / 非重复分发尝试 / 实际分发 / 重复 / 错误计数，以及单次运行耗时、工具调用数、证据段数和证据字符数；本轮补充每次 Agent 运行的输入 Token、输出 Token 和缓存输入 Token 总量。Token 通过 Agent 的 UsageHook 汇总，不记录用户、任务或文档标识。非重复分发尝试数 = 总调用尝试数 - 重复调用数，包含未知工具名；错误率可据此使用与离线评测一致的分母。
- [x] Metrics 使用独立的 `ASKFOLIO_METRICS=off|console|otlp` 开关；默认关闭，不会因为启用 Trace 而自动导出指标。OTLP 指标地址通过 `ASKFOLIO_OTLP_METRICS_ENDPOINT` 单独配置，避免误用 Trace endpoint。
- [x] 指标属性仅使用有限集合的 `stop_reason`；不包含 user_id、task_id、trace_id、文档名或原始工具参数，避免高基数与隐私泄露。
- [x] 增加内存 MetricReader 测试，验证 Agent 与最终答案生成阶段的 Token、耗时、已知价格估算及未知模型 / 缺失耗时的处理；尚未接入 Dashboard、告警，也未覆盖全 API 成本、取消与超时指标。


### Answer stream outcome metrics

最终答案流新增 `askfolio.ask.answer.stream.outcomes` Counter，以固定的 `outcome` 标签区分 `completed`、`stopped`、`failed`、`timeout` 和 `incomplete`。它用于观察回答流的交付结果，不代表用户满意度或答案正确性。流式生成期间的模型 / 服务异常记为 `failed`；用户中断记为 `stopped`；等待首事件超时记为 `timeout`；上游流结束却没有发出 Completion 记为 `incomplete`；收到并成功持久化 Completion 与回答历史后记为 `completed`。该指标不包含用户、知识库、模型或 Trace 标识，避免高基数标签。 顶层 `ask` Span 也会在请求 Task 被取消或响应生成器被关闭时设置 `ask.stream.interrupted=true`，且不把中断标记成模型错误；对应行为由 `test_cancelled_ask_marks_root_span_interrupted` 覆盖。
