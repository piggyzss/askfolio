# Day 04 · 链路 B 的骨架：LLM 网关 + 流式问答

> 先读 [`docs/architecture.md`](../architecture.md)，再读这篇。
> 日期：2026-11-04 ｜ 阶段 A ｜ 新增第 6 层，加厚第 3 层
> 开发内容：`app/llm/` 网关层、`POST /knowledge-bases/{kb_id}/ask` SSE 接口、Next.js 流式转发、知识库详情页的提问框
> 学习重点：外部依赖要关进单独的一层；流式返回时，每一跳都不能把数据攒起来

---

## 第一部分 · 今天之前和之后

```
链路 B · 读取   提问 ✅ → 检索 ❌ → 重排 ❌ → 组装上下文 ❌ → LLM 生成 ✅ → 流式返回 ✅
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

LLM 和数据库一样，是**不可靠、要花钱、可能被换掉**的外部依赖。没有网关时：

- 超时、重试、错误处理每个调用点写一份，而且写法各不相同；
- 想统计 token 用量（Day 9），找不到一个统一的入口；
- 测试只能真的调 API —— 慢、花钱、结果每次都不一样。

被网关抹平的，也就是业务代码不用关心的：
```js
细节	                 网关怎么统一
调哪个 SDK、怎么发请求	 Claude-claude.py / 其他几家-openai_compat.py -> 业务代码只调 gateway.stream(system=..., messages=...)
消息格式	             统一传我们自己的 ChatMessage(role, content)，网关负责转成各家要的格式
返回的数据格式	        各家流式事件长得都不一样，网关统一转成两种：一段段文字 TextDelta，最后一个「账单」Completion（模型名、结束原因、token 用量）
报错	                各家 SDK 的异常统一转成 app/errors.py 里的 LLMError 子类，业务代码只 catch 这些
```

**换模型供应商，业务代码一行都不用改** —— 这就是分层表里那把尺子。



### 2.3 为什么不直接用 SDK 的类型

如果 service 层用 SDK 的 `MessageParam`，SDK 的类型就渗进了业务代码和测试里，
换供应商或者 SDK 升级大版本时，要改的地方就遍布全项目。
自己定义一份最小的类型，翻译只发生在 `claude.py` 一个文件里。

### 2.4 错误分三类

网关把 SDK 的各种异常翻译成三种领域异常（`app/errors.py`）：

| 异常 | 来源 | 重试有用吗 | 错误码（状态码） |
|---|---|---|---|
| `LLMNotConfiguredError` | 没设 `ASKFOLIO_ANTHROPIC_API_KEY` | 没用，是部署问题 | `5030301`（503） |
| `LLMUnavailableError` | 超时、断网、429 限流、5xx / 过载 | **有用**，稍后可能就好 | `5030302`（503） |
| `LLMRequestError` | 401 key 无效、400 参数错、404 模型名错 | 没用，是我们的配置或代码有错 | `5020301`（502） |

前两个状态码相同，前端靠错误码区分该说「还没配置」还是「稍后再试」。错误码的设计见 [`errors.md`](../learning/errors.md)。

**重试交给 SDK**（`max_retries=2`，指数退避），不自己写循环。
但 SDK 只在**还没收到数据**的时候重试。流已经开始后断了不能自动重试：
前半段文字已经发给用户了，重来一遍会重复。

### 2.5 超时的含义

`anthropic.Timeout(60, connect=5)`：在流式请求里，read 超时是**两个数据块之间最多等多久**，
不是整个回答的总时长。模型一直在吐字，回答再长也不会超时；卡住 60 秒不动才会超时。

### 2.6 今天调用 Claude 时的几个参数

| 参数 | 值 | 为什么 |
|---|---|---|
| `model` | `claude-sonnet-5-5` | 配置项 `ASKFOLIO_LLM_MODEL`，可以不改代码就换模型 |
| `output_config.effort` | `low` | 问答属于聊天类任务：让模型少想多答，首字更快，token 更省 |
| `max_tokens` | 16000 | 输出上限。太低会把回答截在半句话上；成本主要靠 effort 来控制 |
| `fallbacks` | `"default"`（beta） | 模型出于安全原因拒答时，API 在同一次请求里自动换模型接着答 |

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
（EventSource 的其他限制、ChatGPT / Gemini 等产品的做法、事件名为什么叫 `delta`，见专题 [`sse.md`](../learning/sse.md)。）

### 3.3 关键难点：流开始后，状态码就改不了了

HTTP 响应的第一个字节一发出去，状态码（200）也就跟着发出去了。那么：

- **开头就失败**（key 无效、模型过载）：如果直接把流交给 `StreamingResponse`，前端会收到 200 + 一个 error 事件。
  这样不对：监控会把它算成成功的请求，前端也区分不了「没配置」和「生成到一半断了」。
- **解决办法**（`services/ask.py` 的 `start_answer`）：先 `await anext(events)` **拿到第一个事件**，再返回响应。
  拿第一块时就失败 → 抛 `LLMError` → 异常处理器返回正常的 502/503。
  拿到了 → 之后再出错，才走流里的 `error` 事件。

测试 `test_failure_before_first_chunk_is_a_real_status_code` 和
`test_failure_mid_stream_becomes_error_event` 分别覆盖这两种情况。

### 3.4 每一跳都不能攒数据

```
浏览器 fetch ──► Next.js route handler ──► FastAPI ──► Anthropic
     ◄──── SSE ─────── 原样转发 ◄────────── SSE ◄────── 流式 token
```

| 环节 | 可能把流攒起来的地方 | 怎么防 |
|---|---|---|
| FastAPI | 反向代理缓冲 | 响应头 `X-Accel-Buffering: no` |
| Next.js → FastAPI | openapi-fetch 默认会 `await response.json()` | `parseAs: "stream"`，直接拿到 `ReadableStream` |
| Next.js | Server Action 要等函数执行完才一次性返回 | 改用 **Route Handler**，`new Response(stream)` |
| CDN / 压缩 | 压缩会把小块攒成大块再发 | `Cache-Control: no-cache, no-transform` |
| 浏览器 | 等整个响应读完再显示 | `res.body.getReader()` 读一块显示一块 |

### 3.5 用户走了，就要停止生成

关掉页面或者点 Stop 之后，如果后端不知道，模型还会在后台一直生成，**token 照样计费**。取消信号要一跳一跳传下去：

1. 浏览器：`AbortController.abort()`（点 Stop 或组件卸载时）
2. Next.js：`request.signal` 被 abort → 传给 openapi-fetch 的 `signal` → 断开和 FastAPI 的连接
3. FastAPI：Starlette 发现客户端断开 → 取消响应生成器 → `_prepend` 的 `finally` 调用 `aclose()`
4. 网关：`async with stream` 退出 → SDK 关掉和 Anthropic 的连接 → 模型停止生成

任何一跳漏掉了，后面所有环节都不会知道用户已经走了。

---

## 第四部分 · 上线

1. **Anthropic Console** 创建 API key（建议单独建一个 workspace，并设好月度花费上限）
2. **本地**：在 `services/api/.env` 里加 `ASKFOLIO_ANTHROPIC_API_KEY=sk-ant-...`（`.env` 不进 git）
3. **Railway** → api 服务 → Variables：加 `ASKFOLIO_ANTHROPIC_API_KEY`。等它自动重新部署
4. **Vercel**：不用加新变量。key 只在 FastAPI 里，Next.js 只负责转发
5. 冒烟测试：打开任意知识库 → 提问 → 回答逐字出现；回答过程中点 Stop，回答立刻停下
6. Railway 日志里能看到每次问答的用量：`ask completed kb=... model=... stop=end_turn in=.. out=..`

**没设 key 时**：问答接口返回 503（错误码 `5030301`），页面提示「Q&A isn't set up on this server yet」，其余功能照常可用。

### 线上排查（在 Day 3 的排查表基础上补充）

| 现象 | 最可能的原因 |
|---|---|
| 提示 Q&A isn't set up（`5030301`） | Railway 没设 `ASKFOLIO_ANTHROPIC_API_KEY` |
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
| 生成的前端类型里，404/502/503 的 content-type 变成了 `text/event-stream` | 路由设置了 `response_class=EventSourceResponse`，`{"model": ErrorResponse}` 会套用这个 media type | 检查导出的 openapi.json | 错误响应手写 `content: {"application/json": ...}`（见 `models.py` 的 `error_response_doc`） |
|  |  |  |  |
