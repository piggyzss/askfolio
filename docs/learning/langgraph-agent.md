# 专题 · LangGraph：编排多步的模型调用

> 通用的 LangGraph 知识。本项目怎么用（学习一轮的图、MongoDB 存档器、踩过的坑），见 [`docs/learn-loop.md`](../learn-loop.md)。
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
- **推理-行动循环**（ReAct，Reasoning + Acting）：2022 年论文提出的智能体模式。模型交替输出三样东西：**思考**（分析现状、决定下一步）、**动作**（调用某个工具）、**观察**（工具返回的结果，由应用填入），如此循环，直到给出最终回答。现在的工具调用接口就是这个模式的标准化实现：动作对应 `tool_calls`，观察对应 `ToolMessage`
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

- **不能执行动作，无法与外部环境交互**：模型的输出只是文本。它能生成「已为你发送邮件」，但邮件并没有发出去；发邮件、订会议、查数据库这类会改变外部系统的操作，它都做不到。
  同理，它也读不到外部的实时数据：它的知识全部存在训练好的参数里，叫**参数化知识**，停在**知识截止日期**，问今天的天气它只能猜。
- **无状态**：每次调用模型接口都是独立的，模型本身不保存任何会话信息。聊天时它「记得」前面的对话，是因为应用每次都把完整的对话历史重新放进输入，也就是放进**上下文窗口**。
  所以 LLM 应用里说的**记忆**，都是应用在模型外部保存、再按需放回上下文的数据。LangGraph 的官方文档把它分成两种：**短期记忆**，即同一个会话（线程）内的历史，由第八部分的存档器保存；**长期记忆**，即跨会话保留的信息（比如用户偏好），由单独的存储组件保存，本文不展开。

### 2. 解决办法：模型决定做什么，应用负责执行（工具调用）

既然模型只能生成文本，就让它**用文本表达要执行什么动作**，由应用去执行。这叫**工具调用**，分四步：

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

### 3. 于是一次问答变成了循环

模型拿到工具结果后，可能还要再调别的工具（查完天气再查航班），事先不知道要调几次。于是：

```js
调模型 → 要用工具？──要──→ 执行工具 → 结果交回 → 调模型 → ……
                    └─不要─→ 结束，最后一段文字就是回答
```

而且因为模型是无状态的，**用户的问题、模型的每次请求、每个工具的结果**，都得由程序保管，每一轮整个重新发给模型。

### 4. 不只是工具调用：业务本身就是多步的

还有一类多步流程和「模型不能执行动作」无关，是**业务本来就这么长**。比如出题批改：

```js
出一道题 → 等用户作答（可能是几分钟后的另一次请求）→ 批改
        → 答漏了要点就追问一次 → 下一题 → …… → 做完写总结
```

模型只在「出题」「批改」这些步骤里干活，流程的先后是业务定死的。

两类多步流程有三个共同点：

1. **有分支和循环**：下一步做什么，取决于上一步的结果。
2. **步骤之间要传数据**：对话历史、做到第几题、每题的对错。模型是无状态的，这些只能由应用保存。
3. **可能要停下来**：等人作答、等人确认。停的这段时间，服务器进程甚至可能重启。

### 5. 手写会遇到什么

不用框架，工具调用的循环通常这样写：

```python
messages = [用户问题]
while True:
    reply = 调模型(messages)
    messages.append(reply)
    if not reply.tool_calls:
        break
    messages.extend(执行工具(reply.tool_calls))
```

两三步时还清楚，流程一复杂就出问题：

- **流程散在 `if` 和循环里**：想知道「批改之后可能去哪」，得读完整段代码。
- **数据怎么传全靠约定**：哪个变量谁改、什么时候改，没有统一的地方。
- **停不下来**：`while` 循环跑在一次函数调用里。要等用户几分钟后的下一次请求，就得自己把「做到哪一步、所有变量」存进数据库，下次读出来再拼回去。
- **出错要从头来**：第 5 步出错，前 4 步（可能调了 4 次模型）白做了，除非自己记录每一步的结果。

后两条最麻烦，也最容易写错。

### 6. LangGraph 的做法

LangGraph 让你把流程写成一张**有向图**，再由它来运行：

| 概念 | 是什么 | 对应流程图里的 |
|---|---|---|
| **状态** | 所有步骤共享的一份数据（一个字典） | 旁边的「记事本」 |
| **节点** | 一个处理步骤，代码里是一个函数：接收当前状态，返回要修改的字段 | 方框 |
| **边** | 这个节点做完，下一个去哪 | 箭头 |
| **条件边** | 看当前状态决定去哪个节点 | 菱形（`if / else`） |

对应上面手写的四个问题：

- 流程散 → **图**把「谁之后去哪」集中写在一处，还能画出来；
- 数据靠约定 → **状态**是唯一的数据中心，节点只能通过返回值改它，合并规则写在状态的定义里；
- 停不下来、出错从头来 → **存档器**每走一步就把状态存一份，可以停在任意一步、从最近的存档接着跑（第八、九部分）。

LangGraph **不**负责：调哪个模型、提示词怎么写、工具怎么执行、怎么检索。这些写在节点函数里，用什么库都行。它只负责**编排**：按图决定执行顺序、合并状态、存档、暂停和恢复。

所以分清两件事：「模型不能执行动作、又是无状态的」解释的是**为什么会有多步流程**；LangGraph 解决的是**多步流程怎么管**。不用 LangGraph，一个 `while` 循环也能做工具调用，只是复杂了不好管。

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
    log: Annotated[list[str], operator.add]   # 合并函数是 +：返回的列表拼在后面

# ② 写节点：参数是当前状态，返回要改的字段
def inc(state: State):
    return {"n": state["n"] + 1, "log": [f"inc{state['n']}"]}

# ③ 写条件边的判断函数：返回下一个节点的名字
def route(state: State):
    return "inc" if state["n"] < 3 else END

# ④ 搭图
graph = StateGraph(State)
graph.add_node("inc", inc)                               # 注册节点：名字 + 函数
graph.add_edge(START, "inc")                             # 入口：从 inc 开始
graph.add_conditional_edges("inc", route, ["inc", END])  # inc 之后去哪，由 route 决定

# ⑤ 编译，运行
app = graph.compile()
print(app.invoke({"n": 0, "log": []}))
```

输出：

```python
{'n': 3, 'log': ['inc0', 'inc1', 'inc2']}
```

看两个字段的区别：`n` 每次被**覆盖**，最后是 3；`log` 每次被**追加**，留下了三条。区别来自状态定义里的合并函数（第三部分）。

`START`、`END` 是两个特殊的节点名：`START` 是入口，走到 `END` 就结束。条件边让 `inc` 可以回到自己，形成**循环**。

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
状态：{n: 1, log: ["inc0"]}
  → 节点 inc 返回 {n: 2, log: ["inc1"]}
  → 合并：n 覆盖成 2；log 追加成 ["inc0", "inc1"]
状态：{n: 2, log: ["inc0", "inc1"]}
```

没返回的字段保持不变。**节点不能直接改状态**（比如 `state["n"] = 5` 不会生效），唯一的途径是返回值。这样「谁改了什么」全都经过 LangGraph，它才能做合并、存档和回放。

### 2. 合并函数：决定怎么合并

每个字段都有一条合并规则：

- **没写合并函数**：新值**覆盖**旧值。适合只关心最新值的字段：做到第几题、最新的作答。
- **写了合并函数**：用 `Annotated[类型, 合并函数]` 声明。合并函数接收（旧值, 新值），返回合并后的值。`operator.add` 对列表就是 `旧 + 新`，即追加。适合要累积的字段：对话历史、每题的结果。

两个 Python 写法：

- **`TypedDict`**：给字典约定「有哪些键、每个键什么类型」，编辑器和类型检查器能据此查错。状态也可以用 Pydantic 模型或 dataclass 定义，`TypedDict` 最常见。
- **`Annotated[类型, 附加信息]`**：Python 的类型注解，给类型附加一段信息。Python 自己不用这段信息，LangGraph 会读出来当合并函数。

合并函数可以自己写。比如「按 id 去重的列表」，写一个 `def merge(old, new) -> list` 放进 `Annotated` 就行。

### 3. 为什么非要合并函数：两个更新同时到达

如果一个节点后面连了两条普通边，这两个节点会**同时执行**（第五部分讲为什么）。它们都改同一个**没写合并函数**的字段时，LangGraph 不知道该留哪个，直接报错：

```python
class S(TypedDict):
    x: int

graph.add_edge(START, "a")   # a 返回 {"x": 1}
graph.add_edge(START, "b")   # b 返回 {"x": 2}
```

```text
InvalidUpdateError: At key 'x': Can receive only one value per step.
Use an Annotated key to handle multiple values.
```

写了合并函数，两个值就都能合并进去。所以合并函数不只是「方便追加」，它回答的是：**同一步里多个更新到达同一个字段时怎么办**。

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
- 节点里做什么都行：调模型、执行工具、查数据库、纯计算。LangGraph 不关心。
- **节点需要外部依赖时**（模型客户端、数据库），用 `functools.partial` 提前「装」进去，节点本身仍然只接收 `state`：

  ```python
  graph.add_node("grade", partial(grade, grader=真的批改器))
  ```

  测试时换成假的批改器，图的结构不用动。

### 2. 普通边：做完一定去下一个

```python
graph.add_edge(START, "ask")       # 入口
graph.add_edge("ask", "grade")     # ask 做完 → grade
graph.add_edge("summarize", END)   # 出口
```

旧教程里的 `set_entry_point("ask")` 和 `add_edge(START, "ask")` 是一个意思，现在一般写后者。没有任何出边的节点，执行完也就结束了，但写上 `→ END` 更清楚。

### 3. 条件边：看状态决定去哪

```python
def next_step(state) -> str:
    return "ask" if state["index"] < 题数 else END

graph.add_conditional_edges("grade", next_step, ["ask", END])
```

- 判断函数在 `grade` 执行完后运行，读**合并后的**状态，**返回下一个节点的名字**。
- 第三个参数列出**所有可能的去处**。不写也能运行，但 LangGraph 画图时不知道这条边会通向哪里。
- 第三个参数也可以是字典，把判断函数的返回值映射成节点名，比如 `{True: "tools", False: END}`。
- 判断函数只「看」不「改」：它的返回值是去处，不是状态更新。

### 4. 另一种写法：节点自己决定去哪（`Command`）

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
| 0 | `START`（把输入写进状态） | `n=0, log=[]` | `inc` |
| 1 | `inc` | `n=1, log=[inc0]` | `inc`（`route` 返回 `"inc"`） |
| 2 | `inc` | `n=2, log=[inc0, inc1]` | `inc` |
| 3 | `inc` | `n=3, log=[inc0, inc1, inc2]` | 无（`route` 返回 `END`） |

每一步只有一个节点，看起来就是普通的顺序执行。区别出现在并行时。

### 3. 并行：同一步里的节点看到同一个状态

```python
class P(TypedDict):
    n: int
    seen: Annotated[list[str], operator.add]

graph.add_node("a", lambda s: {"n": 10, "seen": [f"a saw n={s['n']}"]})
graph.add_node("b", lambda s: {"seen": [f"b saw n={s['n']}"]})
graph.add_node("c", lambda s: {"seen": [f"c saw n={s['n']}"]})
graph.add_edge(START, "a")
graph.add_edge(START, "b")         # a、b 都连在 START 后面 → 同一步执行
graph.add_edge(["a", "b"], "c")    # a、b 都结束后才执行 c
```

```python
{'n': 10, 'seen': ['a saw n=0', 'b saw n=0', 'c saw n=10']}
```

- `a` 把 `n` 改成 10，但同一步的 `b` 读到的还是 0：`a` 的改动在这一步结束时才合并。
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
{'inc': {'n': 1, 'log': ['inc0']}}
{'inc': {'n': 2, 'log': ['inc1']}}
{'inc': {'n': 3, 'log': ['inc2']}}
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
	__start__ --> inc;
	inc -.-> __end__;
	inc -.-> inc;
```

另外还有 `draw_ascii()`（要先装 `grandalf`）和 `draw_png()`（要装 `pygraphviz`）。

---

## 第七部分 · 两种用法：智能体和工作流

同一套积木（状态、节点、条件边）能搭出两种很不一样的东西。区别在于：**下一步由谁决定**。

### 1. 智能体：由模型决定下一步

智能体是以 LLM 为决策核心、通过工具与外部环境交互的系统：模型根据当前信息决定下一步动作，应用执行动作、把结果交回模型，循环往复，直到模型判断任务完成。Anthropic 在《Building Effective Agents》里给的区分很清楚：**工作流是用事先写好的代码路径编排模型和工具；智能体是由模型在运行时自己决定流程和工具的使用。**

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
 用户问题 →  │ llm（调模型） │── 最后一条回复里有 tool_calls 吗？
            └──────────────┘        │有               │没有
                   ↑                 ↓                  ↓
                   │         ┌───────────────┐        END（最后一条消息就是回答）
                   └─────────│ tools（执行工具）│
                             └───────────────┘
            状态：messages（对话历史，用 add_messages 追加）
```

```python
from langchain_core.tools import tool
from langgraph.graph import StateGraph, MessagesState, START
from langgraph.prebuilt import ToolNode, tools_condition

@tool
def get_weather(city: str) -> str:
    """查询一个城市今天的天气"""
    return f"{city}：晴，22°C"

model = 某个聊天模型.bind_tools([get_weather])   # 以后每次调用都带上工具说明（第一部分 ① 的 JSON）

def llm(state: MessagesState):
    return {"messages": [model.invoke(state["messages"])]}   # 整个历史发给模型，只返回新的一条

graph = StateGraph(MessagesState)
graph.add_node("llm", llm)
graph.add_node("tools", ToolNode([get_weather]))
graph.add_edge(START, "llm")
graph.add_conditional_edges("llm", tools_condition)
graph.add_edge("tools", "llm")                      # 工具结果交回模型
app = graph.compile()
```

两个 LangGraph 自带的组件，替你写好了「执行工具」和「要不要执行」：

- **`ToolNode`**：一个节点。读最后一条消息的 `tool_calls`，按名字找到函数、传入参数执行，把每个结果包成 `ToolMessage` 返回。`ToolMessage` 的 `tool_call_id` 和请求里的 `id` 对上，模型才知道哪个结果对应哪次请求。
- **`tools_condition`**：一个判断函数。最后一条消息有 `tool_calls` 就返回 `"tools"`，否则返回 `END`。

问「北京天气怎么样？」，跑完后状态里的消息依次是：

```text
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

---

## 参考

- LangGraph 官方文档：<https://docs.langchain.com/oss/python/langgraph/overview>（Graph API、Persistence、Interrupts 三篇最相关）
- LangGraph 源码：<https://github.com/langchain-ai/langgraph>（执行模型的说明在 `langgraph/pregel/main.py` 的 `Pregel` 类注释里）
- Pregel 论文：Malewicz et al., *Pregel: A System for Large-Scale Graph Processing*, SIGMOD 2010
- ReAct 论文：Yao et al., *ReAct: Synergizing Reasoning and Acting in Language Models*, 2022，<https://arxiv.org/abs/2210.03629>
- 智能体和工作流的区分：Anthropic, *Building Effective Agents*, 2024，<https://www.anthropic.com/engineering/building-effective-agents>
- 入门材料：李剑锋《万字长文！从 0 到 1 搭建基于 LangGraph 的 AI Agent》，机智流公众号，<https://mp.weixin.qq.com/s/sLayBRg01mql0NJL7LmlyQ>
