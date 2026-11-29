# 学习链路的 LangGraph 主流程

> 状态：**Day 10 ✅ 线性图已跑通**（`services/api/app/modules/learn/graph/`，日志 [`day10.md`](../../log/day10.md)），**Day 11 ✅ interrupt + MongoDB 存档器 + 追问 + 三种题型 + 真模型 + 三个接口**（日志 [`day11.md`](../../log/day11.md) 第五、六部分；**现在的实现以 [`docs/learn-loop.md`](../../learn-loop.md) 为准**，这份是动手前的设计稿），**Day 12 ✅ 切节 + 学习链路评测**（日志 [`day12.md`](../../log/day12.md)），**Day 13 ✅ 接上界面**（日志 [`day13.md`](../../log/day13.md)）。产品形态见 [`learning-loop.md`](../learn/learning-loop.md)（第七、八节），LangGraph 的基础概念见 [`docs/learning/agent/langgraph-agent.md`](../../learning/agent/langgraph-agent.md)。
> 前端已经按这里的数据形状做好了假数据界面：`features/learn/utils/model.ts`（类型，现在在 `packages/core/src/learn/model.ts`）和 `mock.ts`（假数据，已删）。


> **和现在代码的差别**（2026-11-28 核对）：这是动手前的设计稿，下面这些地方实现时改了，以 [`docs/agents.md`](../../agents.md) 第三部分和 [`learn-loop.md`](../../learn-loop.md) 为准：
> - 每轮题数由用户设置定（5 / 10 / 15 / 20，默认 10），不是固定 10 道
> - 状态里没有 `kb_id`、`user_id` 字段（知识库在 `scope` 里）；`Result` 还记着节、讲到了什么、漏了什么
> - 混合范围和从 Ask 带来的一问，都是在范围内均匀挑段落，不是按 Next up 规则或检索
> - `interrupt` 的内容是 `{"index", "follow_up"}`；追问不换掉 `current`，追问的问题放在 `follow_up` 字段，而且通常在批改的同一次调用里写好，不单独调模型
> - `summarize` 只用模板，不调模型，也不更新各节状态（状态每次从作答记录现算）
> - `after_grade` 还要看用户设置允许追问（`allow_follow_up`）
> - `learn_rounds` 记的是「停在哪一步」（`waiting`）和交了几道（`recorded`）；没有 `?status=unfinished` 这个接口（没做完的一轮从学习总览里来）
> - 节点都在一个 `nodes.py` 里；接口在 `learn/rounds/router.py`

---

## 一、先分清：我们做的是「工作流」，不是 Agent

参考文章搭的是一个 **Agent**：模型自己决定要不要调用工具，循环由模型驱动（`llm ⇄ action`）。

学习链路是一个 **工作流**：路线由代码写死，模型只负责节点里的事（出一道题、批改一个回答、写一句讲解）。理由在 `learning-loop.md` 里定过：一轮学习的步骤是固定的，让模型决定流程只会多出不可控和不可测的地方。

两者用的是同一套积木，对照着看：

| 积木 | 参考文章（Agent） | 我们（学习一轮） |
|---|---|---|
| State | `messages`：对话历史，`operator.add` 追加 | 一轮的进度：范围、题目、第几题、作答、批改结果；`results` 用 `operator.add` 追加 |
| 节点 | `llm`（调模型）、`action`（执行工具） | 出题、等作答、批改、追问、记录、总结 |
| 条件边 | `exists_action`：模型要工具吗 | `after_grade`：漏了要点、还没追问过吗；`after_record`：还有下一题吗 |
| 循环 | `action → llm` | 每道题一圈；追问时回到「等作答」 |
| 谁决定分支 | 模型（`tool_calls`） | 代码（批改结果 + 计数） |
| 持久化 | 只介绍了概念 | **必须有**：MongoDB 存档器，Continue 就是接着跑同一个 thread |
| 人工参与 | 只介绍了概念 | **必须有**：`interrupt` 停在「等作答」，用户提交后 `Command(resume=…)` 继续 |
| LangChain | 用（消息类型、`bind_tools`） | **不用**：状态是普通字段，节点里调自己的 LLM 网关（`app/llm/`） |

---

## 二、一张总图

```
START
  │
  ▼
prepare_round ──────────── 选范围：一节 / 一份文档 / 混合 / Ask 带来的一问 → 取出原文片段 → 一次出 10 道题
  │
  ▼
make_question ◄─────────────────────────────┐   取出下一道题（已经出好的）
  │                                         │
  ▼                                         │
wait_answer ◄──────────┐   ⏸ interrupt：把题给前端，等用户作答
  │                    │
  ▼                    │
grade                  │   批改：快速检查比对选项（不调模型）/ 用自己的话讲 → 模型对照原文 / 闪卡 → 用户自评
  │                    │
  ├─ 漏了要点，还没追问过 ─→ follow_up ─┘   出一个追问（只追问一次）
  │
  ▼
record                     记下这题的结果（results 追加一条），题号 +1
  │
  ├─ 还有下一题 ──────────────────────────────┘
  │
  ▼
summarize                  这一轮的收获：弄清楚的、值得再看的（带原文出处），更新各节的软状态
  │
  ▼
END
```

---

## 三、State：一轮学习的「记事本」

```python
class Question(TypedDict):        # 和前端 model.ts 的 Question 一一对应
    id: str
    kind: Literal["choice", "explain", "card"]
    prompt: str                   # 题目 / 闪卡正面
    choices: list[str] | None     # 快速检查才有
    answer: int | str             # 选择题的正确选项下标 / 用自己的话讲的要点 / 闪卡背面
    explanation: str              # 讲解，带 [n] 角标
    sources: list[Source]         # 角标对应的原文片段（文件名 + 原句 + 标亮部分）
    takeaway: str                 # 答对后的收获一句话
    section_id: str               # 出自哪一节（混合练习时每题标出处）

class Result(TypedDict):
    question_id: str
    right: bool
    answer: str                   # 用户写的 / 选的
    followed_up: bool

class RoundState(TypedDict):
    # 开始时就定下的
    kb_id: str
    user_id: str
    scope: Scope                  # level: section / document / mixed / question
    preference: Literal["auto", "quick", "explain", "cards"]
    round_length: int             # 10

    # 跑的过程中变化的
    passages: list[Passage]       # prepare_round 取出的原文片段（出题和批改都要对照它）
    questions: list[Question]     # 出好的题，题型在开局时就定了（2026-11-29 起开局先写 2 道，第 3 题时补上其余的）
    index: int                    # 第几题（从 0 开始）
    current: Question | None      # 正在答的这道题
    answer: str | None            # 用户这次的作答（interrupt 恢复时写进来）
    verdict: Literal["right", "missing", "wrong"] | None   # 批改结论
    followed_up: bool             # 这道题追问过没有
    results: Annotated[list[Result], operator.add]   # 每题一条，只追加
    summary: Summary | None
```

要点：
- **只有 `results` 用 reducer 追加**，其余字段节点返回什么就覆盖成什么（参考文章 3.1 节）。
- **出题、批改都只看 `passages`**：讲解和出处必须来自原文片段，不让模型凭空发挥（和问答的「每句话有出处」同一个原则）。

---

## 四、每个节点

| 节点 | 读 | 写 | 调模型？ | 说明 |
|---|---|---|---|---|
| `prepare_round` | scope, preference | passages, questions, index=0 | 是（出一批题） | 一节：取这一节的父块；一份文档：每节取一些；混合：按 Next up 规则挑节；Ask 带来的一问：用现有检索取相关块。然后定好整轮 10 道题出自哪段、什么题型，先写前 2 道（2026-11-29 起；其余的后台写，见 `learn-loop.md` 3.2）；每道题的题型 = preference ≠ auto ? preference : 按它出自那一节的软状态自动选（规则和前端 `autoMode` 一致） |
| `make_question` | questions, index | current, followed_up=False（第 3 题时还有 questions） | 一般不调 | 从 `questions` 里取第 `index` 道；用完了（第 3 题）取后台写好的其余题目，取不到当场写 |
| `wait_answer` | current | answer | 否 | `answer = interrupt({"question": current, ...})`：图停在这里存档，前端拿到题；用户提交后带着作答恢复 |
| `grade` | current, answer, passages | verdict | 只有「用自己的话讲」调 | 快速检查：比对选项下标；闪卡：用户自评就是结论；用自己的话讲：模型对照原文判断讲到了没有、漏了哪一点 |
| `follow_up` | current, verdict | current（换成追问题），followed_up=True | 是 | 针对漏掉的那一点问一句，回到 `wait_answer` |
| `record` | current, verdict, answer | results（追加一条），index+1 | 否 | 记一条作答记录：以后算软状态、显示「答过的题」都用它 |
| `summarize` | results, passages | summary | 是（或模板） | 弄清楚的、值得再看的 + 原文出处；更新各节的软状态（规则见 `learning-loop.md`） |

**条件边**：

```python
def after_grade(state) -> str:
    if state["verdict"] == "missing" and not state["followed_up"]:
        return "follow_up"           # 只追问一次
    return "record"

def after_record(state) -> str:
    return "make_question" if state["index"] < state["round_length"] else "summarize"
```

**题型一轮里不能换**：题型在 `prepare_round` 出题时就定了（自动按每一节的掌握程度，或者用户设置里固定的那一种），见第七节第 1 条。

---

## 五、持久化和接口

- **存档器**：MongoDB（`langgraph-checkpoint-mongodb` 的 `MongoDBSaver`，和项目同一个库，集合 `learn_checkpoints` / `learn_checkpoint_writes`）。它只接受同步的 `MongoClient`，所以另开一个小连接池（`app/modules/learn/graph/checkpoint.py`，原因和出处见 `day11.md` 第五部分）。`thread_id` = 这一轮的 id；`learn_rounds` 集合记着每一轮是谁的、交了几道（权限和防重复提交）。
- **Continue**：首页的「没做完的一轮」就是一个停在 `wait_answer` 的 thread；点 Continue = 读这个 thread 的当前状态，把正在等的那道题给前端。
- **接口**（FastAPI，前端经 Next 的 Route Handler 转发，和问答同一个模式）：

| 接口 | 做什么 |
|---|---|
| `POST /knowledge-bases/{kb_id}/learn/rounds` | 新开一轮：建 thread，跑到第一个 `interrupt`，返回第一道题 |
| `POST /learn/rounds/{round_id}/answer` | 提交作答：`Command(resume=…)` 跑到下一个 `interrupt` 或结束，返回批改、讲解和下一题（或收获） |
| `GET /learn/rounds/{round_id}` | 读当前状态：Continue、刷新页面时用 |
| `GET /knowledge-bases/{kb_id}/learn/rounds?status=unfinished` | 首页的「没做完的一轮」（还没做，查 `learn_rounds` 就行） |

- **代码放哪**：`services/api/app/modules/learn/graph/`：`state.py`（类型）、`graph.py`（搭图、编译）、`nodes/`（每个节点一个文件，题型各自的出题 / 批改实现可替换）、`prompts.py`；路由在 `app/modules/learn/router.py`。
- **测试**：节点用假的 LLM 网关测（返回固定的题和批改），图用内存存档器测完整一轮：开始 → 停在第一题 → 恢复 → 追问 → 下一题 → 收获。

---

## 六、搭建顺序（下表是最初的排法；实际 11、12 两行都在 Day 11 做完，13、14 对应 `architecture.md` 的 Day 12、13）

每一步都要能跑、能讲清楚，先用假 LLM，最后才接真模型。

| 天 | 做什么 | 学到的 LangGraph 概念 | 怎么算做完 |
|---|---|---|---|
| **10** | 线性图：`prepare_round → make_question → grade → record → summarize`，只有快速检查，题目由假模型一次出 10 道，作答先写死在输入里 | State、节点、普通边、`compile`、`invoke`、reducer | pytest：一次 `invoke` 走完一轮，`results` 有 N 条 |
| **11** ✅ | 加 `wait_answer`（`interrupt`）+ MongoDB 存档器 + 开始 / 作答 / 读取三个接口 | `thread_id`、`interrupt`、`Command(resume=…)`、checkpointer | 开一轮 → 停在第一题；进程重启后用同一个 round_id 还能接着答 |
| **12** ✅（在 Day 11） | 加 `follow_up` 和两条条件边（追问、下一题）；题型节点可替换：快速检查 / 用自己的话讲 / 闪卡；接真模型出题和批改 | `add_conditional_edges`、循环 | 「用自己的话讲」漏了要点会追问一次 |
| **13** | 切节（没有标题的文档由模型切节起名，顺带出建议问题）；学习链路的评测骨架（harness 计划 H12：出题有没有依据、批改金标集） | 离线流水线（worker 里跑，不是这张图） | 评测能跑出分数；没有标题的 PDF 也能分出章节 |
| **14** | 接上界面：把 `mock.ts` 换成接口；Continue、收获页、软状态用真数据；线上打开 Learn 开关 | — | 端到端测试走完一轮真实的学习 |

---

## 七、开始前定下的几件事（2026-11-17）

### 1. 出题：一次出一批，一批 10 道（= 一整轮）

- `prepare_round` 之后一次模型调用出 10 道题（题目、答案、讲解、出处一起出），存进 State 的 `questions`；`make_question` 不再调模型，只是从 `questions` 里取第 `index` 道。
- **代价**：第一题要等这一次调用出完（10 道带讲解，估计十几到几十秒）。前端在 `prepare_round` 期间显示「正在根据你的文档出题」，后面每道题都是秒出。以后如果嫌慢，可以把调用改成流式、出完第一道就先给前端。
- **题型在出题前就定好，一轮里不能换**（2026-11-17 定）：自动按每一节的掌握程度，或者用户设置里固定的那一种。界面上去掉了一轮里的「Change」，只保留「是哪种、为什么」的说明；首页题型设置的改动从下一轮开始生效。
- 追问、「用自己的话讲」的批改、收获总结仍然是单独的调用。

### 2. 额度：按「一轮」算，学习单独一份每日额度（已定，N 待定）

- **用户看到的**：免费用户每天 N 轮学习（比如 3 轮），和提问的免费额度分开；**开一轮时扣**，中途放弃也算用掉；用自己 API key 的用户不限。
- **为什么不按模型调用次数**：一轮要调几次模型，取决于题型和答得怎样（全是快速检查和闪卡：出题 + 总结约 2 次；全是「用自己的话讲」、次次追问：最多约 22 次），用户没法预期「答一道题扣几次」，体验像在被计费。按轮扣，用户只需要知道「今天还能练几轮」。
- **为什么不和提问共用额度**：一轮的成本是一次提问的好几倍，共用的话学一轮就把提问用光了。
- **成本兜底在内部**：一轮的模型调用次数有上限（每题最多追问一次、一轮 10 题），每次调用照常记进 `llm_usage`，用来统计真实成本、以后调 N。

### 3. 存档器：用异步版（`AsyncMongoDBSaver`）→ **后来改成官方的同步版 `MongoDBSaver`**

> **更正（2026-11-17，Day 11）**：下面这张表是动手前的判断。实际装上才发现异步版在 `langgraph-checkpoint-mongodb` 0.3.0 已被删除，官方现在的用法是同步的 `MongoDBSaver` 加上它的 `a*` 方法（在线程池里跑，不卡事件循环）。下表里「同步版会卡住事件循环」对官方现在的实现不成立。出处和最终做法见 `day11.md` 第五部分、`docs/learn-loop.md` 第五节。

| | 同步版（`MongoDBSaver`） | 异步版（`AsyncMongoDBSaver`） |
|---|---|---|
| 和现在的代码 | FastAPI 是异步的，在请求里直接跑同步的数据库读写会**卡住事件循环**（这段时间其他请求都在等）；要么把整张图丢进线程池跑，要么到处 `run_in_threadpool` | 一致：图用 `await graph.ainvoke(...)`，节点写成 `async def` |
| 节点里调模型 | 我们的网关**只有异步接口**（`async` 流式），同步节点里调它要另起事件循环或线程，很别扭 | 节点里直接 `async for` 调网关 |
| 资料和稳定性 | 例子多，最先有 | 例子少一些；要确认版本搭配（下面） |
| 测试 | 简单 | 测试要用 pytest-asyncio（项目已经在用） |

结论：**用异步版**。同步版唯一的好处是写起来少几个 `await`，但要和异步的 FastAPI、异步的模型网关拼在一起，反而更复杂、还有卡住整个服务的风险。

Day 11 开始前先验证了两件事：
- **依赖**：`langgraph-checkpoint-mongodb`（0.5.x）依赖 `langchain-mongodb`，会装上完整的 LangChain、numpy 等。LangGraph 本身也依赖 `langchain-core`。所以「不引入 LangChain」实际是**代码里不用 LangChain 的接口**，装是一定会装一部分的。先接受，看 Docker 镜像变大多少；如果太大，再考虑基于 `langgraph-checkpoint` 的接口自己写一个用 Motor 的存档器（约一两百行，也是不错的学习材料）。
- **驱动**：项目从 Motor 换到了 PyMongo 自带的异步客户端（Motor 已被官方弃用）。**更正**：原先以为存档器也用这个异步客户端、可以共用连接池，实际上 0.3.0 起官方存档器只接受同步客户端（异步方法在线程池里跑），所以它另开一个小连接池。出处见 `day11.md` 第五部分。

### 4. 软状态：只存作答记录，读的时候再算

`summarize` 不直接改章节状态，只把每题的作答记录（`results`）存下来；章节的软状态、首页和文档页的进度，读的时候按 `learning-loop.md` 的规则从作答记录算出来。以后改规则（比如加间隔复习），不用回头改数据。
