# Day 11 · 用户表 + 手机号登录 + 学习链路的后端跑通（interrupt、存档器、追问、真模型）

> 日期：2026-11-17 ｜ 支撑设施 + 新功能 ｜ LangGraph 逐步实现的第 2、3 步（原计划 Day 11、12 的内容都在今天）
> 开发内容：数据库驱动从 Motor 换成 PyMongo 自带的异步客户端；新建 `users` / `accounts` 两个集合，旧的 `user_settings` 并进 `users`；手机号验证码登录（阿里云短信认证）；学习的图加上 `wait_answer`（`interrupt`）、MongoDB 存档器、追问一次的小循环、三种题型的批改；接上真模型出题和批改；三个接口：开一轮、交答案、读状态
> 学习重点：异步驱动和事件循环；驱动和 ORM 的区别；「用户」和「登录方式」分开存；验证码登录的防刷；`interrupt` / `Command(resume)` / `thread_id` / checkpointer；条件边做两个循环；让模型输出可校验的 JSON

---

## 第一部分 · 今天之前和之后

```
链路 A · 写入   建库 ✅ → 上传 ✅ → 解析 ✅ → 切分 ✅ → 嵌入 ✅ → 存储 ✅
链路 B · 读取   提问 ✅ → 检索 ✅ → 重排 ✅ → 组装上下文 ✅ → LLM 生成 ✅ → 流式返回 ✅
横切            学习链路：界面（假数据）✅ → LangGraph 线性图 ✅ → 【🟡等作答 + 存档 + 追问 + 题型 + 真模型】 → 切节 ❌ → 接界面 ❌
横切            账号：GitHub / Google 登录 ✅ → 【🟡用户表 + 手机号登录】 → 账号绑定 ❌
```

两条 RAG 链路今天没动。顺序是：先把驱动从已弃用的 Motor 换掉；作者想加手机号登录，手机号登录要求我们自己存用户，就先把用户这张表理顺；最后回到学习链路，让图真的停下来等作答。

---

## 第二部分 · 换驱动：Motor → PyMongo 异步客户端

**驱动**是后端和 MongoDB 之间的那一层库：管连接池，把 `find_one(...)` 翻译成数据库协议。它不是 ORM（像 Prisma 那样先定义数据结构、自动生成类型的那一层），本项目的「数据结构」是自己写的 Pydantic 模型和各模块的 repository。

| | Motor（以前） | PyMongo 异步客户端（现在） |
|---|---|---|
| 怎么实现异步 | 在后台线程里跑同步的 PyMongo | 原生异步，不借助线程 |
| 官方态度 | 已弃用 | 推荐 |
| 谁在用 | 只有 `app/core/db.py` | 只有 `app/core/db.py` |

**为什么现在换**：Motor 2025-05-14 起被官方弃用，2026-05-14 已经过了「只修 bug」的期限，现在只修严重问题，到 2027-05-14 彻底停止支持（[Motor 文档](https://www.mongodb.com/docs/drivers/motor/)）。官方的迁移指南说 PyMongo 异步客户端就是用来替代 Motor 的（[迁移指南](https://www.mongodb.com/docs/languages/python/pymongo-driver/current/reference/migration/)）。

> **更正**：最初换驱动时还写了一条理由：「LangGraph 的存档器也用 PyMongo 异步客户端，换了以后可以共用一个连接池」。这条**不成立**，见第五部分。

**改动很小**：整个后端只有 `app/core/db.py` 直接引用驱动，别的文件只认它导出的类型别名 `Database`。唯一的用法差别：`aggregate()` 要先 `await` 才拿到游标（新驱动在调用时就把查询发出去），三处加了 `await`；`close()` 也要 `await`。

**为什么 FastAPI 要用异步驱动**：异步路由都跑在一个线程的事件循环上。`await` 查库时让出线程，事件循环去处理别的请求；如果用同步驱动，查库时整个线程卡住，所有请求（连流式回答）都停着。

---

## 第三部分 · 用户表：`users` + `accounts`

以前「用户」只存在于登录会话里：用户 id 直接拼成 `github:12345`，数据库里只有一个 `user_settings`（每人一份设置）。手机号登录没有第三方替我们回答「这个人是谁」，就得自己存。

```
users      每人一份：名字、头像、手机尾号、设置（原来的 user_settings 并进来）
accounts   登录方式 → 用户：{ _id: "github:12345", user_id }、{ _id: "phone:138…", user_id }
```

几个决定：

- **「用户」和「登录方式」分开存**。一个人以后可以挂好几种登录方式（账号绑定），只要在 `accounts` 里多插一条。这次先不做绑定：同一个人用 GitHub 和手机号登录，还是两个账号。
- **老用户的 id 不变**：GitHub / Google 用户第一次走新流程时，id 照旧是 `github:12345`，所有数据的 `owner_id` 都不用改。
- **手机号用户的 id 是随机的 `u_…`**：id 会出现在每条数据、请求头、日志里，不能把手机号拼进去。
- **不存邮箱**，完整手机号只存在 `accounts` 里（登录时要靠它找人）；`users` 里只有尾号，额度计数器的 key 里也只放手机号的哈希。
- **登录时问后端要用户 id**：Auth.js 在登录那一刻调 FastAPI 的 `/auth/*`，后端查 `accounts`，找不到就新建。之后的请求照旧从会话里读 id，不再问后端。
- **迁移**：启动时把 `user_settings` 里每份设置 `$set` 进同 id 的 `users` 文档，然后删掉旧集合；可重复执行。没用 `renameCollection`，因为新代码可能已经往 `users` 写过。

---

## 第四部分 · 手机号验证码登录

**短信服务选阿里云「短信认证」**（不是普通的「短信服务」）：普通短信要审批签名，个人账号过不了；短信认证给个人开发者预置了签名和模板，实名后直接调接口，而且**验证码由它生成、保存、核对**，我们不存验证码。腾讯云也能做，但签名要挂在一个有备案的网站或公众号、小程序上。

**流程**：

```
浏览器 ─填号码─► Server Action ─► FastAPI /auth/phone/code ─► 阿里云 SendSmsVerifyCode
浏览器 ─填验证码─► Auth.js（Credentials「phone」）─► FastAPI /auth/phone/verify ─► 阿里云 CheckSmsVerifyCode
                                                   └─ 对了：查 / 建用户 → 返回用户 id → 写进会话
```

Auth.js 没有现成的短信登录，用 **Credentials**（自定义登录方式）：它的 `authorize` 函数把号码和验证码转给后端，后端说对就签发会话。

**防刷**（短信按条收费）：每个号码每天 10 条、每个 IP 每天 30 条、全平台每天 1000 条；同一个号码 60 秒内不能重发（阿里云自己限制）；每个号码每小时最多核对 10 次验证码（6 位数字，不限的话可以一个个试）。发送失败的不计数。

**开发环境**：短信服务写成接口（`app/modules/auth/clients/sms.py`），本地用假的：不发短信，验证码固定 `000000`。假短信只在开发环境生效，线上忘了配阿里云时手机号登录直接关闭，不会带着万能验证码上线；前端的表单也看后端的开关（`GET /app/config` 的 `features.phone_sign_in`：配了短信服务才开），线上配好之前不显示。

**登录页版式**：手机号表单在上面，「或」下面是 GitHub / Google（三个方案里选的 A，理由见 `docs/product/design-log.md`）。

---

## 第五部分 · 学习链路：停下来等作答（interrupt）+ 存档器

### 图上多了一个节点

```
START → prepare_round → make_question → wait_answer → grade → record ─┬─ 下一题 → make_question
                                     （interrupt 停下等作答）          └─ 做完了 → summarize → END
```

Day 10 的作答是写死在输入里的。现在一轮跨很多次 HTTP 请求（开一轮、每题交一次答案），中间进程可能重启：

- **`interrupt()`**（在 `wait_answer` 里）：第一次执行时让图停下，把当前状态存进存档器，`ainvoke` 返回。
- **`Command(resume=答案)`**：下一个请求用同一个 `thread_id`（= 这一轮的 id）接着跑。LangGraph 读回存档，**从 `wait_answer` 的开头重新执行**，这次 `interrupt()` 直接返回答案。所以 `interrupt` 前面不能有副作用（扣额度、调模型），批改也单独放在下一个节点 `grade`。
- **存档器（checkpointer）**：每走完一个节点存一份完整状态。测试里验证了：恢复时只重跑 `wait_answer`，出题（`prepare_round`）只在开一轮时跑一次。

### 存档器：官方的 `MongoDBSaver`，自己一个同步客户端

查了官方原文才弄清楚：

- `langgraph-checkpoint-mongodb` 以前有异步版 `AsyncMongoDBSaver`（用 PyMongo 异步客户端），**0.3.0 起被 MongoDB 的 Python 团队删掉了**（[PR #268](https://github.com/langchain-ai/langchain-mongodb/pull/268)，[INTPYTHON-725](https://jira.mongodb.org/browse/INTPYTHON-725)）。理由是它没带来真正的并发，和 LangChain 的向量检索一起用时问题很多；改成在同步的 `MongoDBSaver` 上提供异步方法，内部用线程池跑（[INTPYTHON-690](https://jira.mongodb.org/browse/INTPYTHON-690)）。
- LangGraph 官方文档至今还写着 `from langgraph.checkpoint.mongodb.aio import AsyncMongoDBSaver`，但这行在现在的版本里跑不通（[issue #6506](https://github.com/langchain-ai/langgraph/issues/6506)，维护者说删除是有意的）。
- MongoDB 的迁移指南对「只能用同步驱动」的情况，建议的也是放进线程池（`run_in_executor`）。

所以：存档器另开一个同步的 `MongoClient`（连接池上限 10），只给它用；`await saver.aput(...)` 这类调用在线程池里跑，不卡事件循环。两个集合：`learn_checkpoints`（每一步的完整状态）、`learn_checkpoint_writes`（节点中途的写入，比如 interrupt 的信息），30 天没动自动过期。

### 接口和 `learn_rounds`

| 接口 | 做什么 |
|---|---|
| `POST /knowledge-bases/{kb_id}/learn/rounds` | 开一轮：跑到第一个 `interrupt`，返回第 1 题（不带答案和讲解） |
| `POST /learn/rounds/{round_id}/answer` | 交答案（带题号）：恢复 → 批改 → 停在下一题，返回批改 + 下一题，做完时返回收获 |
| `GET /learn/rounds/{round_id}` | 读当前状态，不推进图（刷新页面、Continue） |

存档器只认 `thread_id`，不知道这一轮是谁的，所以另有一张「索引卡」`learn_rounds`：谁的、哪个知识库、用谁的 key、正在等哪一步。

- **权限**：每个请求先查它，不是你的就是 404。
- **防重复提交**：交答案时带条件地把「正在等的那一步」改成 busy（认领）。连点两下只有一次生效，另一次返回 409 和现在在等的那一步。
  - 一开始按「交了几道」认领，加追问时发现不对：追问是**同一道题**的第二次回答，题号不变，会被当成重复提交。改成按「步」认领：第 3 题是 `3`，第 3 题的追问是 `3f`。

---

## 第六部分 · 追问、三种题型、接上真模型

（原计划 Day 12 的内容。设计和实现的完整讲解见 [`docs/learn-loop.md`](../learn-loop.md)。）

- **图上多了一个小循环**：`grade` 之后的条件边 `after_grade`：「用自己的话讲」漏了要点、而且还没追问过 → `follow_up` 出一句追问 → 回到 `wait_answer` 等第二次回答（题号不变）；其余 → `record`。每道题最多追问一次，追问后还漏就记成答错。
- **三种题型三种批改**：快速检查比对选项下标，不调模型；闪卡用户自评（`knew` / `again`）；用自己的话讲由模型对照要点和原文判断 right / missing / wrong。
- **真实现接进来**：取原文 `ChunkPassages`（切节还没做，先一个父块当一节，从头到尾均匀挑 10 段）；出题、批改、追问 `LLMTutor`。模型只输出 JSON，我们逐项校验，格式不对就报错重试，不猜。出处不让模型编：模型给原文里的一句，我们在原文里找到它再取上下文。
- **两处用真模型试出来的修正**：批改说「漏了什么」时把答案说出来了（紧接着又追问同一点），改提示词只说是哪方面；模型爱把正确选项放第一个，服务端按题目固定地打乱选项。
- **额度**：学习单独一份每日免费额度（默认每天 3 轮），开一轮时扣，出题失败退回；一轮里后面的批改、追问用开这一轮时选定的那一方的 key，不再扣。每次调模型都记进 `llm_usage`。
- **出错能接着来**：批改时模型出错，图停在 `grade`；用户再交一次，把新答案写进状态、从 `grade` 重新跑（`aupdate_state` + `ainvoke(None)`）。

---

## 第七部分 · 上线前要做的

1. 阿里云实名认证，开通「号码认证服务 → 短信认证」；建一个只有短信认证权限的 RAM 子账号，拿 AccessKey。
2. 控制台「赠送签名配置」「赠送模板配置」里查签名名称和模板编号。
3. Railway：`ASKFOLIO_SMS_PROVIDER=aliyun` 和四个 `ASKFOLIO_ALIYUN_*`（见 `app/core/config.py`）。
4. 网页不用另外配：登录页按后端的开关显示手机号表单（2026-11-28 以前要在 Vercel 设 `NEXT_PUBLIC_FEATURE_PHONE=on`）。
5. 部署后看一眼启动日志：`user_settings` 会自动并进 `users`。
6. **手机号登录线上打开之前加人机验证**（比如 Cloudflare Turnstile）：发验证码有「全平台每天 1000 条」的上限，不加验证的话，有人用很多 IP 轮流发就能把当天的额度刷满，所有人都收不到验证码，还要付这 1000 条短信的钱。
7. 学习：平台的模型就是问答用的那个，不用另配；每天免费几轮由 `ASKFOLIO_LEARN_FREE_ROUNDS_PER_DAY` 决定（默认 3）。

---

## 第八部分 · 教训

- **说「某个库是怎么实现的」之前，先看它的源码或官方原文**：我凭对旧版本的印象说「存档器用 PyMongo 异步客户端，换驱动后能共用连接池」，写进了文档才发现 0.3.0 起就不是这样了。换驱动的决定没错（Motor 本身已弃用），但理由错了一条。
- **一次只格式化自己的文件**：顺手对整个目录跑了 `ruff check --fix`，好在只改到自己写的文件。`--fix` 不是格式化，但也会改别人的代码，下次只给文件名。
- **假模型测得出流程，测不出提示词**：测试全绿之后，用真模型跑一轮才发现「漏了什么」会泄露答案、正确选项总在第一个。提示词改动要用真模型看一眼（花几分钱），以后做成学习链路的评测。
- **Next.js 页面上自带一个 `role="alert"`**（路由切换时给读屏软件播报用的），e2e 里找报错要限定在 `main` 里。
