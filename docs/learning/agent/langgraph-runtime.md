# LangGraph 进阶：流式、重试、缓存、图外的工作、回放、并行分支

> 先读 [`langgraph-agent.md`](langgraph-agent.md)（状态、节点和边、按「步」执行、存档器、`interrupt`）。这一篇接着讲：图跑起来以后，怎么把过程推给页面、出错了怎么重试、怎么少调几次模型、怎么让「等用户」和「干活」同时进行、怎么回头查一次运行、怎么在运行时决定并行几个分支。
> 只写通用知识。某个项目里怎么用、参数是多少，写在那个项目自己的文档里。

---

## 概念速查

| 词 | 一句话 |
|---|---|
| 超步（superstep） | 图执行的一「步」：选出这一步要跑的节点 → 全部跑完 → 合并它们的返回值。同一步的节点要全部结束，才进下一步 |
| 流式模式（stream mode） | `astream` 一边跑一边往外吐什么：每步后的完整状态、每个节点的更新、节点自己报的数据、模型的逐字输出…… |
| `get_stream_writer()` | 节点里拿到一个「往外报东西」的函数，报的内容出现在 `stream_mode="custom"` 里 |
| 持久化时机（durability） | 存档什么时候写进数据库：每步写完再走（sync）、边走边写（async）、只在结束时写（exit） |
| 重试策略（RetryPolicy） | 给一个节点配：哪些异常要重试、最多几次、隔多久 |
| 节点缓存（CachePolicy） | 给一个节点配：输入一样就直接用上次的输出，不再执行 |
| 状态注入 | 不经过节点，从外面改一个线程的状态：`update_state(config, 值, as_node=…)` |
| 时间旅行（time travel） | 按存档回看一次运行的每一步（`get_state_history`），或者从某一步重跑、分叉 |
| `Send` | 条件边返回一组 `Send(节点, 输入)`：运行时决定把同一个节点并行跑几份，每份拿不同的输入（map-reduce） |

---

## 第一部分 · 把图的执行过程推给页面

### 1. 问题

一张图要跑好几秒（调模型、查资料），页面上只有一个转圈，用户不知道卡在哪。`ainvoke` 只在整个运行结束时返回一次，中间什么都拿不到。

### 2. `astream`：一边跑一边吐

`ainvoke` 换成 `astream`，运行过程中每有一件事就产出一项。产出什么由 `stream_mode` 决定：

| 模式 | 每一项是什么 | 适合 |
|---|---|---|
| `values` | 每一步结束后的**完整状态** | 调试；状态小的时候直接整个推给前端 |
| `updates` | 每个节点这一步**返回的那几个字段**（`{节点名: 更新}`） | 「刚做完哪一步」 |
| `custom` | 节点里用 `get_stream_writer()` **自己报的数据** | 业务上的进度（「在搜第 2 个词」「在想下一题」） |
| `messages` | 节点里调用的 LangChain 聊天模型**一个字一个字的输出** | 用 LangChain 的模型类时做打字效果 |
| `checkpoints` / `tasks` / `debug` | 存档写入、任务开始结束等底层事件 | 排查 |

可以同时要几种：`stream_mode=["custom", "updates"]`，每一项变成 `(模式, 数据)`。

### 3. 节点自己报进度：`get_stream_writer()`

```python
from langgraph.config import get_stream_writer

async def decide(state):
    report = get_stream_writer()
    report({"stage": "deciding"})        # 推一条
    ...
    report({"stage": "retrying"})
    return {...}

async for chunk in graph.astream(None, config, stream_mode="custom"):
    print(chunk)                         # {"stage": "deciding"} ...
```

两个要点：

- **用 `ainvoke` 跑时，writer 什么也不做**。同一个节点既能在「有人看着」时报进度，又能在「没人看」时安静地跑，不用写两份。
- writer 靠 Python 的 contextvar 找到当前的运行，Python 3.11 以下的异步代码里拿不到（官方文档的提醒）。

### 4. 推到浏览器：再接一段 SSE

`astream` 只是把事件交给了服务端的代码，还要一条通道送到浏览器。最常见的是 SSE：每来一项，往 HTTP 响应里写一个 `event: progress\ndata: {...}\n\n`（SSE 本身见 [`backend/sse.md`](../backend/sse.md)）。

```text
 node ──get_stream_writer()──▶ astream(stream_mode="custom") ──▶ SSE response ──▶ browser
```

如果图是在**后台任务**里跑的（请求早就返回了），中间还要一个「广播站」：后台任务往里写，等着的那个 SSE 请求从里面读。同一个进程里用一个内存队列就行；有多个服务实例、后台任务和 SSE 请求可能不在同一台上时，要换成 Redis 的发布订阅，或者退一步：SSE 请求每隔半秒读一次存档，好了再推（见 [`backend/sse.md`](../backend/sse.md) 第七部分）。

---

## 第二部分 · 出错了：重试放在哪一层

### 1. 三层重试

一次模型调用失败（超时、限流、服务商 5xx），可以在三个地方重试：

```text
  ┌───────────────────────────────┐
  │ job queue: run the whole task │  coarsest: redo everything, minutes later
  │  ┌─────────────────────────┐  │
  │  │ graph node: RetryPolicy │  │  redo one node, seconds later
  │  │  ┌───────────────────┐  │  │
  │  │  │ SDK: max_retries  │  │  │  finest: redo one HTTP request, right away
  │  │  └───────────────────┘  │  │
  │  └─────────────────────────┘  │
  └───────────────────────────────┘
```

- **SDK 自己的重试**：最细，紧挨着重试同一个请求。遇到持续几秒的抖动，几次一起失败。
- **节点重试**：整个节点隔一会儿再跑一遍。能隔开短暂的故障，代价是节点里已经做过的事要再做一遍。
- **任务队列重试**：整个任务过几分钟重来。最粗，前面成功的步骤也白做了。

一般三层都有，越往外越慢、越贵。节点重试补的是中间那一档。

### 2. `RetryPolicy`

```python
from langgraph.types import RetryPolicy

graph.add_node(
    "decide", decide,
    retry_policy=RetryPolicy(
        max_attempts=2,          # 连第一次在内一共几次
        initial_interval=1.5,    # 第一次重试前等几秒
        backoff_factor=2.0,      # 之后每次等的时间乘以它
        jitter=True,             # 等的时间加一点随机，免得很多请求同时重来
        retry_on=TemporaryError, # 哪些异常要重试: 异常类、几个类, 或者一个返回 True/False 的函数
    ),
)
```

**`retry_on` 一定要自己写**。默认的判断是：连接错误、5xx 的 HTTP 错误重试；`ValueError`、`TypeError`、`RuntimeError`、`OSError` 这些看起来像代码错误的不重试；**其余的异常都重试**。所以自己定义的异常（比如「模型的输出用不了」「额度用完了」）默认都会被重试，常常不是你想要的。

### 3. 重试之前想清楚三件事

1. **节点幂等吗**：重跑一遍会不会扣两次钱、写两条记录。有副作用的节点要么做成幂等，要么别配重试。
2. **哪些错误重试有用**：暂时的（超时、限流、过载）有用；输入本身有问题、配置错了，重试多少次都一样。
3. **和外面的限流配合**：服务那边已经说「人多，稍后再试」时，马上重试只会更挤。重试之间要等，并且加随机。

---

## 第三部分 · 少调几次模型：节点缓存，还是缓存那次调用

### 1. `CachePolicy`：整个节点一个键

```python
from langgraph.cache.memory import InMemoryCache
from langgraph.types import CachePolicy

graph.add_node("summarize", summarize, cache_policy=CachePolicy(ttl=3600))
app = graph.compile(cache=InMemoryCache())
```

节点的输入（默认把输入整个序列化后算哈希，也可以传 `key_func` 自己算）一样，就直接用上次的输出，不执行节点。

### 2. 键的粒度决定能不能命中

节点缓存的键是**整个节点的输入**。如果一个节点里分批处理很多份东西（比如把 50 节原文分成 8 批、各调一次模型），加了一节，整个输入变了，键就变了，8 批一批也用不上。

这时要的是**每批一个键**：缓存放在节点**里面**的那次调用上，键 = 这一批的内容（加上模型、提示词）的哈希。

```text
  node input changed (1 new section)
        │
        ├─ CachePolicy (key = whole input)      -> miss, all 8 batches re-run
        │
        └─ per-call cache (key = one batch)     -> 7 hits, 1 batch re-run
```

**规律**：缓存的键要和「会变的最小单位」对齐。整个节点的输入很少完全一样时，节点缓存几乎命中不了。

### 3. 用内容做键，就不用「删缓存」

键里放的是内容本身的指纹（模型名 + 提示词 + 输入），任何一样变了键就跟着变，旧的结果自然用不上，到期自己消失。不用在「内容改了」的地方去找、去删相关的缓存（通用做法见 [`backend/caching-and-redis.md`](../backend/caching-and-redis.md)「做法三」）。只存成功的结果：失败的存进去，下一次就一直拿到失败。

---

## 第四部分 · 让「等用户」和「干活」同时进行

### 1. 问题

一个跨请求的流程：开头要准备一批东西（比如写 10 道题，十几秒），然后一道一道等用户作答。想让用户只等第一道准备好，其余的趁他作答时准备。

### 2. 为什么不能在图里并行

直觉的写法：从「准备」那里分出两条边，一条去「出第一题 → 等作答」，一条去「准备其余的」，让它们并行。

```text
              ┌──▶ show_first ──▶ wait (interrupt)
  prepare ────┤
              └──▶ prepare_rest   (10 s)
```

按「步」执行的规则（[`langgraph-agent.md`](langgraph-agent.md) 第五部分），`show_first` 和 `prepare_rest` 在同一步里，**这一步要等两个都结束**才进下一步，`wait` 才会停下、请求才返回。用户照样等十几秒。

再者，图在 `interrupt` 停下以后，这次运行就结束了，不会有东西在「图里」继续跑。下一次有人用 `Command(resume=…)` 恢复，图才接着动。

### 3. 做法：工作放在图外面，结果由节点取进来

```text
 request 1 (start)
   graph: prepare (first 2 only) ─▶ wait ── returns at once
   then:  background task ── writes the rest ──▶ external store
                                                     │
 request 3 (answer to question 2)                    │
   graph: ... ─▶ next_question ── takes the rest ◀───┘
                    (still writing? wait for it.  missing? write it now)
```

- **图外面的后台任务**做慢的那件事，结果写进一个外部存储（数据库、缓存）。
- **轮到要用的那个节点**去取：取到就用，还在写就等，没有（失败了、进程重启了）就自己当场做。节点的返回值照常进存档，以后恢复、回放都看得到。
- 能这样拆，前提是「其余的要做什么」**能从状态里算出来**（比如计划是纯函数：同样的输入算出同样的计划），后台任务和节点按同一份计划做，结果对得上。

### 4. 为什么不用 `update_state` 从外面直接写进状态

也可以让后台任务写完后调 `update_state(config, {"questions": …})`，直接改这个线程的状态。问题是**这时用户可能正在交答案**，处理请求的那条路也在往同一个线程写存档：两边同时写，后写的那份可能覆盖先写的，或者从同一个存档分出两条历史。

**一个线程同一时刻只让一方往前推**（单写者）。后台任务只写外部存储，节点来取，存档始终只由处理请求的那条路写。`update_state` 留给「确定没有别人在跑」的时候用，比如图停在某个节点之前，由占住了这一轮的那个请求补一个值。

---

## 第五部分 · 存档什么时候写：`durability`

| 值 | 什么时候写 | 快慢 | 中途崩了 | 能不能按步回看 |
|---|---|---|---|---|
| `"sync"` | 每一步写完，才开始下一步 | 最慢 | 丢不了 | 能 |
| `"async"`（默认） | 下一步执行的同时在后台写；运行结束前一定写完 | 快 | 可能丢最后一步，从上一步重做 | 能 |
| `"exit"` | 只在运行结束（走完、停下、出错）时写一次 | 最快、写得最少 | 从这次运行的开头重来 | **不能**：中间的步骤没存 |

两个容易忽略的点：

- 默认已经是 `async`。想「加快存档」先看是不是已经在用它，别白忙。
- `exit` 写得最少，但第六部分的「按步回看」就只剩下每次运行结束时的那一份。要排查「中间哪一步出的问题」的流程，别用它。

---

## 第六部分 · 时间旅行：回看、重跑、分叉

有存档器时，每一步的状态都存着。

### 1. 回看

```python
async for snap in graph.aget_state_history(config):   # 新的在前
    print(snap.metadata["step"], snap.next, snap.values)
```

每一项是一份存档：这一步之后的状态（`values`）、下一个要执行的节点（`next`）、第几步（`metadata["step"]`）、这份存档自己的 id（在 `snap.config` 里）。正过来、和上一份比一比，就知道「每一步改了哪些字段」：用户说「这题批错了」，能看到批改那一步当时拿到的输入和给出的结论。

### 2. 从某一步重跑

把那份存档的 `config`（带着 `checkpoint_id`）传给 `ainvoke(None, 那个config)`：从那一步之后接着执行。前面的步骤不重跑，用的是存档里的结果。

### 3. 分叉：改一个值再跑

```python
fork = await graph.aupdate_state(old_snap.config, {"verdict": "right"})   # 在那份存档后面写一份新的
await graph.ainvoke(None, fork)                                            # 从新的那份往下跑
```

原来的历史还在，新的成了另一条分支。适合「如果当时批改给的是另一个结论，后面会怎么走」。注意它改的是那个线程的数据：线上用户的数据只在复制出来的环境里这么做，存档里也常有用户写的原文，不要导出到外面。

---

## 第七部分 · 运行时决定并行几份：`Send`

### 1. 问题

「对比 A、B、C 三份文档的定价策略」：想给每份文档派一个子流程去查，最后合并。但几份文档是运行时才知道的，没法事先画好几条边。

### 2. 做法

条件边的函数不返回节点名，而是返回一组 `Send`：

```python
from langgraph.types import Send

def fan_out(state):
    return [Send("research_one", {"doc": d, "question": state["question"]}) for d in state["docs"]]

graph.add_conditional_edges("plan", fan_out, ["research_one"])
graph.add_edge("research_one", "combine")
```

```text
              ┌─▶ research_one(doc=A) ─┐
  plan ─fan_out┼─▶ research_one(doc=B) ─┼─▶ combine
              └─▶ research_one(doc=C) ─┘
```

- 同一个节点在**同一步**里并行跑 N 份，每份拿到的是 `Send` 里给的输入（不是整个状态）。
- 它们的返回值按字段的合并函数合并（所以收集结果的字段要用追加的合并函数，比如 `Annotated[list, operator.add]`），下一步 `combine` 看到的是全部结果。这就是 map-reduce：先分发（map），再汇总（reduce）。

### 3. 代价

- 调用次数是 N 倍，钱和限流都按 N 倍算；要有上限（最多派几份）。
- 每一份只看自己那一份文档，跨文档的联系要在汇总那一步补。
- 是否比「一个智能体轮流查」好，要用评测说话，不能凭感觉。

---

## 第八部分 · 上下文越来越长：压缩历史

智能体循环里，每调一次工具，工具的结果就留在对话历史里，后面每一步都要重新发给模型。几步以后，输入里大半是早就用过的工具结果。

常见的三种做法：

1. **截断**：每个工具结果只给模型看前 N 个字。简单，但可能截掉关键的一句。
2. **摘要**：历史超过一定长度时，把早期的工具结果换成一两句摘要（「搜了 X，找到 3 段，讲的是……」），原文另存。摘要本身要调一次模型（可以用便宜的）。
3. **只留引用**：原文放在状态的另一个字段里（比如「证据池」），历史里只留编号，需要时再读。

和提示词缓存的关系：开了缓存以后，重复发的那段历史很便宜（读缓存的价格是正常输入的一小部分），压缩省下的钱变少了，但上下文窗口和模型的注意力仍然有限。改之前先量一下「输入里有多少是历史」（提示词缓存见 [`ai/prompt-caching.md`](../ai/prompt-caching.md)）。

---

## 自测

1. 同一个节点，用 `ainvoke` 跑和用 `astream(stream_mode="custom")` 跑，`get_stream_writer()` 报的东西分别去哪了？
2. 为什么「从准备节点分出一条并行的边去准备其余的」不能让用户少等？
3. 后台任务写完结果，为什么不直接 `update_state` 写进线程，而是让节点来取？
4. `RetryPolicy` 不写 `retry_on`，你自己定义的「额度用完了」异常会不会被重试？
5. 一个节点把输入分成 8 批各调一次模型，为什么节点缓存几乎命中不了？应该缓存在哪？
6. `durability="exit"` 最快，为什么排查问题时不想用它？
7. `Send` 并行的 N 份，结果怎么合到一起？收集结果的字段要注意什么？

## 参考

- LangGraph 文档：Streaming（stream modes、`get_stream_writer`）、Persistence（durability、time travel）、Graph API（`RetryPolicy`、`CachePolicy`、`Send`）：https://docs.langchain.com/oss/python/langgraph/
- 按「步」执行的来源：Pregel / BSP（Malewicz et al., *Pregel: A System for Large-Scale Graph Processing*, 2010）
