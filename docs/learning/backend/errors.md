# 插曲 · 统一错误码

> 先读 [`docs/architecture.md`](../../architecture.md)，再读这篇。
> 日期：2026-11-05 ｜ 插在 Day 4 和 Day 5 之间
> 开发内容：7 位错误码、统一的错误响应格式、前端按错误码出文案、没有可用文档时禁用提问框
> 学习重点：错误码是前后端之间的契约，HTTP 状态码只是它的一部分

---

## 第一部分 · 为什么要做

起因：没配 `ASKFOLIO_LLM_API_KEY` 时提问，页面提示「Q&A is unavailable right now. Try again in a moment.」——
但没配 key 等多久都不会好。

后端其实分得清：`LLMNotConfiguredError`（部署问题）和 `LLMUnavailableError`（限流、过载，稍后可能就好）。
两个都翻译成 503，前端只能看到状态码，就只能说同一句话。往下查，问题不止这一处：

1. **前端靠 HTTP 状态码猜原因。** 散落在好几个文件里：`if (status === 503)`、`[404, 413, 415].includes(e.status)`。
2. **开发者看的信息直接给了用户。** 后端的 `detail` 是英文调试信息，有的还带着环境变量名。
3. **错误格式有四种。** 领域异常 `{"detail": "..."}`、422 校验失败 `{"detail": [...]}`、流里的 error 事件 `{"message": "..."}`、Next.js 中转接口又包了一层。
4. **流式回答中途出错没有错误码**，前端只拿到一句话。

---

## 第二部分 · 错误码怎么编

**7 位 = HTTP 状态码（3 位）+ 模块（2 位）+ 模块内序号（2 位）**

模块：`00` 通用、`01` 知识库、`02` 文档、`03` 问答。例：`4090102` = 409 冲突 · 01 知识库 · 第 2 个。

| 错误码 | 名字 | 场景 |
|---|---|---|
| 5000001 | `INTERNAL_ERROR` | 未捕获的异常 |
| 4220001 | `VALIDATION_FAILED` | 参数不合法，`details.fields` 列出出错的字段 |
| 4010001 | `UNAUTHORIZED` | 没有用户身份 / 服务间密钥不对 |
| 4040001 | `ROUTE_NOT_FOUND` | 接口不存在 |
| 4050001 | `METHOD_NOT_ALLOWED` | 接口存在，但不支持这个 HTTP 方法 |
| 4040101 | `KB_NOT_FOUND` | 知识库不存在，或不属于你 |
| 4090101 | `KB_HAS_NO_DOCUMENTS` | 提问时一份文档都没有 |
| 4090102 | `KB_NOT_READY` | 有文档，但还没有一份处理完成（`details.counts` 是各状态的数量） |
| 4040201 | `DOCUMENT_NOT_FOUND` | |
| 4150201 | `UNSUPPORTED_FILE_TYPE` | `details.allowed` 是允许的扩展名 |
| 4130201 | `FILE_TOO_LARGE` | `details.max_bytes` 是大小上限 |
| 4090201 | `DOCUMENT_NOT_RETRYABLE` | 只有失败的文档能重试 |
| 5030301 | `LLM_NOT_CONFIGURED` | 没配 key，等多久都不会好 |
| 5030302 | `LLM_UNAVAILABLE` | 超时、限流、过载，稍后再试 |
| 5020301 | `LLM_REQUEST_REJECTED` | key 无效、参数错误 |

几个决定：

- **模块按后端的业务对象分，不按页面分。** 「知识库不存在」会出现在详情页、上传、提问里，它只能有一个编号；页面会改版，业务对象不会。
- **状态码直接从编号里取**（`code.http_status` = 前 3 位），不再维护「异常 → 状态码」对照表，两者不可能对不上。
  代价：服务层不再完全不知道 HTTP。对一个只有 HTTP 一种入口的服务来说值得。
  另一个代价：以后想把某个错误从 409 改成 422，错误码也得跟着变，所以状态码要一开始就想清楚。
- **已发布的编号不改、不复用。** 废弃的编号空着。否则旧日志里的号和新代码里的号意思不一样。
- **`@unique`。** `IntEnum` 遇到重复的数字不会报错，而是把后一个悄悄变成前一个的别名。

---

## 第三部分 · 响应格式

所有错误都是这一种（包括 422 和 500）：

```json
{ "code": 5030301, "message": "Q&A is not configured ...", "data": null, "retryable": false, "details": {} }
```

| 字段 | 给谁 | 用来做什么 |
|---|---|---|
| `code` | 程序 | 判断发生了什么。前端**只看它**，不看状态码 |
| `message` | 开发者、日志 | 英文调试信息，**不展示给用户** |
| `retryable` | 前端 | 要不要让用户「稍后再试」 |
| `details` | 前端 | 拼文案用的参数（大小上限、允许的类型），不要让前端去解析 message |

流式问答中途出错时，`error` 事件的 data 就是里面那个对象 —— 前端用同一套逻辑处理。

`main.py` 里有四个入口把错误变成这个格式：

| 入口 | 来源 |
|---|---|
| `DomainError` | 我们自己的领域异常，`code` 和 `retryable` 是类属性 |
| `StarletteHTTPException` | 框架自己抛的：路由不存在、方法不对 |
| `RequestValidationError` | Pydantic 校验失败；只留 `loc / msg / type`，不回传用户提交的原文 |
| `Exception` | 未捕获的异常：只回一句固定的话，异常继续往上抛，uvicorn 打印堆栈、Sentry 上报 |

---

## 第四部分 · 前端

```
services/api/app/core/errors.py（ErrorCode，唯一来源）
  → pnpm gen:api
      ├─ scripts/export_error_codes.py → packages/core/src/api/error-codes.ts（带名字的常量）
      └─ export_openapi.py → openapi.json → api-types.ts（ErrorBody 的类型）
  → packages/core/src/api/errors.ts（ApiError、toErrorBody、errorMessage、文案表）
```

- **为什么要单独导出一份。** OpenAPI 的整数枚举只有数字没有名字，前端写 `ErrorCode.LLM_NOT_CONFIGURED` 比写 `5030301` 好读，也不会抄错。
- **文案表是 `Record<ErrorCode, ...>`。** 后端加了错误码、跑完 `gen:api`，前端缺了这条文案就**编译失败**。
- **给用户看的文案归前端。** 同一个错误在不同地方可以说不同的话（上传失败时带上文件名），以后做多语言也只改一处。
- **不认识的格式按 `INTERNAL_ERROR` 处理。** Vercel / 代理返回的 HTML 错误页也不会让前端崩。
- **前端不认识的错误码**（后端先部署了新错误码）：显示通用的「出错了」。

---

## 第五部分 · 没有可用文档时

「还没上传文档」首先是页面的一种**状态**，不只是一个错误：最好的体验是用户问之前就知道，而不是问完才报错。

| 情况 | 提问框 | 下方提示 |
|---|---|---|
| 没有文档 | 禁用 | 先在下面上传一份 |
| 有文档，都在处理中 | 禁用 | 还在处理，好了就能问（页面每 2 秒自动刷新，处理完自动解禁） |
| 有文档，全部失败 | 禁用 | 去下面重试或换文件 |
| 至少一份可用 | 正常 | 检索还没接入 |

后端同样检查一遍（`ask/services/ask.py` 的 `_require_ready_documents`）：**页面只是体验，不是防线**，和权限是同一个原则。
页面数据过期时（比如在另一个标签页删光了文档），后端返回 `KB_HAS_NO_DOCUMENTS` / `KB_NOT_READY`，前端刷新页面，提问框跟着变成禁用。

注意顺序：`get_llm` 是依赖，在处理函数之前求值。所以没配 key 时，不管知识库里有没有文档，先看到的都是 `LLM_NOT_CONFIGURED` ——
这正是我们想要的：配置问题不解决，别的都没意义。

---

## 自测

1. 为什么前端不能靠 HTTP 状态码决定显示什么？举一个本项目里的例子。
2. `message` 和前端文案为什么要分开？给用户看的文案为什么放在前端？
3. 错误码里带上 HTTP 状态码，好处和代价分别是什么？
4. 后端新增一个错误码，要做哪几步？漏了哪一步会在哪里暴露出来？
5. 页面已经禁用了提问框，后端为什么还要再检查一次？

---

## 我踩的坑

| 现象 | 原因 | 怎么定位的 | 结论 |
|---|---|---|---|
|  |  |  |  |
