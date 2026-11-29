# 专题 · LangGraph：编排多步的模型调用

> 通用的 LangGraph 知识。本项目怎么用（学习一轮的图、MongoDB 存档器、踩过的坑），见 [`docs/learn-loop.md`](../../learn-loop.md)。
> 学习重点：LangGraph 不调模型、不执行工具、不做检索，它只管一件事——**一个多步的流程，下一步去哪、数据放在哪、出错或停下后怎么接着走**。
> 文中代码都在 `langgraph 1.2` 上跑过，给出的输出是真实运行结果。最初的入门材料是李剑锋《从 0 到 1 搭建基于 LangGraph 的 AI Agent》（机智流公众号），原文存在本机 [`sources/langgraph-agent-original.md`](./sources/langgraph-agent-original.md)（不进 git）。

---

## 概念速查

正文只用中文名称。代码里的名字（`StateGraph`、`interrupt`、`thread_id` 等）保持原样。

**LLM 相关**

- **文本生成**（Text Generation）：LLM 唯一做的事，按输入逐个预测 token，生成一段文本
- **动作**（Action）：会改变外部系统的操作，比如发邮件、写数据库；LLM 自己不能执行
- **外部环境**（External Environment）：模型之外的一切，比如接口、数据库、文件、实时数据
- **参数化知识**（Parametric Knowledge）：训练时学进模型参数里的知识，训练后不再更新
- **知识截止日期**（Knowledge Cutoff）：训练数据的截止时间，之后的事模型不知道
- **无状态**（Stateless）：每次调用模型都相互独立，模型本身不保存任何会话信息
- **上下文窗口**（Context Window）：模型一次调用能读入的全部内容，也是它唯一能「看到」的信息
- **记忆**（Memory）：应用在模型外部保存、再按需放回上下文的信息
- **短期记忆**（Short-term Memory）：同一个会话（线程）内的历史，由存档器保存
- **长期记忆**（Long-term Memory）：跨会话保留的信息（比如用户偏好），由单独的存储组件（Store）保存，本文不展开
- **工具调用**（Tool Calling / Function Calling）：模型输出结构化的调用请求，应用执行后把结果交回模型
- **智能体**（Agent）：以 LLM 为决策核心、通过工具与外部环境交互的系统。
它在循环中运行：模型根据当前信息决定下一步动作（调哪个工具、传什么参数），应用执行动作并把结果交回模型，直到模型判断任务完成。
和工作流的区别在于执行路径由模型在运行时决定，而不是代码事先写好
- **推理-行动循环**（ReAct，Reasoning + Acting）：2022 年论文提出的智能体模式。
模型交替输出三样东西：**思考**（分析现状、决定下一步）、**动作**（调用某个工具）、**观察**（工具返回的结果，由应用填入），如此循环，直到给出最终回答。
现在的工具调用接口就是这个模式的标准化实现：动作对应 `tool_calls`，观察对应 `ToolMessage`
- **工作流**（Workflow）：执行路径由代码事先定好的系统。先做什么、后做什么、遇到什么情况走哪个分支，都写在代码里；模型只在某些步骤里完成具体任务（比如出题、批改），不决定流程怎么走

**LangGraph 相关**

- **图**（Graph）：节点和边的集合；先搭建，再编译成能运行的对象
- **状态**（State）：图运行时所有节点共享的全部数据
- **节点**（Node）：图中的一个处理步骤，在代码里就是一个 Python 函数。LangGraph 运行到这个节点时，把当前状态作为参数传给函数；函数完成自己的工作（调模型、执行工具或计算），返回一个字典，里面只放要修改的状态字段；LangGraph 再把这个字典合并进状态
- **边 / 条件边**（Edge / Conditional Edge）：节点之后去哪；条件边根据状态决定去哪
- **更新**（Update）：节点的返回值，只包含要改的字段
- **合并函数**（Reducer）：决定「更新」怎么合并进状态，覆盖、追加或自定义
- **步**（Super-step）：图执行的基本单位，一步执行一批节点，再统一合并
- **存档**（Checkpoint）：某一步结束时状态的完整快照
- **存档器**（Checkpointer）：负责保存和读取存档的组件（内存版、数据库版）
- **线程**（Thread）：一次完整的运行（一次对话、一轮测验），用 `thread_id` 区分
- **待写入**（Pending Writes）：同一步里已经成功的节点的返回值，单独存下来，恢复时不用重跑
- **持久化时机**（Durability）：存档什么时候写进数据库，每步同步写、异步写或结束时写
- **时间回溯**（Time Travel）：回到某个历史存档，回放或从那里分叉重跑
- **人工参与**（Human-in-the-loop）：流程中途停下等人输入或确认，再继续
- **中断 / 恢复**（Interrupt / Resume）：`interrupt()` 让图停下，`Command(resume=...)` 带着人的输入接着走

---

## 第一部分 · 为什么需要 LangGraph

### 1. LLM 的两个根本局限

LLM 做的事只有一件：根据输入，一个 token 一个 token 地预测，最后生成一段文本。由此带来两个根本局限：

- **不能执行动作，无法与外部环境交互**：模型的输出只是文本，但无法执行动作。
  它能生成「已为你发送邮件」，但邮件并没有发出去；发邮件、订会议、查数据库这类会改变外部系统的操作，它都做不到。
  同理，它也读不到外部的实时数据：它的知识全部存在训练好的参数里，叫**参数化知识**，停在**知识截止日期**，问今天的天气它只能猜。
- **无状态**：每次调用模型接口都是独立的，模型本身不保存任何会话信息。
  聊天时它「记得」前面的对话，是因为应用每次都把完整的对话历史重新放进输入，也就是放进**上下文窗口**。
  所以 LLM 应用里说的**记忆**，都是应用在模型外部保存、再按需放回上下文的数据。
  LangGraph 的官方文档把它分成两种：
  - **短期记忆**：即同一个会话（线程）内的历史，由第八部分的存档器保存；
  - **长期记忆**：即跨会话保留的信息（比如用户偏好），由单独的存储组件保存，本文不展开。

**这两个局限加在一起，单靠一次模型调用，有两类任务做不了：**

1. **要和外部环境交互的任务**：包括两个方向。一是**写**，执行会改变外部系统的动作，比如发邮件、订会议、下单，模型只能写出「要做什么」，做不了；二是**读**，获取模型参数里没有的数据，比如今天的天气、实时库存、公司内部文档里的规定，模型只能猜，猜错了就是幻觉。
2. **要根据中间结果一步步推进的任务**：比如「查一下北京和上海的天气，哪边暖和就帮我订那边的酒店」。要先查、看到结果、再决定订哪家。一次调用只有一次输出，模型看不到动作的结果，也就无法据此决定下一步；而因为它是无状态的，做到哪一步、拿到过什么结果，它自己也记不住。

**智能体就是为了补上这些而出现的。** 思路是给模型配上两样它自己没有的东西：

- **工具**：替模型执行动作、获取外部数据（解决第 1 类）；
- **循环和状态**：由应用保存任务进行到哪、拿到过哪些结果，把每次动作的结果交回模型，让模型据此决定下一步，直到任务完成（解决第 2 类）。

分工是：**模型负责决策，应用负责执行和记忆**。下面两节分别讲这两样东西怎么实现：工具调用（第 2 节），以及由此产生的循环（第 3 节的 3-1）。

### 2. 解决办法：模型决定决策，应用负责执行（工具调用）

智能体的第一块基础是工具调用。既然模型只能生成文本，就让它**用文本表达要执行什么动作**，由应用去执行。这叫**工具调用**，分四步：

**① 程序把工具的说明随请求一起发给模型。** 说明是一段 JSON，写清工具叫什么、做什么、要什么参数。比如一个 Python 函数：

```python
@tool
def get_weather(city: str) -> str:
    """查询一个城市今天的天气"""
    ...
```

转换成发给模型的说明（这是真实的转换结果；函数名成了 `name`，文档字符串成了 `description`，参数的类型成了 `parameters`）：

```json
{
  "type": "function",
  "function": {
    "name": "get_weather",
    "description": "查询一个城市今天的天气",
    "parameters": {
      "type": "object",
      "properties": { "city": { "type": "string" } },
      "required": ["city"]
    }
  }
}
```

**② 模型判断要不要用工具。** 要用时，它不写回答，而是写出一条结构化的请求：

```python
AIMessage(content="", tool_calls=[{"id": "call_1", "name": "get_weather", "args": {"city": "北京"}}])
```

模型能做到这一点，是因为它在训练时专门学过「看到工具说明 → 在需要时输出这种格式」。它仍然只是在生成文本，只是这段文本是应用能解析的结构化指令。

**③ 程序真的去执行**：调天气接口，拿到「北京：晴，22°C」。

**④ 程序把结果交回模型**，模型再写出最终回答：「北京今天晴，22°C。」

真正查天气、发邮件的，始终是程序。

### 3. 两种多步流程

有了工具调用，一次问答就不再是「调一次模型」，而是好几步。
实际中的多步流程有两种来源：一种是工具调用带来的循环，另一种是业务本身就分好几步。
先分别看，再看它们有什么共同点。

#### 3-1. 第一种：工具调用的循环

先把一个说法定下来：**消息列表**，就是程序替模型保管的对话记录。它是一个列表，每条消息标明是谁说的：用户、模型，还是工具的结果。模型不记得任何东西（无状态），所以程序每次调模型，都要把整个消息列表发过去。

看一个要用两次工具的问题：「明天去北京要带伞吗？顺便看看早上的航班。」

```js
用户提问：「明天去北京要带伞吗？顺便看看早上的航班。」（记为消息 [1]）

┌─ 第 1 次调模型，发过去：[1]
│    模型回：请调用 get_weather(北京)（记为 [2]）
│    程序：真的去查天气，得到「北京明天小雨」（记为 [3]）
│
├─ 第 2 次调模型，发过去：[1] [2] [3]
│    模型回：请调用 search_flights(北京)（记为 [4]）
│    程序：真的去查航班，得到「早上 7:30 有一班」（记为 [5]）
│
└─ 第 3 次调模型，发过去：[1] [2] [3] [4] [5]
     模型回：要带伞。早上 7:30 有一班……（这次没有再要工具，记为 [6]）
     程序：把 [6] 交给用户，结束
```

两点要看清：

- **调几次事先不知道。** 是模型看了上一次的结果，才决定还要不要调工具、调哪个。
- **消息列表越来越长。** 每次都是从头整个发过去，因为模型不记得上一次。

画成流程：

```js
┌───▶ 调模型：把整个消息列表发过去
│         │
│         ▼
│     模型要用工具吗？
│         │
│         ├── 不要 ──▶ 结束：模型这次写的就是回答
│         │
│         │ 要
│         ▼
│     程序执行工具
│         │
│         ▼
│     把模型的请求和工具的结果追加进消息列表
│         │
└─────────┘
```

#### 3-2. 第二种：业务流程本身就分好几步

还有一类多步流程和工具无关，是**业务本来就要分好几步**。比如「出题 → 作答 → 批改」：

```js
━━ 第 1 次请求：用户点「开始」━━━━━━━━━━━━━━━━
   程序 → 模型：出 10 道题
   程序 → 用户：第 1 题
   （这次请求结束）

          …… 用户想了 3 分钟 ……

━━ 第 2 次请求：用户交答案 ━━━━━━━━━━━━━━━━━━
   程序 → 模型：批改          → 模型说：漏了一个要点
   程序 → 模型：写一道追问
   程序 → 用户：追问
   （这次请求结束）

          …… 用户又想了 1 分钟，也可能第二天才回来 ……

━━ 第 3 次请求：用户答追问 ━━━━━━━━━━━━━━━━━━
   程序 → 模型：批改追问      → 模型说：答对了
   程序 → 用户：第 2 题
   （这次请求结束）

          …… 一直到第 10 题，最后写总结
```

这里每一步做什么是业务定好的，模型只在「出题」「批改」「写追问」这几步里干活。和 3-1 最大的不同是：**一轮练习跨了很多次请求，中间要停下来等人**，可能几分钟，也可能第二天才回来。

#### 3-3. 两种多步的共同点

1. **有分支和循环**：下一步做什么，看上一步的结果。
   - 3-1：模型还要不要工具、要哪个。
   - 3-2：答案漏没漏要点、还有没有下一题。
2. **步骤之间要传数据**：模型不记得，只能程序保存。
   - 3-1：消息列表。
   - 3-2：题目、做到第几题、每题对错。
3. **可能要停下来等**：停的这段时间，服务器甚至可能重启。
   - 3-1：执行发邮件、删数据这类危险的工具之前，先停下来等用户确认。
   - 3-2：每道题都要等用户作答。

第三条在 3-1 的天气例子里看不出来，因为查天气、查航班不需要谁同意；一旦工具会改变外部系统（发邮件、下单、删文件），通常就要在执行前停下来让人确认，这叫**人工参与**（第九部分）。

这三个共同点，正是下一节手写时会遇到的三个难处。

### 4. 不用框架，手写是什么样

#### 4-1. 工具调用的循环：一个 `while` 就够

`call_model`、`run_tools` 代表「调模型」「执行工具」这两个你自己写的函数：

```python
messages = [{"role": "user", "content": "明天去北京要带伞吗？顺便看看早上的航班。"}]
while True:
    reply = call_model(messages)        # 把整个消息列表发给模型
    messages.append(reply)              # 模型这次回的也记进列表（下次要一起发）
    if not reply.tool_calls:            # tool_calls：模型要求调用的工具；为空 = 不要工具了
        break                           # reply 里的文字就是最终回答
    results = run_tools(reply.tool_calls)  # 程序真的去执行，可能一次执行好几个
    messages.extend(results)            # 结果也记进列表；extend = 把好几条一起加到末尾
```

这一段没什么问题：整个过程在**一次请求**里跑完，`messages` 一直在内存里，不用存，也不用停。

但只要加一条「发邮件之前等用户确认」，它就跑不下去了：`while` 循环停不下来等人，用户点「确认」是另一次请求，到那时这次请求早就结束了，内存里的 `messages` 也没了。这就变成了和 4-2 一样的问题。

#### 4-2. 出题批改：跨请求，就得自己存档

每次请求结束，函数就返回了，内存里的东西都没了。下一次请求要接着做，只能把「做到哪一步」和所有数据存进数据库，下次再读出来：

```python
def start(user_id):                     # 第 1 次请求：用户点「开始」
    state = {"step": "等作答", "index": 0, "questions": write_questions(), "results": []}
    db.save(user_id, state)             # 不存的话，下一次请求就什么都不知道了
    return state["questions"][0]

def answer(user_id, text):              # 之后每次请求：用户交答案
    state = db.load(user_id)            # 先把上次停在哪读回来
    question = state["questions"][state["index"]]
    if state["step"] == "等作答":
        grade = grade_answer(question, text)
        if grade.missing:               # 漏了要点：追问一次
            state["step"] = "等追问"
            state["follow_up"] = write_follow_up(question, grade.missing)
            db.save(user_id, state)
            return state["follow_up"]
        state["results"].append(grade)
    elif state["step"] == "等追问":
        state["results"].append(grade_answer(question, text))
    state["index"] += 1                 # 下一题
    state["step"] = "等作答"
    db.save(user_id, state)
    return state["questions"][state["index"]]   # （做完 10 题写总结的分支还没写）
```

#### 4-3. 手写的问题

上面这段才两步（批改 + 追问），3-3 的三个共同点已经各自变成了一个难处，第三个还带出了第四个：

1. **控制流是隐式的**（对应「有分支和循环」）：流程藏在 `if` 分支里，每多一种场景就多一个分支，越来越难维护。
2. **状态的修改没有统一的入口**（对应「步骤之间要传数据」）：`state` 里有哪些字段、哪个分支改了哪个、改完有没有 `save`，全靠写的人记着。漏一句 `db.save`，下次读回来的就是旧数据。
3. **存档和恢复要自己写**（对应「可能要停下来等人」）：每一个等人的地方，都要手写一遍「存起来 → 下次读回来 → 按 `step` 跳到对的分支」。
4. **出错要自己收拾**（3 带出来的）：`write_follow_up` 调模型失败了，这时 `state["step"]` 已经改成「等追问」，但还没 `save`。数据库里存的是改之前还是改之后？用户重试时停在哪？每个调模型的地方都要想一遍。

前两条让代码难读、难改；后两条最麻烦，也最容易写出藏得很深的错误。

### 5. LangGraph 的做法

LangGraph 让你把流程写成一张**有向图**，再由它来运行：

| 概念 | 是什么 | 对应流程图里的 |
|---|---|---|
| **状态** | 所有步骤共享的一份数据（一个字典） | 旁边的「记事本」 |
| **节点** | 一个处理步骤，代码里是一个函数：接收当前状态，返回要修改的字段 | 方框 |
| **边** | 这个节点做完，下一个去哪 | 箭头 |
| **条件边** | 看当前状态决定去哪个节点 | 菱形（`if / else`） |

对应 4-3 手写的四个问题：

1. 控制流是命令式的 if/else → **图**：

手写：命令式，流程靠 `if` 分支串起来。每多一种场景就多一个分支，分支越多越难读、难改、难测。

LangGraph：声明式，步骤和步骤之间的连接集中声明成一张图。每个节点只管自己这一步，按图执行由 LangGraph 负责。多一种场景，就是加一个节点、一条边，已有的不用动。

2. 状态的修改没有统一的入口 → **状态**：

手写：哪里都能直接改，规则也散落各处（追加或者覆盖）；改了什么、谁改的，都要自己加日志。

LangGraph：
- 节点不能直接改状态，只能返回「要改哪些字段」，由框架统一合并；
- 修改的规则写在状态的定义里（合并函数），一个字段一条规则；
- 每一步的修改都能看到（`stream` 的 updates、存档历史）。

3. 存档和恢复要自己写 → **存档器**：

手写：每个停下来的地方都要自己写三件事：
  a. db.save 把状态存起来；
  b. 下次请求时 db.load 读回来；
  c. 根据 step 跳到对的分支，接着往下走。

  停的地方越多，这样的代码越多，漏一处就出错。

LangGraph：每走完一步，框架自动存一份。存的不光是数据，还有「下一步该执行哪个节点」。所以恢复时它自己知道从哪接着走。你只需要在要停的地方写一句 interrupt()，接着走时传 Command(resume=...)。

4. 出错要自己收拾 → **存档器**（第八部分）：

手写：数据库里的状态由你一句句 `db.save` 拼出来，中途出错就可能停在一半：`step` 改成了「等追问」，追问却没写出来；或者追问写出来了，`save` 却没执行。重试时程序不知道停在哪，可能把已经调过的模型再调一遍。

LangGraph：
- **一步要么完整生效，要么当作没发生**：节点不直接改状态，只返回改动；节点出错，这次的改动就不合并，存档还是上一步结束时的样子，不会出现「改了一半」。
- **接着跑，不用从头来**：存档里记着「下一步该执行哪个节点」，修好问题后用同一个 `thread_id` 调 `invoke(None, config)`，就从出错的那一步重跑；前面做完的步骤不再执行，已经花钱调过的模型不会再调。
- **并行时也一样**：同一步里几个节点并行，成功的那几个结果会先存下来（待写入），重跑时只跑失败的那个。

要注意：重跑的单位是**整个节点**，出错的节点会从头再执行一遍。如果节点里在出错之前已经做了有副作用的事（扣额度、发消息），这件事会再做一次。所以有副作用的操作要么单独放一个节点，要么做成幂等（重复执行也没关系）。

LangGraph 不负责：调哪个模型、提示词怎么写、工具怎么执行、怎么检索。这些写在节点函数里，用什么库都行。
LangGraph 只负责**编排**：按图决定执行顺序、合并状态、存档、暂停和恢复。

所以分清两件事：「模型不能执行动作、又是无状态的」解释的是**为什么会有多步流程**；LangGraph 解决的是**多步流程怎么管**。不用 LangGraph，一个 `while` 循环也能做工具调用，但是复杂了不好管。

---

## 第二部分 · 最小的例子：先搭图，再运行

用一个计数器把整个用法走一遍：从 0 开始，每次加 1，到 3 停。

```python
import operator
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END

# ① 定义状态：有哪些字段，每个字段怎么合并
class State(TypedDict):
    n: int                                    # 没写合并函数：返回什么就覆盖成什么
    # Annotated[类型, 附加信息]
    log: Annotated[list[str], operator.add]   # 合并函数是 +：返回的列表拼在后面 

# ② 写节点：参数是当前状态，返回要改的字段
def increment(state: State):
    return {"n": state["n"] + 1, "log": [f"increment{state['n']}"]}

# ③ 写条件边的判断函数：increment 这个节点每跑完一次，LangGraph 就调用它一次，问「下一步去哪」
def route(state: State):
    return "increment" if state["n"] < 3 else END # 类似ts中 state.n < 3 ? "increment" : END;

# ④ 搭图
graph = StateGraph(State)
graph.add_node("increment", increment)                    # 注册节点：名字 + 函数
graph.add_edge(START, "increment")                        # 入口：从 increment 开始
graph.add_conditional_edges("increment", route, ["increment", END])  # increment 之后去哪，由 route 决定

# START 和 END 是 LangGraph 提供的两个特殊节点,它们和普通节点有几点不同：
# 1. 不用自己注册：普通节点要 add_node("increment", increment)，START 和 END 不用，也不对应任何函数，什么都不执行，只用来标记起点和终点。
# 2. 只能出现在边的一头：
#   - START 只能当起点：add_edge(START, "increment")，意思是「图从 increment 开始」。
#   - END 只能当终点：add_edge("summarize", END)，或者让条件边的判断函数返回 END，意思是「走到这里就结束」。
# 3. 其实就是两个字符串常量：值分别是 "__start__" 和 "__end__"。文档第六部分把图画出来时，你看到的 __start__ --> increment、increment -.-> __end__ 就是它们。

# 注意：一张图必须从 START 连出至少一条边，否则 LangGraph 不知道从哪开始，编译时会报错。                                       


# ⑤ 编译，运行
app = graph.compile()
# app.invoke(...) 就是运行这张图：给它一个初始状态，它从 START 开始一步步执行，走到 END 后返回最终状态
print(app.invoke({"n": 0, "log": []}))
```

输出：

```python
{'n': 3, 'log': ['increment0', 'increment1', 'increment2']}
```

看两个字段的区别：`n` 每次被**覆盖**，最后是 3；`log` 每次被**追加**，留下了三条。区别来自状态定义里的合并函数（第三部分）。

`START`、`END` 是两个特殊的节点名：`START` 是入口，走到 `END` 就结束。条件边让 `increment` 可以回到自己，形成**循环**。

所有 LangGraph 程序都是这个结构：

```js
定义状态 → 写节点函数 → 写判断函数 → 搭图（add_node / add_edge / add_conditional_edges）→ compile → invoke
```

下面三部分依次讲状态、节点和边，然后讲 `invoke` 之后图到底是怎么一步一步跑的。

---

## 第三部分 · 状态和合并函数

### 1. 节点只返回「要改的字段」

节点函数收到**完整的**状态，但只返回**要改的那几个字段**，由 LangGraph 合并：

```js
状态：{n: 1, log: ["increment0"]}
  → 节点 increment 返回 {n: 2, log: ["increment1"]}
  → 合并：n 覆盖成 2；log 追加成 ["increment0", "increment1"]
状态：{n: 2, log: ["increment0", "increment1"]}
```

没返回的字段保持不变。**节点不能直接改状态**（比如 `state["n"] = 5` 不会生效），唯一的途径是返回值。
-> **这样「谁改了什么」全都经过 LangGraph，它才能做合并、存档和回放。**

### 2. 合并函数：决定怎么合并

每个字段都有一条合并规则：

- **没写合并函数**：新值**覆盖**旧值。适合只关心最新值的字段：做到第几题、最新的作答。
- **写了合并函数**：用 `Annotated[类型, 合并函数]` 声明。合并函数接收（旧值, 新值），返回合并后的值。`operator.add` 对列表就是 `旧 + 新`，即追加。适合要累积的字段：对话历史、每题的结果。

合并函数可以自己写。比如「按 id 去重的列表」，写一个 `def merge(old, new) -> list` 放进 `Annotated` 就行。

### 3. 为什么非要合并函数：两个更新同时到达

如果一个节点后面连了两条普通边，这两个节点会**同时执行**（第五部分讲为什么）。它们都改同一个**没写合并函数**的字段时，LangGraph 不知道该留哪个，直接报错：

```python
class S(TypedDict):
    x: int

graph.add_edge(START, "a")   # a 返回 {"x": 1}
graph.add_edge(START, "b")   # b 返回 {"x": 2}
```

报错`InvalidUpdateError: At key 'x': Can receive only one value per step. Use an Annotated key to handle multiple values.`

写了合并函数，两个值就都能合并进去。所以合并函数不只是「方便追加」，它回答的是：**同一步里多个更新到达同一个字段时怎么办**。

注意，只有**同一步里有两个以上的节点都写同一个字段**时才会冲突。
第二部分的计数器每一步只有一个节点在跑，`n` 没写合并函数也完全没问题。

所以不是每个字段都要写合并函数。覆盖是默认行为，也是最常用的。只有两种字段需要写：

1. **要累积的**：对话历史、每题的结果，用追加。
2. **可能被并行的节点同时写的**：要说清楚两个值怎么合。

如果并行时也只想「留新的那个」，可以写一个直接返回新值的合并函数：

```python
def keep_new(old, new):
    return new

class S(TypedDict):
    x: Annotated[int, keep_new]
```

这样不报错了，但两个值里留下哪一个，由框架内部的处理顺序决定，不由你控制，另一个被悄悄丢掉。LangGraph 默认报错，就是为了不让这种事悄悄发生。遇到并行写同一个字段，更好的做法有两种：

- **让值能合起来**：追加成列表（两个都留）、取最大值（`max`）、合并字典（`lambda old, new: {**old, **new}`）。
- **改设计，让每个字段只有一个节点写**：并行的节点各写各的字段，比如查天气的写 `weather`、查航班的写 `flights`，后面再由一个节点汇总。这是最干净的做法。

### 4. 对话历史专用的合并函数：`add_messages`

做对话类的图时，状态里通常有一个消息列表。LangGraph 自带一个合并函数 `add_messages`，比 `operator.add` 多做一件事：**id 相同就替换，不同才追加**（这样能修改某条已有的消息）。没有 id 的消息会自动生成一个。

```python
from langgraph.graph.message import add_messages

old = [HumanMessage("hi", id="1")]
add_messages(old, [HumanMessage("hello", id="1"), AIMessage("yo")])
# → [HumanMessage('hello', id='1'), AIMessage('yo', id='…自动生成…')]
```

最常用的写法是直接用现成的 `MessagesState`，它的定义就是：

```python
class MessagesState(TypedDict):
    messages: Annotated[list[AnyMessage], add_messages]
```

`AnyMessage` 是 LangChain 对各种消息的统称：系统提示 `SystemMessage`、用户 `HumanMessage`、模型回复 `AIMessage`、工具结果 `ToolMessage`。

**一句话**：状态是全图共享的记事本；节点只能交「改动」，每个字段的合并函数决定改动是覆盖还是累积，也决定同时到达的多个改动怎么合并。

---

## 第四部分 · 节点和边

### 1. 节点：一个普通函数

```python
def 节点(state) -> dict:      # 读状态，返回要改的字段
    ...
```

- 可以是普通函数，也可以是 `async def`（这时用 `await app.ainvoke(...)` 运行）。
- 节点里做什么都行：调模型、执行工具、查数据库、纯计算 -> LangGraph 不关心。
- **节点需要外部依赖时**（模型客户端、数据库），用 `functools.partial` 提前「装」进去，节点本身仍然只接收 `state`：

```python
graph.add_node("grade", partial(grade, grader=真的批改器))
```

测试时换成假的批改器，图的结构不用动。

### 2. 普通边：做完一定去下一个

这一小节和下一小节用同一张出题批改的图：

```js
START → ask（出题）→ grade（批改）──还有题──→ ask
                                └──做完了──→ summarize（写总结）→ END
```

去处只有一个的，用普通边：

```python
graph.add_edge(START, "ask")       # 入口：从 ask 开始
graph.add_edge("ask", "grade")     # ask 做完 → grade
...
graph.add_edge("summarize", END)   # summarize 做完 → 结束
```

`grade` 做完有两个可能的去处，用下一小节的条件边。

没有任何出边的节点，执行完也就结束了，但写上 `→ END` 更清楚。

### 3. 条件边：看状态决定去哪

```python
def next_step(state) -> str:
    return "ask" if state["index"] < 题数 else "summarize"

graph.add_conditional_edges("grade", next_step, ["ask", "summarize"])
```

- 判断函数在 `grade` 执行完后运行，读合并后的**，返回下一个节点的名字。
- 判断函数只「看」不「改」：它的返回值是去处，不是状态更新。

#### 关于第三个参数的一点说明

1. 第三个参数列出**所有可能的去处**。不写也能运行，但 LangGraph 画图时不知道这条边会通向哪里。
2. 第三个参数可以是列表，也可以是字典，把判断函数的返回值映射成节点名
```python
from typing import TypedDict
from langgraph.graph import StateGraph, START, END

class State(TypedDict):
    question: str
    need_search: bool

def think(state: State):
    # 问题里提到天气，就需要去查
    return {"need_search": "天气" in state["question"]}

def has_search(state: State) -> bool:
    # 判断函数返回 True / False，不是节点名
    return state["need_search"]

graph = StateGraph(State)
graph.add_node("think", think)
graph.add_node("search", lambda state: {})   # 假装去查天气
graph.add_edge(START, "think")
graph.add_conditional_edges(
    "think",
    has_search,
    {True: "search", False: END},   # 返回值 → 节点名
)
graph.add_edge("search", END)
```
运行结果：
- 问「北京天气怎么样」：has_search 返回 True，查字典得到 "search"，于是依次走 think → search。
- 问「你好」：返回 False，查字典得到 END，只走了 think 就结束。

和列表写法的区别：列表写法要求判断函数直接返回节点名；字典写法让判断函数返回任意值（这里是 True / False），再由字典把它翻译成节点名。

字典写法适合两种情况：
- 判断函数只关心「是不是」：返回布尔值更自然，读起来像一个问题，比如 has_search。
- 想把判断逻辑和图的结构分开：节点改名时只改字典，判断函数不用动。LangGraph 自带的 tools_condition 也可以这样配合使用。

总结：
- 列表写法：判断函数自己决定去哪，直接返回节点名。第三个参数只是告诉 LangGraph「可能去的地方有这些」。
- 字典写法：判断函数只给出一个判断结果（比如 True / False），不知道节点叫什么。「哪个结果去哪个节点」写在条件边的字典里。

### 4. 另一种写法：节点自己决定去哪（`Command`）-- @shanshan 没看明白

有时「改状态」和「决定去哪」是同一个判断，拆成节点 + 判断函数反而啰嗦。节点可以返回一个 `Command`，同时带上更新和去处：

```python
from typing import Literal
from langgraph.types import Command

def judge(state) -> Command[Literal["good", "bad"]]:
    return Command(
        update={"log": ["judged"]},                       # 要改的字段
        goto="good" if state["answer"] == "y" else "bad", # 下一个节点
    )
```

返回类型里的 `Literal["good", "bad"]` 是写给 LangGraph 画图用的，作用和条件边的第三个参数一样。两种写法效果相同：**判断简单、只看状态**用条件边；**判断要和更新一起算出来**用 `Command`。

---

## 第五部分 · 图是怎么跑起来的：一步一步执行

前面讲了「怎么写」，这一部分讲 `invoke` 之后**到底发生了什么**。理解了它，后面的并行冲突、存档、出错恢复、`interrupt` 的规则都能自己推出来。

### 1. 执行模型：按「步」推进

LangGraph 的执行方式来自 Google 的大规模图计算系统 Pregel（底层叫 BSP，Bulk Synchronous Parallel，整体同步并行）。图按**步**推进，每一步分三个阶段：

```js
① 计划：看上一步更新了什么，选出这一步要执行的节点
② 执行：把选中的节点全部执行（多个就并行），等它们都结束
                    这期间节点之间看不到彼此的返回值
③ 更新：把这些节点的返回值，按每个字段的合并函数合并进状态
                    再根据边，确定下一步要执行谁
→ 回到 ①，直到没有要执行的节点
```

关键是第 ② 阶段：**同一步里的节点读到的都是这一步开始时的状态**，它们的返回值要等到第 ③ 阶段才合并。

### 2. 用计数器走一遍

第二部分的计数器，每一步结束时的状态（用第八部分的存档器读出来的真实记录）：

| 步 | 这一步执行了 | 这一步结束时的状态 | 下一步要执行 |
|---|---|---|---|
| 0 | `START`（把输入写进状态） | `n=0, log=[]` | `increment` |
| 1 | `increment` | `n=1, log=[increment0]` | `increment`（`route` 返回 `"increment"`） |
| 2 | `increment` | `n=2, log=[increment0, increment1]` | `increment` |
| 3 | `increment` | `n=3, log=[increment0, increment1, increment2]` | 无（`route` 返回 `END`） |

每一步只有一个节点，看起来就是普通的顺序执行。区别出现在并行时。

### 3. 并行：同一步里的节点看到同一个状态

```python
class P(TypedDict):
    n: int
    seen: Annotated[list[str], operator.add]

# lambda state: {...}：一个匿名函数，参数 state 是 LangGraph 传进来的当前状态，返回要改的字段
# f"a saw n={state['n']}"：拼字符串，花括号里换成变量的值 - 类似JS 的模板字符串：`a saw n=${state.n}`
graph.add_node("a", lambda state: {"n": 10, "seen": [f"a saw n={state['n']}"]})
graph.add_node("b", lambda state: {"seen": [f"b saw n={state['n']}"]})
graph.add_node("c", lambda state: {"seen": [f"c saw n={state['n']}"]})
graph.add_edge(START, "a")
graph.add_edge(START, "b")         # a、b 都连在 START 后面 → 同一步执行
graph.add_edge(["a", "b"], "c")    # a、b 都结束后才执行 c
```

```python
{'n': 10, 'seen': ['a saw n=0', 'b saw n=0', 'c saw n=10']}

# 图
        ┌──→ a ──┐
START ──┤        ├──→ c
        └──→ b ──┘
```

- 同一步里的节点互相看不到对方的改动：a 把 n 改成了 10，但同一步的 b 读到的还是 0。改动要等这一步结束时才统一合并。
- `c` 在下一步执行，读到的是合并后的 10。
- 如果 `a`、`b` 都返回 `n`，第 ③ 阶段就有两个值要合并进一个只能覆盖的字段——这就是第三部分那个 `InvalidUpdateError` 的来历。

### 4. 从执行模型推出的几条规则

- **步数上限**：每次运行最多走多少步由 `recursion_limit` 控制，超过就抛 `GraphRecursionError`，防止死循环。早期版本默认 25 步，新版本的默认值调得很大；要严格限制就在调用时传 `app.invoke(输入, {"recursion_limit": 50})`。循环该不该停，最好在状态里有明确的依据（做到第几题、追问过没有），不要只靠这个上限。
- **存档按步存**：每一步的第 ③ 阶段结束，状态是完整、一致的，正好存一份（第八部分）。
- **停下和恢复的最小单位是「一个节点」**：存档里只有步与步之间的状态，没有「某个节点执行到第几行」。所以出错或 `interrupt` 之后恢复时，那个节点要**从头**重新执行（第八、九部分）。

**一句话**：图按步推进；一步 = 选节点 → 并行执行 → 按合并函数合并 → 存档。同一步的节点互相看不见改动，改动在步的末尾一起合并。

---

## 第六部分 · 运行和观察

### 1. 三种运行方式

```python
app.invoke(输入)                          # 跑到结束（或停下），返回最终状态
app.stream(输入, stream_mode="updates")   # 每个节点执行完，吐出它的返回值
await app.ainvoke(输入)                   # 异步版本（还有 astream）
```

用计数器看 `stream`：

```python
for update in app.stream({"n": 0, "log": []}, stream_mode="updates"):
    print(update)
```

```python
{'increment': {'n': 1, 'log': ['increment0']}}
{'increment': {'n': 2, 'log': ['increment1']}}
{'increment': {'n': 3, 'log': ['increment2']}}
```

`stream_mode` 常用的几种：

- `"updates"`：每个节点的返回值（「谁改了什么」），调试最常用；
- `"values"`：每一步结束后的完整状态；
- `"messages"`：节点里调模型时，模型**逐个 token** 吐出的文字，用来做打字机效果。

### 2. 把图画出来

```python
print(app.get_graph().draw_mermaid())   # Mermaid 文本，贴进支持 Mermaid 的编辑器就能看
```

计数器画出来是这样（虚线是条件边）：

```text
graph TD;
	__start__ --> increment;
	increment -.-> __end__;
	increment -.-> increment;
```

另外还有 `draw_ascii()`（要先装 `grandalf`）和 `draw_png()`（要装 `pygraphviz`）。

---

## 第七部分 · 两种用法：智能体和工作流

同一套积木（状态、节点、条件边）能搭出两种很不一样的东西。区别在于：**下一步由谁决定**。

### 1. 智能体：由模型决定下一步

智能体是以 LLM 为决策核心、通过工具与外部环境交互的系统：模型根据当前信息决定下一步动作，应用执行动作、把结果交回模型，循环往复，直到模型判断任务完成。
Anthropic 在《Building Effective Agents》里给的区分很清楚：
- **工作流是用事先写好的代码路径编排模型和工具**
- **智能体是由模型在运行时自己决定流程和工具的使用**

最经典的智能体模式是 **ReAct**（Yao 等人 2022 年的论文《ReAct: Synergizing Reasoning and Acting in Language Models》）。它让模型交替输出：

```text
思考：用户问北京天气，我需要查一下
动作：get_weather(city="北京")
观察：北京：晴，22°C          ← 这一行不是模型写的，是应用执行工具后填进去的
思考：已经拿到结果，可以回答了
回答：北京今天晴，22°C。
```

论文那时是让模型按这个文字格式输出，应用再从文字里解析出动作。现在的工具调用接口把它标准化了：动作变成结构化的 `tool_calls`，观察变成 `ToolMessage`，思考可以写在回复的文字里，也可以不写。

把第一部分的工具调用循环搭成图，就是一个 ReAct 智能体：

```js
            ┌──────────────┐
 用户问题 →  │ llm（调模型）  │── 最后一条回复里有 tool_calls 吗？
            └──────────────┘        │有                │没有
                   ↑                ↓                  ↓
                   │         ┌────────────────┐      END（最后一条消息就是回答）
                   └─────────│ tools（执行工具）│
                             └────────────────┘
            状态：messages（对话历史，用 add_messages 追加）
```

```python
from langchain_core.tools import tool
from langgraph.graph import StateGraph, MessagesState, START
from langgraph.prebuilt import ToolNode, tools_condition

# - @tool 是装饰器，它把这个函数包装成「工具」，并自动生成第一部分讲过的那份工具说明 JSON：
#   - 函数名 get_weather 变成工具名；
#   - 文档字符串 """查询一个城市今天的天气""" 变成工具描述，模型靠它判断什么时候该用；
#   - 参数 city: str 变成参数格式。
@tool
def get_weather(city: str) -> str:
    """查询一个城市今天的天气"""
    return f"{city}：晴，22°C"

# 准备模型
# - 某个聊天模型：ChatOpenAI(model="gpt-4o")
# - bind_tools([...]) ：以后每次调这个模型，都把这些工具的说明一起发过去。模型知道有这个工具，才可能回「请调用 get_weather」
model = 某个聊天模型.bind_tools([get_weather])   # 以后每次调用都带上工具说明（第一部分 ① 的 JSON）

# 第一个节点：调模型
# - state["messages"] 是到目前为止的整个消息列表
# - model.invoke(...) 把整个列表发给模型，拿回模型的一条回复（AIMessage）。这条回复可能是普通的回答，也可能带着 tool_calls（「请帮我调 get_weather，参数是北京」）
# - 返回 {"messages": [这条回复]}：只交新的一条，由合并函数追加到历史后面
# - MessagesState 是 LangGraph 现成的状态定义，里面只有一个 messages 字段，合并规则是 add_messages（追加）
def llm(state: MessagesState):
    return {"messages": [model.invoke(state["messages"])]}   # 整个历史发给模型，只返回新的一条

# 搭图
graph = StateGraph(MessagesState)
graph.add_node("llm", llm)                            # 节点 llm：调模型
graph.add_node("tools", ToolNode([get_weather]))      # 节点 tools：执行工具（现成的）
graph.add_edge(START, "llm")                          # 一开始先调模型
graph.add_conditional_edges("llm", tools_condition)   # 调完模型去哪：交给现成的判断函数
graph.add_edge("tools", "llm")                        # 工具执行完，结果交回模型
app = graph.compile()
```

两个 LangGraph 自带的组件，替你写好了「执行工具」和「要不要执行」：

- **`ToolNode`**：一个节点。它看最后一条消息里的 `tool_calls`，按名字找到函数、传入参数并调用函数（如 get_weather("北京")），把结果包成一条 ToolMessage 追加进历史。
`ToolMessage` 的 `tool_call_id` 和请求里的 `id` 对上，模型才知道哪个结果对应哪次请求。
- **`tools_condition`**：一个条件边判断函数。
```python
def tools_condition(state):
    return "tools" if state["messages"][-1].tool_calls else END
```

问「北京天气怎么样？」，整个过程是这样（①–④ 是依次追加进状态的消息）：

```js
          ① HumanMessage：北京天气怎么样？
                         │
                         ▼
                   ┌───────────┐
       ┌──────────▶│    llm    │  把整个 messages 发给模型
       │           └─────┬─────┘
       │                 │  第 1 次回 ② AIMessage（tool_calls：get_weather 北京）
       │                 │  第 2 次回 ④ AIMessage：北京今天晴，22°C。
       │                 ▼
       │          tools_condition
       │          ┌──────┴────────────────┐
       │   有 tool_calls             没有 tool_calls
       │          ▼                       ▼
       │    ┌───────────┐            ┌─────────┐
       │    │   tools   │            │   END   │  最后一条 ④ 就是回答
       │    └─────┬─────┘            └─────────┘
       │          │  ③ ToolMessage：北京：晴，22°C
       └──────────┘
```

沿着图走一遍：① 进 `llm` → 回 ②，有 `tool_calls`，走左边去 `tools` → 追加 ③，回到 `llm`（这次发过去的是 ①②③）→ 回 ④，没有 `tool_calls`，走右边结束。

跑完后状态里的消息依次是：

```js
HumanMessage  '北京天气怎么样？'
AIMessage     ''                    tool_calls=[get_weather(city='北京'), id='call_1']
ToolMessage   '北京：晴，22°C'       tool_call_id='call_1'
AIMessage     '北京今天晴，22°C。'   （没有 tool_calls → END）
```

走了 llm → tools → llm。查几次、什么时候停，都是**模型**决定的。

这种图太常见，LangChain 提供了封装好的 `create_agent`（`from langchain.agents import create_agent`；旧版叫 `langgraph.prebuilt.create_react_agent`，已标记为弃用）。旧名字里的 ReAct 就是上面讲的推理-行动循环，也就是这张图。自己搭一遍是为了看清它里面是什么。

### 2. 工作流：由代码决定下一步

流程是**事先定好的**，分支由代码根据状态判断，模型只在某些节点里干活：

```js
START → ask（出题，等作答）→ grade（批改）──还有题──→ ask
                                       └──做完了──→ END
```

「去下一题还是结束」由 `if index < 题数` 决定，不问模型。完整代码在第九部分。

### 3. 怎么选

| | 智能体（模型驱动） | 工作流（代码驱动） |
|---|---|---|
| 下一步由谁决定 | 模型 | 代码里的判断函数 |
| 适合 | 步骤事先说不清（查几次资料、用哪个工具） | 步骤是确定的业务流程（出题 → 作答 → 批改） |
| 优点 | 灵活，能处理没想到的情况 | 可预测、可测试，花多少钱可控 |
| 风险 | 可能绕圈、多调模型、走偏 | 不灵活，新情况要改图 |

经验是：**流程能写死就写成工作流**，只在真正需要模型判断的那一步交给模型。两种也可以混用：工作流的某个节点里放一个小智能体。

### 4. 常用的模式、场景和产品

ReAct 是最基础的智能体模式，但不是唯一的。下面只列用得多的，每种配一个典型场景和用到它的产品。产品的内部实现大多不公开，这里按官方公开的资料或界面上能直接看到的行为归类。

#### 4-1. 智能体模式（路线由模型决定）

- **ReAct（想一步、做一步）**：第 1 节讲的循环。
  - 场景：客服助手查快递。先调「查订单」拿到单号，再调「查物流」，看到「派送中」后回答。调几个工具、按什么顺序，取决于每一步查到的结果。
  - 产品：Claude Code、Cursor 的 Agent 模式。修 bug 时先读文件，再决定改哪，改完跑一下，看结果再决定下一步，过程在界面上看得到。ChatGPT、Claude 开着联网搜索时也是这样：搜一次觉得不够，换个词再搜。
- **Plan-and-Execute（先计划，再执行）**：先让模型一次列出完整计划，再一步步执行，执行中发现不对再重新计划。比 ReAct 有条理，不容易绕圈；还能用强模型做计划、便宜模型执行。
  - 场景：写竞品调研报告。先列「搜三家的定价 → 搜功能 → 整理对比表 → 写结论」，再按顺序做。
  - 产品：Gemini 的 Deep Research，先给出研究计划，你可以修改，确认后才开始执行；Claude Code、Cursor 的计划模式，先出方案，批准了再动手。
- **评估-优化（做完检查，不合格再改）**：一个负责做，一个负责检查（可以是测试、规则，也可以是另一个模型），把失败原因交回去，改到合格为止。也叫自我反思。
  - 场景：AI 写代码。写完跑测试，没通过就把报错交回模型，改了再跑。
  - 产品：Claude Code、Cursor、GitHub Copilot 的编程智能体。代码天生能被自动检查，所以这个模式在编程上用得最多。
- **Supervisor（主管分派）**：一个主管智能体决定把任务交给哪个专职智能体，收回结果再决定下一步。每个专职智能体有自己的提示词和工具。
  - 场景：「写一篇产品发布文章并配图」，主管先交给写作智能体出稿，再交给配图智能体，最后交给审校智能体。
  - 产品：Claude 的 Research 功能。Anthropic 的工程博客《How we built our multi-agent research system》写过：一个主智能体先规划，再同时派出几个子智能体各查一个方向，最后汇总。Claude Code 的子智能体（subagent）也是这样。
- **Handoff（直接交接）**：没有主管，智能体之间直接把对话交给更合适的那个。
  - 场景：多部门客服。接待智能体听到「退款」就转给退款专员，听到技术问题就转给技术支持。
  - 产品：OpenAI Agents SDK 把交接做成了内置功能，官方示例是航空公司客服（分诊智能体把对话交给订座、退票等智能体）。这是框架和示例，多部门客服是它主要的应用场景。

LangGraph 里，多智能体也是一张图：每个智能体是一个节点（或一张子图），分派和交接就是边。官方有现成的 `langgraph-supervisor`、`langgraph-swarm`。

#### 4-2. 工作流模式（路线由代码决定）

Anthropic《Building Effective Agents》总结的几种常用工作流：

- **提示链（一步接一步）**：一步的输出作为下一步的输入，中间可以加检查。
  - 场景：写营销文案。先写大纲 → 再按大纲写正文 → 最后翻译；大纲不合格就不往下写。RAG 问答（检索 → 组装上下文 → 生成）也是一条固定的链。
- **路由（先分类，再分流）**：先判断是哪一类，再交给对应的处理流程。
  - 场景：客服工单。先判断是退款、投诉还是咨询，再分到不同流程；简单问题给便宜的小模型，难的给强模型。
  - 产品：ChatGPT 自动选模型。OpenAI 发布 GPT-5 时公开说过，ChatGPT 里有一个路由器，简单问题交给快的模型，难的交给会深度思考的模型。
- **并行（拆开同时做，或做几遍投票）**：
  - 场景：内容审核。同一条评论同时检查「有没有广告」「有没有辱骂」「有没有泄露隐私」，最后汇总；或者让模型判断三次，两次以上说有问题才算，减少误判。
- **编排者-执行者（拆任务、分头做、再汇总）**：一个模型把任务拆开，几个模型分头做，再合并。和 Plan-and-Execute 的区别是拆出来的子任务**并行**做。
  - 场景：一个需求要改好几个文件。先判断改哪几个、各改什么，分给几个执行者各改一个，最后合并。

#### 4-3. 怎么选

- 先问**路线能不能事先写死**：能，就用工作流（提示链、路由、并行、编排者-执行者）。
- 不能，用智能体：
  - 默认用 **ReAct**；
  - 步骤多、要有条理 → **Plan-and-Execute**；
  - 结果能自动检查（跑测试、对标准）→ 加上**评估-优化**；
  - 任务跨好几个专业 → 多智能体（**Supervisor** 或 **Handoff**）。

从产品上也能看出规律：编程类产品几乎把智能体模式都用上了，因为代码能自动检查；调研类产品偏向「先计划」和「多个智能体分头查」；面向大量普通用户的功能（路由、问答）多数还是工作流，因为成本可控、结果稳定。

---

## 第八部分 · 存档器：跨请求、出错后接着走

### 1. 问题

出题批改的一轮可能持续十几分钟，中间是很多次 HTTP 请求：开始一轮、交第 1 题、交第 2 题……每次请求是独立的，服务器进程还可能重启。图的状态不能只放在内存里。

### 2. 做法：每一步存一份，按 thread_id 区分

```python
from langgraph.checkpoint.memory import InMemorySaver

app = graph.compile(checkpointer=InMemorySaver())
config = {"configurable": {"thread_id": "quiz-1"}}
app.invoke(输入, config)
```

- 编译时传一个**存档器**。每一步结束（第五部分的第 ③ 阶段之后），LangGraph 把这一刻的完整状态存一份，叫一个**存档**。存档里除了状态，还记着**下一步要执行哪些节点**。
- 调用时传 `thread_id`。同一个 `thread_id` 的存档按步连成一串；下次用同一个 `thread_id` 调用，LangGraph 先读出最新的存档，再接着走。
- 不同的 `thread_id` 互不影响，就像不同用户的不同对话。

存档器有几种实现，接口相同，只是存在哪不同：

- `InMemorySaver`：存内存，进程一停就没了，用于测试和本地试验；
- 数据库版：Postgres、SQLite、MongoDB、Redis 等，各是一个单独的包（比如 `langgraph-checkpoint-postgres`），用于线上。

### 3. 查看状态，不推进

```python
snapshot = app.get_state(config)
snapshot.values   # 当前状态
snapshot.next     # 接下来要执行的节点；空元组 () 表示已经结束

app.get_state_history(config)   # 这个线程的所有存档，最新的在前
```

`get_state` 只读不跑，适合「打开页面时看看这一轮做到哪了」。第五部分那张计数器的表，就是用 `get_state_history` 读出来的。历史存档还能用来回放、从某个旧存档分叉重跑（时间回溯）。

### 4. 出错了：从最近的存档接着跑

节点抛异常时，`invoke` 把异常抛给调用方，但**已经完成的步都存过档了**。修好问题后，用同一个 `thread_id` 调 `app.invoke(None, config)`（输入传 `None` 表示「不给新输入，接着跑」），从出错的那一步继续：

```js
a → b，b 第一次抛异常
  get_state(config).next  → ('b',)      停在 b 之前，a 的结果已在存档里
  app.invoke(None, config) → 只重新执行 b，a 不再执行
```

并行时更进一步：同一步里 `ok` 成功、`b` 失败，`ok` 的返回值会作为**待写入**单独存下来。恢复时只重跑 `b`，`ok` 不会再执行一遍。这对「节点里调了一次很贵的模型」很重要。

### 5. 多轮对话：同一个线程，传新输入

图跑完后，用同一个 `thread_id` 再传一次**新输入**，会从 `START` 开始新的一次运行，但状态是接着上次的：

```python
app.invoke({"messages": [HumanMessage("第一个问题")]}, config)
app.invoke({"messages": [HumanMessage("第二个问题")]}, config)
# messages 里是：第一个问题、第一个回答、第二个问题、第二个回答
```

新输入也按合并函数合并，`add_messages` 把它追加在历史后面。聊天应用「记住上下文」就是这样做的，也就是第一部分说的短期记忆：存档器替无状态的模型保存会话历史。

### 6. 持久化时机：存档什么时候写进数据库

`invoke` 可以传 `durability` 参数：

- `"async"`（默认）：存档在下一步执行的同时异步写入，快，但进程在这一瞬间崩溃可能丢最后一份；
- `"sync"`：每一步写完存档才开始下一步，最稳，稍慢；
- `"exit"`：只在整个运行结束（或停下）时写一次，最快，但中途崩溃就从头来。

三种怎么选、`exit` 为什么会让「按步回看」失效，见 [`langgraph-runtime.md`](langgraph-runtime.md) 第五、六部分。

**一句话**：存档器在每一步结束时存一份完整状态；同一个 `thread_id` 就能接着跑——跨请求、跨进程、出错后都一样。

---

## 第九部分 · 人工参与：`interrupt` 和 `Command(resume)`

有了存档，就能在流程中间**停下来等人**。

### 1. 停下来：在节点里调 `interrupt`

把第七部分的出题批改写完整：

```python
import operator
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import interrupt, Command

QUESTIONS = [("1 + 1 = ?", "2"), ("2 × 3 = ?", "6")]

class QuizState(TypedDict):
    index: int                                    # 第几题（从 0 开始）
    answer: str                                   # 这题的作答
    results: Annotated[list[bool], operator.add]  # 每题对错，追加

def ask(state: QuizState):
    question, _ = QUESTIONS[state["index"]]
    answer = interrupt({"question": question})    # 停在这里；恢复时，这里返回用户的作答
    return {"answer": answer}

def grade(state: QuizState):
    _, expected = QUESTIONS[state["index"]]
    return {"results": [state["answer"].strip() == expected], "index": state["index"] + 1}

def next_step(state: QuizState):
    return "ask" if state["index"] < len(QUESTIONS) else END

graph = StateGraph(QuizState)
graph.add_node("ask", ask)
graph.add_node("grade", grade)
graph.add_edge(START, "ask")
graph.add_edge("ask", "grade")
graph.add_conditional_edges("grade", next_step, ["ask", END])
app = graph.compile(checkpointer=InMemorySaver())
```

第一次调用，跑到 `interrupt` 就停。`interrupt` 的参数（要给用户看的内容）放在返回值的 `__interrupt__` 里：

```python
config = {"configurable": {"thread_id": "quiz-1"}}
out = app.invoke({"index": 0, "results": []}, config)
out["__interrupt__"][0].value   # {'question': '1 + 1 = ?'}
app.get_state(config).next      # ('ask',)：停在 ask
```

这时调用已经返回，进程可以去处理别的请求，甚至重启。「停在 ask、等一个作答」这件事记在存档里。

**必须有存档器**：没有存档器时 `interrupt` 一样会停、一样返回 `__interrupt__`，但没地方记「停在哪」，也就无法恢复。

### 2. 接着走：`Command(resume=作答)`

用户作答后（可能是另一次请求、另一个进程），用**同一个 `thread_id`** 调用，把作答放进 `Command(resume=...)`：

```python
out = app.invoke(Command(resume="2"), config)
out["__interrupt__"][0].value   # {'question': '2 × 3 = ?'}：批改完第 1 题，停在第 2 题

out = app.invoke(Command(resume="5"), config)
out                             # {'index': 2, 'answer': '5', 'results': [True, False]}
app.get_state(config).next      # ()：结束了
```

这次 `ask` 里的 `interrupt(...)` 不再停，而是**直接返回 `resume` 里的值**，节点继续往下执行。

注意：停着的线程要用 `Command(resume=...)` 恢复。如果传的是普通的新输入，LangGraph 会把它当成一次新运行，从 `START` 重新开始。

### 3. 最容易踩的坑：恢复时节点从头重新执行

恢复时，LangGraph **不是**从 `interrupt` 那一行接着跑，而是把**整个节点函数从头再执行一遍**，执行到 `interrupt` 时直接拿到作答。在 `ask` 开头加一行打印就能看到：

```text
第一次调用：ask 开始 → interrupt 停下
恢复调用：  ask 开始 → interrupt 返回 "2" → ask 继续
```

`ask 开始` 出现了两次。原因就是第五部分说的：存档只记录步与步之间的状态，记不下「`ask` 执行到第几行、局部变量是什么」，所以只能从头执行这个节点。

由此得出三条规则：

- **`interrupt` 前面不要放有副作用的操作**：调模型、扣额度、写数据库、发消息都会重复做一遍。
- **有副作用的事放进单独的节点**：比如批改单独放在 `grade`，让「停下等人」的节点尽量只做 `interrupt` 本身。出题也一样：先在前一个节点出好题存进状态，`ask` 只负责拿出来、停下。
- **一个节点里调多次 `interrupt` 时，按出现顺序对应 `resume` 的值**：第一次恢复的值给第一个 `interrupt`，第二次给第二个。所以 `interrupt` 的先后顺序要稳定，不要放在每次执行结果可能不同的分支里。

### 4. 还能做什么

- **审批**：在执行危险操作（发邮件、删数据）的节点里先 `interrupt` 问一句，人点「同意」再继续。
- **修改状态**：恢复前用 `app.update_state(config, {...})` 改状态，比如修正模型生成的草稿。改动同样按合并函数合并。
- **固定断点**：`compile(interrupt_before=["tools"])` 让图每次执行 `tools` 之前都停，不用改节点代码，适合调试。停下后没有要交给节点的值，用 `app.invoke(None, config)` 继续。

**一句话**：存档器让图「能停」，`interrupt` 决定「在哪停、给人看什么」，`Command(resume)` 决定「带着什么接着走」；恢复时节点从头重跑，所以 `interrupt` 前不放副作用。

---

## 第十部分 · 原生工具调用：协议细节和工程要点

第一部分第 2 节讲了工具调用的四步。真要自己接（不经过 LangChain 的 `bind_tools`），会碰到很多那四步里没说的细节：每家接口的消息长什么样、一次回复里有好几个调用怎么办、模型的「思考」要不要发回去、工具出错了怎么告诉模型、循环什么时候停。这一部分把这些讲清楚。

先定义两个词：

- **原生工具调用**（Native Tool Calling）：模型接口本身支持工具。请求里有专门的 `tools` 字段，回复里有专门的「调用」结构。和它相对的做法是**提示词模拟**：在提示词里要求模型「想调工具时输出这样一段 JSON」，应用自己解析。原生的更可靠：模型专门训练过这种格式，接口还会告诉你「这次停下来是因为要调工具」。
- **一轮**（Turn）：应用发一次请求、模型回一次。一个智能体的任务通常要好几轮。

### 1. 一次完整的往返：两种主流协议

现在的模型接口基本是两种协议：**Anthropic 的 Messages API**（Claude），和 **OpenAI 的 Chat Completions**（OpenAI，以及很多家「兼容 OpenAI」的接口，比如 Gemini、DeepSeek、通义千问）。概念一样，字段不同。

**第一步：请求里带上工具说明**

```text
Anthropic                                   OpenAI-compatible
tools: [{                                   tools: [{
  name: "search",                             type: "function",
  description: "...",                         function: {
  input_schema: { JSON Schema }                 name: "search",
}]                                              description: "...",
                                                parameters: { JSON Schema } } }]
```

参数格式都用 **JSON Schema**（一种描述 JSON 长什么样的标准：有哪些字段、什么类型、哪些必填）。手写容易错，一般从代码里的类型生成，比如 Python 的 Pydantic 模型调 `model_json_schema()`，名字、说明、类型只写一处。

**第二步：模型的回复里带着调用**

```text
Anthropic                                   OpenAI-compatible
stop_reason: "tool_use"                     finish_reason: "tool_calls"
content: [                                  message: {
  { type: "text", text: "先查..." },           content: "先查...",
  { type: "tool_use", id: "tu_1",             tool_calls: [{ id: "call_1",
    name: "search",                             function: { name: "search",
    input: { query: "退款" } }                    arguments: "{\"query\":\"退款\"}" } }] }
]
```

两处要注意：

- **停止原因**（stop reason / finish reason）告诉你模型为什么停：是要调工具（`tool_use` / `tool_calls`），还是写完了（`end_turn` / `stop`），还是被长度上限截断了（`max_tokens` / `length`）。循环靠它判断要不要继续。被截断时调用的参数可能不完整，不要执行。
- **参数的形式不同**：Anthropic 给的是已经解析好的对象（`input`）；OpenAI 给的是一段**字符串**（`arguments`），要自己 `json.loads`，而且它可能不是合法的 JSON（模型写坏了）。解析失败要当成一次「工具出错」处理（见第 4 节），不能让程序崩掉。

**第三步：执行，把结果发回去**

下一次请求要带上**完整的历史**：原来的消息 + 模型刚才那条回复（原样）+ 工具结果。

```text
Anthropic                                   OpenAI-compatible
messages: [                                 messages: [
  { role: "user", ... },                      { role: "user", ... },
  { role: "assistant",                        { role: "assistant", content: "...",
    content: [ ...reply, unchanged... ] },      tool_calls: [ ...unchanged... ] },
  { role: "user", content: [                  { role: "tool", tool_call_id: "call_1",
    { type: "tool_result",                      content: "Found 4 passages..." }
      tool_use_id: "tu_1",                  ]
      content: "Found 4 passages...",
      is_error: false } ] }
]
```

- 工具结果靠 **id 对上**是哪一次调用：Anthropic 用 `tool_use_id`，OpenAI 用 `tool_call_id`。
- Anthropic 把工具结果放在一条 `user` 消息里；OpenAI 用专门的 `tool` 角色，每个结果一条。
- 模型看到结果后，可能再要调工具（回到第二步），也可能直接写回答。这就是第一部分 3-1 说的循环。

### 2. 一次回复里有好几个调用：并行调用

模型可以在一次回复里要求调好几个工具（比如同时搜「退款状态」和「退款时限」）。这叫**并行工具调用**（Parallel Tool Calls）。处理规则：

- 每个调用都要执行，并且**每个都要回一个结果**。漏了一个，下一次请求会被接口拒绝（Anthropic 要求每个 `tool_use` 都有对应的 `tool_result`）。
- 互不依赖的调用可以真的并发执行（比如 `asyncio.gather`）；有写操作或有先后依赖的，按顺序执行更稳。
- 结果的顺序跟着调用的顺序走，方便模型对照。

### 3. 「思考」要原样发回去

推理模型（会先「思考」再回答的模型，见 `ai-basics.md` 第六部分第 8 节）在工具调用时，回复里除了文字和调用，还有一段**思考内容**：

- Anthropic 打开扩展思考后，回复的 `content` 里有 `thinking` 块，带一个 `signature`（签名，证明这段思考确实是模型产出的、没被改过）；
- Gemini 的回复里有 **thought signature**（思考签名），走 OpenAI 兼容接口时藏在额外的字段里。

**规则：下一轮请求时，模型上一条回复要原样发回去，包括思考块和签名。** 原因是模型要接着自己之前的推理往下想；删掉或改动思考块，接口会报错，或者模型「忘了」为什么要调这个工具，表现变差。

所以工程上最省心的做法是：**把模型的回复当成一个不透明的整体保存下来，下一轮原封不动地放回去**，不要只挑出文字和调用、自己重新拼一条。用 SDK 时，就是把返回对象里的 `content`（Anthropic），或者整条 `message` 转成字典（OpenAI 兼容，比如 Pydantic 的 `model_dump()`）存起来。

### 4. 工具出错了：告诉模型，而不是中断

工具会出错：参数不合格式、id 抄错了、要查的文档不存在、外部接口超时。两种处理方式：

```text
  ┌─────────────┐   raise    ┌──────────────────┐
  │ tool error  │ ─────────▶ │ whole task fails │      bad: one typo kills the run
  └─────────────┘            └──────────────────┘

  ┌─────────────┐  result    ┌──────────────────┐
  │ tool error  │ ─────────▶ │ model reads it,  │      good: the model can fix it
  └─────────────┘ is_error   │ tries again      │
                             └──────────────────┘
```

**做法：把错误作为这次调用的结果交回模型**，标上「出错」（Anthropic 的 `is_error: true`；OpenAI 没有专门字段，在内容里写清楚），内容写**哪里错了、该怎么改**。比如：

> `no document "doc_9x" in this knowledge base; call list_documents to see valid ids`

模型读到后，多半会先调 `list_documents`，再用正确的 id 重试。这比报一句「出错了」有用得多：**错误信息也是写给模型的提示词**。

区分两类错误：

- **模型能改的**（参数不对、id 不存在）：交回给模型。
- **模型改不了的**（数据库挂了、没有权限、钱花完了）：中断任务，按正常的错误处理给用户看。

### 5. 循环什么时候停：上限和兜底

模型自己决定什么时候停，但不能完全信它：它可能一直换着说法搜、两个工具之间来回绕。必须有代码层面的**上限**：

| 上限 | 管什么 | 到了怎么办 |
|---|---|---|
| 工具调用次数 | 防止绕圈，控制成本 | 不再给它调工具的机会，直接进入写回答 |
| 证据总量（字数 / token） | 防止上下文撑爆，控制成本 | 新找到的不再收，告诉模型「够了」 |
| 总时长 | 用户等不了太久 | 同上 |
| 单次模型调用失败 | 网络、限流 | 用已经找到的东西继续，而不是整个失败 |

到了上限时，要**让后面写回答的那一步知道**「查找没有做完」，回答里如实说明哪部分没找到，而不是装作查全了。

还可以用接口的 **`tool_choice`** 控制模型：`auto`（自己决定调不调，默认）、`any` / `required`（必须调一个）、指定某个工具（必须调它）、`none`（不许调）。比如到了上限，下一次请求就不带工具或设成 `none`，模型只能写回答。

### 6. 「查」和「写」分开

一个常见的结构：智能体循环只负责**找资料**，找完以后，再用一次普通的（流式）模型调用**写回答**。

```text
  question
     │
     ▼
 ┌──────────────────────────┐        ┌──────────────────────────┐
 │ research loop            │        │ answer call (streaming)  │
 │ model + tools, N turns   │ ─────▶ │ numbered evidence [1]... │ ──▶ answer with [n]
 │ collects evidence pool   │        │ + question               │
 └──────────────────────────┘        └──────────────────────────┘
```

好处：

- **回答能流式输出**：工具循环里的每一轮都要等完整回复（要看里面有没有调用）；单独的回答调用可以一个字一个字地推给用户。
- **引用好做**：找到的原文先放进**证据池**（Evidence Pool：去重、按顺序编号），回答时模型只能引用这些编号，每个 `[n]` 都能对回原文。
- **写回答那一步看到的东西干净**：只有问题和证据，没有中间那些试错的搜索和报错，不容易被带偏。
- **可以用不同的模型**：查用便宜快的，写用强的（或者反过来）。

代价是多一次模型调用。

### 7. 规划和反思：在循环里怎么落地

第四层 Agent 能力里常说的**规划**（Planning：先想清楚要查哪几样，再动手）和**反思**（Reflection：做完检查一遍够不够），在工具循环里不需要额外的框架，用提示词加循环本身就能做：

- **规划**：系统提示词要求模型第一轮先用一两句话写出要找的几样东西（「需要：① 有哪些状态 ② 每个状态由谁处理」），再开始调工具。这句话本身也可以显示给用户。
- **反思**：要求模型在停止调工具之前，对照计划检查每一样有没有找到证据；缺了就换个说法再找，或者明确说「没找到」。

这比「先单独调一次模型做计划、再按计划执行」（Plan-and-Execute）简单，适合几步就能完成的任务；任务很长、计划要中途修改时，才值得把规划拆成单独的步骤。

### 8. 成本和时延

- **每一轮都把完整历史重新发一遍**。第 5 轮请求里包含前 4 轮的全部内容，所以总 token 数大约随轮数的平方增长。控制方法：限制轮数；工具结果只给必要的部分（比如原文放进证据池，消息里只写「找到 4 段，编号 E3–E6」）；打开接口的**提示词缓存**（Prompt Caching：不变的前缀只算一次全价）。
- **每一轮都是一次完整的等待**：模型要把回复写完，应用才知道要调什么。所以智能体比一次检索慢很多。常见的做法是**先判断难度**：简单问题走「检索一次就回答」的快路，复杂问题才走智能体（见 `rag.md` 第六部分）。
- 记用量时**按步骤记**（这一次是「智能体的一轮」还是「写回答」），事后才能算清楚智能体多花了多少。

### 9. 让用户看得到过程

智能体一跑就是十几秒。把每一步实时推给前端（「搜索『退款状态』→ 找到 4 段」），用户知道系统在干什么，也能判断回答可不可信。在 LangGraph 里，节点内用 `get_stream_writer()` 写自定义事件，运行时用 `stream_mode=["custom", "values"]` 同时拿到这些事件和最终状态；不用 LangGraph 时，循环里每执行完一个工具就 `yield` 一个事件。

### 10. 怎么测

真模型每次的选择都不一样，测不稳定，还花钱。测循环本身的逻辑（停不停、上限、出错怎么办、证据怎么编号），用一个**按剧本回答的假模型**：第 1 轮返回「调 search」，第 2 轮返回「调 read_section」，第 3 轮返回「不调了」。断言的是「到了上限有没有停」「错误有没有交回给模型」「发给写回答那一步的证据对不对」。模型选得好不好，是评测的事（`eval.md`），不是单元测试的事。

### 11. 什么时候不需要 LangGraph

工具循环本身就是一个 `while`（第一部分 4-1）。LangGraph 的价值在于**存档、停下等人、出错后从中间接着走**（第八、九部分）。判断标准：

| 流程的样子 | 用什么 |
|---|---|
| 一次请求内跑完，不需要停下等人，中途失败重来一遍也无所谓 | 普通代码：`while` 循环，或者 `asyncio.gather` 并发几个调用 |
| 要跨请求（等用户作答）、要能从中间恢复、要回放历史 | LangGraph（或者别的带存档的编排框架） |

例子：「按一份样卷出一整套题」是**几部分各调一次模型、并发执行、全部完成再组卷**，一次请求就做完，用 `asyncio.gather` 就够了；而「出一道题 → 等用户作答 → 批改 → 追问」要跨好几次请求，才值得用图和存档器。

**一句话**：原生工具调用的循环 = 发工具说明 → 模型回调用 → 执行（并行的都要回结果、出错也交回）→ 带着原样的回复和结果再发一轮；代码负责上限和兜底，「查」和「写」最好分开，过程推给用户看。

---

## 小结：一条主线

```js
LLM 只生成文本，不能执行动作；无状态
  → 工具调用：模型写出指令，程序执行，结果交回；业务流程本身也常是多步
  → 多步流程（分支、循环、要等人）手写难管 → 画成图
      状态（共享数据，合并函数决定怎么合并）+ 节点（函数）+ 边 / 条件边（去哪）
  → 执行：按步推进，一步 = 选节点 → 并行执行 → 合并 → 存档
  → 下一步谁决定？模型 → 智能体；代码 → 工作流
  → 存档器 + thread_id：跨请求、跨进程、出错后接着跑；多轮对话靠它保管历史
  → interrupt 停下等人，Command(resume) 接着走，节点从头重跑
  → 自己接原生工具调用：回复原样发回（含思考块），每个调用都回结果，出错交回模型，代码管上限，查和写分开
```

---

## 自测

1. 模型「调用工具」时，它自己执行了什么？程序做了哪几件事？
2. 节点返回 `{"n": 2}`，状态里其他字段会怎样？如果 `n` 声明成 `Annotated[list, operator.add]`，返回 `{"n": [2]}` 又会怎样？
3. 节点 `a`、`b` 在同一步执行，`a` 改了 `n`，`b` 读到的 `n` 是改之前还是之后？为什么？
4. `add_conditional_edges` 的第三个参数不写，图能运行吗？写它是为了什么？
5. 智能体和工作流用的是同样的积木，区别在哪？出题批改为什么更适合工作流？
6. 第 3 步的节点抛了异常，前两步调过的模型要重新调吗？怎么接着跑？
7. 不传存档器，`interrupt` 停下以后能恢复吗？为什么？
8. 某个节点先调模型生成题目，再调 `interrupt` 等作答。恢复时会发生什么？怎么改？
9. 同一个用户开了两轮测验，怎么保证它们的状态互不干扰？
10. 模型一次回复里要调 3 个工具，你只执行了 2 个就发下一轮请求，会怎样？
11. 为什么下一轮要把模型上一条回复「原样」发回去，而不是只挑出文字和调用重新拼？
12. 模型传来的文档 id 不存在，应该抛异常还是返回给模型？返回什么内容最有用？
13. 智能体到了工具调用上限，后面写回答的那一步要知道什么？为什么？
14. 「查资料的循环」和「写回答」分成两次调用，换来了什么、付出了什么？

---

## 参考

- LangGraph 官方文档：<https://docs.langchain.com/oss/python/langgraph/overview>（Graph API、Persistence、Interrupts 三篇最相关）
- LangGraph 源码：<https://github.com/langchain-ai/langgraph>（执行模型的说明在 `langgraph/pregel/main.py` 的 `Pregel` 类注释里）
- Pregel 论文：Malewicz et al., *Pregel: A System for Large-Scale Graph Processing*, SIGMOD 2010
- 工具调用协议：Anthropic Tool use 文档 <https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/overview>；OpenAI Function calling 文档 <https://platform.openai.com/docs/guides/function-calling>
- 推理模型与工具调用（思考块要原样回传）：Anthropic Extended thinking 文档的 tool use 一节；Gemini 的 Thought signatures 文档
- ReAct 论文：Yao et al., *ReAct: Synergizing Reasoning and Acting in Language Models*, 2022，<https://arxiv.org/abs/2210.03629>
- 智能体和工作流的区分：Anthropic, *Building Effective Agents*, 2024，<https://www.anthropic.com/engineering/building-effective-agents>
- 多智能体调研系统：Anthropic 工程博客, *How we built our multi-agent research system*, 2025（anthropic.com/engineering）
- 入门材料：李剑锋《万字长文！从 0 到 1 搭建基于 LangGraph 的 AI Agent》，机智流公众号，<https://mp.weixin.qq.com/s/sLayBRg01mql0NJL7LmlyQ>
