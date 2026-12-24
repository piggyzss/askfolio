# Agent Evaluation：原理、指标与实践指南

> 本文是 Askfolio Agent Evaluation & Observability 的系统学习文档。目标不是罗列评测名词，而是建立一套完整认知：**评什么 → 用什么数据评 → 如何评分 → 如何解释结果 → 如何定位问题 → 如何持续回归**。
>
> **项目边界说明**
> - **当前已实现**：以仓库当前代码为准，主要是 Research Agent 的轨迹事件、初版确定性轨迹评分和 OpenTelemetry 基础 Trace。
> - **本文介绍的通用方法**：用于理解业界常见评测设计，不代表 Askfolio 已全部实现。
> - **计划建设**：需要后续开发、标注数据或真实运行验证的能力。
> - 当前尚无经真实模型运行验证的正式 baseline；不要将文档中的示例数字当作 Askfolio 实测结果。

## 1. 先建立整体认知：Agent 到底评什么？

传统问答系统通常重点看最终答案是否正确。Agent 不一样：它会经历多轮决策、工具调用、观察和状态更新。最终答案正确，不代表过程合理；最终答案错误，也不一定是生成模型本身的问题。

例如，用户问：“任务租约过期后，为什么还需要 fencing token？”

一次 Research Agent 执行可能经历：

1. 判断需要查找任务队列相关资料；
2. 调用 search 查找 lease / fencing；
3. 阅读 day02.md；
4. 发现资料还解释了旧 Worker 覆盖新 Worker 的竞态；
5. 停止检索，将证据交给外层 QA。

评测时至少要回答四类问题：

- **结果是否正确？** 是否找到了足够证据，最终答案是否回答了问题？
- **决策是否合理？** 是否选择了合适的工具、查询参数，是否在证据足够时停止？
- **执行是否高效？** 是否重复搜索、绕路、无效调用或过早触发预算上限？
- **系统是否稳定？** 工具是否报错、是否超时、耗时和 Token 成本是否异常？

因此，建议将 Agent Evaluation 分成相互关联、但不能混为一谈的层次：

| 层次 | 评测对象 | 核心问题 | 典型指标 |
| --- | --- | --- | --- |
| Task / Answer | 最终任务结果 | 最终回答是否正确、有用、有依据？ | Success、Correctness、Completeness、Faithfulness |
| Evidence | 检索到的证据 | 是否找到了回答问题所需的资料和事实？ | Document Recall、Fact Coverage |
| Decision | 每一步决策 | 工具、参数、继续或停止是否合理？ | Tool Selection、Argument Validity、Stop Decision |
| Trajectory | 完整执行路径 | 路径是否高效，有没有循环和无效步骤？ | Tool Calls、Repeat Rate、Limit Rate |
| Reliability | 工具与系统执行 | 调用是否成功，是否稳定？ | Tool Error Rate、Timeout Rate |
| Performance / Cost | 资源消耗 | 速度和成本是否可接受？ | P50 / P95 Latency、Tokens、Cost |

**重要原则：不要过早合成一个总分。** 一个总分可能掩盖“答案正确但工具调用很多”或“轨迹高效但证据不完整”等问题。应先分别观察各层指标，再根据产品目标设定权重或门槛。

## 2. Evaluation、Trace、Trajectory、Observability 的区别

这四个概念经常一起出现，但职责不同。

| 概念 | 作用 | 回答的问题 | 类比 |
| --- | --- | --- | --- |
| Trace | 记录一次请求中各阶段的执行信息 | 系统实际发生了什么？ | 一次请求的调用流水 |
| Trajectory | 表达 Agent 的决策与行动序列 | Agent 走过了什么路径？ | Agent 的行动记录 |
| Evaluation | 按标准判断结果和过程质量 | 做得对不对、好不好？ | 对照评分标准阅卷 |
| Observability | 结合 Trace、Metrics、Logs 等持续观察系统 | 哪里异常、影响多大、如何定位？ | 运行监控与故障诊断 |

### 2.1 Trace

Trace 是一次请求的端到端追踪。它通常由多个 Span 组成，每个 Span 代表一个有开始和结束时间的操作，例如：

```text
ask (root)
├── retrieve
├── agent.turn
├── tool.search
├── tool.read_section
└── llm.answer
```

常见 Span 字段：

- 关联字段：trace_id、span_id；异步任务按需要附加 task_id。Askfolio 的 `log_event()` 会在活动 Span 内自动附加 trace_id / span_id，一次 ask 的根 Trace 即请求级关联键；
- 操作字段：span name、parent span、start time、duration；
- 组件字段：模型名称、工具名称、节点名称；
- 结果字段：status、error.type、retry count；
- 资源字段：input_tokens、output_tokens、调用耗时；
- 可选内容：输入、输出或摘要（必须受隐私配置控制）。

Trace 的重点是**时间、调用关系和执行事实**，它本身不判断一次调用是否合理。

### 2.2 Trajectory

Trajectory 是从 Agent 任务角度整理出的步骤序列。它可能包含：

- plan：当前计划或行动摘要；
- tool：工具调用请求及执行结果；
- observation：工具返回的观察结果；
- check：证据或任务状态检查；
- limit：达到调用次数、时间或预算限制；
- final：任务结束状态。

Trajectory 更强调 Agent 的行为语义，而不是底层所有函数调用。一个 Trace 可以包含很多与 Agent 决策无关的基础设施 Span；一条 Trajectory 则应尽量保留能解释 Agent 决策的关键事件。

### 2.3 Metrics 与 Logs

- **Metrics** 是聚合后的数值，例如工具错误率、P95 延迟、每任务平均工具调用数。适合看趋势、分布和告警。
- **Logs** 是离散事件和诊断信息，例如某次工具调用参数校验失败。适合查看具体错误上下文。
- **Trace** 把一次请求的多个操作串起来。
- **Evaluation** 将运行结果与标注标准比较，输出质量判断。

它们的配合关系：

```text
一次请求
  ├─ Trace：请求经过哪些节点、各自耗时多少
  ├─ Logs：某一步为什么报错
  ├─ Metrics：最近一小时错误率是否升高
  └─ Evaluation：这条轨迹是否完成任务、决策是否合理
                 ↓
            Bad Case 分析与回归
```

## 3. 评测数据集：先定义“正确答案”和“合理行为”

评测结果是否可信，很大程度取决于测试集。没有可靠的样本和标注，复杂的评估器也只是在精确计算错误的标准。

### 3.1 一条评测样本需要什么？

建议将样本拆成几类字段：

| 字段 | 含义 | 是否必需 |
| --- | --- | --- |
| id | 稳定的样本标识 | 必需 |
| question | 用户问题 | 必需 |
| expected_docs | 预期相关文档 | 对文档检索任务必需 |
| required_facts | 回答必须覆盖的事实点 | 评估事实覆盖时需要 |
| acceptable_tools | 可接受的工具集合或工具策略 | 决策评测时需要 |
| expected_arguments | 关键参数约束或期望值 | 参数评测时需要 |
| should_abstain | 是否应该拒答 / 表示证据不足 | 无答案样本需要 |
| max_tools | 该样本的调用预算 | 需要评估效率时建议 |
| tags | 场景、难度和能力标签 | 强烈建议 |
| reference_answer | 参考答案或关键结论 | 最终答案评测时需要 |
| citation_requirements | 关键结论应引用的证据 | 引用评测时需要 |

示例（展示目标数据契约，不代表当前 questions.jsonl 已包含全部字段）：

```json
{
  "id": "research-fencing-001",
  "question": "任务租约过期后，为什么还需要 fencing token？",
  "expected_docs": ["day02.md"],
  "required_facts": [
    "租约过期后任务可能被新 Worker 领取",
    "旧 Worker 可能仍在执行",
    "fencing token 用于拒绝旧持有者的过期写入"
  ],
  "acceptable_tools": ["search", "read_section"],
  "should_abstain": false,
  "max_tools": 3,
  "reference_answer": "租约只能表达领取权的有效期，不能保证旧 Worker 立即停止；fencing token 可让存储层拒绝旧版本写入。",
  "tags": ["single_document", "async_job", "reasoning", "medium"]
}
```

### 3.2 样本如何覆盖场景？

至少覆盖以下类型：

1. **基础单文档**：检验能否直接定位资料。
2. **跨文档综合**：检验是否能找到多个必要来源。
3. **事实比较**：检验能否识别不同概念的差异。
4. **模糊问题**：检验是否需要澄清或探索，而不是盲目猜测。
5. **无答案问题**：检验是否能识别知识库没有足够证据。
6. **同义改写**：检验对表达变化的鲁棒性。
7. **工具异常**：检验有限重试、错误记录和替代策略。
8. **重复调用诱发**：检验循环检测和预算控制。
9. **预算边界**：检验达到上限时是否安全结束。
10. **高难度多跳问题**：检验多步证据整合。

### 3.3 标注时不要强制唯一工具路径

Agent 任务通常存在多条合理路径。例如，先 search 再 read_section，或先 list_documents 再 get_outline，都可能找到同样充分的证据。

所以应优先标注：

- 必须找到哪些证据；
- 哪些工具可以接受；
- 参数必须满足什么约束；
- 什么情况下应该继续；
- 什么情况下应该停止；
- 哪些行为明确不允许。

只有在工具路径本身有严格业务约束时，才要求精确的步骤顺序。否则容易把合理的不同路径误判为错误。

### 3.4 数据集划分与版本管理

- **开发集**：用于调整 Prompt、工具描述和评测器。
- **验证集**：用于比较候选方案、选择配置。
- **回归集 / 测试集**：尽量保持稳定，用于验证改动是否引入退化。
- **线上 Bad Case 集**：由真实问题筛选、脱敏和人工标注后加入。

同一问题的轻微改写可能造成数据泄漏。如果开发集和测试集高度相似，模型可能记住答案而非真正具备泛化能力。可按主题、文档来源或问题簇划分，而不是简单随机拆分。

每次评测至少记录：数据集版本、代码 commit、Prompt 版本、模型和参数、工具配置、评测器版本、运行时间。否则两个分数无法可靠比较。

## 4. 核心指标与计算方法

指标需要有明确的定义、分母和边界条件。下面的公式是推荐口径；项目实现时应在代码和报告中保持一致。

### 4.1 Task / Answer 指标

**Task Success Rate**

```text
成功完成的任务数 / 有效评测任务总数
```

“成功”必须先定义。例如 Research Agent 阶段可定义为：找到所有必需证据、没有触发异常终止；最终 QA 阶段则应另行检查答案质量。不能把检索成功直接等同于回答成功。

**Correctness（正确性）**

判断关键结论是否符合事实或参考答案。可按事实点逐项判定：

```text
正确事实点数 / 应回答的事实点数
```

对开放式回答，可以使用人工评分或经过校准的 LLM Judge；事实性任务尽量提供明确参考依据。

**Completeness（完整性）**

判断是否覆盖用户问题中的所有关键子问题或必要信息。它与 Correctness 不同：回答可能每句话都正确，但漏掉了关键部分。

**Faithfulness（忠实度）**

判断答案中的事实性陈述是否能被输入证据支持。重点是“有没有超出证据编造”，不等同于答案是否符合模型已有常识。

**Abstention（拒答质量）**

证据不足时是否正确说明无法确认；证据充分时是否不必要地拒答。需要同时关注：
- 无答案样本上的正确拒答率；
- 有答案样本上的错误拒答率。

### 4.2 Evidence 指标

**Document Recall（文档召回率）**

```text
命中的预期文档数 / 预期文档总数
```

单题公式：

```text
|expected_docs ∩ evidence_docs| / |expected_docs|
```

数据集汇总建议采用 micro 平均：

```text
所有样本命中的预期文档总数 / 所有样本预期文档总数
```

也可以计算每题 Recall 后再平均（macro），但两者含义不同：micro 更受文档数多的样本影响，macro 让每道题权重相同。

**限制：文档命中不代表事实覆盖。** 找到了 day02.md，并不说明 Agent 已经提取了“租约过期后旧 Worker 仍可能运行”这个关键事实。

**Fact Coverage（事实覆盖率）**

```text
被证据支持的必需事实点数 / 必需事实点总数
```

事实点需要人工标注，或通过可追溯的规则 / Judge 判断；应保留每个事实点对应的证据片段，便于复核。

**Evidence Precision（证据精确性）**

可按标注的相关证据单元计算：

```text
相关证据单元数 / 返回的证据单元总数
```

如果系统只记录文档名而没有证据片段级相关性标注，就不要声称已经计算了严格意义上的 Evidence Precision。

### 4.3 Decision 指标

Decision Evaluation 不是判断 Agent 是否走了唯一标准路径，而是判断每次关键决策是否在可接受范围内。

**Tool Selection Accuracy**

```text
符合样本可接受工具策略的工具选择次数 / 被评估的工具选择次数
```

若样本允许多个工具，应检查是否属于 acceptable_tools，而不是要求完全等于某个工具名称。

**Argument Validity**

检查工具参数是否满足 Schema、类型、范围和任务语义约束：

```text
参数有效的工具调用数 / 被评估的工具调用数
```

Schema 合法不代表语义正确。例如 query 字段是字符串，但内容与用户问题无关，仍可能是无效参数。

**Stop Decision Quality**

评估两个方向：
- 应继续时是否过早停止；
- 证据已经足够时是否继续无意义探索。

可分别报告正确停止率、过早停止率和不必要继续率。不要只用一个 Stop Accuracy 掩盖两类错误的不同影响。

**Decision 标注建议**

对每个决策点标注：
- 当前已有证据是否足够；
- 可接受的下一步动作；
- 是否允许结束；
- 不允许的动作及原因。

初期用规则判断明确约束；复杂语义再引入人工或 LLM Judge。

### 4.4 Trajectory 指标

**Tool Calls**：一次任务中工具调用尝试的总数。需要明确是否包含被拦截、未执行的重复调用。

**Executed Tools**：真正进入工具执行逻辑的调用数。应与调用尝试数区分。

**Repeat Call Rate**

```text
重复调用尝试数 / 工具调用尝试总数
```

重复调用需要定义“相同”：通常至少包含工具名称和归一化后的关键参数；仅工具名相同不一定是重复，因为查询目标可能不同。

**Tool Error Rate**

```text
实际执行且失败的工具调用数 / 实际执行的工具调用总数
```

被系统拦截、没有执行的重复调用，不应算作一次工具执行错误。

**Limit Rate**

```text
触发 Agent 调用上限的任务数 / 有效评测任务总数
```

触发上限不一定意味着任务失败，但通常需要进一步检查是否预算过紧、检索策略低效或问题本身超出能力范围。

**Average Tool Calls**

```text
工具调用尝试总数 / 有效任务数
```

平均值可能被少数极端长轨迹拉高，建议同时看 P50 / P95 或分位数。

**无效步骤率**可以用于衡量没有带来新证据或有效进展的步骤，但必须先明确“有效进展”的判定规则，不能简单地把所有重复关键词查询都认定为无效。

### 4.5 Reliability、Performance 与 Cost

| 指标 | 推荐定义 | 需要注意 |
| --- | --- | --- |
| Tool Success Rate | 成功工具执行数 / 实际执行数 | 与错误率互补，明确超时是否归为失败 |
| Timeout Rate | 超时调用数 / 有效调用数 | 区分模型超时和工具超时 |
| Cancellation Rate | 被用户或系统取消的任务数 / 已开始任务数 | 取消不一定是系统故障 |
| End-to-end Latency | 请求开始到任务结束的耗时 | 流式请求可另记首 token / 首事件时间 |
| P50 / P95 | 延迟分布的中位数 / 95 分位数 | 不要只看平均延迟 |
| Token Usage | 输入与输出 Token 数 | 分模型、分阶段统计更有诊断价值 |
| Estimated Cost | 各模型 Token 按价格配置估算 | 记录价格版本，避免价格变更导致历史不可比 |

成本估算通常为：

```text
总成本 = Σ(输入 Token × 输入单价 + 输出 Token × 输出单价)
```

需要统一单价单位，例如每百万 Token 的价格。缓存 Token、推理 Token 或不同模型的计费规则可能不同，应按实际供应商账单口径扩展。

## 5. Evaluator：如何把指标变成可执行评分？

### 5.1 Deterministic Evaluator（确定性评估器）

确定性评估器使用代码和明确规则计算指标。适合：
- 文档是否命中；
- 工具调用数、重复调用数；
- 是否触发上限；
- 参数是否符合 Schema；
- 结构化输出是否完整；
- 必须出现的事实标识或状态是否满足。

优点是成本低、可重复、结果容易解释，适合 CI。缺点是难以理解开放式语义，规则可能漏掉边界情况。

Askfolio 当前的 `services/api/eval/agent/trajectory.py` 就是一个初版确定性轨迹评估器：输入步骤事件、最终证据文档名和样本期望，输出单题 Score，再通过 summarize 汇总。

当前实现的口径：
- `tools`：轨迹中的工具调用尝试数，包含重复调用事件；
- `dispatch_attempts`：从总尝试数中扣除重复调用后的非重复分发尝试，包含未知工具名（它会产生工具错误，但没有进入实际工具函数）；
- `tool_errors`：非重复分发尝试中的错误数，包括未知工具名和工具执行错误；
- `tool_error_rate`：`tool_errors / dispatch_attempts`；分母是非重复分发尝试，不是实际成功执行数；
- `repeat_calls`：综合显式 repeated 标记和 tool + normalized target 的重复推断；
- `repeat_call_rate`：`repeat_calls / tools`，分母是全部工具调用尝试；
- `doc_recall`：命中的 expected_docs 数 / 全部 expected_docs 标注数（micro average）；
- `limit_hit`：轨迹中是否出现 limit 事件；
- `success`：普通样本要求命中所有预期文档且未触发 limit；无答案样本要求最终证据池为空、未触发 limit 且没有工具错误；
- `efficient`：成功、工具调用数不超过样本预算、没有工具错误和重复调用。

注意：离线 Trajectory Step 不区分“非重复分发尝试”和“工具函数确实被调用”的所有边界；线上 Trace 的 `agent.tool_calls.executed` 是运行时实际进入工具函数的计数，两者不要混为同一个口径。

**当前限制：**
1. `expected_docs` 只验证文档命中，不等于事实覆盖。
2. 当前 success 是 Research Agent 证据收集阶段的项目定义，不等于最终答案正确率。
3. `efficient` 是当前项目的简单效率门槛，不是普适的 Agent 效率标准。
4. 通过纯函数测试只能证明评分逻辑符合预期输入，不代表真实 Agent 已达到高质量。
5. 评测汇总中的错误率、重复率等指标要结合样本难度和工具策略解释，不应脱离任务分布比较。

### 5.2 LLM-as-a-Judge（模型评审）

当评价维度难以用规则覆盖时，可以让另一个模型按照 Rubric 对结果打分。例如答案是否完整、解释是否清楚、证据是否支持结论。

推荐流程：

1. 输入用户问题、参考答案 / 关键事实、模型回答和必要证据；
2. 提供明确、可操作的评分 Rubric；
3. 要求 Judge 返回结构化 JSON：分数、理由、引用的证据位置、无法判断的原因；
4. 校验 JSON Schema，失败时有限重试；
5. 保存 Judge 模型名称、版本、Prompt 版本和原始评分；
6. 抽取样本交给人工复核，评估 Judge 与人工的一致性。

示例 Rubric：

| 维度 | 1 分 | 3 分 | 5 分 |
| --- | --- | --- | --- |
| Correctness | 核心结论错误 | 大体正确但有明显遗漏或小错误 | 关键结论准确 |
| Completeness | 未回答主要问题 | 回答部分子问题 | 覆盖全部关键子问题 |
| Faithfulness | 多处内容无证据支持 | 大部分有依据，少量推断未标明 | 所有事实性结论均可追溯到证据 |
| Citation Accuracy | 引用无关或错误 | 部分引用支持结论 | 引用准确支持对应结论 |

Rubric 应写清评分对象和证据要求，避免“回答质量高吗”这种过于宽泛的提示。

**Judge 的常见偏差：**
- 位置偏差：倾向选择先出现或后出现的答案；
- 长度偏差：把更长的答案误认为更好；
- 自我偏好：偏向与自身表达风格相似的答案；
- 评分漂移：模型或 Prompt 版本变化导致分数不可比；
- 证据幻觉：Judge 声称证据支持某结论，但引用位置并不存在。

**降低偏差的方法：**
- 隐藏候选答案的模型身份；
- 随机交换 A/B 答案顺序；
- 先按 Rubric 分项评分，不要只给总体印象分；
- 强制 Judge 指出支持结论的证据片段；
- 对无法判断的情况允许输出 `insufficient_evidence`；
- 用人工标注集定期校准，记录一致率或相关性；
- 对关键结论使用规则校验和人工抽样，不把 Judge 分数当绝对真值。

### 5.3 Human Evaluation（人工评估）

人工评估适合建立金标准、判断复杂语义、审核安全风险和校准 Judge。

建议标注界面至少展示：用户问题、参考资料、Agent 轨迹、最终答案、评分标准和标注理由。对关键样本可由两位标注者独立评分，分歧再仲裁。

不要只记录最终分数，也要保存理由和证据位置。没有理由的分数难以用于修复系统。

### 5.4 多种评估器如何组合？

建议分层执行，先便宜、稳定的评估，再运行高成本评估：

```text
样本与 Agent 运行
      ↓
确定性检查
  ├─ Schema / 工具参数
  ├─ 文档命中 / 工具错误 / 重复调用 / 上限
  └─ 结构化输出校验
      ↓
语义评估
  ├─ 事实覆盖
  ├─ 答案正确性 / 完整性 / 忠实度
  └─ 引用支持关系
      ↓
人工抽样与仲裁
      ↓
评测报告与版本比较
```

### 5.5 引用结构检查不等于语义级 Citation Accuracy

最终答案的引用至少有三个不同层次：

1. **引用编号有效性**：答案里的 `[n]` 是否对应本次回答提供的 `Sources`。例如答案写了 `[8]`，但本次只有 1–3 号来源，这是可以用代码确定检查的。
2. **引用覆盖率**：正文段落和列表项是否按要求带有至少一个有效引用。这同样可以做确定性检查，但它只检查“有没有标”，不检查“标得对不对”。
3. **引用支持关系**：引用的原文是否真的支持它前面的论断。这需要结合论断和原文做语义判断，通常由人工或经过校准的 LLM Judge 评估。

因此，Askfolio 当前的 `answers.py` 报告引用编号有效性和正文覆盖率，不把它们命名为完整的 Citation Accuracy。它已接入 `uv run python -m eval.agent.run --answers`：在 Research Agent 收集完 Evidence 后，使用同一份线上 Prompt 构造生成单轮答案，再按这次答案实际提供的 Sources 编号评分。该模式会增加模型调用和费用；它不经过用户额度、缓存、对话历史和问答历史写入，也不等于完整线上请求回放。类似地，字符串匹配不能可靠判断答案是否正确或事实是否完整。

最终答案评测还需要人工标注的参考标准，例如：

- `expected_answer`：参考答案，用于帮助评审理解期望回答，不要求模型逐字复述。
- `required_facts`：回答必须覆盖的关键事实，用于评估 Completeness。
- `supporting_docs`：支持这些事实的预期文档或来源范围，用于人工复核证据链。

这些字段应由人工依据语料标注，不应从模型自己的回答自动生成，否则会形成“模型用自己的答案证明自己正确”的循环。Correctness、Completeness、Faithfulness 和语义级 Citation Accuracy 在 Rubric 与人工校准准备好之前，应保持未评估，而不是填入猜测分数。

## 6. 如何分析一次 Bad Case？

不要只看总分低。应按流水线阶段定位：

1. **输入理解**：是否正确理解问题和用户目标？
2. **路由**：是否进入了正确的 QA / Research Agent 路径？
3. **规划与决策**：下一步动作是否合理？
4. **工具选择**：工具是否适合当前子目标？
5. **参数构造**：查询词、文档 ID、过滤条件是否正确？
6. **工具执行**：工具是否报错、超时或返回空结果？
7. **证据整理**：是否丢失、重复或错误归并证据？
8. **停止判断**：证据不足时是否过早停止，足够时是否仍继续？
9. **最终生成**：答案是否忠实于证据、覆盖问题并正确引用？
10. **传输与展示**：SSE 是否丢事件，前端是否错误展示状态？

示例：用户问“fencing token 如何防止旧 Worker 覆盖结果”，Agent 最终没有找到 day02.md。

| 观察到的现象 | 可能原因 | 应检查的位置 | 修复方向 |
| --- | --- | --- | --- |
| 没有任何工具调用 | 路由或启动条件错误 | ask route、Agent 初始状态 | 修正路由条件和初始状态 |
| 调用了 search，但 query 偏题 | 决策或参数构造错误 | agent.turn 输入、tool 参数 | 改进工具描述或决策约束 |
| search 返回相关文档但没读 | 停止判断错误 | 工具结果、下一轮决策 | 明确证据充分性标准 |
| read_section 报错 | 工具执行问题 | tool Span、异常日志 | 修复工具或有限重试 |
| 找到文档但漏掉 fencing 事实 | 证据抽取问题 | evidence pool、事实标注 | 增加事实覆盖评估 |
| 证据正确但最终回答错误 | QA 生成或引用问题 | llm.answer、答案评测 | 改善上下文构造和 Answer Evaluator |
| 后端事件正确但 UI 缺步骤 | SSE / 前端状态问题 | SSE 原始事件、前端 reducer | 检查事件解析和状态更新 |

Bad Case 的产物不只是一个修复任务，还应形成一条新的、可重复运行的评测样本。

## 7. Observability：如何设计能定位问题的信号？

### 7.1 关联标识

建议在请求入口生成或传播 request_id、task_id、trace_id，并确保 Agent 节点、工具调用和外层 QA 能关联到同一任务。用户身份标识应匿名化或使用内部不可逆 ID。

### 7.2 Span 设计

推荐按业务阶段命名 Span，例如：
- ask：一次用户问答请求；
- retrieve：初始检索；
- agent.turn：一次 Agent 决策轮次；
- tool.search / tool.read_section：具体工具调用；
- llm.answer：最终答案生成。

Span 的父子关系要反映真实执行上下文。异步并发工具调用要验证 Context 传播，不要只凭图示认定 Span 一定形成期望的树。

### 7.3 属性设计

建议优先记录可聚合、低敏感度的元数据：

| 分类 | 示例属性 |
| --- | --- |
| 关联 | request_id、task_id、trace_id |
| Agent | route、turn_index、finish_reason |
| Tool | tool_name、duration_ms、status、error.type |
| LLM | provider、model、input_tokens、output_tokens |
| Budget | max_steps、used_steps、limit_hit |
| Result | evidence_count、success、failure_category |

默认避免采集完整用户文档、完整 Prompt 和回答。若确需记录内容，应受环境配置控制，并做截断、脱敏、访问控制和保留周期管理。

### 7.4 Metrics 仪表盘

建议按四个视图组织：
- **质量**：Task Success、Document Recall、Fact Coverage、Answer Correctness、Citation Accuracy；
- **效率**：平均工具调用数、重复调用率、平均轮数；
- **稳定性**：工具错误率、超时率、取消率、失败分类；
- **性能与成本**：P50/P95 延迟、首事件延迟、Token、估算成本。

告警阈值应基于实际基线、流量和业务 SLO 制定，不要在没有真实运行数据时随意设定固定数字。

## 8. 从离线评测到线上持续改进

### 8.1 离线评测

离线评测使用固定数据集和相对固定的运行配置，适合：
- 比较 Prompt 或模型版本；
- 验证工具策略修改；
- 检查已知 Bad Case 是否修复；
- 在发布前发现质量退化。

为尽量保证可比性，应固定数据集版本、模型版本、参数、工具配置和评估器版本。模型本身存在随机性时，可以对关键样本重复运行，报告均值、方差或成功次数，而不是只看单次结果。

### 8.2 在线评测与监控

线上请求分布更真实，但存在用户差异、流量变化和反馈稀疏等问题。可组合：
- 自动采集低敏感度 Trace / Metrics；
- 对错误、超时、低证据覆盖和用户负反馈采样；
- 对部分请求运行离线 Judge 或人工审核；
- 按版本、模型、路由和场景切分趋势。

在线指标变化不一定意味着模型变差，也可能是用户问题分布改变、文档库更新或下游工具故障，需要结合分群和 Trace 判断。

### 8.3 Bad Case 回归闭环

```text
线上请求与 Trace
       ↓
筛选异常 / 低质量候选
       ↓
脱敏与人工复核
       ↓
标注问题原因和期望行为
       ↓
加入版本化评测集
       ↓
修改 Prompt / 工具 / 检索 / 流程 / 模型
       ↓
运行离线回归
       ↓
比较质量、效率、成本
       ↓
灰度发布并继续观察
```

不是所有线上日志都应直接进入评测集，更不能未经授权和隐私审查直接用于训练。

## 9. Askfolio 当前实现映射

以下是当前代码与通用评测体系的对应关系。这里区分“已有实现”和“后续计划”，避免把路线图误认为已上线功能。

| 能力 | 当前状态 | 代码位置 / 说明 |
| --- | --- | --- |
| Research Agent 轨迹事件 | 已实现基础能力 | `services/api/app/modules/ask/agent/graph.py` |
| 重复调用轨迹标记 | 已实现 | 被拦截的重复调用记录 `repeated=true`，不执行工具 |
| UI 隐藏拦截事件 | 已实现 | `apps/web/src/features/ask/components/search-steps.tsx` 过滤未执行事件 |
| 确定性轨迹评分 | 已实现初版 | `services/api/eval/agent/trajectory.py` |
| 测试样本 | 已有 10 条 | `services/api/eval/agent/questions.jsonl` |
| 评测运行器 | 已实现初版 | `services/api/eval/agent/run.py`，运行真实 Research Agent；`--answers` 可选生成最终答案并评估引用结构 |
| Trace | 已实现基础能力 | `tracing.py` 使用 OpenTelemetry；Research Agent 结束时将轮数、工具尝试 / 执行 / 重复 / 错误数、证据量和停止原因汇总到 `ask` 根 Span。它们是 Span 属性，尚非独立 Metrics 时序数据或 Dashboard |
| 最终答案引用结构评测 | 已实现初版 | `answers.py` + `--answers` 检查引用编号有效性和正文引用覆盖 |
| Decision Evaluator | 已实现初版 | `decisions.py` 评估可接受工具策略、参数 Schema 和停止决策 |
| 证据支持文档覆盖 | 已实现初版 | `evidence.py` 检查每个必需事实的 `supporting_docs` 是否至少有一份进入最终 Evidence；是文档级代理，不证明证据片段语义上蕴含事实 |
| 证据原文区间覆盖 | 已实现初版 | `supporting_spans` 标注文档字符区间；检查该区间是否完整落入最终 Evidence；a1–a10 共 39 条事实均有标注，不代表语义蕴含 |
| 答案必需事实覆盖 | 已实现试点 | `judge.py` 对 10 条人工标注样本逐项评估最终答案是否覆盖事实；不等同于检索证据覆盖 |
| LLM Judge | 已接入初版，未校准 | `judge.py` 定义四维 Rubric，`--judge` 显式运行；仍需人工评分对照与一致性分析 |
| 在线 Metrics / Dashboard / Alerts | 尚未形成完整闭环 | 需要指标导出、仪表盘和基线阈值 |
| Bad Case 自动回流 | 尚未实现完整流程 | 需要筛选、脱敏、人工复核和回归集管理 |

### 9.1 当前轨迹评分如何理解？

当前评分器的输入是按顺序排列的 Step 事件、最终证据文档名和样本期望。它保持纯函数，不访问数据库，也不调用模型，因此适合做稳定的单元测试。

需要特别注意：
- 当前普通样本成功条件是预期文档全部命中且没有触发 limit；
- 无答案样本要求最终证据池为空、没有触发 limit 且没有工具错误；
- 初始 RAG 检索不计入 Agent steps；
- 重复调用尝试会计入 `tools`，但从 `executed_tools` 中排除；
- 当前 `efficient` 是项目定义的简单门槛，不应被解释为完整效率质量评价。

### 9.2 推荐的后续代码拆分

```text
services/api/eval/agent/
├── questions.jsonl       # 版本化样本和标注
├── run.py                # 运行真实 Agent；--answers 可选生成最终答案
├── trajectory.py         # 轨迹确定性评分（已实现初版）
├── evidence.py           # supporting_docs 文档覆盖 + supporting_spans 原文区间覆盖
├── decisions.py          # 工具策略、参数 Schema、停止决策评分（已实现初版）
├── answers.py            # 引用编号有效性与正文引用覆盖（已实现初版）
├── judge.py              # LLM Judge Rubric、结构化结果校验与汇总（初版已实现）
├── report.py             # JSON / Markdown 报告（后续）
└── datasets/             # 数据集版本和标注说明（后续）
```

证据覆盖评估在默认 `eval.agent.run` 中执行，分为两个不同口径：

- **Supporting-document coverage**：检查每个事实标注的 `supporting_docs` 是否至少有一份出现在 Agent 最终 Evidence 中。它是文档级代理指标。
- **Evidence-span coverage**：对提供 `supporting_spans` 的事实，检查人工标注的原文字符区间是否被同一文档的最终 Evidence 区间完整包含。目前 a1–a10 的 39 条事实均有区间标注；`char_start` / `char_end` 使用规范文本的 Python 字符索引，`quote` 保存对应原文，单测逐字校验区间与原文一致；报告同时展示整体与逐题覆盖率。

区间覆盖能证明指定原文片段被取回，但不能证明该片段在语义上足以支持事实；语义蕴含评估仍需人工或经过校准的 Judge。当前标注覆盖 10 道题、39 条事实，尚未通过真实 Agent 检索运行得到覆盖率基线。当前 a1–a10 均有事实与支持文档标注；Judge 尚未经过人工校准，且样本规模仍有限。

离线答案生成 helper 位于 `services/api/eval/answering.py`，复用线上 `build_system_prompt` / `build_user_message`。`--answers` 使用默认回答偏好，不回放线上用户额度、缓存和对话历史；`--judge` 仅对含 `expected_answer` / `required_facts` 的样本额外调用 Judge。

## 10. 建议学习顺序与自测问题

建议按下面顺序学习，避免一开始就陷入某个评分算法：

1. 先理解 Evaluation、Trace、Trajectory、Observability 的区别；
2. 理解评测数据集和标注规范；
3. 掌握 Task、Evidence、Decision、Trajectory 四层指标；
4. 读懂 Askfolio 当前 `trajectory.py` 的评分逻辑；
5. 学习 Deterministic Evaluator、LLM Judge 和 Human Evaluation 的分工；
6. 学习 Bad Case 如何定位到检索、工具、决策、生成或传输阶段；
7. 最后理解在线 Metrics、告警和回归闭环。

自测时，尝试回答：

- 为什么 Agent 不能只看最终答案？
- Document Recall 为什么不等于 Fact Coverage？
- Tool Calling 的尝试数和实际执行数为什么要分开？
- 为什么重复调用率的分母要明确？
- 工具选择评测为什么不应强制唯一工具路径？
- Correctness 和 Faithfulness 有什么区别？
- LLM Judge 为什么需要人工校准？
- 为什么同一个测试集、模型和 Prompt 版本需要被记录？
- 如何从 Trace 找到一个 Bad Case 的根因？
- 为什么离线 Evaluation 不等于在线 Observability？

---

## 参考资料与进一步阅读

学习时优先阅读原始概念和框架文档，再结合 Askfolio 实现验证：

- OpenTelemetry：Trace、Span、Context、Metrics 的概念与语义约定。
- LangGraph：Graph State、节点、边、Checkpoint 和执行恢复。
- RAG 评测框架资料：检索相关性、上下文精确率 / 召回率、答案忠实度等指标。
- LLM-as-a-Judge 研究：Rubric 设计、Pairwise Comparison、Judge 偏差和人工校准。
- Agent Benchmark 研究：任务成功、工具使用、执行轨迹和环境交互评估。

> 具体第三方工具或框架的指标名称可能相似但定义不同。引用某个框架的指标时，应以该框架当前版本的官方定义为准，不要把不同口径的同名指标直接横向比较。
