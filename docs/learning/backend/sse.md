# 专题 · SSE

> 先读 [`docs/log/day04.md`](../../log/day04.md) 第三部分，再读这篇。
> 日期：2026-11-10 ｜ 专题讨论，没有改代码
> 开发内容：无（调研 + 讨论）
> 学习重点：SSE 是一种线上格式，EventSource 只是读它的一种方式；生成类请求用 fetch 读，订阅类的流才适合 EventSource

---

## 第一部分 · SSE（Server-Sent Events）

### 1. SSE 是什么

SSE（Server-Sent Events）是 HTML 标准中关于「服务器向浏览器流式推送数据」的规范，规定了服务器如何通过一个持续不断的 HTTP 响应，把数据流式地推送给浏览器
它包括两件事：
- 服务端返回的线上格式（text/event-stream）
- 浏览器自带的读取器 EventSource。
https://html.spec.whatwg.org/multipage/server-sent-events.html
```js
SSE
├── ① 线上格式 text/event-stream    ← 服务器怎么写响应体
│     └── 由一个个"事件"组成
│           └── 每个事件由几行字段组成：event / data / id / retry / 注释，一个空行表示一个事件结束
└── ② 浏览器 API EventSource        ← 客户端怎么读这种格式（浏览器自带的客户端，负责连接、解析、断线重连）
```

客户端通常也使用 `fetch + ReadableStream`：不属于 SSE 标准，是用通用的流式读取能力，自己按 SSE 格式解析。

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

2. **服务器写一段内容就立刻发出去（flush），不做压缩或缓冲**
- 因为从服务器到浏览器之间，还存在反向代理、CDN等，这个过程有可能压缩或缓冲，从而导致数据攒着不发，用户就无法看到真正的SSE输出。
解决方法：
- Cache-Control: no-transform
- X-Accel-Buffering: no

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

### 3. 线上格式

线上格式 `wire format`：数据在网络上传输时，响应体里的字节具体怎么排列。

浏览器收到的原始 HTTP 响应大致是这样：
```js
HTTP/1.1 200 OK                                  ┐
Content-Type: text/event-stream; charset=utf-8   │ 【响应头】
Cache-Control: no-cache, no-transform            ┘
                                                 ← 空行，下面是响应体
data: {"text":""} - 没写 event:，类型是 "message"┐
                                                 │ ← 一个空行表示一个事件结束
event: delta                                     │
data: {"text": "你"}                             │
                                                 │ 【响应体】：这部分的排列规则才是"线上格式"
event: delta                                     │ 
data: {"text": "好"}                             │
                                                 │
event: done                                      │  注意：这个 done 对应业务层面的结束标志：后端告诉你「回答生成完了」
data: {"stop_reason": "end_turn"}                │ 
                                                 ┘
                                                   【结束】
服务器随后关闭响应：流结束，不会再有任何内容，浏览器的 reader.read() 此时返回 done: true
这个 done 对应连接层面的结束：服务器把响应关掉了 -> 这在响应体里没有对应的文字，在这段原始报文里看不到
```
它大致包括三层：
1、传输协议（HTTP / WebSocket）
2、响应头：Content-Type 就是贴在外面那个"标签"
告诉对方"里面按什么格式排的"：
- 普通接口返回 Content-Type: application/json
- SSE接口返回 Content-Type: text/event-stream
3、响应体：线上格式（真正的排列规则） - SSE 规则：**每行一个 字段: 值，一个空行表示一个事件结束**

**谁决定返回 SSE？** 是后端接口自己决定的，不看请求是怎么发的。

- `ask.py` 里这个接口声明了 `response_class=EventStreamResponse`，它的 `media_type` 写死成 `text/event-stream`。所以不管用 fetch、curl 还是 EventSource 来调，成功时拿到的都是 SSE。
- EventSource 发请求时会自动带上 `Accept: text/event-stream`，但我们的后端不看这个头。所以前端用 fetch 发一个普通的 POST 也能正常拿到 SSE。
- 失败时返回的是 JSON：因为异常是在 start_answer 里抛出的，这时 EventStreamResponse 还没创建。异常被全局错误处理器接住，返回的是普通的 `JSONResponse`。

```js
检查都通过   → return EventStreamResponse(...)  → 200, text/event-stream
检查中途失败 → raise → 错误处理器 → JSONResponse → 4xx/5xx, application/json
```

### 4. 一个事件包含什么

事件由若干行 `字段名: 值` 组成，遇到一个空行，这个事件就结束。

规范一共只有 4 个字段，外加注释行：

| 行 | 作用 | 例子 |
|---|---|---|:---:|++
| `event:` | 事件类型；不写时默认是 `message` | `event: delta` |
| `data:` | 内容本身；可以写多行，客户端用 `\n` 拼起来 | `data: {"text":"你"}` |
| `id:` | 事件编号；断线重连时客户端用 `Last-Event-ID` 头带回给服务器，用来续传 | `id: 42` |
| `retry:` | 断线后等多少毫秒再重连 | `retry: 3000` |
| `: 任意文字` | 注释，客户端直接忽略，常用作心跳 | `: ping` |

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

// 没有 event 行的事件 (默认类型 message) 进 onmessage
source.onmessage = (e) => console.log("message", e.data);

// 有 event 行的事件, 要按event类型单独监听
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

完整代码见 `apps/web/src/features/ask/hooks/use-ask-stream.ts` 和 `apps/web/src/lib/sse.ts`。

```ts
// 0. AbortController 可以理解成「一个遥控器加一个接收器」- 观察者模式
// signal 是被观察的对象 - fetch 订阅它的事件 - controller.abort() 触发后通知所有订阅者
const controller = new AbortController(); // 遥控器

async function ask(question: string) {
  try {
    // 1. 可以 POST, 问题放在请求体里; 2. 可以设任意请求头
    const res = await fetch(`/api/kb/${kbId}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" }, // 注意这里描述的是这次请求的请求体是什么格式
      body: JSON.stringify({ question }),
      signal: controller.signal, // 5. 接收器 (AbortSignal) - 停止用它
    });

    // 3. 流开始之前的错误: 能拿到状态码和 JSON 响应体, 按错误码给出不同提示
    if (!res.ok) {
      const error = await res.json(); // { code, message, retryable, ... }
      if (error.code === ErrorCode.FREE_TURNS_EXHAUSTED) setError("今天的免费额度用完了");
      else if (error.code === ErrorCode.KB_HAS_NO_DOCUMENTS) setError("先上传一份文档");
      else setError(error.message);
      return;
    }

    // 读流: 在响应体后面接两段转换pipe, 读出来的直接就是一个个完整的事件 (SseParserStream 见下一节)
    // res.json()/res.text()/res.blob()都是等整个响应体收完，再一次性解析成 JS 对象，用于内容不长、一次就发完的响应
    // res.json() 本质上是「把 res.body 整个读完，拼起来，再 JSON.parse」的现成封装
    // res.body.getReader()则是拿到一个流，数据到一块读一块，用于处理内容会持续到达的响应（SSE 流式回答、大文件下载进度）
    const reader = res.body!                 //  → Uint8Array（字节）
      .pipeThrough(new TextDecoderStream()) // Uint8Array（字节） → string（文字）
      .pipeThrough(new SseParserStream()) // string（文字） → 事件{ event, data }
      .getReader();
    while (true) {
      const { value, done } = await reader.read(); // value: { event, data }
      if (done) break; // done 来自浏览器的流 API - done: true：流已经结束，没有更多数据了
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
stopButton.onclick = () => controller.abort(); // 按下遥控器
// 调用 abort() 之后，会依次发生这几件事：
// 1. signal.aborted 变成 true；
// 2. signal 上触发一个 abort 事件；
// 3. 监听这个事件的 fetch 立刻关掉底层的网络连接；
// 4. 正在 await 的 fetch(...) 或 reader.read() 抛出 AbortError，代码进入 catch。
```

### 读流的两种写法：手动解码 vs. pipeThrough 串起来

上面写法 B 用的是**写法二：pipeThrough 串起来**，也是项目现在的写法（`apps/web/src/lib/sse.ts`）。
之前用的是**写法一：手动解码**：读出来的是字节，解码和切事件都写在同一个循环里。两种写法的效果完全一样，下面只对比"读流"这部分。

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
  // 字节解码成文字，再把文字追加到 buffer 的末尾
  // stream: true - 一个中文字符 3 个字节, 可能被切在两块之间, 留到下一块再拼
  buffer += decoder.decode(value, { stream: true });

  // 第 2 件事: 文字 → 事件
  // 一块里可能有半个事件, 也可能有好几个: 遇到空行 (\n\n) 才算一个事件完整 - 这是 SSE 规范的约定
  let end: number;
  // buffer.indexOf("\n\n"): 找第一个空行  - end = ... : 把这个位置存进 end - !== -1: 找到了就进入循环
  while ((end = buffer.indexOf("\n\n")) !== -1) {
    const parsed = parseBlock(buffer.slice(0, end)); // "event: delta\ndata: {\"text\":\"你\"}"
    buffer = buffer.slice(end + 2);
    handle(parsed); // 第 3 件事: 处理事件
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
每个 TransformStream 对象内部有两端：
          writable（入口）                    readable（出口）
上游 ──▶  接收 string 块  ──▶ transform() ──▶  产出 SseEvent  ──▶ 下游
pipeThrough 做的事，就是把上游水管接到它的 writable，再把它的 readable 交还给你继续往后接
你要写的只有一个函数：transform(chunk, controller)：
- chunk：上游送进来的一块数据（这里是一段 string）- 每来一块，浏览器就调用一次这个函数
- controller.enqueue(x)：把 x 放到出口，下游就能读到 - 调用几次由你决定：这一块只有半个事件，就一次都不调；一块里有三个完整事件，就调三次

class SseParserStream extends TransformStream<string, SseEvent> {
  constructor() {
    // buffer 定义在 super(...) 之前的构造函数里，transform 通过闭包一直能访问它，所以多次调用之间状态不丢
    let buffer = "";
    // super: 调用父类的构造函数
    super({
      // TransformStream 的构造函数要求你传一个配置对象，告诉它「来一块数据时怎么加工」。不传它就不知道该干什么
      // 所以 super({ transform... }) 做的就是：把你写的加工逻辑交给父类，父类据此建好入口、出口和内部管道
      transform(chunk, controller) {
        // 它是 Web 标准 Streams API 的一部分
        // chunk 是上游送进来的东西，这里是一块文字
        // controller.enqueue(parsed) 把解析好的事件送给下一段，也就是最终 reader.read() 拿到的 value
        buffer += chunk;
        let end: number;
        while ((end = buffer.indexOf("\n\n")) !== -1) {
          const parsed = parseBlock(buffer.slice(0, end));
          buffer = parseBlock(buffer.slice(end + 2);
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

- TextDecoderStream：把字节解码成字符串（Uint8Array → string）。顺带处理被切开的汉字："好"的 3 个字节被拆在两块里时，先留着，等下一块拼成完整的字再输出。
- SseParserStream：把字符串解析成事件（string → { event, data }）。顺带处理被切开的事件：event: del 和 ta\ndata: ... 被拆在两块里时，先攒在 buffer 里，遇到空行再输出。

整条水管长这样：

```js
res.body ──► TextDecoderStream ──► SseParserStream ──► reader.read()
 (字节)       字节 → 文字           文字 → 事件          一次拿到一个完整事件
              处理半个汉字          处理半个事件

一个事件什么时候结束 - 空行 \n\n
整个流什么时候结束 - 服务器关闭响应，reader.read() 返回 done: true
```

**几个概念**

- `pipeThrough(转换流)`
把水管接到一个转换流的入口上，返回这个转换流的出口。出口还是一根 ReadableStream，所以可以继续 `.pipeThrough(...)` 往后接。
- `TextDecoderStream`
浏览器自带的转换流，相当于 `TextDecoder` 加 `{ stream: true }`。半个汉字的拼接、结束时的收尾都由它完成。
- `TransformStream`
只要写一个 `transform(chunk, controller)`：每进来一块就调用一次，调用 `controller.enqueue(x)` 就往下游送出一个 x。进一块可以送出 0 个，比如只拿到半个事件；也可以送出好几个，比如一块里有三个事件。


**Q&A**
1. 为什么会有流开始前的错误？
因为后端在开始发流之前要先做一系列检查，这些检查都可能失败。
services/api/app/modules/ask/services/ask.py 里的 start_answer 大致是这个顺序：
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
比如 data: hello 在网上实际是这样的（每个英文字母、标点、空格占 1 个字节）：
```js
d    a    t    a    :    空格  h    e    l    l    o
100  97   116  97   58   32    104  101  108  108  111
```
所以拿到之后要用 TextDecoder 把字节解码成文字，才能按 SSE 的规则去切分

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

结论：请求要带参数、要鉴权、错误要按错误码区分的场景，EventSource 都不合适。

---

## 第三部分 · 别的产品怎么做

只看面向用户的网页和 App：

**ChatGPT（网页版）**
- 请求：POST `/backend-api/conversation`
- 读取：fetch + ReadableStream
- 格式：SSE，每个事件只有 `data:` 行，最后一个事件是 `data: [DONE]`

**claude.ai（网页版）**
- 请求：POST 到对话的 completion 接口
- 读取：fetch + ReadableStream
- 格式：SSE，带事件名，和 Anthropic API 的事件名同一套（`message_start`、`content_block_delta`、`message_stop`、`error` 等）

**Gemini（网页版）**
- 请求：POST 到内部接口 `…/StreamGenerate`
- 读取：fetch + ReadableStream
- 格式：**不是 SSE**。Google 内部的 RPC 格式：开头是防 XSSI 的 `)]}'`，后面是带长度前缀的 JSON 块

**DeepSeek（网页版）**
- 请求：POST `/api/v0/chat/completion`，发请求前先做一次挑战校验（防机器人）
- 读取：fetch + ReadableStream
- 格式：未确认
```js
ready	{"request_message_id":1,"response_message_id":2,"model_type":"default"}	10:55:33.013
update_session	{"updated_at":1797216934.8284628}	10:55:33.944
message	{"v":" How"}	10:55:34.008
message	{"v":" can"}	10:55:34.008
message	{"v":" I"}	10:55:34.008
message	{"v":" help"}	10:55:34.008
message	{"v":" you"}	10:55:34.008
message	{"v":" today"}	10:55:34.008
message	{"v":"?"}	10:55:34.008
title	{"content":"Hello greeting"}	10:55:34.183
close	{"click_behavior":"none","auto_resume":false}
```

**补充说明**
- ChatGPT 还用了 WebSocket：这一条来自 OpenAI 官方帮助文档。它会连接 wss://ws.chatgpt.com，文档说是用来做"对话更新和通知"，没说回答本身是不是走这条连接。我在小结里把它理解为多设备同步和推送这类"服务器主动找你"的场景，和一问一答的流式回答是两回事；这是推断，文档没这么说。
- DeepSeek 网页版发请求前有一次挑战校验：也就是防机器人。但它的响应格式我没查到可靠资料，所以写的是"未确认"。

要确认这些产品现在的做法，最可靠的办法是自己打开 DevTools 的 Network 面板看一次。

Sources:
- Network recommendations for ChatGPT errors on web and apps (OpenAI) (https://help.openai.com/en/articles/9247338-network-recommendations-for-chatgpt-errors-on-web-and-apps)
- DeepSeek web client (Hugging Face) (https://huggingface.co/spaces/deepak191z/fastapi-deepchat/blob/53e18b43c8792003c3041f15292a73ed05e2e56e/dsk/api.py)
- append_message endpoint doc (unofficial) (https://openai-proxy.apifox.cn/project-3008640/api-95329228)
- ChatGPT web to API (2023) (https://hideaway-7r8.pages.dev/en/posts/2023/03/chatgpt-web-to-api/)

**小结**

- **请求**：都是 POST，问题放在请求体里。
- **读取**：网页版都是 fetch + ReadableStream，没有一家用 EventSource。
- **格式**：大多数用 SSE；Gemini 用自己的格式。这说明只要是分块传输的 HTTP 响应就能做流式，格式本身可以自定义。
- **WebSocket**：ChatGPT 额外用 WebSocket 推送对话更新，适合多设备同步、后台通知这类"服务器主动找你"的场景，和一问一答的流式回答是两回事。

以上都来自第三方观察或官方文档里的只言片语，网页版的内部实现随时可能变。想确认某个产品的现状，最可靠的办法是自己打开 DevTools 的 Network 面板看一次。

---

## 第四部分 · 三种方式对比：EventSource、fetch + ReadableStream、WebSocket

### 1. 先分清层次

三者不在同一层。EventSource 和 fetch 读的是同一种东西（一个不结束的 HTTP 响应），区别在客户端；WebSocket 是另一种协议。

```js
                EventSource          fetch + ReadableStream           WebSocket
传输             HTTP 响应（GET）      HTTP 响应（任意方法）              HTTP 握手后升级成独立连接
格式             只能是 SSE            SSE、NDJSON 或自定义格式          自己定的消息（通常是 JSON）
方向             服务器 → 浏览器        先发一次请求，之后服务器 → 浏览器   双向，谁都能随时发
```

- **EventSource**：浏览器自带的 SSE 客户端，封装好了连接、解析和断线重连。
- **fetch + ReadableStream**：通用的 HTTP 请求 + 流式读取，格式自己解析（第二部分写法 B）。
- **WebSocket**：一条双向的长连接，连上之后两边都可以随时发消息。

### 2. 逐项对比

| | EventSource | fetch + ReadableStream | WebSocket |
|---|---|---|---|
| 请求方法 | 只能 GET | 任意（POST 带请求体） | 握手是 GET，之后随时发消息 |
| 自定义请求头 | 不能，只能靠 cookie | 能（`Authorization` 等） | 不能，只能靠 cookie、URL 参数，或连上后第一条消息发 token |
| 出错时拿到状态码和错误体 | 拿不到，`onerror` 是空事件 | 能，`res.status` + `res.json()` | 握手失败也拿不到，`onerror` 是空事件，关闭码常是 1006 |
| 断线重连 | 自动重连，可带 `Last-Event-ID` 续传 | 没有，自己决定 | 没有，自己写（心跳、重连、补发） |
| 停止 | `close()` | `AbortController`，取消能一路传到上游 | `close(code, reason)` 或发一条「停止」消息 |
| 中间的代理 | 普通 HTTP，注意关缓冲 | 同左 | 代理要支持连接升级，空闲太久会被断开 |
| 服务端 | 返回一个流式响应 | 同左 | 要管理连接；多实例时要共享状态（如 Redis Pub/Sub） |
| 同一个域名的连接数 | HTTP/1.1 下最多 6 个，多开几个标签页就会占满；HTTP/2 没这个问题 | 同左（流没结束前一直占一个） | 每条连接单独算 |

### 3. 怎么选

- **只订阅、GET、cookie 能认身份**，断了重连也无害 → **EventSource**，解析和重连都白送。
- **一次请求要带参数、要鉴权、要按错误码区分、要能取消** → **fetch + ReadableStream**。AI 问答几乎都是这种。
- **客户端也要持续往上发**（打字、移动光标、说话）→ **WebSocket**。

### 4. 真实场景

EventSource（只订阅）：
- Firebase Realtime Database 的 REST 接口：订阅数据变化
- Wikimedia EventStreams：维基百科全球实时编辑流，官方示例直接用 EventSource

fetch + ReadableStream（一问一答的生成）：
- ChatGPT、claude.ai、Gemini 等网页版的回答（见第三部分）

WebSocket（双向、高频）：
- Slack / Discord：聊天消息、在线状态、「对方正在输入」
- Figma：多人同时编辑，光标和改动实时同步
- 实时语音对话：用户一边说，模型一边回

### 5. 和本项目的关系

- 问答：fetch + ReadableStream（第二部分）。
- 文档处理状态：适合 EventSource（第六部分）。
- WebSocket：暂时用不上。Vercel Functions 已经支持 WebSocket（公测），但连接同样会在函数到达最长执行时间时被关闭，断线重连和跨实例共享状态都要自己写。来源：[Vercel WebSockets 文档](https://vercel.com/docs/functions/websockets)

---

## 第五部分 · 现在的 `sse.ts` 可以改进的地方（暂不改）

1. **只认 `\n` 换行。** 规范也允许 `\r\n` 和 `\r`。我们自己的后端发的是 `\n`，没问题；以后如果透传第三方的流或经过某些代理，可能会出问题。
2. **没有心跳。** 模型长时间不出字时，代理或负载均衡可能会以为连接空闲而断开。常见做法是后端定期发一行注释 `: ping\n\n`。现在的解析器会自动忽略它，前端不用改。
3. **忽略了 `id:` 和 `retry:`。** 不做续传时用不到。

---

## 第六部分 · 待做：文档状态从轮询改成 EventSource（排在 Day 7–8 之后）

现在文档处理进度靠轮询（`apps/web/src/features/documents/components/auto-refresh.tsx`）：有文档在处理时，每 2 秒 `router.refresh()` 一次，整页的 Server Components 重新渲染、重新取数。
它是「只订阅、不提问」的场景，正好是 EventSource 适合的地方。下面是讨论过的设计，做的时候照着来。

### 1. 为什么适合

- GET、没有参数、只订阅；浏览器连同源的 Next.js 接口，cookie 自动带上，第二部分说的鉴权限制都不出现。
- 自动重连对订阅无害：重连只是再拿一次当前状态（幂等）。对比问答：重连 = 模型再答一遍。
- 收益主要是**实时**（不用等最多 2 秒）和**少做无用功**（只在真有变化时刷新），现在的轮询不算痛点。

### 2. 要解决的问题

1. **服务端的「变化」从哪来**（最关键）
   - 服务端轮询：每条连接每秒查一次状态，有变化才推。本质还是轮询，但省掉了浏览器请求和整页重渲染。
   - **MongoDB change streams**（推荐）：数据库主动通知。需要副本集：Atlas 本来就是；本地 docker 的单节点 Mongo 要改成单节点副本集（`--replSet` + 初始化一次），测试环境同样。
   - 进程内广播（worker 改完状态通知同进程的连接）：**不用**。只在单实例成立，部署时新旧实例重叠或多副本就会漏事件。
2. **`Last-Event-ID` 不是白送的**：浏览器会带，但服务端要能从第 N 个事件之后续传，就得存事件日志。
   改用**快照 + 增量**：每次连上先发完整快照，之后只推变化；重连 = 重新拿快照，不会漏，也用不上续传。
   通用的区分：「现在是什么状态」（状态型）用快照；「发生过哪些事」（事件型，如聊天消息）才需要续传。
3. **Vercel 的长连接**：函数有最长执行时间，会被定时切断（EventSource 自动重连，可以接受）；而且流式函数**按持续时间计费**。
   所以只在有文档处理中时连接；全部处理完，服务端发 `idle`，前端**主动** `close()` —— 只是服务端断开的话，EventSource 会当成掉线自动重连。
4. **心跳**：每 20 秒左右发一行 `: ping`，免得代理把空闲连接断开（见第五部分第 2 条）。
5. **前端怎么更新**：先用最小改动 —— 收到变化就 `router.refresh()`；以后需要再把文档列表改成客户端状态直接更新。
6. **断开清理**：Next.js 接口把 `request.signal` 传给后端，后端的生成器退出时关闭 change stream，不泄漏连接和游标（问答接口已有同样的写法）。

### 3. 设计草案

- 后端：`GET /knowledge-bases/{id}/events`，权限和文档列表一样（`require_readable`）。
  - 连上发 `event: snapshot`（所有文档的状态）→ 状态变化时发 `event: document` → 每 20 秒 `: ping` → 没有处理中的文档时发 `event: idle`
- Next.js：`app/api/kb/[id]/events/route.ts` 转发流，带上 `request.signal`。
- 前端：`useDocumentEvents(kbId, active)` 替代 `AutoRefresh`：只在有文档处理中时打开 EventSource，收到变化 `router.refresh()`，收到 `idle` 关闭。
- 测试：httpx 流式读前几帧，验证快照、状态变化、`idle`；断开后后端的生成器能退出。
- 开始前先确认：本地 Mongo 改副本集的步骤（会影响开发环境）。

### 4. 能学到什么

订阅型 SSE 和生成型 SSE 的区别；快照 + 增量为什么不需要续传；change streams；心跳；长连接在 Serverless 上的时长和计费。

---

## 第七部分 · 等后台的结果：轮询、长轮询、SSE、WebSocket 怎么选

场景：用户点了一下，服务器在**后台**做一件要几秒的事（请求已经返回了），页面要等它做完。

### 1. 四种做法

```text
 polling       client: GET? ... GET? ... GET? ... GET -> done
               (one request per second, most answers are "not yet")

 long polling  client: GET ------------------------------> done
               (server holds the request until done or a timeout, then client asks again)

 SSE           client: GET ---- progress -- progress ----> done
               (one response, server writes events into it)

 WebSocket     client <=========== both ways ===========> server
               (upgraded connection, either side can send any time)
```

| | 轮询 | 长轮询 | SSE | WebSocket |
|---|---|---|---|---|
| 好了以后多久知道 | 最多一个间隔（比如 1 秒） | 马上 | 马上 | 马上 |
| 中间的进度 | 只能看到「好了没有」 | 只能看到「好了没有」 | 能一步一步推 | 能一步一步推 |
| 请求数 | 多，大部分白问 | 少 | 一个 | 一条连接 |
| 方向 | 客户端问 | 客户端问 | 服务器往下推 | 双向 |
| 穿过代理 / 负载均衡 | 最省心 | 要注意超时 | 普通 HTTP，加 `X-Accel-Buffering: no` 一类的头 | 要支持连接升级 |
| 写起来 | 最简单 | 简单 | 中等 | 最复杂（心跳、重连、鉴权） |

**怎么选**：只要知道「好了没有」，而且晚一秒没关系，轮询最省事；要实时、要中间进度、只有服务器往下推，用 SSE；双方都要随时说话（聊天、协同编辑），才需要 WebSocket。

### 2. 后台任务的进度怎么送到 SSE 请求手里

后台任务和 SSE 请求是两段代码，中间要一个「广播站」：

```text
  background task ──push(stage)──▶ [ hub: round_id -> stages ] ──follow()──▶ SSE request ──▶ page
```

- **一个进程里**：一个按 id 存的内存对象就够（一个列表放已经报过的进度，一个 `asyncio.Event` 叫醒等着的人）。后来的订阅者从第一条开始读，不会漏。
- **多个实例**：后台任务和 SSE 请求可能不在同一台上，内存里的看不到。两种办法：
  1. 换成跨实例的发布订阅（Redis Pub/Sub、消息队列）；
  2. 退一步：SSE 请求在自己这台上找不到，就每隔半秒读一次数据库里的状态，好了再推。页面拿到的结果一样，只是没有中间那几步。量不大时第 2 种更省事。

### 3. 一个连接等多久

连接不能无限挂着：代理和负载均衡会掐掉太久没动静的连接，部署时进程也会重启。常见做法：

- 一次连接**最多等一段时间**（比如 45 秒），还没好就把当前状态发过去、结束；客户端隔一秒再连。
- 长时间没事件时发一行**注释**（`: ping`），让中间的代理知道连接还活着。SSE 规定以冒号开头的行是注释，客户端会跳过。
- 客户端的重连写成一个循环：连上 → 读事件 → 好了就返回；断了、超时、能重试的错误 → 等一秒再连；不能重试的错误（东西不存在了）→ 停下报错。

---

## 自测

1. 「SSE」和「EventSource」分别指什么？我们用了哪一个？
2. 举出三条问答场景不用 EventSource 的理由。
3. EventSource 自动重连为什么对生成类请求有害？要怎样才能安全地重连？
4. `event: delta` 里，`event` 和 `delta` 分别是谁定的？
5. 项目里哪个地方适合换成 EventSource？（答案和设计见第六部分）

## 参考

- [How ChatGPT Uses SSE Internally](https://ahmed-n-abdeltwab.github.io/blog/2025/08/25/chatgpt-sse-architecture.html)
- [Hooking fetch to read ChatGPT's event stream](https://h4fan.github.io/2023/09/11/hooking-fetch-to-read-eventstream.html)
- [Does ChatGPT use SSE or WebSocket (Svix)](https://www.svix.com/resources/faq/does-chatgpt-use-sse-or-websocket/)
- [How LLMs stream responses (Chrome for Developers)](https://developer.chrome.com/docs/ai/streaming)
- [gemini-webapi (PyPI)](https://pypi.org/project/gemini-webapi/)
- [fetch-event-source SSE guide](https://safeguard.sh/resources/blog/fetch-event-source-sse-guide)
- [SSE with fetch + ReadableStream (DEV)](https://dev.to/ohugonnot/sse-with-fetch-readablestream-authenticated-streaming-without-eventsource-604)
- [Network recommendations for ChatGPT errors on web and apps (OpenAI)](https://help.openai.com/en/articles/9247338-network-recommendations-for-chatgpt-errors-on-web-and-apps)
- [DeepSeek web client (Hugging Face)](https://huggingface.co/spaces/deepak191z/fastapi-deepchat/blob/53e18b43c8792003c3041f15292a73ed05e2e56e/dsk/api.py)
