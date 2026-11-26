# Day 04 · 链路 B 的骨架：LLM 网关 + 流式问答

> 先读 [`docs/architecture.md`](../architecture.md)，再读这篇。
> 日期：2026-11-04 ｜ 阶段 A ｜ 新增第 6 层，加厚第 3 层
> 开发内容：`app/llm/` 网关层、`POST /knowledge-bases/{kb_id}/ask` SSE 接口、Next.js 流式转发、知识库详情页的提问框
> 学习重点：外部依赖要关进单独的一层；流式返回时，每一跳都不能把数据攒起来

---

## 第一部分 · 今天之前和之后

```
链路 A · 写入   建库 ✅ → 上传 ✅ → 解析 ✅（最简：UTF-8 解码）→ 切分 ❌ → 嵌入 ❌ → 存储 ✅
链路 B · 读取   【🟡提问】 → 检索 ❌ → 重排 ❌ → 组装上下文 ❌ → 【🟡LLM 生成】 → 【🟡流式返回】
```

1. 新建 services/api/app/llm/ 网关层：**只有这一层直接调用模型 SDK**，业务代码只认网关的接口。网关统一负责消息格式、超时、重试，并记录 token 用量。
2. 问答接口改成 SSE 流式返回：模型边生成，前端边显示；还要处理用户断开时的取消，以及超时和报错时的提示。
3. 前端加一个提问框，把流式返回的回答逐字显示出来。
4. 今天只打通链路 B 的**两头**。这条路打通，链路 B 的骨架就有了。中间的检索、重排、组装上下文（Day 6）会插进。

所以今天的回答**还不看知识库里的文档**。系统提示词里明确告诉了模型这一点，免得它假装引用了你的文件。

---

## 第二部分 · 第 6 层：LLM 网关

### 2.1 文件分工

| 文件 | 职责 |
|---|---|
| `app/llm/types.py` | 我们自己的类型：`ChatMessage`、`TextDelta`、`Completion` |
| `app/llm/gateway.py` | `LLMGateway` 协议：一个 `stream()` 方法 |
| `app/llm/claude.py` | Claude 实现。**全项目只有这个文件 import anthropic** |
| `app/llm/__init__.py` | `get_llm()` 依赖：读配置，决定用哪个实现 |

### 2.2 为什么要这一层

LLM 和数据库一样，是**不可靠、可能会更换**的外部依赖。

没有网关时：
- 请求、消息格式、超时/重试和错误处理每个调用点写一份，而且写法各不相同；
- 想统计 token 用量（Day 9），找不到一个统一的入口；
- 测试只能真的调 API —— 慢、花钱、结果每次都不一样。

被网关抹平的，也就是业务代码不用关心的：
- **调哪个 SDK、怎么发请求**
Claude 走 `chat/anthropic.py`，其他几家走 `chat/openai.py`；业务代码只调 `gateway.stream(system=..., messages=...)`。
- **消息格式**
统一传我们自己的 `ChatMessage(role, content)`，网关负责转成各家要的格式。
- **返回的数据格式**
各家流式事件长得都不一样，网关统一转成两种：一段段文字 `TextDelta`，最后一个「账单」`Completion`（模型名、结束原因、token 用量）。
- **报错**
各家 SDK 的异常统一转成 `app/core/errors.py` 里的 `LLMError` 子类，业务代码只 catch 这些。

**换模型供应商，业务代码一行都不用改** —— 这就是分层表里那把尺子。


### 2.3 types

#### 为什么不直接用 SDK 的类型

如果在业务代码中直接使用某个模型的SDK, 那么 SDK 的类型会渗进 router 层, service 层, 测试层中
更换供应商或 SDK 升级大版本时, 要改的地方就遍布全项目. 
自己定义一份最小的类型, SDK 只出现在各自的网关文件里 (chat/anthropic.py, chat/openai.py).

#### 整条数据流
```js
ask.py ──ChatMessage + GenerationOptions──▶ 网关 ──▶ SDK ──▶ 模型
ask.py ◀──TextDelta, TextDelta, ..., Completion── 网关 ◀── SDK
```

#### Python 的类和 TypeScript 对照

同一个例子，右边注释是对应的 TypeScript：

```python
from dataclasses import dataclass
from typing import Literal

@dataclass(frozen=True)                 # frozen=True ≈ 下面每个字段都加 readonly
class User:                             # type User = {
    name: str                           #   readonly name: string;
    age: int                            #   readonly age: number;
    role: Literal["admin", "guest"]     #   readonly role: "admin" | "guest";
    nickname: str | None = None         #   readonly nickname?: string | null;
                                        # };

@dataclass(frozen=True)
class Login:                            # type Login = {
    user: User                          #   readonly user: User;
                                        # };

@dataclass(frozen=True)
class Logout:                           # type Logout = {
    reason: str                         #   readonly reason: string;
                                        # };

Event = Login | Logout                  # type Event = Login | Logout;
```

##### 创建对象

TS 的 type 只是一张「形状说明」，它本身不能用来创建对象；Python 的 class 是一个真实存在的东西，调用它就能造出对象。

1. python 中 `@dataclass` 会按字段自动生成构造函数，不用手写 `__init__`：

```python
u = User("Tom", 18, "guest")                          # 按位置传, nickname 有默认值可以不传
u = User(name="Tom", age=18, role="guest")            # 按名字传, 更清楚

u.name = "Jerry"   # 报错 FrozenInstanceError, 因为 frozen=True
```

2. TS 里 type 只是类型, 直接写对象字面量
```ts
const u: User = { name: "Tom", age: 18, role: "guest" };

u.name = "Jerry"  编译报错, 因为 readonly
```
怎么理解对象字面量？
「字面量」（literal）的意思是：值是什么，代码里就照着写什么，不经过任何函数或构造器去生成：
```ts
123                          // 数字字面量
"Tom"                        // 字符串字面量
[1, 2, 3]                    // 数组字面量
{ name: "Tom", age: 18 }     // 对象字面量
```
与之相对的是「通过调用生成」：
```ts
const a = { name: "Tom" };          // 字面量: 直接写出来
const b = new Person("Tom");        // 调用构造函数生成
const c = Object.fromEntries(...);  // 调用函数生成
```
三种写法最后都得到一个对象，区别只在于「对象是怎么来的」。

Python 里也有字面量，但写法 {"name": "Tom", "age": 18} 得到的是一个字典（dict），不是 User 对象。想要 User 对象，必须调用 User(...)。这就是两边的区别。

##### 两个需要注意的点

**1. Python 的类在运行时真实存在，TS 的类型编译后就没了**
Python: 类在运行时真实存在, 直接用 isinstance 判断 (ask/services/ask.py)
```python
# Python: 类在运行时真实存在, 直接用 isinstance 判断 (ask/services/ask.py)
async for event in events:
    if isinstance(event, TextDelta):
        parts.append(event.text)          # 类型检查器知道 event 是 TextDelta
    elif isinstance(event, Completion):
        record_usage(event.input_tokens)  # 知道 event 是 Completion
```

type: 编译后被擦掉, 运行时没法问 "你是不是 TextDelta"
```ts
// event 可能是 Login, 也可能是 Logout
function handle(event: Event) {
  event.user;    // ❌ 编译报错: 万一它是 Logout 呢? Logout 没有 user
}
```
Python 里可以直接问 isinstance(event, Login)，因为 Login 这个类运行时真实存在。
TS 不行，type Login 编译后就被删掉了，运行时没有 Login 这个东西可以拿来比较。

解决办法：给每种事件加一个「标签」字段 - type ("login" | "logout")
「收窄类型」就是检查标签之后，TS 自动知道它是哪种
```ts
// 所以通常给每种事件加一个 type 字段 (可辨识联合), 靠它收窄类型:

type Login  = { type: "login"; user: string };
type Logout = { type: "logout" };
type Event = Login | Logout; // event 可能是 Login, 也可能是 Logout

for await (const event of events) {
  if (event.type === "login") ...;
  else ...;
}
```

**2. 类型标注运行时不检查**
`ChatMessage(role="admin", content=123)` 运行时不会报错，只能依赖 mypy 这类独立的检查工具检查。
这一点和 TS 靠 `tsc` 检查一样，tsc 检查时报错，但编译成 JS 后类型全被删掉，运行时同样不会核对。

运行时真要校验时用 Pydantic（各模块 `schemas.py` 里的请求模型，传错直接 422），相当于 TS 里的 zod。
所以分工是：**外面进来的数据用 Pydantic，内部自己构造的数据用 dataclass**。

### 2.4 错误分三类

网关把 SDK 的各种异常翻译成三种领域异常（`app/core/errors.py`）：

| 异常 | 来源 | 重试有用吗 | 错误码（状态码） |
|---|---|---|---|
| `LLMNotConfiguredError` | 没设 `***_API_KEY` | 没用，是部署问题 | `5030301`（503） |
| `LLMUnavailableError` | 超时、断网、429 限流、5xx / 过载 | **有用**，稍后可能就好 | `5030302`（503） |
| `LLMRequestError` | 401 key 无效、400 参数错、404 模型名错 | 没用，是我们的配置或代码有错 | `5020301`（502） |

前两个状态码相同，前端靠错误码区分该说「还没配置」还是「稍后再试」。错误码的设计见 [`errors.md`](../learning/backend/errors.md)。

**重试交给 SDK**（`max_retries=2`，指数退避），不自己写循环。
但 SDK 只在**还没收到数据**的时候重试。流已经开始后断了不能自动重试：
前半段文字已经发给用户了，重来一遍会重复。

### 2.5 超时的含义

`anthropic.Timeout(60, connect=5)`：在流式请求里，read 超时是**两个数据块之间最多等多久**，
不是整个回答的总时长。模型一直在吐字，回答再长也不会超时；卡住 60 秒不动才会超时。

### 2.6 两种协议：Anthropic 和 OpenAI

Anthropic 和 OpenAI 是两家公司，各有自己的模型（Claude、GPT）和自己的 API 格式。可以类比 iOS 和 Android：
- **OpenAI 的格式像 Android**：被很多厂商照搬。Gemini、DeepSeek、通义千问、OpenRouter 都提供「兼容 OpenAI」的接口，
  所以一个 `chat/openai.py` 接五家，区别只是 `base_url` 和模型名。
- **Anthropic 的格式像 iOS**：只有 Claude 用，但有独家能力（effort、拒答兜底），所以单独一个 `chat/anthropic.py`。

两边要表达的东西一样（系统提示词、对话、输出上限、流式文字、token 用量），只是写法不同。网关做的就是把两种写法都翻译成我们自己的 `ChatMessage` / `StreamEvent`：

| 要表达的东西 | Anthropic（Messages API） | OpenAI（Chat Completions） |
|---|---|---|
| 发请求 | `client.messages.stream(...)` | `client.chat.completions.create(..., stream=True)` |
| 模型 | `model="claude-sonnet-5-5"` | `model="gpt-5"` / `"qwen-plus"` / ... |
| 系统提示词 | 单独的参数 `system="..."` | 消息列表的第一条 `{"role": "system", ...}` |
| 对话 | `messages=[{"role": "user" / "assistant", ...}]` | 同左 |
| 输出上限 | `max_tokens`，**必填**（没设就用配置的 16000） | 可选；参数名各家不同：OpenAI 新模型叫 `max_completion_tokens`，其他家叫 `max_tokens` |
| temperature | **不传**（较新的 Claude 开着思考，不接受） | 用户设了才传；OpenAI 推理模型（gpt-5 等）也不传 |
| 流里的文字 | `stream.text_stream` 直接给文字 | 每块的 `choices[0].delta.content` |
| token 用量 | 流结束后 `get_final_message().usage` | 要加 `stream_options={"include_usage": True}`，在最后一块里单独发 |
| 结束原因 | `stop_reason`：`end_turn` / `max_tokens` / `refusal` | `finish_reason`：`stop` / `length` / `content_filter`，网关换算成左边那套 |
| 超时、重试 | `Timeout(60, connect=5)`，`max_retries=2` | 同左 |

**只有 Claude 有的调优参数**（只给平台自己的 key 加，`tuned=True`；用户自选的模型不一定支持，传了反而 400）：

| 参数 | 值 | 为什么 |
|---|---|---|
| `output_config.effort` | `low` | 问答属于聊天类任务：让模型少想多答，首字更快，token 更省 |
| `fallbacks` | `"default"`（beta） | 模型出于安全原因拒答时，API 在同一次请求里自动换模型接着答 |

模型名不写死在代码里：平台用哪个由配置项 `ASKFOLIO_LLM_PROVIDER` / `ASKFOLIO_LLM_MODEL` 决定，用户自己的 key 在设置页选。

---

## 第三部分 · 流式：SSE

### 3.1 协议长什么样

响应体就是一行行文本，空行表示一个事件结束：

```js
event: delta
data: {"text": "你好"}

event: delta
data: {"text": "，我是"}

event: done
data: {"stop_reason": "end_turn", "model": "claude-sonnet-5-5", "input_tokens": 52, "output_tokens": 40}
```

一共三种事件：`delta`（若干个）、`done`（正常结束，恰好一个）、`error`（中途出错，最多一个）。

### 3.2 为什么用 SSE 而不是 WebSocket

问答是「一问、一长串答」的**单向推送**。SSE 就是一个普通的 HTTP 响应，
能顺利穿过 Vercel、代理和负载均衡，不需要升级连接，也不需要心跳。
WebSocket 适合双向、长期保持连接的场景，比如协同编辑、聊天室。

浏览器自带的 `EventSource` 只支持 GET，不能带请求体，而提问要 POST 一段文字。
所以前端用 `fetch` 读流，再用 `lib/sse.ts` 自己按空行切出事件。
注意：网络传过来的「块」和 SSE 的「事件」不是一一对应的，所以要用 buffer 把数据攒到出现空行为止。

关于 sse 更具体的见专题 [`sse.md`](../learning/backend/sse.md)。）

---

## 第四部分 · 上线

1. **Anthropic Console** 创建 API key（建议单独建一个 workspace，并设好月度花费上限）
2. **本地**：在 `services/api/.env` 里加 `ASKFOLIO_LLM_API_KEY=sk-ant-...`（`.env` 不进 git）
3. **Railway** → api 服务 → Variables：加 `ASKFOLIO_LLM_API_KEY`。等它自动重新部署
4. **Vercel**：不用加新变量。key 只在 FastAPI 里，Next.js 只负责转发
5. 冒烟测试：打开任意知识库 → 提问 → 回答逐字出现；回答过程中点 Stop，回答立刻停下
6. Railway 日志里能看到每次问答的用量：`ask completed kb=... model=... stop=end_turn in=.. out=..`

**没设 key 时**：问答接口返回 503（错误码 `5030301`），页面提示「Q&A isn't set up on this server yet」，其余功能照常可用。

### 线上排查（在 Day 3 的排查表基础上补充）

| 现象 | 最可能的原因 |
|---|---|
| 提示 Q&A isn't set up（`5030301`） | Railway 没设 `ASKFOLIO_LLM_API_KEY` |
| 提示 The model is busy（`5030302`） | Anthropic 那边限流 / 过载。看 Railway 日志 |
| `5020301`，message 是 `LLM rejected the request (HTTP 401)` | key 填错了，或者已经被吊销 |
| 回答不是逐字出现，而是最后一下子全部出来 | 链路上某一跳在缓冲，按 3.4 节的表从外往里查 |
| 回答到一半显示 The connection dropped | Vercel 函数超时（`maxDuration`），或者 Railway 实例重启了 |

---

## 自测（明天开始前回答，不许翻文档）

> 所有问题已汇总到 [`docs/interview/questions.md`](../interview/questions.md) 的 Day 4 部分。

1. LLM 网关对外暴露什么、对内藏起什么？测试因此变得多容易？
2. 流开始之后，HTTP 状态码还能改吗？本项目怎么让「开头就失败」仍然返回 502/503？
3. 用户关掉页面后，取消信号经过了哪几跳？漏掉一跳会怎样？
4. 哪些 LLM 错误该重试、哪些不该？为什么流开始后不能自动重试？
5. 链路上哪些地方可能把流攒成一次性到达？
6. 为什么 Next.js 这一跳用 Route Handler 而不是 Server Action？

---

## 我踩的坑

| 现象 | 原因 | 怎么定位的 | 结论 |
|---|---|---|---|
| 生成的前端类型里，404/502/503 的 content-type 变成了 `text/event-stream` | 路由设置了 `response_class=EventStreamResponse`，`{"model": ErrorResponse}` 会套用这个 media type | 检查导出的 openapi.json | 错误响应手写 `content: {"application/json": ...}`（见 `core/schemas.py` 的 `error_response_doc`） |
|  |  |  |  |
