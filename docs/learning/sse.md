# 专题 · SSE：为什么用 fetch 读流，而不是 EventSource

> 先读 [`docs/log/day04.md`](../log/day04.md) 第三部分，再读这篇。
> 日期：2026-11-10 ｜ 专题讨论，没有改代码
> 开发内容：无（调研 + 讨论）
> 学习重点：SSE 是一种线上格式，EventSource 只是读它的一种方式；生成类请求用 fetch 读，订阅类的流才适合 EventSource

---

## 第一部分 · SSE（Server-Sent Events）

### 1. SSE 是什么

SSE（Server-Sent Events）是 HTML 标准里的一章，规定了两件事：服务端返回的线上格式（text/event-stream），以及浏览器自带的读取器 EventSource。
```js
SSE 标准（HTML 规范里的一章）
├── ① 线上格式 text/event-stream    ← 服务器怎么写响应体
│     └── 由一个个"事件"组成
│           └── 每个事件由几行字段组成：event / data / id / retry / 注释，空行表示一个事件结束
└── ② 浏览器 API EventSource        ← 客户端怎么读这种格式（浏览器自带的客户端，负责连接、解析、断线重连）
```

客户端通常也使用fetch + ReadableStream：不属于 SSE 标准，是用通用的流式读取能力，自己按 SSE 格式解析。

### 2. 原理：一个一直不结束的 HTTP 响应

SSE 不是一种新协议，它就是一个一直不结束的 HTTP 响应。
服务器有了新内容就往响应体里写一段，客户端边收边读，读到一个完整的事件就处理一个。

```js
普通 HTTP 请求是"一次说完"：

浏览器 ───────请求───────► 服务器
                           ｜
浏览器 ◄──────响应──────── 响应头 + 完整的响应体，连接上这次响应就结束

SSE 是"边想边说"：

浏览器 ──POST──► 服务器
                  ｜
浏览器 ◄──────── 响应头（200, text/event-stream），这时还不知道体有多长
浏览器 ◄──────── event: delta / data: {"text":"你"} / 空行      ← 模型吐出第 1 个字
浏览器 ◄──────── event: delta / data: {"text":"好"} / 空行      ← 第 2 个字
          ...                                                   （中间可以隔很久）
浏览器 ◄──────── event: done / data: {...} / 空行
                 服务器关闭响应，流结束
```
这件事靠三点成立：

1. **不预先声明长度**
普通响应用 Content-Length 告诉对方一共多少字节。
SSE 不写这个头，HTTP/1.1 下改用分块传输（Transfer-Encoding: chunked），HTTP/2 下就是一帧一帧地发。总之，体可以一段一段地发，发到服务器说"完了"为止。

2. **服务器写一段就立刻发出去（flush）**
- 因为从服务器到浏览器之间，还存在反向代理、CDN等，这个过程有可能压缩或缓冲，从而导致数据攒着不发，用户就无法看到真正的SSE输出。解决方法是加Cache-Control: no-transform 和 X-Accel-Buffering: no。

具体讲解

从服务器到浏览器之间，只要中间任何一层把数据攒着不发，用户就看不到"逐字出现"。
这就是 Day 4 讲的"每一跳都不能攒数据"，也是 route.ts 里要加 no-transform 和 X-Accel-Buffering: no 的原因。

解释上面这句话：从我们的服务器到浏览器之间，还隔着几层"中间人"。这些中间人默认会先把数据攒一攒再转发，这对普通网页是优化，对 SSE 却是灾难。这两个响应头就是告诉它们"这个响应别攒，收到一段就转一段"。

中间人有哪些？
```yml
LLM → FastAPI → Next.js →  [ 反向代理 Nginx / CDN / 压缩层 ] → 浏览器
     └── 我们自己写的代码 ──┘ └─── 基础设施，这些就是中间人 ───┘
```
- Cache-Control: no-transform：别改我的响应体，尤其别压缩
  - 很多代理和 CDN 会自动给响应做 gzip 压缩。
  - 压缩要攒够一批数据才压得好，所以它会把 你、好、呀 这几个小事件攒成一大块再发。
  - 用户看到的效果就变成：等好几秒，然后一下子冒出一大段。
  - no-transform 是 HTTP 标准里的指令，意思是"中间人不许改动响应体"，压缩也算改动。
- X-Accel-Buffering: no：Nginx，别缓冲
  - Nginx 当反向代理时，默认会先把上游的响应读进自己的缓冲区，攒到一定量才发给浏览器（对应配置项 proxy_buffering on）。
  - 这个头是 Nginx 专用的，X-Accel 是 Nginx 内部机制的名字。上游在响应里带上它，Nginx 就只对这一个响应关闭缓冲，不用去改 Nginx 配置。
  - 其他代理不认识这个头，会直接忽略，所以加上也没有坏处。

3. **客户端增量读取，收到一块就处理一块**
浏览器不等响应结束，收到一块就处理一块：fetch 用 res.body.getReader()，EventSource 由浏览器内部完成。

### 3. 线上格式：一次响应拆开看

线上格式 `wire format`：数据在网络上传输时，响应体里的字节具体怎么排列。

浏览器收到的原始 HTTP 响应大致是这样：
```js
HTTP/1.1 200 OK                                  ┐
Content-Type: text/event-stream; charset=utf-8   │ 响应头
Cache-Control: no-cache, no-transform            ┘
                                                 ← 空行，下面是响应体
 data: {"text":"你"} - 没写 event:，类型是 "message"┐
                                                 │
event: delta                                     │
data: {"text": "你"}                             │
                                                 │ 响应体：这部分的排列规则
event: delta                                     │ 才是"线上格式"
data: {"text": "好"}                             │
                                                 │
event: done                                      │
data: {"stop_reason": "end_turn"}                │
                                                 ┘
```
它大致包括三层：
1、传输协议（HTTP / WebSocket）
2、响应头：Content-Type 就是贴在外面那个"标签"
告诉对方"里面按什么格式排的"：
- 普通接口返回 Content-Type: application/json
- SSE接口返回 Content-Type: text/event-stream
3、响应体：线上格式 - 真正的排列规则 - SSE 规则：每行一个 字段: 值，一个空行表示一个事件结束

**谁决定返回 SSE？** 是后端接口自己决定的，不看请求是怎么发的。

- `ask.py` 里这个接口声明了 `response_class=EventSourceResponse`，它的 `media_type` 写死成 `text/event-stream`。所以不管用 fetch、curl 还是 EventSource 来调，成功时拿到的都是 SSE。
- EventSource 发请求时会自动带上 `Accept: text/event-stream`，但我们的后端不看这个头。所以前端用 fetch 发一个普通的 POST 也能正常拿到 SSE。
- 失败时返回的是 JSON：因为异常是在 start_answer 里抛出的，这时 EventSourceResponse 还没创建。异常被全局错误处理器接住，返回的是普通的 `JSONResponse`。

```js
检查都通过   → return EventSourceResponse(...)  → 200, text/event-stream
检查中途失败 → raise → 错误处理器 → JSONResponse → 4xx/5xx, application/json
```

### 4. 一个事件包含什么

事件由若干行 字段名: 值 组成，遇到一个空行，这个事件就结束。

规范一共只有 4 个字段，外加注释行：

| 行 | 作用 | 例子 | 我们用了吗 |
|---|---|---|:---:|
| `event:` | 事件类型；不写时默认是 `message` | `event: delta` | ✅ |
| `data:` | 内容本身；可以写多行，客户端用 `\n` 拼起来 | `data: {"text":"你"}` | ✅ |
| `id:` | 事件编号；断线重连时客户端用 `Last-Event-ID` 头带回给服务器，用来续传 | `id: 42` | ❌ |
| `retry:` | 断线后等多少毫秒再重连 | `retry: 3000` | ❌ |
| `: 任意文字` | 注释，客户端直接忽略，常用作心跳 | `: ping` | ❌ |

说明：id 和 retry 两个字段是为断线续传设计的，主要服务于 EventSource：
1. 连接断了，浏览器等 retry 指定的毫秒数。
2. 重新发 GET，请求头带上 Last-Event-ID: 2。
3. 服务器从第 3 个事件开始补发。

---

## 第二部分 · 为什么问答不用 EventSource

先看同一个需求（提问 → 逐字显示回答 → 能停止 → 出错时告诉用户原因）分别用两种方式怎么写，再看 EventSource 差在哪。

### 写法 A：EventSource（假设的，项目里没有用）

```ts
// 1. 问题1: 只能 GET: 问题只能拼进 URL
const url = `/api/kb/${kbId}/ask?question=${encodeURIComponent(question)}`;

// 2. 问题2: 不能设请求头, 只能靠 cookie - 鉴权不方便
const source = new EventSource(url, { withCredentials: true }); 
// 如果通过cookie鉴权：
// - 同源（页面和接口在同一个域名下）：默认就会带 cookie，不用写这个选项
// - 跨域（比如页面在 app.com，接口在 api.com）：默认不带，要写 withCredentials: true，服务器还要配置 CORS 允许带凭证
// 如果不用 cookie 鉴权，而是用 token：登录后拿到一个 JWT 或 API key，每次请求放在 Authorization 头里，这时 EventSource 只剩两个别扭的办法：
// - 把 token 拼进 URL：/stream?token=xxx - token 会出现在服务器日志、浏览器历史和代理日志里，有泄露风险 
  // - 为什么这样更危险？因为URL 会被记录在这些地方：
    // - 服务器和 CDN 的访问日志：Nginx、Vercel、Cloudflare 默认都会记录完整 URL，查询参数也包括在内。日志通常明文保存很久，运维和日志服务商都能看到。
    // - 公司网络代理、网关：同样会记录 URL。
    // - 监控和统计工具：Sentry、埋点工具会采集请求 URL。
    // - 用户自己：复制链接、截图、把 DevTools 里的请求导出成 HAR 文件发给别人排查问题时，token 就跟着出去了。
  // 解决方法：如果一定要用 EventSource 加 token，就先用 POST 换一个短期、一次性的token（几十秒内有效，用一次就作废），再拼
// - 专门为这个接口改用 cookie 鉴权：整个系统的鉴权方式就不统一了

// 没有 event: 行的事件 (默认类型 message) 进 onmessage
source.onmessage = (e) => console.log("message", e.data);

// 有 event: 行的事件, 要按名字单独监听
source.addEventListener("delta", (e) => {
  const { text } = JSON.parse((e as MessageEvent).data);
  setAnswer((prev) => prev + text);
});
source.addEventListener("done", () => {
  source.close(); // 必须手动关: 不关的话, 服务器结束响应后浏览器会当成 "断线" 并重连
  setPhase("done");
});

// 3. 问题3: 拿不到状态码和响应体
// 出错: 连接失败, 服务器返回 404 / 503, 网络断开, 服务器正常结束响应 —— 全都走这里
source.onerror = (e) => {
  // e 只是一个普通的 Event: 没有状态码, 没有响应体, 没有错误信息.
  // 没法区分用户遇到的是哪种情况：
  // - 额度用完了：应该引导用户去设置页填 key
  // - 知识库还没有文档：应该刷新页面
  // - 服务器挂了：应该提示用户稍后重试

  // 能看的只有 readyState:
  //   EventSource.CONNECTING (0) - 浏览器正在准备自动重连 - 4. 问题4: 会再发一次 GET → 模型再答一遍
  //   EventSource.CLOSED     (2) - 浏览器放弃了 (比如响应不是 text/event-stream, 或状态码不是 200) - 浏览器是知道状态码的，只是不告诉EventSource
  if (source.readyState === EventSource.CLOSED) {
    // 只知道 "失败了", 不知道是额度用完、知识库没文档还是服务挂了
    setError("Something went wrong.");
  }
  // 想阻止重连, 只能在这里自己 close()
  source.close();
};

// 5. 问题5: 停止 - 只有 close(), 也没法把 "取消" 的原因传下去
stopButton.onclick = () => source.close();
```

### 写法 B：fetch + ReadableStream（项目里的做法，简化版）

完整代码见 `apps/web/src/features/ask/use-ask-stream.ts` 和 `apps/web/src/lib/sse.ts`。

```ts
const controller = new AbortController();

async function ask(question: string) {
  try {
    // 1. 可以 POST, 问题放在请求体里; 2. 可以设任意请求头
    const res = await fetch(`/api/kb/${kbId}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
      signal: controller.signal, // 5. 停止用它
    });

    // 3. 流开始之前的错误: 能拿到状态码和 JSON 响应体, 按错误码给出不同提示
    if (!res.ok) {
      const error = await res.json(); // { code, message, retryable, ... }
      if (error.code === ErrorCode.FREE_TURNS_EXHAUSTED) setError("今天的免费额度用完了");
      else if (error.code === ErrorCode.KB_HAS_NO_DOCUMENTS) setError("先上传一份文档");
      else setError(error.message);
      return;
    }

    // 读流: 在响应体后面接两段转换水管, 读出来的直接就是一个个完整的事件 (SseParserStream 见下一节)
    const reader = res.body!                 //  → Uint8Array（字节）
      .pipeThrough(new TextDecoderStream()) // Uint8Array（字节） → string（文字）
      .pipeThrough(new SseParserStream()) // string（文字） → 事件{ event, data }
      .getReader();
    while (true) {
      const { value, done } = await reader.read(); // value: { event, data }
      if (done) break;
      const data = JSON.parse(value.data);
      if (value.event === "delta") setAnswer((prev) => prev + data.text);
      if (value.event === "done") setPhase("done");
      // 流开始之后的错误: 状态码已经是 200, 后端把错误作为一个事件发过来, 形状和上面的 JSON 一样
      if (value.event === "error") setError(data.message);
    }
    // 4. 走到这里就是结束了: 不会自动重连, 要不要重试由我们自己决定
  } catch (e) {
    // 用户点了停止: fetch / reader.read() 抛 AbortError
    if (e instanceof DOMException && e.name === "AbortError") setPhase("stopped");
    // 真正的网络错误 (断网, 连接被重置)
    else setError("Network error. Try again.");
  }
}

// 5. 停止: 断开这次请求, 取消一路传到 Next.js → FastAPI → LLM 服务商
stopButton.onclick = () => controller.abort();
```

### 读流的两种写法：手动解码 vs. pipeThrough 串起来

上面写法 B 用的是**写法二：pipeThrough 串起来**，也是项目现在的写法（`apps/web/src/lib/sse.ts`）。之前用的是**写法一：手动解码**：读出来的是字节，解码和切事件都写在同一个循环里。两种写法的效果完全一样，下面只对比"读流"这部分。

**写法一：手动解码**（项目之前的写法）

```ts
// body 是 ReadableStream<Uint8Array>, 一块一块地读字节
const reader = res.body.getReader(); // 拿到这根水管的"水龙头", 同一时间只能有一个人拿
const decoder = new TextDecoder();
let buffer = "";
while (true) {
  // reader.read() 返回一个 Promise, await 会一直等到下一块数据到达才继续往下走
  const { value, done } = await reader.read(); // value: Uint8Array（字节）
  if (done) break; // 水管关了: 服务器结束了响应

  // 第 1 件事: 字节 → 文字
  // stream: true - 一个中文字符 3 个字节, 可能被切在两块之间, 留到下一块再拼
  buffer += decoder.decode(value, { stream: true });

  // 第 2 件事: 文字 → 事件
  // 一块里可能有半个事件, 也可能有好几个: 遇到空行 (\n\n) 才算一个事件完整 - 这是 SSE 规范的约定
  let end: number;
  while ((end = buffer.indexOf("\n\n")) !== -1) {
    const block = buffer.slice(0, end); // "event: delta\ndata: {\"text\":\"你\"}"
    buffer = buffer.slice(end + 2);
    handle(parseBlock(block)); // 第 3 件事: 处理事件
  }
}
```

**写法二：pipeThrough 串起来**（项目现在的写法）

```js
// 它处理的是文字层面的"不完整"。解码之后，文字块的边界和事件的边界还是对不上：
TextDecoderStream 送出的文字块：
  第 1 块："event: delta\ndata: {\"text\":\"你\"}\n\nevent: del"
  第 2 块："ta\ndata: {\"text\":\"好\"}\n\n"

SseParserStream 的工作：
  收到第 1 块 → buffer 里找到一个 \n\n → 送出 { event: "delta", data: '{"text":"你"}' }
               剩下 "event: del" 留在 buffer 里
  收到第 2 块 → 拼成 "event: delta\ndata: {\"text\":\"好\"}\n\n" → 再送出一个事件
```

```ts
// 一段转换水管: 进来的是任意切开的文字, 出去的是一个个完整的事件
class SseParserStream extends TransformStream<string, SseEvent> {
  constructor() {
    let buffer = "";
    super({
      transform(chunk, controller) {           // 每来一块文字调用一次
        buffer += chunk;
        let end: number;
        while ((end = buffer.indexOf("\n\n")) !== -1) {
          const parsed = parseBlock(buffer.slice(0, end));
          buffer = buffer.slice(end + 2);
          if (parsed) controller.enqueue(parsed); // 往下游送出一个事件
        }
      },
    });
  }
}

const reader = res.body
  .pipeThrough(new TextDecoderStream())  // 第 1 段: 字节 → 文字（浏览器自带）
  .pipeThrough(new SseParserStream())    // 第 2 段: 文字 → 事件（自己写的）
  .getReader();

while (true) {
  const { value, done } = await reader.read(); // value 直接就是 { event, data }
  if (done) break;
  handle(value);                                // 循环里只剩"处理事件"这一件事
}
```

- TextDecoderStream 处理被切开的汉字："好"的 3 个字节被拆在两块里，要拼成一个完整的字。这是字节层面的问题。
- SseParserStream 处理被切开的事件：event: del 和 ta\ndata: ... 被拆在两块里，要拼成一个完整的事件。这是文字层面的问题。

整条水管长这样：

```js
res.body ──► TextDecoderStream ──► SseParserStream ──► reader.read()
 (字节)       字节 → 文字           文字 → 事件          一次拿到一个完整事件
              处理半个汉字          处理半个事件

一个事件什么时候结束 - 空行 \n\n
整个流什么时候结束 - 服务器关闭响应，reader.read() 返回 done: true
```

**几个概念**

- `pipeThrough(转换流)`：把水管接到一个转换流的入口上，返回这个转换流的出口。出口还是一根 ReadableStream，所以可以继续 `.pipeThrough(...)` 往后接。
- `TransformStream`：一段"进来一种东西、出去另一种东西"的水管。只要写一个 `transform(chunk, controller)`：每进来一块就调用一次，调用 `controller.enqueue(x)` 就往下游送出一个 x。进一块可以送出 0 个，比如只拿到半个事件；也可以送出好几个，比如一块里有三个事件。
- `flush(controller)`：可选，在上游结束时调用一次，用来把 buffer 里剩下的东西吐出去。SSE 规定结尾没有空行收尾的半个事件要丢弃，所以 `SseParserStream` 不写 flush。
- `TextDecoderStream`：浏览器自带的转换流，相当于 `TextDecoder` 加 `{ stream: true }`。半个汉字的拼接、结束时的收尾都由它完成。

**两种写法对比**

| | 写法一：手动解码 | 写法二：pipeThrough |
|---|---|---|
| 循环里做几件事 | 解码、切事件、处理事件，混在一起 | 只处理事件 |
| 半个汉字 | 自己记得写 `{ stream: true }` | `TextDecoderStream` 负责 |
| 以后加功能 | 继续往循环里加代码 | 再接一段水管，比如支持 `\r\n`、处理心跳 |
| 换成现成的库 | 要改循环 | 把 `SseParserStream` 换成 `eventsource-parser` 的 `EventSourceParserStream` 就行 |
| 停止 / 出错 | `reader.read()` 抛 AbortError | 一样：上游出错会沿着水管一路传到 `reader.read()` |
| 适合 | 学习：每一步都摆在明面上 | 实际项目：每段只做一件事，可以单独替换 |

**一个 TypeScript 的坑**：如果参数写成 `body: ReadableStream<Uint8Array>`，`pipeThrough(new TextDecoderStream())` 会报类型错误。原因是 `TextDecoderStream` 入口接受的类型是 `BufferSource`，比 `Uint8Array` 更宽。把参数改成 `ReadableStream<BufferSource>` 就行，`res.body` 照样能传进来。

**Q&A**
1. 为什么会有流开始前的错误？
因为后端在开始发流之前要先做一系列检查，这些检查都可能失败。
services/api/app/services/ 里的 start_answer 大致是这个顺序：
```js
请求到达
     
  │  参数、权限、额度、配置、LLM 一开始就拒绝
  │  怎么报错？正常的错误响应：404/409/429/502/503 加 JSON 响应体
  │
  │  ───── 以上都在"流开始之前"，响应头还没发，状态码可以随便选 ─────
  │
  ├─ 发出响应头：200 + text/event-stream   ← 从这一刻起状态码定死了
  │  怎么报错？在流里发 event: error，data 和 JSON 响应体是同一个形状

  ├─ event: delta …
  ├─ event: delta …        ← 这期间 LLM 超时、限流、断开
  │                          只能发 event: error，状态码已经是 200 了
  └─ event: done
```

2. ReadableStream 是什么？
普通的 res.json() 相当于"等水桶装满再一次性端给你"。
res.body 是一根水管：服务器那边写一点，这边就流过来一点，你可以随时接。
```js
服务器写入 ──► [ 第1块 ][ 第2块 ][ 第3块 ] ...  ──► 你的代码一块一块地取
                         res.body（ReadableStream）
```
Uint8Array：流过来的是字节，不是文字
比如 data: 你 在网上实际是这样的：
```js
data: 你（UTF-8 编码占 3 个字节）
100  97   116  97   58   32    228 189 160
```
所以拿到之后要用 TextDecoder 把字节解码成文字，才能按 SSE 的规则去切分

3. 怎么理解「SSE 来自 HTML 标准，fetch 来自 Fetch 标准，流来自 Streams 标准，文字解码来自 Encoding 标准」


### EventSource 的五个限制

对照上面两段代码里标的 1–5，EventSource 有五个限制，每一条都会影响问答：

1. **只能发 GET，不能带请求体**
   - 问题只能放进 URL，而 URL 有长度上限
   - 问题会出现在访问日志和浏览器历史里，还可能被 CDN 缓存

2. **不能设置请求头**
   - 只能靠 cookie 鉴权（`withCredentials`）
   - 没法带 `Authorization: Bearer ...`

3. **拿不到状态码和响应体**
   - 我们在流开始前用「JSON + 404/409/503」报错（见 `use-ask-stream.ts` 顶部注释）
   - EventSource 出错时，`onerror` 只给一个空的 Event
   - 前端分不清是额度用完了，还是知识库没有文档

4. **断线后默认自动重连**
   - 对通知类的流是好事，对生成类的请求是坑
   - 断一下就重新发 GET，等于让模型重答一遍、重新计费
   - 除非后端支持按 `Last-Event-ID` 续传

5. **停止只能调 `close()`**
   - fetch + `AbortController` 能把取消一路传到 Next.js → FastAPI → LLM 服务商（`route.ts` 里转发了 `request.signal`）
   - 断开后上游跟着停止，不再计费

结论：请求要带参数、要鉴权、错误要按错误码区分的场景，EventSource 都不合适。

---

## 第三部分 · 别的产品怎么做

**ChatGPT 网页版**
- 读流方式：fetch `POST /backend-api/conversation`
- 线上格式：SSE，`data: {json}`，最后 `data: [DONE]`
- 有人观察到 DevTools 的 EventStream 标签页是空的，说明它不是用 EventSource 读的

**OpenAI API**
- 读流方式：POST
- 线上格式：SSE。Chat Completions 只有 `data:` 行，用 `[DONE]` 结束；Responses API 改成了带 `event:` 名的事件

**Anthropic API / claude.ai**
- 读流方式：POST
- 线上格式：SSE，有事件名：`message_start`、`content_block_delta`、`message_stop`、`error` 等

**Gemini API**
- 读流方式：`POST …:streamGenerateContent?alt=sse`
- 线上格式：加了 `alt=sse` 才是 SSE；不加时返回分块传输的 JSON 数组

**Gemini 网页版**
- 读流方式：POST 到内部的 `…/StreamGenerate`
- 线上格式：**不是 SSE**。Google 内部 RPC 格式：开头是防 XSSI 的 `)]}'`，后面是带长度前缀的 JSON 块
- 来自逆向库 gemini-webapi，没有官方文档

**Vercel AI SDK `useChat`**
- 读流方式：fetch POST
- 线上格式：v5 起是 SSE 格式
- 另有「可恢复流」方案：断线后用一个 GET 接口接着读

行业里的通行做法：**线上用 SSE 格式**（好调试，能穿过各种代理，有现成的解析库），**客户端用 fetch 读**（自己写解析器，或者用 `@microsoft/fetch-event-source`、`eventsource-parser`）。Gemini 网页版说明，连格式也不一定要用 SSE，只要是分块传输的 HTTP 响应就能做流式。

以上关于网页版内部实现的部分来自第三方观察，不是官方文档，随时可能变。

---

## 第四部分 · 为什么事件名叫 `delta`，不叫 `data`

`event:` 是**字段名**，冒号后面的值由应用自己定，规范只规定了不写 `event:` 时默认是 `message`。我们定了三种：

```
event: delta     ← 新生成的一小段文字（若干个）
data: {"text": "你好"}

event: done      ← 正常结束（恰好一个）
data: {"stop_reason": "end_turn"}

event: error     ← 中途出错（最多一个）
data: {"code": ..., "message": ...}
```

为什么不叫 `data`：

1. **会和字段名撞上。** 每个事件本来就有 `data:` 行，写成 `event: data` 再跟一行 `data: ...`，读起来分不清哪个是类型、哪个是内容。
2. **名字要说明这条事件"是什么"。** 三种事件都带数据，`data` 区分不了它们；`delta` 说的是"这是一段增量"，前端拿到后做 `prev + text`。
3. **沿用了行业叫法。** delta 是数学里"变化量"的意思。Anthropic 的事件叫 `content_block_delta`，OpenAI 流式响应里每块的字段也叫 `delta`，用同一个词，读过那边文档的人一看就懂。

换成 `chunk`、`token` 也行，关键是前后端约定一致：前端在 `use-ask-stream.ts` 里按事件名分发，后端在 `ask.py` 里按事件名发。

---

## 第五部分 · EventSource 该用在哪

EventSource 适合"订阅一个已经存在的东西"：GET 就够、同源 cookie 能鉴权、断了希望自动接上。

- **项目里现成的候选：文档索引进度。** 现在用轮询（`apps/web/src/features/documents/auto-refresh.tsx`）。改成 `GET /kb/{id}/events` + EventSource 正合适，重连和 `Last-Event-ID` 都是现成的。
- **问答要做"刷新后接着看"时：** 拆成两步。
  1. `POST /ask` 开始生成，返回 `run_id`，后端把生成的内容写进 Redis 之类的存储
  2. `GET /runs/{run_id}/stream` 读流，这一步可以用 EventSource，按 `Last-Event-ID` 续传

  代价是要加存储，生成过程也要和 HTTP 连接分开。目前规模下不值得做。

---

## 第六部分 · 现在的 `sse.ts` 可以改进的地方（暂不改）

1. **只认 `\n` 换行。** 规范也允许 `\r\n` 和 `\r`。我们自己的后端发的是 `\n`，没问题；以后如果透传第三方的流或经过某些代理，可能会出问题。
2. **没有心跳。** 模型长时间不出字时，代理或负载均衡可能会以为连接空闲而断开。常见做法是后端定期发一行注释 `: ping\n\n`。现在的解析器会自动忽略它，前端不用改。
3. **忽略了 `id:` 和 `retry:`。** 不做续传时用不到。

---

## 自测

1. 「SSE」和「EventSource」分别指什么？我们用了哪一个？
2. 举出三条问答场景不用 EventSource 的理由。
3. EventSource 自动重连为什么对生成类请求有害？要怎样才能安全地重连？
4. `event: delta` 里，`event` 和 `delta` 分别是谁定的？
5. 项目里哪个地方适合换成 EventSource？

## 参考

- [How ChatGPT Uses SSE Internally](https://ahmed-n-abdeltwab.github.io/blog/2025/08/25/chatgpt-sse-architecture.html)
- [Hooking fetch to read ChatGPT's event stream](https://h4fan.github.io/2023/09/11/hooking-fetch-to-read-eventstream.html)
- [Does ChatGPT use SSE or WebSocket (Svix)](https://www.svix.com/resources/faq/does-chatgpt-use-sse-or-websocket/)
- [How LLMs stream responses (Chrome for Developers)](https://developer.chrome.com/docs/ai/streaming)
- [Gemini streaming with `alt=sse`](https://docs.rs/crate/tt-provider-gemini/latest/source/src/stream.rs)
- [gemini-webapi (PyPI)](https://pypi.org/project/gemini-webapi/)
- [fetch-event-source SSE guide](https://safeguard.sh/resources/blog/fetch-event-source-sse-guide)
- [SSE with fetch + ReadableStream (DEV)](https://dev.to/ohugonnot/sse-with-fetch-readablestream-authenticated-streaming-without-eventsource-604)
