# 专题 · 用 LangGraph 搭一个 Agent：State、节点、边

> 来源：机智流公众号，李剑锋《万字长文！从 0 到 1 搭建基于 LangGraph 的 AI Agent》（https://mp.weixin.qq.com/s/sLayBRg01mql0NJL7LmlyQ ）。
> 原文完整版存在本机 [`sources/langgraph-agent-original.md`](./sources/langgraph-agent-original.md)（不进 git）。这篇是按原文整理的学习笔记：保留原文的讲解顺序和关键代码，文字做了压缩；文末「原文没讲、但要知道的」是补充，单独标出来。
> 本项目怎么用这些概念，见 [`docs/ideas/learn-graph.md`](../ideas/learn-graph.md)。

---

## 第一部分 · 为什么用 LangGraph

上一篇（原文作者的前一课）不用任何框架手写了一个 ReAct Agent：用列表存对话、用正则从模型输出里抠出「要调用哪个工具」、用 `while` 循环控制「思考 → 行动 → 观察 → 回答」。能跑，但问题很明显：

- 流程控制散在循环和 if 里，复杂了就难改；
- 状态（对话历史、工具结果）怎么存、怎么传，全靠自己约定；
- 不能可视化，也没有现成的模块可以复用。

LangGraph 把 Agent 的运行流程画成一张**有向图**：

| 概念 | 是什么 | 类比 |
|---|---|---|
| **节点（Node）** | 一个操作单元：调一次模型、执行一次工具、一段判断逻辑。本质是一个函数 | 流程图里的方框 |
| **边（Edge）** | 节点之间的连线：这个节点做完，下一个去哪 | 流程图里的箭头 |
| **条件边（Conditional Edge）** | 按当前状态决定走哪条分支 | `if / else` |
| **状态（State）** | 所有节点共享的一份数据，每个节点读它、改它 | 流程图旁边的「记事本」 |

除了「把流程画出来」，LangGraph 还原生支持三件手写时很麻烦的事：

- **循环图（Cyclic Graphs）**：节点之间可以来回跳，适合「想一步、做一步、再想」的多轮过程；
- **持久化（Persistence）**：图的状态可以随时存下来、再恢复，支持断点续跑和回溯；
- **人工参与（Human-in-the-loop）**：流程中间可以停下来等人确认、反馈或修改。

---

## 第二部分 · 这篇要搭的图

```
          ┌──────────────┐
 用户问题 →│ llm（调模型） │── 模型要调用工具吗？(exists_action)
          └──────────────┘        │是                 │否
                 ↑                 ↓                    ↓
                 │         ┌────────────────┐         END（返回答案）
                 └─────────│ action（执行工具）│
                           └────────────────┘
          所有节点共享 AgentState（对话历史）
```

运行过程：用户提问 → 调模型 → 判断模型是否要用工具 → 要用就执行工具，把结果交回模型 → 再判断……直到模型不再要工具，流程结束，最后一条消息就是答案。

原文用的是 OpenAI 兼容接口接通义千问（`langchain_openai.ChatOpenAI`），搜索工具用国内能用的「博查」Web Search（自己封装成 LangChain 的 `BaseTool`，`name` / `description` / `args_schema` + `_run`）。环境：

```bash
pip install langgraph langchain langchain-openai langchain-community pygraphviz
```

---

## 第三部分 · AgentState：所有节点共享的状态

### 3.1 最简单的定义

```python
class AgentState(TypedDict):
    messages: Annotated[list[AnyMessage], operator.add]
```

逐个看：

- **`TypedDict`**：给字典约定好「有哪些键、每个键是什么类型」。普通 dict 什么都能放，别人一眼看不出该有什么；`TypedDict` 把结构写明，编辑器和类型检查器也能帮你查。
- **`list[AnyMessage]`**：消息列表。`AnyMessage` 是 LangChain 对各种消息的统称：系统提示 `SystemMessage`、用户 `HumanMessage`、模型回复 `AIMessage`、工具结果 `ToolMessage`。
- **`Annotated[..., operator.add]`**：`Annotated` 给类型附加一段「元信息」，Python 自己不用它，但框架会读。LangGraph 读到的意思是：**节点返回的 `messages` 不要覆盖原来的，用 `operator.add`（也就是 `+`）拼在后面**。

这个「怎么把节点的返回值合并进状态」的函数，叫 **reducer**。没写 reducer 的字段，节点返回什么就直接覆盖成什么。

一次调用里状态的变化：

```python
# 1. 系统提示
{"messages": [SystemMessage("你是一个有用的人工智能助手")]}
# 2. 用户提问后：追加一条
{"messages": [SystemMessage(...), HumanMessage("你好")]}
# 3. 模型回复后：再追加一条
{"messages": [SystemMessage(...), HumanMessage("你好"), AIMessage("你好，我是通义千问大模型")]}
```

节点只需要返回「新增的那几条」：`return {"messages": [新消息]}`，LangGraph 用 reducer 把它拼进完整历史。

### 3.2 状态可以不止一个字段

```python
class AgentState(TypedDict):
    input: str
    chat_history: list[BaseMessage]
    agent_outcome: Union[AgentAction, AgentFinish, None]
    intermediate_steps: Annotated[list[tuple[AgentAction, str]], operator.add]
```

用户输入、对话历史、中间步骤、判断用的标志位……都可以放进来，每个字段各自决定要不要 reducer。

### 3.3 自定义 reducer：按 id 替换

`operator.add` 只会追加。如果想「同一条消息有了新版本就替换旧的」，自己写一个合并函数：

```python
def reduce_messages(left: list[AnyMessage], right: list[AnyMessage]) -> list[AnyMessage]:
    for message in right:
        if not message.id:
            message.id = str(uuid4())      # 新消息没有 id 就补一个
    merged = left.copy()
    for message in right:
        for i, existing in enumerate(merged):
            if existing.id == message.id:  # id 相同：替换
                merged[i] = message
                break
        else:                              # 没有相同 id：追加
            merged.append(message)
    return merged

class AgentState(TypedDict):
    messages: Annotated[list[AnyMessage], reduce_messages]
```

**一句话**：State 是整张图的「共享记事本」；字段的类型写清楚结构，`Annotated` 里的 reducer 决定节点的返回值怎么并进去。

---

## 第四部分 · 搭图：节点、边、入口、编译

```python
from langgraph.graph import StateGraph, END

class Agent:
    def __init__(self, model, tools, system=""):
        self.system = system
        graph = StateGraph(AgentState)                 # 1. 用状态结构建一张空图
        graph.add_node("llm", self.call_openai)        # 2. 注册节点：名字 + 函数
        graph.add_node("action", self.take_action)
        graph.add_conditional_edges(                   # 3. 条件边：llm 之后去哪
            "llm",
            self.exists_action,                        #    判断函数，返回 True / False
            {True: "action", False: END},              #    返回值 → 下一个节点
        )
        graph.add_edge("action", "llm")                # 4. 普通边：工具执行完回到模型
        graph.set_entry_point("llm")                   # 5. 入口：从 llm 开始
        self.graph = graph.compile()                   # 6. 编译成可执行的图
        self.tools = {t.name: t for t in tools}        # 工具按名字查
        self.model = model.bind_tools(tools)           # 让模型知道有哪些工具可用
```

- `add_node(名字, 函数)`：把一个函数注册成节点。
- `add_conditional_edges(起点, 判断函数, {返回值: 下一节点})`：判断函数读状态、返回一个值，字典把这个值映射到下一个节点。`END` 表示流程结束。
- `add_edge(A, B)`：A 做完一定去 B。这里 `action → llm` 和条件边一起构成了**循环**。
- `set_entry_point(...)`：从哪个节点开始。
- `compile()`：前面只是「草图」，编译后才是能运行的图。
- `bind_tools(tools)`：把工具的名字、参数说明交给模型。绑定后，模型需要时会返回结构化的 `tool_calls`，而不是一段文字。

---

## 第五部分 · 三个函数：节点和判断

### 5.1 `call_openai`：调模型的节点

```python
def call_openai(self, state: AgentState):
    messages = state["messages"]
    if self.system:
        messages = [SystemMessage(content=self.system)] + messages   # 系统提示放最前面
    message = self.model.invoke(messages)
    return {"messages": [message]}                                    # 只返回新增的一条
```

节点函数的约定：**参数是当前状态，返回值是「要更新的字段」**（不是整个状态）。

### 5.2 `exists_action`：条件边的判断函数

```python
def exists_action(self, state: AgentState):
    result = state["messages"][-1]          # 最新一条：刚才模型的回复
    return len(result.tool_calls) > 0       # 有工具调用请求 → True
```

模型要用工具时，回复的 `content` 一般为空，`tool_calls` 里是结构化指令：

```python
AIMessage(content="", tool_calls=[{"id": "tool_call_1", "name": "search_weather", "args": {"city": "北京"}}])
```

### 5.3 `take_action`：执行工具的节点

```python
def take_action(self, state: AgentState):
    tool_calls = state["messages"][-1].tool_calls
    results = []
    for t in tool_calls:
        if t["name"] not in self.tools:
            result = "bad tool name, retry"             # 模型编了个不存在的工具：让它重试
        else:
            result = self.tools[t["name"]].invoke(t["args"])
        results.append(ToolMessage(tool_call_id=t["id"], name=t["name"], content=str(result)))
    return {"messages": results}                         # 工具结果作为 ToolMessage 追加进历史
```

`tool_call_id` 要和模型请求里的 `id` 对上，模型才知道哪个结果对应哪次调用。

---

## 第六部分 · 跑起来、画出来

```python
abot = Agent(model, [tool], system=prompt)

result = abot.graph.invoke({"messages": [HumanMessage(content="What is the weather in sf?")]})
print(result["messages"][-1].content)       # 最后一条就是答案

print(abot.graph.get_graph().draw_ascii())  # 不装 pygraphviz 也能看结构
# Jupyter 里：Image(abot.graph.get_graph().draw_png())
```

原文的结论：模型没有编造天气，而是真的调用了搜索工具。和手写版相比，LangGraph 的写法一开始更陌生（`TypedDict`、`Annotated`、reducer），但流程的可读性、可扩展性好得多。

---

## 原文没讲、但要知道的（补充）

> 以下不是原文内容，是整理时补的，方便和官方文档、后续开发对上。

- **入口的新写法**：较新的 LangGraph 一般写 `from langgraph.graph import START` + `graph.add_edge(START, "llm")`，效果和 `set_entry_point("llm")` 一样。
- **不一定要用 LangChain**：LangGraph 只要求「状态是一个有类型的结构（`TypedDict` 等）、节点是函数」。`AnyMessage`、`bind_tools`、`ToolMessage` 是 LangChain 的东西，用来做「模型自己调工具」的 Agent 很方便；如果流程由自己的代码决定（工作流），状态里放普通字段就行，节点里用什么方式调模型都可以。
- **Agent 和工作流的区别**：这篇的循环是**模型**驱动的（模型说要工具才去 `action`）；工作流的分支由**代码**根据状态决定（比如「批改结果是漏了要点 → 去追问」）。两者用的是同一套积木：State、节点、条件边。
- **持久化和人工参与的写法**（原文只介绍了概念）：
  - `graph.compile(checkpointer=...)`：给图配一个「存档器」，每走完一个节点就把状态存一份；调用时传 `config={"configurable": {"thread_id": "..."}}`，同一个 thread_id 就是同一次运行，可以接着跑。
  - 节点里调 `interrupt(给前端看的内容)`：图停在这里、状态存档；之后用 `graph.invoke(Command(resume=用户的输入), config)` 从停下的地方继续，`interrupt(...)` 的返回值就是用户的输入。
  - 存档器有内存版（测试用）和数据库版（MongoDB、Postgres 等，各自是单独的包）。
