# 想法 · 后端按功能模块重新组织

> 状态：**✅ 已完成**（2026-11-24，一次全搬）。放在补齐顺序第 1 步（智能体式检索，见 [`../agent/agentic-rag.md`](../agent/agentic-rag.md)）之前：那一步要新建工具层和智能体，还要改问答的服务层，先搬家可以避免新代码挪两次。
> 只搬位置、改 import，不改业务逻辑；唯一改了写法的是「删除时的连带清理」（第四节）。
> 下面第二到第四节已经按**最后实际的样子**改过；和最初设想不一样的地方，第六节逐条记了原因。
> 当前结构以 `docs/codemap.md` 第三节为准。

---

## 一、为什么

现在按「技术层」分：`routers/`（8 个）、`services/`（21 个）、`repositories/`（22 个），另外还有 `learn/`、`rag/`、`llm/` 几个按功能分的包。项目小的时候很清楚，功能一多，一个功能就被拆散到好几个目录。以「学习」为例：

```text
routers/learn.py
services/learn.py  learn_overview.py  learn_report.py  learn_view.py  dictation.py
repositories/learn_rounds.py  learn_answers.py  learn_reports.py  learn_preferences.py
learn/  graph.py  nodes.py  adaptive.py  state.py  tutor.py  …
```

看清一个功能要在四个目录之间来回跳；`services/` 里还混着 worker、`llm_access` 这类基础设施。

改成**按功能模块分，模块内部再分层**：和 NestJS 的 Module、前端的 `features/` 是同一种组织方式。

---

## 二、目标结构

```text
services/api/app/
├── main.py            接线：挂路由、启动 worker、登记删除时谁跟着删（uvicorn 的入口 app.main:app，Dockerfile 用它）
├── deps.py            接线：依赖注入（身份、db）
├── indexes.py         接线：启动时建所有集合的索引
├── core/              共用的基础设施，和业务无关（配置、db、错误码、日志、响应外壳、软删除、删除通知）
├── llm/               共用的能力：模型网关、embedding、重排（不动）
├── rag/               共用的纯算法：解析、切分、排序、组装（不动）
└── modules/
    ├── auth/              登录、会话、令牌、注销账号
    ├── profile/           昵称、头像
    ├── settings/          用户设置、用谁的 key、额度、用量
    ├── knowledge_bases/
    ├── documents/         上传、文档、索引任务队列（jobs/），从原文算出来的「索引数据」（index/），检索（retrieval.py）
    ├── ask/               问答、历史
    └── learn/             学习的一轮、总览、报告、语音校对，以及 LangGraph 的图
```

以后补齐顺序里要加的工具层放进 `modules/tools/`，智能体放进 `modules/ask/agent/`，MCP 入口放在接线层 `app/mcp/`（原因见智能体式检索的设计稿第四节）。

每个模块内部按需要分文件，最常见的形状：

```text
modules/knowledge_bases/
├── api.py             这个模块对外公开的函数（别的模块只能用这里列出的）
├── router.py          路由
├── service.py         业务
├── repository.py      数据库
└── schemas.py         这个模块的请求 / 响应模型（从 models.py 拆出来）
```

文件多的模块（学习、文档）用子目录代替单个文件，比如 `services/`、`repositories/`、`graph/`。

---

## 三、每个文件搬到哪

### `core/`

| 现在 | 搬到 |
|---|---|
| `config.py`、`db.py`、`errors.py`、`logs.py`、`crypto.py`、`faults.py` | `core/` 下同名 |
| `deps.py` | 留在 `app/`（接线层：它要用 auth 的令牌和短信，放进 core 会让 core 依赖业务模块） |
| `repositories/__init__.py`（`ensure_all_indexes`） | `app/indexes.py`（接线层：要知道每个模块的集合） |
| `repositories/soft_delete.py` | `core/soft_delete.py`（知识库、文档、任务、问答历史共用） |
| `models.py` 里的响应外壳（`Resp`、`ok`、`Page`、`ErrorBody`、`ErrorResponse` 等） | `core/schemas.py` |
| `models.py` 里各功能的模型 | 拆到各模块的 `schemas.py` |

### `modules/documents/jobs/`

| 现在 | 搬到 |
|---|---|
| `repositories/jobs.py` | `modules/documents/jobs/repository.py` |
| `services/worker.py` | `modules/documents/jobs/worker.py`（现在只有索引一种任务，「任务类型 → 处理函数」的登记表直接指向 `index_document`） |

### `modules/auth/`

| 现在 | 搬到 |
|---|---|
| `routers/auth.py`、`routers/sessions.py` | `router.py`（两组路由放一个文件，或者拆成 `router_auth.py`、`router_sessions.py`） |
| `services/auth.py`、`services/sessions.py`、`services/account.py` | `services/` 下同名 |
| `repositories/users.py`、`accounts.py`、`refresh_tokens.py`、`sign_in_codes.py`、`user_data.py` | `repositories/` 下同名 |
| `apple.py`、`sms.py`、`tokens.py` | 同目录下同名 |
| `services/profile.py` 里的 `signed_in`（用户资料 → 当前用户） | `identity.py`（登录、/me、设置页都用它；原来放在 profile 里，auth 和 profile 会互相引用） |

### `modules/profile/`

| 现在 | 搬到 |
|---|---|
| `routers/profile.py`、`services/profile.py`、`repositories/avatars.py` | `router.py`、`service.py`、`repository.py` |

### `modules/settings/`

| 现在 | 搬到 |
|---|---|
| `routers/settings.py` | `router.py` |
| `services/user_settings.py`、`services/llm_access.py` | `service.py`、`llm_access.py` |
| `repositories/user_settings.py`、`quota.py`、`llm_usage.py` | `repositories/` 下同名 |

### `modules/knowledge_bases/`

| 现在 | 搬到 |
|---|---|
| `routers/`、`services/`、`repositories/` 下的 `knowledge_bases.py` | `router.py`、`service.py`、`repository.py` |

### `modules/documents/`

| 现在 | 搬到 |
|---|---|
| `routers/documents.py`、`services/documents.py`、`repositories/documents.py` | `router.py`、`service.py`、`repository.py` |
| `services/indexing.py`、`index_data.py`、`sectioning.py`、`suggestions.py` | `index/` 下同名（索引任务和它产出的派生数据）；2026-11-25 再收进 `index/services/`，`index_data.py` 改名 `cleanup.py`（见第八节） |
| `repositories/texts.py`、`chunks.py`、`sections.py`、`suggestions.py` | `index/repositories/` 下同名 |

### `modules/ask/`

| 现在 | 搬到 |
|---|---|
| `routers/ask.py`、`services/ask.py`、`repositories/ask_history.py` | `router.py`、`service.py`、`repository.py` |
| `services/stream_pace.py` | 同目录下同名 |
| `services/retriever.py` | 归 documents：`modules/documents/services/retrieval.py`（检索读的全是 documents 的数据，放在 ask 里两边会互相引用） |

### `modules/learn/`

| 现在 | 搬到 |
|---|---|
| `routers/learn.py` | `router.py` |
| `services/learn.py`、`learn_overview.py`、`learn_report.py`、`learn_view.py`、`dictation.py` | `services/` 下：`round.py`、`overview.py`、`report.py`、`view.py`、`dictation.py` |
| `repositories/learn_rounds.py`、`learn_answers.py`、`learn_reports.py`、`learn_preferences.py` | `repositories/` 下：`rounds.py`、`answers.py`、`reports.py`、`preferences.py` |
| `learn/` 整个包（`graph.py`、`nodes.py`、`adaptive.py`、`state.py`、`tutor.py` …） | `graph/` 下同名 |

---

## 四、跨模块的规则

拆成模块后，最难的是「好几个模块都要用的数据」。规则：

1. **每份数据只归一个模块**。它的集合只有这个模块的 `repository` 能读写。
2. **别的模块只能调用它公开的函数**（写在模块的 `api.py` 里）和接口数据结构（`schemas.py`），不能直接 import 它的 `repository` / `service`。
3. **依赖方向只能往下**：接线（`main` / `deps` / `indexes`）→ `modules/*` → `llm/`、`rag/` → `core/`；反过来不行。

几个具体的归属：

- **块、规范文本、章节、建议问题**：都是从原文算出来的「索引数据」，归 `documents`。
  - 问答要检索：检索本身也归 `documents`（`retrieval.py`），`ask` 调用 `documents/api.py` 的 `retrieve`。
  - 学习要按章节取原文：同样调用 `documents` 公开的函数。
  - Ask 标签显示建议问题：`ask` 的路由调用 `documents` 公开的「取建议问题」。
- **用谁的 key、额度、用量**：归 `settings`。问答、学习、索引都调用它公开的 `acquire`、`refund`、记用量。
- **删除时的连带清理：用「通知」**（`core/cleanup.py`）。
  - 问题：删知识库要连带删文档、学习记录、问答历史；删文档要连带删学习记录。如果知识库模块直接调用这些模块，而文档模块平时又要用知识库模块的权限检查，就互相引用了。
  - 做法：被删的一方只发通知（「知识库要删了」「这些文档删掉了」），不知道谁要跟着删；每个模块在自己的 `api.py` 写一个 `delete_for_kb` / `delete_for_docs`，在 `main.py` 登记。依赖只剩一个方向：各模块 → core。
  - 登记顺序和原来的删除顺序一样：文档（连同索引数据）→ 学习数据 → 问答历史；知识库本身最后删。每个处理函数都能重复执行（中途崩了用户再点一次）。
- **注销账号**：没有拆。`auth/repositories/user_data.py` 继续集中写着「哪些集合怎么删」，测试检查每个集合都登记过；拆到各模块以后反而看不出有没有漏。

模块之间互相调用难免，**但不能循环**：A 调 B、B 又调 A 时，把共用的那部分挪到被调用的一方，或者改成通知。

规则 2、3 由 `import-linter` 检查：`uv run lint-imports`，规则在 `services/api/pyproject.toml`，CI 里也跑。登记过的例外（每条都在配置里写了原因）：

- `auth/repositories/user_data.py` 可以引用所有模块的存储层：注销要知道每个集合的名字。
- `users` 集合一份文档三个模块共用（auth 管登录字段，profile 管昵称头像，settings 管模型设置），集合归 auth，profile 和 settings 直接读写自己那几个字段。拆成三个集合要做数据迁移，收益不大。
- 各模块的 `router` 可以用 `app/deps.py`：路由用接线层提供的依赖（`Db`、`CurrentUser`）是 FastAPI 的正常写法。
- `core/config.py` 引用 `llm/providers.py`（启动时检查服务商写对了没有），`core/faults.py` 引用 `llm/types.py`（伪造模型的流式输出）：两个都是不依赖任何东西的纯数据文件。

---

## 五、怎么搬

1. **建目录，`git mv` 挪文件**：保留文件历史。
2. **用脚本改 import**：按第三节的对照表，把 `app.services.ask` 这类旧路径统一换成新路径；测试文件一起改。
3. **拆 `models.py`**：外壳进 `core/schemas.py`，其余按模块拆。模型的类名不变，所以生成的接口类型（`pnpm gen:api`）不会变，前端不受影响。
4. **理清循环引用**：拆开后才会暴露出来，按第四节的规则调整。
5. **跑全部检查**：`ruff`、`mypy`、`pytest`、`lint-imports`、`pnpm gen:api`（应该没有差异）、e2e。纯搬家，测试全过就说明没搬坏。
6. **改文档**：`codemap.md`、`backend-map.md`、`learn-loop.md`、`backend.md` 里的代码路径；日志 `dayNN.md` 和代码注释里提到的路径也跟着改。改完用脚本检查一遍有没有残留的旧路径。

结果（2026-11-24）：pytest 431 个全过；ruff、mypy、lint-imports 通过；`pnpm gen:api` 没有差异；临时端口启动服务，`/health/ready` 返回 200。文档和代码注释里的旧路径已全部换掉（`eval/corpus/` 是评测语料的快照，不改）。

---

## 六、定下来的和最初设想不一样的

讨论时的四个问题：规则「每份数据只归一个模块，别人只调用公开函数」—— 可以；`models.py` —— 一起拆；`import-linter` —— 加，CI 里跑；时间 —— 马上做。

搬的过程中改了的：

1. **公开函数写在 `api.py`，不写在 `__init__.py`**：`__init__.py` 在 import 子模块时一定会先执行，在里面 import 自己的 service 很容易形成循环引用；单独一个文件也更显眼。
2. **`deps.py` 不进 `core/`**：它要用 auth 的令牌校验，core 不能依赖业务模块。放在 `app/`，和 `main.py` 一样算接线层。
3. **任务队列不单独成 `jobs/`，归 documents**：现在只有索引一种任务，worker 要调 documents 的 `index_document`，单独放反而多一层跨模块引用。以后有第二种任务再提出来。
4. **检索归 documents，不归 ask**：它读的全是文档的块和原文，学习链路也要按章节取原文；放在 ask 里，ask 和 documents 会互相引用。
5. **`signed_in` 从 profile 挪到 auth 的 `identity.py`**：登录和 /me 都要用它，原来 auth 引用 profile、profile 又引用 auth 的存储层，形成了循环。
6. **删除时的连带清理用通知**，不是模块之间直接调用（见第四节）。
7. **注销账号的集合清单不拆**（见第四节）。

---

## 七、教训

- **规则要能自动检查**：只写在文档里的规则，过几周就会被新代码悄悄破坏。import-linter 会读一遍所有 import，画出模块之间的依赖图，再对照规则；「模块独立」这条规则连「A 经过 C 间接引用到 B」这种间接链也会查出来。我们故意写了一个违规的 import 试过，它确实能拦住。
- **大规模搬家用脚本改 import，不手改**：用 Python 的 `ast` 找出所有 import 语句再按对照表重写，`git mv` 保留文件历史。脚本自己也会漏，比如 `# noqa` 注释丢了、跟在 `&&` 后面的步骤因为前一步失败被跳过，所以每一步之后都要跑测试。
- **只排序 import，不重排整个文件**：`ruff check --select I --fix` 只动 import 的顺序；`ruff format` 会重排手写的注释。
- **文档里的路径也要跟着改**：搬完后按对照表把文档、注释里的旧路径全部换掉，再用 grep 确认没有残留。

---

## 八、后续：模块内部也分层（2026-11-25）

**问题**：规则 2、3 只管模块之间，模块里面怎么放没人管，各模块就长成了两三种样子。`auth`、`learn`、`settings` 用 `services/` + `repositories/` 目录；`agenda`、`memory` 平铺单文件；`documents/index/` 有 `repositories/` 目录，业务文件（`indexing.py`、`sectioning.py`、`suggestions.py`、`index_data.py`）却平铺在外面，看文件名分不出谁是哪一层，`suggestions.py` 还和 `repositories/suggestions.py` 同名。

**比过的三种做法**：

- 整个模块按层分目录（和 `auth` / `learn` 一样）：全项目一种写法，但 `documents` 最大，「索引」「拍照」这些子领域会被拆散。
- 按子领域分目录，子目录里统一按层放：改动小，子领域还在一起。**选了这个**。
- 都不挪，只加检查规则：规则能拦住新的违规，但现有的命名照样看不懂。

**做了什么**：

1. `documents/index/` 下的四个业务文件收进 `index/services/`；`index_data.py` 改名 `cleanup.py`（里面只有「统一删除派生数据」一个函数）。
   `documents` 顶层也一样：`service.py` → `services/documents.py`，`retrieval.py` → `services/retrieval.py`，`repository.py` → `repositories/documents.py`，`blobs.py` → `repositories/blobs.py`（它读写原文件，是数据层，不是工具函数）。
   顶层只留入口：`router.py`、`api.py`、`schemas.py`（`main.py` 从这里挂路由，规则 3 按 `app.modules.*.api` / `.schemas` 放行，位置不能动）。
2. 加规则 4（`pyproject.toml` 第三个合约）：每个模块（以及 `documents/index`、`photos`、`jobs`，`learn/exams`、`review` 这些子目录）内部从上到下 `router` → `api` → `service(s)` → `repository / repositories`，下层不能 import 上层。层名都是可选的，模块没有某一层也行；不在这几层里的文件（LLM 适配、纯函数、`learn/graph`）不受约束。`jobs/worker.py`（后台循环）也算业务层。
3. 故意让一个 repository 去 import service，确认规则能拦住。

**规则一加就查出来的**：`ask`、`learn` 和 `memory` 互相依赖。问答和辅导取记忆放进提示词（调 `memory.api`），记忆的后台整理又要读提问和作答（调 `ask.api`、`learn.api`）。规则 3 放行所有对 `api.py` 的引用，所以一直没被发现；规则 4 顺着依赖链看成了「`ask.service` 用了 `ask.api`」。这次只把这两处登记成例外，没改设计。拆开的做法：接线层（`main.py`）把「读提问」「读作答」两个函数交给 `memory`，`memory` 不再自己 import `ask`、`learn`。

结果：pytest 568 个全过；ruff、mypy、lint-imports（3 个合约）通过；`pnpm gen:api` 重新生成（只有一处描述里的路径变了）。

**第二轮：把放法定成一条约定，其余模块照着收**

`documents` 收完后再看全局，还有几处一样的问题：`settings/llm_access.py`、`ask/conversation.py` 明明是业务逻辑却平铺在根目录；`auth` 根目录有 `sms.py`、`apple.py`（对接外部服务）、`tokens.py`（纯函数）、`identity.py`（业务），看名字分不出层，也不在任何一层里。定下的约定：

- 根目录只放入口：`router`、`api`、`schemas`。
- 每一层自己决定：一个文件就平铺（`service.py`），多个就用目录（`services/`）。所以 `memory`、`graph`、`agenda` 这类小模块不动。
- 纯函数放在用它的那一层旁边（`tokens.py`、`stream_pace.py` 进 `services/`）。
- 新增 `clients/`：调外部服务（短信、Apple 验签），和 `repositories/`（读写数据库）同在最下层。

挪动：`settings/{service,llm_access}.py` → `settings/services/{settings,llm_access}.py`；`ask/{service,conversation,stream_pace}.py` → `ask/services/{ask,conversation,stream_pace}.py`；`auth/{identity,tokens}.py` → `auth/services/`；`auth/{sms,apple}.py` → `auth/clients/`。

规则三的 `containers` 是手写清单，新加的 `graph`、`learn/coding` 已经漏登记了一次。加了 `tests/test_import_contracts.py`：扫一遍 `app/modules/`，每个业务模块都要在规则二里，每个放着某一层文件的目录都要在规则三里；故意加一个没登记的模块，两个测试都失败。

结果：pytest 570 个全过；ruff、mypy、lint-imports 通过；`pnpm gen:api` 重新生成。

**第三轮：拆循环、改撞名、拆大文件**

- **拆掉 `ask`、`learn` ↔ `memory` 的循环**：照删除通知（`core/cleanup.py`）的做法，`memory` 留一个登记口 `use_activity(Activity(...))`，`main.py` 启动时把「读作答」「读提问」和「最近有动静的人」四个函数交给它，和删除通知的登记写在一起。`memory` 不再 import `ask`、`learn`，规则四的两条例外删掉，三条规则现在没有任何例外。忘了登记时整理会直接报错（`RuntimeError`），不会悄悄什么都不读。
- **「graph」撞名**：一个词原来指三样东西。`learn/graph/` 和 `ask/agent/graph.py` 都是 LangGraph 的图（同一个概念），不动；知识图谱是另一回事，改名为 `modules/knowledge_graph/`（和接口里的类名 `KnowledgeGraph` 一致），智能体工具 `tools/graph.py` → `tools/knowledge_graph.py`。接口路径和 OpenAPI 不变。
- **拆大文件**（都是按「内容是否一起变」拆，对外的名字和接口不变）：
  - `ask/services/ask.py`（490 → 397 行）：提示词和模型参数（`SYSTEM_PROMPT`、`build_user_message`、`build_system_prompt`、`generation_options`）→ `prompt.py`，评测也从这里拿；问答历史 → `history.py`。剩下的是一次回答的流程。
  - `learn/services/round.py`（491 → 310 行）：装配（`Learning`、建图、用谁的 key、记用量、调用上限）→ `round_setup.py`；自适应模式的后台准备 → `round_prepare.py`。剩下开一轮、交答案、读状态。
  - `learn/schemas.py`（491 → 284 行）：按样卷出题、复习、编程题的模型各回各的子目录（`exams/`、`review/`、`coding/` 的 `schemas.py`），只在 `learn` 内部用，不影响别的模块。

结果：pytest 570 个全过；ruff、mypy、lint-imports（3 个合约，0 条例外）通过；导出的 OpenAPI 和改之前逐字节相同，不用重新 `pnpm gen:api`。

**第四轮：`learn` 的四个子领域对齐，再收几处尾巴**

- **一轮练习收进 `learn/rounds/`**：原来出卷、复习、编程题各有子目录，最核心的「一轮练习」反而散在 `learn/services/`（`round.py`、`round_setup.py`、`round_prepare.py` 三个同名前缀的文件就是信号）。现在 `rounds/` 有自己的 `router.py`、`schemas.py` 和 `services/{round,setup,prepare,view,dictation}.py`。留在 `learn/` 根下的是几个子领域共用的：总览和学习报告、`repositories/`（作答、轮次几个集合）、`graph/`（总览取原文、算掌握程度也用它的 `passages` / `progress`）。
- **路由按子领域拆**：`learn/router.py`（394 行）原来装着全部接口。现在四个子目录各写自己的 `router.py`，`learn/router.py` 只留总览 / 章节 / 偏好 / 报告，再用 `include_router` 把子目录的挂进来。「只给 App 用户」这道门加在 `learn/router.py` 上，`include_router` 会把它带给挂进来的每个接口，`main.py` 不用改。规则一、二里「router 可以用 `app.deps`」原来只写了 `app.modules.*.router`，加了一条 `app.modules.*.*.router`。接口路径和数据结构不变，只是 OpenAPI 里接口的先后顺序变了，重新 `pnpm gen:api`。
- **再拆两个大文件**（拆出去的都是纯函数和常量）：
  - `knowledge_graph/service.py`（365 → 260 行）：两段提示词 → `prompts.py`；分批和合并抽取结果 → `merge.py`。
  - `learn/exams/service.py`（395 → 311 行）：交卷时挑简答题、逐题算分 → `grading.py` 的 `short_answer_items`、`score_paper`（和客观题判分放一起）；挑原文、出处 → `material.py`。
- **名字**：`ask/services/ask.py` 把 `documents.api` 导入了两次（`doc_repo` 和 `retriever`），读的人会以为是两样东西；另几处把别的模块的 `api` 叫成 `doc_repo` / `kb_repo`，像是直接读写人家的数据库。统一改成模块名（`documents`、`knowledge_bases`；`overview.py` 里已有同名的局部变量，叫 `documents_api`）。

结果：pytest 570 个全过；ruff（按 CI 的方式对整个后端跑）、mypy、lint-imports（3 个合约，0 条例外）通过；`pnpm gen:api` 重新生成后前端类型检查通过。
