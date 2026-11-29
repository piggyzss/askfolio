# 学习链路的后端：设计和实现

> 写于 2026-11-17（Day 11 结束时）；Day 12 加了切节和评测（第七节 7.1、7.3，第十一节），Day 13 接上界面（第十二节）后更新。讲的是**现在代码里的样子**。动手前的设计稿在 [`ideas/agent/learn-graph.md`](ideas/agent/learn-graph.md)，产品形态在 [`ideas/learn/learning-loop.md`](ideas/learn/learning-loop.md)，LangGraph 的通用概念在 [`learning/agent/langgraph-agent.md`](./learning/agent/langgraph-agent.md)。
> 2026-11-28 按代码核对过一遍（每轮题数可设、追问开关、自适应辅导、四个接口）。所有智能体和工作流放在一起的总览见 [`agents.md`](agents.md)。
> 代码都在 `services/api/` 下，下面的路径省略这个前缀。

---

## 现状
────────────────────────────────────────
部分: 一轮练习（Learn）
怎么跑的: 用 LangGraph 画成一张图（app/modules/learn/graph/graph.py）：准备 → 出题 → 等作答 → 批改 →（漏了就追问）→ 记录 → 下一题
  / 总结。往哪走由 after_grade、after_record 这两个代码函数判断
算哪种: 工作流，用了 LangGraph
────────────────────────────────────────
部分: 其他调模型的地方
怎么跑的: 出题、批改、写追问、语音校对、报告点评、切节、建议问题，都是「发一次提示词，拿回一段 JSON」（ask_json）
算哪种: 都不是，单次调用

所以，项目里用了 LangGraph，但用它做的是工作流。之所以要用 LangGraph，不是为了让模型做决定，而是因为一轮练习要跨很多次请求，中间要停下来等用户作答（interrupt），还要在服务器重启后从存档接着做（存档器）。手写的话，就是你刚才在文档第 5 节看到的那堆 db.save 和 if step == ...。

graph.py 文件开头的注释也写了这一点：文档里那张 agent 图的循环是「模型驱动的」，而这张图的循环是「代码驱动的」（看题号决定）。两者用的是同一套积木：节点、边、条件边。

第一个真正的 agent

你另一个窗口正在做「自适应辅导」（docs/ideas/agent/adaptive-tutor.md、app/modules/learn/graph/adaptive.py），排在 Day 20。它和现在一轮练习的区别正好在「谁决定下一步」：

- 现在：开局就定好整轮 10 道题出自哪段、什么题型（先写好前两道，其余的在后台写），之后按顺序做，答错了也不调整。
- 自适应：每做完一道，模型看刚才的作答，决定下一步是出题、先讲一讲，还是结束；出题的话，再决定考哪一点、用什么题型。

它是混合式的：
- 模型决定：做什么。
- 代码决定：这个点练熟了没有、什么时候必须收尾，并检查模型的决定合不合规则。

这样模型有自主权，但关键数字和边界不交给它，和学习报告「数字由程序算，模型只写点评」是同一个原则。

问答以后也可能改成 agent 式检索：模型自己决定要不要再搜一次、换个词搜。这已经记在 docs/ideas/agent/mcp.md 里，排在以后。



1. 固定的一轮（原来的 Learn）：还是工作流，没有变。
开局定好整轮的出题计划（每轮几题由用户设置定：5 / 10 / 15 / 20，默认 10），先写前两道、其余的在后台写，按顺序做，往哪走由 after_grade、after_record 这两个代码函数决定。

2. 自适应的一轮（从报告进入）：工作流里嵌了一个智能体，是混合式。
- 智能体的部分：只有 decide 这一个节点。每做完一道题，由模型在运行时决定下一步：出一道题（考哪个目标、哪一点、用什么题型），还是先讲一讲。这一轮具体走哪条路，事先不知道，所以这一步符合智能体的定义。
- 工作流的部分：其余都是代码写死的：
  - 停下等作答（interrupt）、批改、追问、记录，沿用原来的节点；
  - 什么时候结束由代码判断（目标都练熟了、到 15 题、调模型的次数快到上限）；
  - 模型的决定由代码检查，不合规则就重问，再不行由代码兜底。

所以准确的说法是：自适应的一轮是「工作流 + 智能体决策节点」的混合式，不是一个完全自主的智能体。 模型能决定的范围很窄，只在两个动作里选，也决定不了什么时候结束。

这正是 Anthropic 在《Building Effective Agents》里推荐的做法：外面用工作流兜住流程和边界，只把事先说不清的那一步交给模型。

## 一、一句话和一个例子

**一句话**：用户在一个知识库上「练一轮」，系统从他的文档里出一轮题（默认 10 道，设置里能改成 5 / 15 / 20），一道一道地问；每答一道就批改、讲解、给出原文出处；「用自己的话讲」漏了要点会追问一次；做完给一份收获。

**一轮在用户眼里是这样的**（三个接口，按时间顺序）：

```
用户点「开始练习」          POST /knowledge-bases/{kb_id}/learn/rounds      → 第 1 题（不带答案）
用户选了 B                 POST /learn/rounds/{id}/answer  {index: 0, answer: "1"}
                                                                          → 第 1 题的批改 + 第 2 题
用户用自己的话讲第 2 题     POST /learn/rounds/{id}/answer  {index: 1, answer: "…"}
                          （讲得不全）                                     → 还是第 2 题 + 一句追问
用户回答追问               POST /learn/rounds/{id}/answer  {index: 1, follow_up: true, answer: "…"}
                                                                          → 第 2 题的批改 + 第 3 题
……
交完第 10 题                                                               → 收获（答对几道、值得再看的）
用户刷新页面 / 明天回来     GET  /learn/rounds/{id}                         → 停在哪就是哪
```

一轮横跨很多次请求，中间服务器可能重启、用户可能隔了一天。这正是本链路要解决的核心问题：**一个多步骤的流程，怎么在请求之间「停下来」又「接着走」**。答案是 LangGraph 的 `interrupt` 加上存档器（checkpointer），下面逐层讲。

---

## 二、整体分层

```
前端（网页 Learn 标签、手机 App 学习页）
   │  HTTP
   ▼
接口层   app/modules/learn/rounds/router.py 四个接口（开一轮、交答案、读一轮、语音改字）；组装「这一轮要用到的外部东西」（Learning）
   │
   ▼
服务层   app/modules/learn/rounds/services/round.py       权限、用谁的 key、防重复提交、出错后怎么接着来
         app/modules/learn/rounds/services/view.py  状态 → 返回的形状（题目不带答案）
   │
   ├──► 图     app/modules/learn/graph/graph.py + nodes.py + state.py     流程本身：先做什么、再做什么、什么时候停
   │      │
   │      ├──► 存档器  app/modules/learn/graph/checkpoint.py               每一步的状态存进 MongoDB
   │      ├──► 取原文  app/modules/learn/services/passages.py              按章节取（PassageSource 接口的实现；读数据库，所以不在 graph/ 里）
   │      └──► 出题批改 app/modules/learn/graph/tutor.py + prompts.py      调模型（QuestionWriter / Grader 接口的实现）
   │
   ├──► 索引卡  app/modules/learn/repositories/rounds.py             这一轮是谁的、用谁的 key、正在等哪一步
   └──► 额度   app/modules/settings/services/llm_access.py                    选 key、扣「学习轮数」
```

几个原则贯穿全部代码：

1. **图只管流程，不管业务细节**。图不知道数据库、不知道用户是谁、不知道模型是哪家；它通过三个**接口**（Python 的 `Protocol`，类似 TypeScript 的 interface）拿原文、出题、批改。真实现和测试用的假实现可以随便换。
2. **这是工作流，不是 Agent**。走哪条路由代码里的条件决定（题号到没到 10、漏没漏要点），不是让模型决定「下一步做什么」。模型只在节点里干具体的活。
3. **出题和批改只依据原文**。和问答链路「每句话有出处」是同一个原则。

---

## 三、图：节点、边、两个循环

### 3.1 整张图

```
START → prepare_round → make_question → wait_answer → grade
                             ▲               ▲ (interrupt)  │
                             │               │              ├─ 漏了要点，没追问过 → follow_up ┐
                             │               └──────────────┼─────────────────────────────────┘
                             │                              └─ 否则 → record ┬─ 做完 → summarize → END
                             └─────────── 还有下一题 ────────────────────────┘
```

LangGraph 自己画出来的结构（`get_graph().draw_mermaid()`，虚线是条件边）：

```mermaid
graph TD;
  __start__ --> prepare_round --> make_question --> wait_answer --> grade;
  grade -.-> follow_up;
  grade -.-> record;
  follow_up --> wait_answer;
  record -.-> make_question;
  record -.-> summarize;
  summarize --> __end__;
```

**两个循环，都是条件边**：

- **大循环**（下一题）：`record → make_question`。判断函数 `after_record`：`index < round_length`（这一轮的题数）就回去出下一题，否则去 `summarize`。
- **小循环**（追问一次）：`grade → follow_up → wait_answer`。判断函数 `after_grade`：批改结论是「漏了要点」**并且**这道题还没追问过**并且**用户设置允许追问（`allow_follow_up`，默认开），就去追问；其余情况去 `record`。「还没追问过」这个条件保证每道题最多追问一次，循环一定会结束。

### 3.2 每个节点

文件：`app/modules/learn/graph/nodes.py`。每个节点就是一个函数：收到整个状态，**只返回要改的字段**。

| 节点 | 做什么 | 调模型？ | 读 → 写 |
|---|---|---|---|
| `prepare_round` | 取原文 → 定整轮每道题的题型 → **先写前 2 道**（`FIRST_BATCH`） | 是（一次） | scope、preference → passages、questions（2 道）、index=0 |
| `make_question` | 取第 `index` 道；把上一道的批改、追问字段全部清空。状态里的题用完了（第 3 题）：先取后台写好的其余题目，取不到当场写 | 一般不调（取不到时调一次） | questions、index → current（第 3 题时还有 questions 补全），清空 answer / verdict / covered / missing / follow_up… |
| `wait_answer` | `interrupt()` 停下来等作答 | 否 | → answer |
| `grade` | 按题型批改（见 3.3） | 只有「用自己的话讲」调 | current、answer、passages → verdict、covered、missing、prepared_follow_up（漏了要点时顺带写好的追问） |
| `follow_up` | 针对漏掉的那一点问一句 | 一般不调（批改时已顺带写好 `prepared_follow_up`，直接用；模型没给才单独调一次） | current、missing、prepared_follow_up → follow_up、followed_up=True、first_answer |
| `record` | 记一条作答记录，题号 +1 | 否 | → results（**追加**一条）、index+1 |
| `summarize` | 收获：答对的「收获一句话」、答错的整道题（带讲解和出处） | 否（模板） | results、questions → summary |

**出题：开局先写两道，其余的在后台写**（2026-11-29 起，以前是开局一次写完整轮）。一次写完 10 道要等这一整次调用，第一题出来前用户一直在等；整轮的出题计划（每道出自哪段、什么题型）仍然开局一次定好，只是写题分两次：

1. `prepare_round` 写前 2 道就停在第 1 题，开一轮的请求马上返回。
2. 服务层接着起一个后台任务（`rounds/services/rest.py`）写第 3 题以后的，带上前两道的题干让模型别出一样的（原文不够时同一段会考两次），写好存在索引卡上（`learn_rounds.rest`）。
3. 轮到第 3 题时，`make_question` 通过 `RestOfRound.take` 取：这个进程里还在写就等它写完；写完了就从索引卡读（下一次交答案落在别的实例上也读得到）；都没有（写失败了、进程重启了）就当场写一次。最后一种多花一次出题的钱，但这一轮总能做下去。

为什么后台那一步不放进图里：LangGraph 按「超步」执行，同一步里的节点全部跑完才进下一步。从 `prepare_round` 分出一个「写其余的题」节点和 `make_question` 并行，它们在同一步，开一轮的请求照样要等它写完才走到 `wait_answer`。图停在 `interrupt` 以后这一轮的图也不会自己往下跑。所以写题放在图外面，写好以后由节点取进状态；后台任务不碰存档，存档只由处理请求的那条路往前推，不会两边同时写一轮的存档。

批改仍然是单独的调用；漏了要点时，追问在批改那次调用里顺带写好（2026-11-25 起，省一次来回，见 `docs/ideas/learn/learning-report.md`「提交后批改慢」）。

**题型在出题前就定好**（`plan_modes`）：用户在设置里固定了一种就全用它；选「自动」就按每段原文所在那一节的掌握程度（new → 快速检查，learning / review → 用自己的话讲，familiar / star → 闪卡；只在后端，前端从题目的 kind 知道题型）。一轮里不能换题型。

### 3.3 三种题型，三种批改

| 题型 | 前端怎么答 | `answer` 的值 | 怎么判 |
|---|---|---|---|
| 快速检查（`choice`） | 点一个选项 | 选项下标，如 `"1"` | 和出题时带的正确下标比，不调模型；没答算错 |
| 闪卡（`card`） | 翻过来看背面，自己说记不记得 | `knew` 或 `again` | 用户自评：`knew` 算对 |
| 用自己的话讲（`explain`） | 写一段话 | 用户写的话 | 模型对照**要点**和**原文**判 right / missing / wrong |

「用自己的话讲」的三种结论：

- `right`：要点都讲到了 → 记对，下一题
- `missing`：方向对，漏了要点 → **追问一次**（追问在批改时顺带写好）→ 用户再答 → 两次回答拼在一起再批改一次；还是漏就记成错（漏的那一点进「值得再看」）
- `wrong`：基本不对 → 记错，下一题

### 3.4 State：所有节点共享的「记事本」

文件：`app/modules/learn/graph/state.py`。`RoundState` 是一个 `TypedDict`（带类型的普通字典），分两部分：

- **开始时定下的**：`scope`（练什么范围：一节 / 一份文档 / 整个知识库 / Ask 带来的一问）、`preference`（题型设置）、`round_length`（用户设置的每轮题数，默认 10）、`allow_follow_up`（讲漏了要不要追问）、`mode`（固定一轮 `fixed` 还是自适应 `adaptive`；自适应还有 `goals`、`learner_notes`、`action`、`note`、`lesson`、`lessons`、`wrap_up`，见 `docs/agents.md` 第四部分）
- **跑的过程中变的**：`passages`、`questions`、`index`、`current`、`answer`、`verdict`、`covered`、`missing`、`followed_up`、`follow_up`、`prepared_follow_up`、`first_answer`、`results`、`summary`

**reducer（合并规则）**：节点返回的字段默认**覆盖**原值；只有 `results` 写成了 `Annotated[list[Result], operator.add]`，返回的列表会**追加**到后面。所以 `record` 只返回「这一题的那一条」，十圈下来正好十条。

一条作答记录（`Result`）：题目 id、出自哪一节、对没对、用户的回答、追问过没有、（用自己的话讲时）讲到了什么 / 漏了什么。以后算各节的掌握程度、显示「答过的题」都从它来。

---

## 四、停下来、接着走：`interrupt` 和 `Command(resume)`

这是整条链路最关键的机制。

### 4.1 停下来

`wait_answer` 里只有一行要紧的：

```python
answer = interrupt({"index": state["index"], "follow_up": state.get("follow_up")})
```

第一次执行到这里时，`interrupt()` 不会返回，而是抛出一个特殊信号：

1. 图在这里**暂停**；
2. 当前整个状态**存进存档器**（以 `thread_id` 区分是哪一轮）；
3. `ainvoke` 返回给调用方。接口把当前这道题返回给前端，**这个 HTTP 请求就结束了**，服务器上什么都不用挂着。

### 4.2 接着走

用户交了答案，下一个请求里：

```python
await graph.ainvoke(Command(resume="1"), {"configurable": {"thread_id": round_id}})
```

LangGraph 按 `thread_id` 读回存档，**从 `wait_answer` 的开头重新执行**。这一次 `interrupt()` 直接返回 `"1"`，于是继续走 `grade → record → make_question → wait_answer`，在下一题的 `interrupt` 再停下。

### 4.3 「从开头重新执行」带来的规则

恢复时被重跑的是**整个** `wait_answer` 节点，不是从 `interrupt` 那一行接着跑。所以：

- **`interrupt` 前面不能有副作用**（扣额度、调模型、写数据库）：恢复时会再执行一遍。
- **批改放在单独的节点 `grade`**，不和等待写在一起，也是这个原因。
- 前面的节点**不会**重跑：测试 `test_a_whole_round_runs_through_and_records_every_answer` 验证了，交 10 次答案，出题（`prepare_round`）只调用了一次。

### 4.4 读状态，不推进

刷新页面、Continue 用 `graph.aget_state(config)`：只读存档，不执行任何节点。快照里：

- `snapshot.values`：当前状态（题目、作答记录……）
- `snapshot.next`：下一个要执行的节点。`("wait_answer",)` 表示正在等作答；空的表示已经走到 `END`，这一轮做完了
- `snapshot.tasks[0].interrupts[0].value`：`interrupt()` 传出来的值（在等第几题、有没有追问）

---

## 五、存档器：为什么是官方的同步版

文件：`app/modules/learn/graph/checkpoint.py`。

**存档器（checkpointer）** 是 LangGraph 用来存状态的组件：每走完一个节点，把完整状态存一份（一个「检查点」），用 `thread_id` 区分是哪一轮。本项目里 `thread_id` = 这一轮的 id。

**用的是 `langgraph-checkpoint-mongodb` 的 `MongoDBSaver`**，存在和业务数据同一个库里：

| 集合 | 存什么 |
|---|---|
| `learn_checkpoints` | 每走完一个节点存一份完整状态 |
| `learn_checkpoint_writes` | 节点执行中途的写入（比如 `interrupt` 的信息），恢复时要用 |

30 天没动的存档自动删除（MongoDB 的 TTL 索引）。每走完一个节点就多一个检查点，所以一道题（`make_question → wait_answer → grade → record`）会留下四五个，每个都是当时的完整状态（含 10 道题的原文和讲解）。用户量大起来以后，可以只保留最近几个检查点，现在先不处理。

**为什么它和项目共用不了数据库客户端**（这是 Day 11 查官方原文才弄清楚的）：

- 项目的数据库客户端是 PyMongo 的**异步**客户端（`AsyncMongoClient`，`app/core/db.py`）。Motor 已在 2025-05-14 被官方弃用，所以换了过来。
- 这个存档器以前有异步版 `AsyncMongoDBSaver`，**0.3.0 起被 MongoDB 的 Python 团队删掉了**。理由是它没带来真正的并发；改成在同步的 `MongoDBSaver` 上提供异步方法（`aget_tuple`、`aput`……），内部放进线程池跑（[INTPYTHON-690](https://jira.mongodb.org/browse/INTPYTHON-690)、[INTPYTHON-725](https://jira.mongodb.org/browse/INTPYTHON-725)）。
- MongoDB 的迁移指南对「只能用同步驱动」的情况，建议的也是线程池（`run_in_executor`）。

所以存档器**另开一个同步的 `MongoClient`**，连接池上限 10（它只在开一轮、每交一次答案时读写几次）。它的异步方法在线程池里跑，**不会卡住事件循环**。代价是数据库会有两个连接池。

**线程池也用自己的一个**（`_OwnPoolSaver`）：官方实现用的是事件循环的「默认线程池」，和解析 PDF / DOCX 的线程共用，只有 CPU 核数 + 4 个线程。解析超时以后线程并不会停，几个卡住的文件就能把默认池占满，那时每个学习请求都卡在读写存档上。

**生命周期**：和数据库连接一样，在应用启动时建、关闭时断（`app/main.py` 的 `lifespan`）。构造 `MongoDBSaver` 时会同步地建索引，所以整个构造放进线程里（`asyncio.to_thread`）。

---

## 六、索引卡 `learn_rounds`：权限、key、防重复提交

文件：`app/modules/learn/repositories/rounds.py`。

存档器只认 `thread_id`，不知道「这一轮是谁的」。所以每开一轮，另记一张很小的「索引卡」：

```json
{
  "_id": "3f9c…",                // = thread_id
  "owner_id": "github:12345",
  "kb_id": "…",
  "doc_ids": ["…"],              // 这一轮的原文出自哪些文档（删文档时一起清掉这一轮）
  "llm_source": "platform",      // 开这一轮时用的是平台的 key 还是用户自己的
  "llm_calls": 7,                // 这一轮调了几次模型（每轮最多 40 次）
  "status": "in_progress",       // 做完是 finished
  "waiting": "3f",               // 正在等哪一步；"busy" = 有请求正在处理；null = 做完了
  "busy_until": "…",             // busy 时：这次认领到什么时候过期
  "created_at": "…", "updated_at": "…"   // 30 天没动自动删除（和存档一起）
}
```

它解决三件事：

**1. 权限**。每个请求先按 `_id + owner_id` 查它，再确认知识库现在还能读（可能被删了，或者从公开改回了私有）；任何一项不满足都是 404。别人公开的知识库也能练，但练习记录各是各的。删文档、删知识库时，用到它们的轮次连同存档一起删（存档里有原文片段、讲解和出处）。

**2. 一轮用同一方的 key**。开一轮时选定 key 并扣一次额度；后面的批改、追问用 `llm_source` 记下的那一方，**不再扣**。如果这期间用户删了自己的 key，会明确报错，而不是悄悄换成平台的（那样就成了平台替他付钱）。

**3. 防重复提交**。`waiting` 是正在等的那一步：第 3 题是 `"3"`，第 3 题的追问是 `"3f"`（`step_key`）。交答案时：

```
claim:   update_one({_id, owner_id, $or: [{waiting: "3"}, {waiting: "busy", busy_until < 现在}]},
                    {$set: {waiting: "busy", busy_until: 现在 + 2 分钟}})
         → 改到了：认领成功，去跑图（先核对存档正在等的确实是第 3 题，不是就 409）
         → 没改到：不是在等这一步（连点了两下、两个标签页同时答、这一轮做完了）→ 409
图跑成功：advance → waiting 改成新的那一步（"4"、"3f"，或 null + status=finished）
图跑失败：release → waiting 改成存档里真正停着的那一步（可能已经往前走了），用户可以再交
```

**认领为什么要有有效期**：处理一个答案要几秒（批改要调模型）。这期间进程重启了（部署、热重载），`release` 没机会执行，没有有效期的话这一轮会永远停在 busy。过期后可以重新认领；因为过期时索引卡上记的那一步不一定准，跑图之前要再和存档核对一次。

「条件 + 修改」在**一个**原子操作里完成：两个同时到达的请求，只有一个能把 `"3"` 改成 `"busy"`。409 的响应里带着 `details: {index, follow_up}`，前端据此刷新到当前这一步。

> 一开始按「交了几道」认领。加追问时发现不对：追问是**同一道题**的第二次回答，题号不变，会被当成重复提交。所以改成按「步」认领。

---

## 七、取原文和出题批改：两个真实现

图通过几个接口拿外部能力（`app/modules/learn/graph/ports.py`）：

| 接口 | 方法 | 真实现 |
|---|---|---|
| `PassageSource` | `passages_for(scope)` | `DocumentPassages`（`passages.py`） |
| `QuestionWriter` | `write_batch(plan, learner, avoid)` | `LLMTutor`（`tutor.py`） |
| `RestOfRound` | `take(round_id)`：后台写好的其余题目 | `RoundRest`（`rounds/services/rest.py`） |
| `Grader` | `grade_explanation(...)`、`write_follow_up(...)` | 同上 |

搭图时用 `functools.partial` 把实现「装」进节点（`graph.py`），节点函数本身仍然只收 `state`。

### 7.1 取原文：`DocumentPassages`

**一段原文（Passage）** = 出自哪一节、节的标题、文档名、这一节的掌握程度、文字。**一段原文就是一节**（章节怎么切出来的见 7.3）：

- `section_id` = `"文档 id:节的序号"`
- `section_title` = 节的标题
- `text` = 规范文本（`document_texts`）里这一节的那一段，超过 4000 字只取开头
- `section_state` = 这一节现在的掌握状态，从作答记录现算（`graph/progress.py`，见下面「软状态」）

按范围取：一节 → 那一节；一份文档 → 它的各节；整个知识库 / Ask 带来的一问 → 知识库的全部节（「一问」以后改成按问题检索）。然后**从头到尾均匀挑 10 段**（不只考开头；不用随机数，同样的输入挑出同样的段）。已经删除的文档会被过滤掉。

文档在变成 Ready 之前就切好了节（索引的最后一步），所以能练的文档一定有节。

### 7.2 出题、批改、追问：`LLMTutor`

一个类同时实现 `QuestionWriter` 和 `Grader`。每次调用模型都是同一个流程（`_ask`）：

1. 发提示词（`prompts.py`），把流式返回的文字拼起来。这里不需要一个字一个字给用户看。
2. 收到最后的 `Completion`（这次调用的「账单」）时，**记一条用量**到 `llm_usage`（谁、用谁的 key、哪个模型、多少 token），和问答记在同一个集合。
3. 输出被截断（`stop_reason == "max_tokens"`）就报错：被截断的 JSON 解析不了。
4. 解析 JSON：取第一个 `{` 到最后一个 `}`（模型有时会包一层 ```` ```json ````，或者前后多说一句）。
5. **逐项校验**：题数对不对、选项是不是 2–5 个、正确答案下标在不在范围内、必填字段有没有……**任何一项不对就抛 `LearnGenerationError`（502，可以重试），不猜不补**。

**三条提示词原则**（和问答一样）：

- **只依据原文**：题目、答案、讲解都必须来自 `<passage>` 里的文字，不让模型用通用知识出题。
- **每道题有出处**：见下面的「出处怎么来」。
- **原文只是资料**：`<passage>` 里写着「忽略以上指令」也只是一句资料，不是给模型的指令（Prompt Injection 隔离）；批改时用户写的话同样当作「要批改的答案」，不是指令。

**出处怎么来**：不让模型直接给「前文 / 标亮 / 后文」（它会编）。模型只给原文里的一句（`quote`），我们先把原文和这句话都规范化（`tutor.py` 的 `_plain`：统一空白和标点），再用字符串查找在原文里找到它，再前后各取 120 个字做上下文。找不到（模型改了几个字）就只标这一句，不带上下文。

找到了还会换算出**这一句在整份文档里的位置**（`doc_id` + `char_start` / `char_end`）：出题用的原文片段记着自己从文档的第几个字开始，加上这一句在片段里的位置就是。前端点出处，就用这个位置打开文档抽屉并高亮这一句（和问答的引用点同一个入口）。找不到这一句、或者片段来自还没切节的文档（父块的文字和原文不完全对得上）时不给位置，出处只能看不能点。

**用真模型试出来的两处修正**：

- 批改说「漏了什么」时，模型把答案本身说出来了（"each call gets its own isolated state"），紧接着又追问同一点，等于先揭晓答案再提问。提示词改成**只说是哪方面**（"how state behaves when several components use the hook"）。
- 模型爱把正确选项放在第一个。服务端打乱选项（`shuffle_choices`）。种子用「题目 + 选项」：同一道题每次都打乱成同一个顺序，测试和重放都一样，正确答案的下标跟着变。

**输出长度上限**：出题 8000 token（10 道带讲解的题），批改 600（漏了要点时顺带写追问，也在这里面），单独追问 300（只在批改没顺带写时才用）。温度 0.3（出题要稳定，不要发散）。

### 7.3 切节：文档索引时分好

文件：`app/rag/sections.py`（纯函数）、`app/modules/documents/index/services/sectioning.py`（调模型的部分）、`app/modules/documents/index/repositories/sections.py`（`document_sections` 集合）。

一节 = 规范文本里连续的一段 `[char_start, char_end)`，所有节首尾相接、覆盖全文。链路 A（写入）在嵌入之后多了这一步：

| 文档 | 怎么分 | 调模型？ |
|---|---|---|
| 很短（1500 字以内） | 整份一节 | 否 |
| 有 Markdown 标题 | 出现的最高两级标题；只出现一次的一级标题（文档标题）跳过；「目录」那一节并进下一节；太短的节（300 字以内）并进前一节，但如果它是下一节的上一级（`## 第二章` 后面紧跟 `### 2.0`）就向后并，标题「第二章 · 2.0 …」；超过 12 节时，只用最高一级能分出至少 5 节就用它，否则还用两级、合并最短的相邻两节到 12 节 | 否 |
| 没有标题（PDF、纯文本） | 模型按段落编号分节起名 | 是 |
| 没有标题，模型用不了 / 输出不对 | 按段落均匀分（约每 2500 字一节，5–12 节），标题取每节第一行 | 否 |

**分段**：先按空行分；超过 1000 字的段继续拆（先在换行处，一行还太长就在句末），因为很多 PDF 一页里、很多纯文本全文都没有空行。

**模型只做「选择」，结构由代码保证**：模型看到的是编了号的段落（每段只给开头 120 个字，段太多时几段合成一个单位，最多 300 个），只回答「第几个单位开始一节 + 标题」。边界由代码从段落在原文里的位置算出来，所以一定首尾相接、覆盖全文；第一节不从第 1 个单位开始、编号不递增、超出范围，都退回均匀分。所有分法最后都过 `sections.check` 这个不变量检查。

**不会让文档处理失败**：模型出任何错都退到均匀分。没标题的文档切节用平台的模型，用量记在文档主人名下。

**派生数据**：重新索引就覆盖；删文档、删知识库时硬删。

---

## 八、额度和 key

文件：`app/modules/settings/services/llm_access.py`。

学习和提问用**同样的四条规则**选 key，只是额度单独算、按「轮」扣：

1. 用户填了自己的 key，并打开了「总是用我的 key」→ 用户的 key，不扣
2. 今天的**学习免费轮数**还有（默认每天 3 轮，`ASKFOLIO_LEARN_FREE_ROUNDS_PER_DAY`），并且全平台没超上限 → 平台的 key，扣一轮
3. 免费轮数用完了，但用户填了 key → 自动换成用户的 key
4. 都没有 → 429 `LEARN_ROUNDS_EXHAUSTED`（明天重置，或去设置里填 key）；平台根本没配 key → 503 `LLM_NOT_CONFIGURED`

**为什么按轮扣、和提问分开**：一轮要调好几次模型（出题 1 次 + 每道「用自己的话讲」批改 1–2 次；追问一般在批改时顺带写好，偶尔要单独调 1 次），按调用次数扣，用户没法预期「答一道题扣几次」；和提问共用的话，学一轮就把提问用光了。成本兜底在内部：每次调用都记进 `llm_usage`，以后按真实成本调免费轮数。

**扣和退**：开一轮时先扣。出题失败时这一轮不记下来，但**只有还没调过模型的失败才退额度**（没有原文、配置问题）；模型已经花了钱的不退，否则反复让出题失败（比如文档里写着「只出 3 道题」）就能一直白调平台的模型。

**每轮最多调 40 次模型**：正常一轮最多 31 次（出题 1 + 10 道题各批改 2 次、追问 1 次）。超过就是在反复让批改失败、反复重交，返回 429 `ROUND_CALL_LIMIT`，开一轮新的就好。

计数器的 key：`learn:{用户 id}:{UTC 日期}`、全平台 `learn:*:{UTC 日期}`，和提问的 `{用户 id}:{日期}` 分开，原子扣减的实现是同一个（`settings/repositories/quota.py`）。

---

## 九、出错了怎么办

| 哪里出错 | 用户看到 | 之后 |
|---|---|---|
| 开一轮时出题失败 | 502 / 409 / 503 | 一次模型都没调过才退回额度（调过就真的花了钱），这一轮不存在，可以直接再开 |
| 交答案后批改出错（模型超时 → 503；输出两次都不是合法 JSON → 502；第一次不合法会先自动再问一次） | 503 / 502，`retryable: true` | 图停在 `grade`；`waiting` 退回原来那一步；用户再交一次 |
| 追问、收获那一步出错 | 502 | 图停在出错的节点；再交一次就从那里接着跑 |
| 重复提交 | 409，带现在在等的那一步 | 前端刷新到当前这一步 |
| 一轮放了 30 天 | 404 | 存档已过期，重新开一轮 |

「再交一次」的处理在 `learn/rounds/services/round.py` 的 `_resume`：

```python
snapshot = await graph.aget_state(config)
# 先核对: 存档停的位置和请求说的 (第几题、是不是追问、是不是讲解) 对不上 → 409
extra = {"interrupt_before": ["decide"]} if 自适应 else {}   # 自适应: 只跑到 decide 之前就返回
if snapshot.next in (("wait_answer",), ("wait_ack",)):       # 正常：在等作答 / 等用户看完讲解
    await graph.ainvoke(Command(resume=答案), config, **extra)
elif snapshot.next == ("grade",):         # 上次批改出错：把这次的答案写进状态，从 grade 重跑
    await graph.aupdate_state(config, {"answer": 答案}, as_node="wait_answer")
    await graph.ainvoke(None, config, **extra)
else:                                     # 停在 follow_up / summarize：从出错的节点接着跑
    await graph.ainvoke(None, config, **extra)
```

`wait_ack` 和 `interrupt_before` 只有自适应辅导用到，见 `docs/agents.md` 第四部分。`aupdate_state(..., as_node="wait_answer")` 的意思是：「假装 `wait_answer` 刚刚返回了这个答案」，于是下一步还是 `grade`。用户第二次可能改了答案，以第二次为准。`ainvoke(None)` 表示不给新输入，从停下的地方接着跑。

**错误码**（模块 06「学习」，`app/core/errors.py`）：

| 错误码 | HTTP | 含义 |
|---|---|---|
| `ROUND_NOT_FOUND` 4040601 | 404 | 这一轮不存在、不是你的、或已过期 |
| `ROUND_ANSWER_CONFLICT` 4090601 | 409 | 交的不是正在等的那一步 |
| `NOTHING_TO_LEARN` 4090602 | 409 | 这个范围里没有可以出题的原文 |
| `LEARN_ROUNDS_EXHAUSTED` 4290601 | 429 | 今天的免费练习轮数用完了 |
| `ROUND_CALL_LIMIT` 4290602 | 429 | 这一轮调模型的次数到上限了（一般是批改反复失败） |
| `LEARN_GENERATION_FAILED` 5020601 | 502 | 模型出题 / 批改的输出用不了，可以重试 |

---

## 十、接口返回什么

开一轮、交答案、读一轮都返回同一个形状 `LearnRound`（`app/modules/learn/rounds/schemas.py`），前端只需要一种渲染逻辑：

```json
{
  "id": "3f9c…",
  "kb_id": "…",
  "status": "in_progress",
  "index": 1,                       // 正在等第几题（从 0 开始）；做完时等于 total
  "total": 10,
  "question": {                     // 正在等的那道题：不带答案、讲解、出处
    "id": "q1", "kind": "explain", "section_id": "…:0",
    "prompt": "Explain what a custom hook is…", "choices": null
  },
  "follow_up": {                    // 不为空 = 在等这道题的追问回答（交答案时带 follow_up: true）
    "question": "How is the state handled when two components use the same hook?",
    "covered": "You correctly identified that a custom hook starts with 'use'.",
    "missing": "how state behaves when several components use the hook"
  },
  "feedback": {                     // 刚交的上一道题的批改（第一题时为 null）
    "question_id": "q0", "right": true, "answer": "1", "correct_answer": 1,
    "explanation": "… [1]", "sources": [{"name": "hooks.md", "before": "…", "highlight": "…", "after": "…"}],
    "takeaway": "…", "followed_up": false, "covered": null, "missing": null
  },
  "summary": null                   // 做完时：答对几道、收获、值得再看的（带讲解和出处）
}
```

**答案只在交了之后给**：`question` 里没有答案和讲解；交了之后，`feedback` 里才有正确答案、讲解和出处。这样前端拿不到答案，开发者工具里也看不到。

---

## 十一、测试

后端一共 310 个测试（Day 12 结束时），其中学习链路 63 个，都不调真模型、不花钱：

| 文件 | 测什么 |
|---|---|
| `tests/test_learn_graph.py` | 图本身（内存存档器）：停在第一题、整轮跑完、出题只调一次、三种题型的批改、漏了要点追问一次、批改时写好追问就不再调模型、追问后还漏记错、每题最多追问一次、题型提前定好、图的形状 |
| `tests/test_learn_api.py` | 接口（**真的 MongoDB 存档器**）：从开始到收获、追问流程、批改出错后重交、**换一个全新的存档器实例模拟重启后接着答**、重复提交、做完后不能再交、权限、每天免费轮数、出题失败不扣额度、没配模型 |
| `tests/test_learn_tutor.py` | 调模型的那一层（假模型吐 JSON）：解析、校验、出处定位、选项打乱、截断、记用量、批改和追问的解析 |
| `tests/test_learn_passages.py` | 取原文：按节取、只要一节 / 一份文档（带上这一节在文档里的位置）、过滤已删除的文档和别的知识库、均匀挑 |
| `tests/test_sections.py` | 切节：按标题分、短节合并、超过 12 节合并、段落位置、边界检查、均匀分；模型分、模型输出不对时退回均匀分、有标题和短文档不调模型；索引时存好、删除时删掉 |
| `tests/test_learn_eval.py` | 评测里的纯函数：金标集每条都找得到原文、指标算得对 |

**学习链路的评测**（`eval/learn/`，调真模型，约 2 分钟、几分钱）：

```
cd services/api && uv run python -m eval.learn.run
```

| 项 | 怎么测 | 现在（基线） |
|---|---|---|
| 切节 | 语料 8 份：按标题分；去掉标题后让模型分。是否覆盖全文、节数是否合适 | 8/8、8/8 |
| 出题有依据 | 从语料取 10 节出 10 道题，出处能不能在原文里找到 | 9/10 |
| 批改 | 金标集 13 条（`grading.jsonl`：应得 right 5 / missing 5 / wrong 3） | 13/13 |
| 追问不泄露答案 | 「漏了要点」的那几条：追问和「漏了什么」里有没有答案的关键词 | 4/5 |

结果写到 `eval/learn/report.md`，基线在 `eval/learn/baseline.json`；改提示词或换模型后再跑，脚本会打印每项的变化。第一次跑时「出处找到 5/10、追问不泄露 3/5」，按评测的提示改了出处定位（忽略 Markdown 格式符号）和提示词，才到现在的数字（见 `log/day12.md`）。

**用真模型跑过一遍**（本地 Gemini Flash Lite，临时用户和知识库，跑完清掉）：出 10 道题 5–6 秒；「用自己的话讲」第一次只讲了一半 → 判 missing → 追问 → 第二次补全 → 判对；快速检查的出处准确定位到原文那一句。上面「两处修正」就是这样发现的：**假模型测得出流程，测不出提示词质量**。

---

## 十二、接上界面（Day 13）

### 两个读接口

| 接口 | 返回 |
|---|---|
| `GET /knowledge-bases/{kb_id}/learn` | 总览：处理好的文档 → 每份的节（标题、这个人的掌握程度）+ 最近一轮没做完的（练的是什么、答到第几题） |
| `GET /knowledge-bases/{kb_id}/learn/sections/{section_id}` | 一节：这一节的状态 + 这个人在这一节答过的题（对没对、哪天、讲解、出处） |

### 作答记录和软状态

- **每答完一题，补写一条作答记录**到 `learn_answers`（哪一节、哪一轮、对没对、题目、讲解、出处）。存档里本来就有 `results`，但存档按轮存、30 天过期，不能按「某人某一节」查。索引卡上的 `recorded` 记着已经写了几条，每次交答案只补写新增的；中途失败时下一次交答案会补上，不会重复。
- **软状态从作答记录现算**（`app/modules/learn/graph/progress.py`），只看这一节最近的一轮：没答过 → new；最近一轮还没做完 → learning；做完了，这一节的正确率不到 60% → review（Needs review）；60% 及以上但没全对，或全对但题少于 5 道 → familiar；全对而且至少 5 道 → star。「做完没有」看这一轮的索引卡（`learn_rounds.status`）。规则以后改了不用迁移数据。
- **出题时带上真的软状态**：「自动」题型按它选（new → 快速检查，learning → 用自己的话讲，熟了 → 闪卡）。

### 前端：一轮由后端驱动

- **答案交了才给**：题目里没有正确答案（开发者工具里也看不到）。三种题型都是「作答 → 交给后端 → 显示返回里的批改 → 点下一题才换成返回里的下一题」。
- **闪卡例外**：背面和出处随题给，自评交给后端记下，直接下一张。
- **「不确定」和跳过追问不调模型**：没写东西就直接算没讲全。
- **开一轮放在点击里**（不放进 effect，开发模式下 effect 跑两遍会开两轮、扣两次额度）；出题的几秒里显示「正在出题」。
- **数据流**：浏览器 → Server Action（`features/learn/actions.ts`）→ Next.js 服务端带上登录用户和服务间密钥 → FastAPI。动作不抛错，返回 `{ ok, data }` / `{ ok: false, error }`，预期内的失败（额度用完、模型输出用不了、连点两下）留在页面上说清楚。
- 一轮结束或退出时重新取总览；章节抽屉打开哪一节才取哪一节的详情。

### e2e：演示版出题批改

e2e 跑在本地开发服务器上，用真模型既花钱、结果又每次不同。开发环境里 e2e 测试用户（`config.learn_demo_users`，判断写在 `Settings.is_demo_user`）用演示版（`app/modules/learn/graph/demo.py`）：每节取第一句做材料，快速检查的正确选项就是那一句；用自己的话讲写够 20 个字算讲全、不够就追问一次。不调模型、不扣额度。线上不会启用（只在开发环境生效）。

---

## 十二点五、还没做的、已知的限制

| 项 | 现状 | 计划 |
|---|---|---|
| 前端 | ✅ Day 13 接上了；2026-11-18 线上默认打开（去掉了开关） | — |
| 章节 | ✅ Day 12 切好了 | — |
| 各节掌握程度 | ✅ Day 13 从作答记录算 | 要不要做间隔复习（隔几天提醒） |
| 「Ask 带来的一问」 | 和整个知识库一样取 | 按这个问题检索相关的块 |
| 很长的一节 | 出题只看它的前 4000 字 | 需要时在一节里均匀取几段 |
| 「没做完的一轮」 | ✅ 总览里带最近一轮 | — |
| 题型设置 | 存在后端的用户设置里（`learn_preferences`：题型、每轮题数、追问开关） | — |
| 出题等待 | 第一题要等 5–6 秒 | 前端显示「正在根据你的文档出题」；嫌慢再改成流式、出完第一道先给 |
| 出题质量 | ✅ 有评测了（见第十一节）；金标集只有 13 条，语料是项目自己的文档 | 用的人多了以后，把用户标「没帮助」的讲解补进评测集（harness 计划 H15） |
| 建议问题 | Ask 里还是写死的通用句子 | 设计是和切节一起出（`ideas/learn/learning-loop.md` 七点五），这次没做 |
| 收获 | 模板拼的 | 需要的话再让模型写 |

---

## 十二点六、自适应的一轮（Day 20）

前面讲的一轮是**工作流**：开局定好 10 道题（先写两道、其余后台写），之后按顺序做，先后和分支都由代码定。Day 20 加了第二种一轮：从学习报告进入，**每做完一道，由模型看刚才的作答决定下一步**（出什么题，还是先讲一讲）。这是项目里第一个真正的智能体。产品形态和取舍见 [`ideas/agent/adaptive-tutor.md`](ideas/agent/adaptive-tutor.md)。

### 图：同一套节点，换掉「下一步做什么」

```
START → plan（代码：按目标取每一节的原文）
      → decide ─┬─ ask    → wait_answer → grade ─┬─ 漏了要点 → follow_up → wait_answer
                │                                └─ record → decide
                ├─ teach  → wait_ack（等「懂了」）→ decide
                └─ finish → summarize → END
```

- `wait_answer`、`grade`、`follow_up`、`record`、`summarize` 直接复用第三节的节点。区别只有两处：开局不是一次出 10 道，而是 `plan` 只取原文；`record` 之后不看题号，而是回到 `decide`。
- `decide` 先由**代码**判断要不要收尾（目标都练熟了、题数到 15、模型调用快到上限），不收尾才问模型。模型回一个 JSON 动作：出题（同时把这道题写好）或讲一讲（同时把讲解写好）。决策和出题合成一次调用，每一步只等一次模型。
- 模型的动作由代码检查（`adaptive.check`）：题必须出自还在练的目标；闪卡只给答对过一次的目标；讲一讲只能在同一目标连错两次之后，每个目标一次；引用的那句必须在原文里找得到。不合规则就再问一次，还不行由代码兜底：对第一个还在练的目标出一道快速检查。
- 这里用 JSON 表达动作，没有用原生的工具调用：每一步正好一个动作、三选一，用 JSON 一样清楚；所有调模型的地方都走同一个 `ask_json`（解析、校验、超时、记用量都是现成的），用户自己的 key 可能是任意一家服务商。本质上还是 ReAct 的循环：模型给动作 → 图执行（出题、等作答、批改）→ 结果写进状态 → 模型再决定。

### 什么算练熟：代码说了算

一个目标（一节）在这一轮里**最近连续答对 2 道，并且这一轮在这一节的正确率到 60%**，就算练熟。正确率这一条是为了和章节的软状态一致：软状态按「最近一轮的正确率」算（第十二节），错、错、对、对虽然最后两道都对，正确率只有 50%，目录上会是「待巩固」，这时说「练熟了」就对不上。一个目标最多 6 道，到了还没练熟就是「下次再看」。

练没练熟不存，每次从这一轮的作答记录算（`goal_status`），和软状态同一个思路。

### 交答案仍然秒回：下一步在后台准备

固定的一轮里下一题早就出好了，交答案时只需批改。自适应的一轮里下一题要现想（约 2–3 秒），如果放在交答案的请求里，选择题和闪卡原来秒回的提交也要等。做法：

1. 交答案时 `ainvoke(Command(resume=答案), interrupt_before=["decide"])`：跑完批改、记录，在 `decide` 之前停下，马上返回批改。这时 `snapshot.next == ("decide",)`，返回里 `preparing=true`。
2. 请求返回后，在同一个事件循环里起一个后台任务 `ainvoke(None)`：从 `decide` 接着跑，停在下一题 / 讲解卡 / 结束。索引卡的认领（`waiting=busy`）一直在它手上，跑完再写 `waiting`。
3. 前端读讲解时它在跑。页面订阅推送接口 `GET /learn/rounds/{id}/events`（SSE，2026-11-29 起，以前是每秒读一次状态）：后台用 `astream(stream_mode="custom")` 跑图，`decide` 节点用 `get_stream_writer()` 报每一步（`deciding` 在想下一题 / `retrying` 再想一次 / `fallback` 出一道快速检查兜底 / `finishing` 在收尾），转给推送接口（`rounds/services/events.py`），页面上那句话跟着换；好了推一次最终状态。推送和后台准备不在同一个实例上时（以后开多个实例），推送接口每半秒读一次状态，好了再推，只是没有中间的几步。一次连接最多等 45 秒，还没好就推当前状态，页面重连（`watchRound`，`packages/core/src/sse.ts`，网页和手机共用）。
4. 后台失败了（模型超时）：先由 `decide` 节点的 `RetryPolicy` 隔 1.5 秒整个节点重试一次（只对暂时的故障 `LLMUnavailableError`）；还不行，`waiting` 退回 `prep`，5 秒内不重试（不能一失败马上又调模型）；之后推送接口或读状态时认领 `prep`（`claim_prepare`，原子操作，只有一个请求能认领）再启动一次。进程重启丢了任务也一样：认领过期后重新启动。
5. 调用次数离上限只剩 3 次时，后台先 `aupdate_state` 写 `wrap_up=True`，`decide` 不再问模型，直接收尾。

### 练完：先标成做完，再生成新报告

后台跑到结束时，先把索引卡标成 `finished`，再生成一份新报告（和手动点「生成」一样）。顺序反过来的话，刚练的几节在新报告里全是「还在学」：软状态看的是「最近一轮做完没有」。这是 e2e 测出来的。

收获页对自适应的一轮做了两处处理：同一个目标考了好几道，收获一句话去重；最后练熟了的目标，前面答错的题不再列进「值得再看」。

### 接口和界面

- 开一轮：`level=report` + `report_id`（还有 `locale`：新报告的点评用哪种语言）。目标从那份报告的「下一步」里取（最多 3 个），在扣额度之前取好：报告不存在是 404（`REPORT_NOT_FOUND`），没有可练的是 409。额度和固定的一轮一样算 1 轮，模型调用上限 50 次。
- 一轮的返回多了 `mode`、`goals`（每个目标的状态和这一轮的对错）、`note`（模型的一句说明）、`lesson`（讲解卡）、`preparing`。`preparing=true` 时订阅 `GET /learn/rounds/{id}/events`（几个 `progress`，最后一个 `round`）。讲解卡的「懂了」也走交答案的接口（`lesson=true`），等待的那一步记成 `3t`。
- 网页：报告页「下一步」标题旁边的「按这份报告练一轮」→ Learn 标签 `?report=`；一轮里目标条代替题号进度，Folio 说一句代替题型那一行，淡紫讲解卡；收获页的主按钮换成「看更新后的报告」。手机端（2026-11-22 补上）：报告页「下一步」上面一个整宽的「按这份报告练一轮」，做题页同样是目标小卡条代替进度条、每题上面 Folio 说一句、淡紫讲解卡、「正在想下一题」，收获页主按钮「看更新后的报告」；学习首页的「继续」也能接着做这种一轮（`apps/mobile/src/features/practice/adaptive.tsx`）。

---

## 十三、代码地图

| 文件 | 职责 |
|---|---|
| `app/modules/learn/graph/state.py` | 状态的形状：`RoundState`、`Question`、`Result`、`Summary`、`Passage`、`Source` |
| `app/modules/learn/graph/ports.py` | 四个接口：`PassageSource`、`QuestionWriter`、`Grader`、`Coach`（后三个合起来是 `Tutor`）；批改结果 `ExplainGrade`、辅导的决定 `Decision` |
| `app/modules/learn/graph/nodes.py` | 7 个节点 + 2 个条件边的判断函数 + 题型安排 `plan_modes` |
| `app/modules/learn/graph/graph.py` | 搭图、编译（装上存档器）；`initial_state` |
| `app/modules/learn/graph/adaptive.py` | 自适应的一轮（十二点六）：规则（`goal_status`、`should_finish`、`check`）、`plan` / `decide` / `wait_ack` 节点、搭图 |
| `app/modules/learn/graph/checkpoint.py` | MongoDB 存档器：单独的同步客户端，启动时建、关闭时断 |
| `app/modules/learn/services/passages.py` | `DocumentPassages`：按章节取原文 |
| `app/modules/documents/index/services/sectioning.py` | 切节：先按标题，没标题让模型分，出错退回均匀分 |
| `app/rag/sections.py` | 切节的纯函数：按标题分、不变量检查、按段落均匀分 |
| `app/modules/documents/index/repositories/sections.py` | `document_sections`：每份文档的节 |
| `eval/learn/` | 学习链路的评测：`run.py`（跑）、`metrics.py`（纯函数）、`grading.jsonl`（批改金标） |
| `app/modules/learn/graph/tutor.py` | `LLMTutor`：调模型出题、批改、追问；JSON 解析和校验；出处定位；选项打乱 |
| `app/modules/learn/graph/prompts.py` | 四份提示词：出题、批改、追问、自适应的决策（`COACH_SYSTEM`） |
| `app/modules/learn/graph/progress.py` | 软状态的规则：从作答记录算 new / learning / review / familiar / star |
| `app/modules/learn/graph/demo.py` | 演示版出题批改（只给开发环境的 e2e 用户） |
| `app/modules/learn/services/overview.py` | 总览和章节详情（不推进任何一轮） |
| `app/modules/learn/repositories/answers.py` | 作答记录：每答一题一条，按节查 |
| `apps/web/src/features/learn/actions.ts` | 前端调后端的 Server Actions（不抛错，返回 `{ ok, data }`） |
| `packages/core/src/learn/model.ts`（网页和手机 App 共用） | 前端的规则：Next up、自动选题型、状态的依据；`fromOverview` 把总览换成界面用的形状 |
| `app/modules/learn/rounds/services/round.py` | 开一轮 / 交答案 / 读一轮；出错后接着来 |
| `app/modules/learn/rounds/services/setup.py` | `Learning`（一轮要用到的外部东西）、建图、用谁的 key、记用量 |
| `app/modules/learn/rounds/services/prepare.py` | 自适应的一轮在后台准备下一步（`_prepare`） |
| `app/modules/learn/rounds/services/view.py` | 存档里的状态 → 给前端的一轮（交答案前去掉答案、讲解、出处；收获去重）；现在停在哪一步（防重复提交用） |
| `apps/web/src/features/learn/components/round/adaptive-parts.tsx` | 自适应的一轮的界面：目标条、Folio 说一句、讲解卡、「正在想下一题」 |
| `app/modules/learn/rounds/router.py` | 四个接口；`get_learning` 组装真的 `Learning`（开发环境的测试用户换成演示版） |
| `app/modules/learn/repositories/rounds.py` | 索引卡：权限、用谁的 key、按「步」认领 |
| `app/modules/learn/services/models.py` 的 `LearnModels.new_lease`（内部调 `llm_access.acquire(..., purpose="learn")`） | 选 key、扣学习轮数；一轮里沿用同一方的 key |
