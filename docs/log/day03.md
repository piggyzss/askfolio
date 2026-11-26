# Day 03 · 前后端类型契约 + 两条链路搬到线上

> 先读 [`docs/architecture.md`](../architecture.md)，再读这篇。
> 日期：2026-10-26 ｜ 阶段 A ｜ 加厚第 2 层，然后全部上线
> 开发内容：从 OpenAPI 生成前端类型（代码 Day 2 已完成）、前后端部署上线（Vercel + Railway + MongoDB Atlas）
> 学习重点：契约只有一个来源 —— 后端代码改了，前端在编译时就报错

---

## 今天在全景里的位置

```
链路 A · 写入   建库 ✅ → 上传 ✅ → 解析 ✅（最简）→ 切分 ❌ → 嵌入 ❌ → 存储 ✅
链路 B · 读取   提问 ❌ → 检索 ❌ → 重排 ❌ → 组装上下文 ❌ → LLM 生成 ❌ → 流式返回 ❌
横切            【🟡前后端类型契约】（第 2 层）  ·  【🟡全部上线】（Vercel + Railway + Atlas）
```

今天两条链路都没有新增步骤：加厚的是第 2 层（类型从 OpenAPI 生成），然后把已经跑通的部分全部搬到线上。

---

## 第一部分 · 从 OpenAPI 生成前端类型

这部分代码在 Day 2 已经写好，今天专门消化。

先理解：OpenAPI 是一份接口说明书的标准格式，FastAPI 是一个会自动写出这份说明书的 Python 框架。

### 1.1 要解决的问题

Day 1 的时候，同一份数据形状写了两遍：后端一份 Pydantic 模型（现在放在各模块的 `schemas.py`），前端 `lib/api.ts` 里一份手写的 TS 类型。
两边靠人工保持一致，迟早会对不上：

- 后端把 `name` 改名为 `title`，前端类型没跟着改。
- TypeScript 不会报错 —— 它只认前端自己手写的那份类型。
- 直到运行时，页面上显示 `undefined` 才发现。

这在本项目里真的发生过：手写时期的 `Document` 类型漏掉了 `owner_id`。

**目标：类型只在后端写一遍，前端的类型从后端自动生成。**

### 1.2 整条流水线

```
① 后端 Pydantic 模型 + 路由          你手写的，唯一的来源
        │  FastAPI 读取这些定义
        ▼
② apps/web/src/lib/api/openapi.json          接口说明书，机器生成
        │  openapi-typescript 翻译成 TS
        ▼
③ apps/web/src/lib/api/api-types.ts          TS 类型，机器生成，不要手改
        │  openapi-fetch 使用这些类型
        ▼
④ apps/web/src/lib/api/client.ts                发请求：URL、参数、请求体、响应全部有类型检查
```

② 和 ③ 由一条命令生成：在 `apps/web/` 下运行 `pnpm gen:api`。它做两件事：

1. 运行后端的 `scripts/export_openapi.py`，把 `app.openapi()` 的输出写进 `openapi.json`。
   这个脚本只读路由和模型的定义，**不用启动后端，也不连数据库**。
2. 运行 `openapi-typescript`，把 `openapi.json` 翻译成 `api-types.ts`。

### 1.3 跟着一个模型看三种形态

以「创建知识库」的请求体为例：

```python
# ① 后端 knowledge_bases/schemas.py —— 手写
class KnowledgeBaseCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=500)
```

```json
// ② openapi.json —— FastAPI 生成，与语言无关的标准格式
"KnowledgeBaseCreate": {
  "properties": {
    "name": { "type": "string", "minLength": 1, "maxLength": 80 },
    "description": { "type": "string", "maxLength": 500, "default": "" }
  },
  "required": ["name"]
}
```

```ts
// ③ api-types.ts —— openapi-typescript 生成
KnowledgeBaseCreate: {
  name: string;
  description: string;
};
```

除了数据形状，**每个接口**也会生成类型：路径、方法、请求体，以及每种状态码返回什么。
例如 `POST /knowledge-bases` 的请求体是 `KnowledgeBaseCreate`，返回 201 时是 `KnowledgeBase`，返回 401 时是 `ErrorResponse`。

### 1.4 前端怎么用上这些类型：openapi-fetch

光有类型不够，发请求的代码得**真正用上**它们。`openapi-fetch` 就是一个「认识 `api-types.ts` 的 fetch」：

api.ts
```ts
// api.ts —— 使用
import type { paths } from "./api-types";

const client = createClient<paths>({ baseUrl: API_URL, headers: { "X-User-Id": DEMO_USER_ID } });

client.POST("/knowledge-bases", { body: { name, description } });
```

| 写错了什么 | 结果 |
|---|---|
| 路径写成 `"/knowledge-base"`（少了 s） | 编译报错：没有这个接口 |
| body 写成 `{ title: "..." }` | 编译报错：`KnowledgeBaseCreate` 里没有 `title` |
| body 漏了 `name` | 编译报错：`name` 是必填的 |
| 读 `data.nmae`（拼错） | 编译报错：`KnowledgeBase` 里没有 `nmae` |

页面需要的类型也直接从生成的文件里取，不再手写：

```ts
export type KnowledgeBase = components["schemas"]["KnowledgeBase"];
export type Document = components["schemas"]["Document"];
```

### 1.5 日常工作流：后端改了字段会怎样

```
1. 改后端 knowledge_bases/schemas.py：name → title
2. pnpm gen:api            → api-types.ts 里的 name 变成 title
3. 前端所有用到 kb.name 的地方立刻编译报错，逐个指出要改的位置
```

**问题从「运行时页面出现 undefined」，提前到了「编译时报错，并告诉你改哪里」。**

### 1.6 错误响应也要进契约

FastAPI 默认只把**成功响应**和 422 写进 OpenAPI。404、413、415 是 `main.py` 的异常处理器在运行时翻译出来的，
FastAPI 从代码上看不出来，所以一开始生成的类型里**没有**这些状态码。

解决办法是在路由上用 `responses=` 显式声明（见 `documents/router.py`）：

```python
router = APIRouter(
    responses={
        401: {"model": ErrorResponse, "description": "缺少 X-User-Id"},
        404: {"model": ErrorResponse, "description": "不存在，或不属于当前用户"},
    },
)
```

声明之后，这些错误的响应形状也进入了契约，前端处理错误时同样有类型。
（当时的形状是 `{"detail": "..."}`，后来统一成了带错误码的 `{"error": {...}}`，见 [`errors.md`](../learning/backend/errors.md)。）

### 1.7 两个注意点

- **`openapi.json` 和 `api-types.ts` 不要手改**：下次 `pnpm gen:api` 就会被覆盖。要改类型，去改后端模型再重新生成。
- **生成器不是万能的**：文件上传在 OpenAPI 里被描述成字符串（`format: binary`），生成的类型是 `string`，
  但前端手里是 `File`。所以 `uploadDocument` 里要做一次类型断言，再手动把文件放进 `FormData`。
  这是唯一需要绕过类型的地方。

### 1.8 和 GraphQL 对照

| GraphQL | 本项目 |
|---|---|
| Schema（SDL） | `openapi.json` |
| graphql-codegen | `openapi-typescript` |
| 生成的 TS 类型 | `api-types.ts` |
| Apollo / urql 等带类型的客户端 | `openapi-fetch` |

区别：这里的「Schema」不是手写的，而是 FastAPI 从 Python 代码**自动导出**的，所以后端代码就是唯一来源。

---

## 第二部分 · 线上部署 - 流程

### 2.1 线上长什么样

一次请求实际走过的路是这样的：
```js
浏览器打开 Vercel 上的网页
  → Next.js 在 Vercel 的服务器上，带着密钥去调 Railway 上的 FastAPI
    → FastAPI 读写 MongoDB Atlas
    → 同一个 Railway 进程里的 worker 也在读 Atlas 里的 jobs，做解析
```

几个概念：
1. FastAPI：是跑在上面的那份后端 Python 程序，负责接请求、校验数据、读写数据库。
2. Railway：托管平台，负责在云上把这份 FastAPI 跑起来并给它一个公网地址
3. MongoDB：数据库软件，用集合和文档存知识库、文件和任务
3. Atlas：MongoDB 的官方托管服务，负责在云上把这份数据库跑起来并给你连接串

```
浏览器
  │ HTTPS
  ▼
Vercel ─────────── Next.js（展示层 + 传输层）
  │ HTTPS           环境变量：ASKFOLIO_API_URL、ASKFOLIO_INTERNAL_API_KEY
  │ 请求头：X-User-Id + X-Internal-Key
  ▼
Railway ────────── FastAPI + 进程内 worker（接口层 + 领域层）
  │ mongodb+srv://  环境变量：ASKFOLIO_MONGO_URL、ASKFOLIO_INTERNAL_API_KEY、ASKFOLIO_SENTRY_DSN …
  ▼
MongoDB Atlas ──── 存储层

Sentry ◀────────── FastAPI 的未处理异常、worker 循环的错误
```

和本地相比，**结构一点没变**：还是那五层、那两次 HTTP。变的只有三件事：
每一跳之间隔着公网、每个组件的地址和密钥从环境变量来、出了问题你看不到终端了。
今天的知识点全部围绕这三件事。

### 2.2 上线前改了哪些代码，为什么

**本地已验证过**：

- `docker build` 出镜像，带密钥运行：不带密钥 → 401，带对 → 200，进程用户是 `askfolio` 而不是 root
- `docker stop`：1 秒内日志出现 `Application shutdown complete`，说明 SIGTERM 到达了 uvicorn，走了 lifespan 关闭流程
- `next build` 时注入一个特征值当密钥，在浏览器会下载的 `.next/static/` 里搜索：**0 个文件**含有它

### 2.3 服务间密钥：为什么 X-User-Id 不能直接上公网

Day 1 的 `X-User-Id` 是「认证的替身」—— 后端无条件相信这个头。本地只有你自己，没问题。
上了公网，Railway 的地址是公开的：

```bash
curl https://askfolio-api-xxx.up.railway.app/knowledge-bases -H "X-User-Id: 别人的id"
# → 别人的全部知识库。Day 1 写的所有数据隔离代码都白写了
```

解法利用了 Day 1 就有的结构：**浏览器从不直接调 FastAPI**，所有请求都经过 Next.js 服务端（BFF）。
所以只要 FastAPI 只信任 Next.js，`X-User-Id` 就只能由 Next.js 来填：

```
浏览器 ──✗──▶ FastAPI                     没有密钥 → 401
浏览器 ──▶ Next.js ──(带密钥)──▶ FastAPI   ✓
```

密钥只存在两个地方：Vercel 的环境变量、Railway 的环境变量。它没有 `NEXT_PUBLIC_` 前缀，
不会进入浏览器代码（上面实测过）。

**这仍然不是用户鉴权。** 它只保证「请求来自我们自己的 Next.js」，不保证「Next.js 背后是谁」——
现在所有访问者都是 `demo-user`。真正的登录（JWT / 会话）以后只改 `get_current_user_id` 一个函数。

**两个细节**：
- 比较密钥用 `secrets.compare_digest` 而不是 `==`。`==` 在第一个不同的字符就返回，
  攻击者能从响应时间的微小差异逐字符猜出密钥（时序攻击）。
- `/health` 和 `/health/ready` 不需要密钥 —— 平台的健康检查不会带它。

### 2.4 环境变量：代码里不出现任何地址和密钥

12-Factor 的原则之一：**配置和代码分离**。同一份代码（同一个镜像），靠环境变量区分本地 / 线上。

| 变量 | 设在哪 | 线上取值 | 说明 |
|---|---|---|---|
| `ASKFOLIO_MONGO_URL` | Railway | Atlas 的 `mongodb+srv://...` | **密钥**，含数据库密码 |
| `ASKFOLIO_DB_NAME` | Railway | `askfolio` | |
| `ASKFOLIO_INTERNAL_API_KEY` | Railway **和** Vercel | `openssl rand -hex 32` 生成 | **密钥**，两边必须完全一致 |
| `ASKFOLIO_CORS_ORIGINS` | Railway | `[]` | 见 2.6 |
| `ASKFOLIO_MAX_UPLOAD_BYTES` | Railway | `4000000` | 见 2.8 |
| `ASKFOLIO_SENTRY_DSN` | Railway | Sentry 项目的 DSN | 可选 |
| `ASKFOLIO_ENVIRONMENT` | Railway | `production` | Sentry 里区分环境 |
| `ASKFOLIO_API_URL` | Vercel | Railway 的公网域名，`https://` 开头 | |

完整清单和注释在两个 `.env.example` 里。

**为什么前端变量都没有 `NEXT_PUBLIC_` 前缀？** 带这个前缀的变量会在构建时被**写死进浏览器代码**，
任何人打开开发者工具都能看到。我们的两个变量只在服务端用，所以不带。
**判断标准**：浏览器需要知道它吗？不需要就不带。

**一个容易踩的坑**：在 Vercel 上改了环境变量，**要重新部署才生效**（Redeploy）。

### 2.5 健康检查：liveness 和 readiness

|                 | `/health`（liveness，存活） | `/health/ready`（readiness，就绪） |
|-----------------|---------------------------|-----------------------------------|
| 回答的问题        | 进程还活着吗？              | 能真正干活吗？（数据库连得上吗）        |
| 检查内容         | 什么都不碰，直接返回 ok       | `ping` 一次 MongoDB                |
| 失败时平台该做什么 | **重启**进程                | **别把流量切过来**                  |

Railway 部署新版本时，会反复请求 `railway.json` 里配置的 `/health/ready`，

返回 200 之后才把流量从旧版本切到新版本。如果部署失败，旧版本继续服务，用户无感知，
这就是「零停机部署」的前提：**不健康的新版本永远不会接到流量**。

### 2.6 多实例 = 多个 worker

**worker 有几个？代码里找不到这个数字**，因为它不由代码决定：每个 API 进程启动时，lifespan 运行一次，`create_task` 起一个 `run_forever` 循环。这个循环一次只处理一个任务，做完再领下一个。所以：

**worker 个数 = 同时在跑的 API 进程个数。**

- 现在线上：`Dockerfile` 启动 uvicorn 时没有加 `--workers`（1 个容器里 1 个进程），`railway.json` 没有设置副本数（1 个容器）→ 平时只有 **1 个 worker**。
- 会变多的情况：uvicorn 加 `--workers N`、Railway 加副本、本地开发连的是同一个数据库，以及下面说的部署期间。

所以 `jobs.py` 的设计目标是：**不管有几个 worker，结果都正确**，因此不需要知道具体有几个。

worker 跑在 API 进程里。
Railway 上把实例数（Replicas）调成 2，就有 **2 个 worker 同时在抢任务**。
另外，**每次部署时**，新旧两个版本会有一段时间同时运行 —— 哪怕只有 1 个实例，也会短暂出现 2 个 worker。

这正是 Day 2 那四个机制存在的理由：

| 线上真实场景 | 靠什么扛住 |
|---|---|
| 两个实例同时领同一个任务 | 原子领取（`find_one_and_update`） |
| 部署时旧实例被杀，手上的任务做了一半 | 租约过期 → 新实例重新领取 |
| 旧实例卡住后又醒来，想写结果 | 围栏令牌（`attempts`） |
| 新实例重跑了旧实例做过的一半 | handler 幂等 |

Day 2 的测试是在一台机器上**模拟**这些场景，今天它们成了**每次部署都会发生**的日常。

**什么时候该把 worker 拆成独立服务？** 当索引任务开始吃 CPU（Day 5 解析 PDF）、拖慢 API 响应时。
拆法：同一个镜像部署成两个 Railway 服务，API 服务设 `ASKFOLIO_WORKER_ENABLED=false`，
worker 服务换一个只跑 `run_forever` 的启动命令。今天不拆。



## 第三部分 · 线上部署 - 实施
### 3.1 一步步部署

按 **数据库 → 后端 → 前端** 的顺序：每一步都依赖上一步给出的地址。

#### 第 0 步 · 准备 - GitHub 和密钥

- 代码推到 GitHub（Railway 和 Vercel 都从 GitHub 拉同一份仓库代码来构建）
- 生成服务间密钥，先存在密码管理器里：

```bash
  # 会输出一行 64 位的随机字符
  openssl rand -hex 32
```

它相当于 Next.js 和 FastAPI 之间的接头暗号，变量名是 ASKFOLIO_INTERNAL_API_KEY，主要用在三个地方：
1. 现在：填进 Railway 的 Variables
2. 第 3 步：填进 Vercel 的环境变量，必须是同一个值
3. 验证时：curl 测试要带上它

作用：
- 它要同时交给后面 Railway 和 Vercel 两个平台，两边必须一模一样。
- Railway 上的 FastAPI 会检查每个请求有没有带 X-Internal-Key: 这串，没带或不对就返回 401。
- Vercel 上的 Next.js 每次调后端都会自动带上它，代码在 apps/web/src/lib/api/client.ts 里。
- 浏览器和陌生人都不知道这串值，所以直接访问 Railway 的 API 会被拒绝。

它的值没有任何含义，只要够长、够随机就行，所以用 openssl 随机生成。

#### 第 1 步 · MongoDB Atlas

这是存储层（mongodb://localhost:27017）

1. 注册 [cloud.mongodb.com](https://cloud.mongodb.com)，新建一个 Project（如 `atlas`）
2. **Create Cluster** → 选 **M0（Free）**，区域选离 Railway 近的（Railway 默认在美西，就选 AWS / us-west 附近）
  - 这一步在云上开一台免费的 MongoDB。区域选美西，是为了离 Railway 默认机房近，少一截跨国延迟
3. **Database Access** → 新建数据库用户，密码用自动生成的，权限 `Read and write to any database`
  - 给这台数据库设账号密码。连接串里的密码就是这台库的钥匙
4. **Network Access** → 添加 `0.0.0.0/0`（允许所有 IP）

  > 为什么不只放行 Railway 的 IP？Railway 的出口 IP 不固定，锁死 IP 的话后端会连不上（固定 IP 是付费功能）。
  > 放行全部 IP 后，安全完全依赖数据库密码，所以密码必须是长随机串。这是免费方案下的取舍。



5. **Connect → Drivers** → 复制连接串，形如：
  ```
  mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
  ```
  把 `<user>` 和 `<password>` 换成真实用户名/密码。
  这一整串就是 `ASKFOLIO_MONGO_URL`，是密钥。
  这里面包含了「去哪台机器、用哪个账号、密码是什么」。程序拿到它 `ASKFOLIO_MONGO_URL` 就能连上。

  这串字放进 Railway 的环境变量 ASKFOLIO_MONGO_URL 之后，Railway 上的 FastAPI 和 worker 会使用它

6. （可选）本地验证连得上：

  ```bash
  cd services/api
  ASKFOLIO_MONGO_URL='mongodb+srv://...' uv run python -c \
    "from pymongo import MongoClient; import os; print(MongoClient(os.environ['ASKFOLIO_MONGO_URL']).admin.command('ping'))"
  # 输出 {'ok': 1, ...} 即成功
  ```

#### 第 2 步 · Railway（后端 + worker）

这是接口层加领域层：FastAPI，以及跑在同一个进程里的 worker（对应你本地的 localhost:8000）

1. 注册 [railway.com](https://railway.com)，用 GitHub 登录
2. **New Project** → **Deploy from GitHub repo** → 选这个仓库
3. 进入新建的服务 → **Settings**：

  - **Root Directory**：`/services/api`（monorepo 里后端在子目录）
  构建时站在这个目录里，才能找到 Dockerfile 和 pyproject.toml。

  - **Config-as-code**：如果没自动识别，把配置文件路径设为 `/services/api/railway.json`（Railway 的配置文件路径不跟随 Root Directory，要写完整路径，不写全路径它找不到健康检查该打哪个地址）

  说明：Settings 里两处路径是在告诉它：这个仓库是 monorepo，后端不在根目录。

4. **Variables** → 添加给这个正在跑的进程的环境变量（对照 2.4 的表）：

  ```
    ASKFOLIO_MONGO_URL=mongodb+srv://...
    ASKFOLIO_DB_NAME=askfolio
    ASKFOLIO_INTERNAL_API_KEY=<第 0 步生成的密钥> - FastAPI 用来核对请求是不是自己的 Next.js 发来的
    ASKFOLIO_CORS_ORIGINS=[] - 浏览器不会直接调这个 API，所以不给任何网页开跨域
    ASKFOLIO_MAX_UPLOAD_BYTES=4000000 - 把上传上限压到 Vercel 的 4.5MB 限制之下，太大时由 FastAPI 返回清楚的 413
    ASKFOLIO_ENVIRONMENT=production - 标给以后的 Sentry，区分线上和本地
  ```

  **不要设 `PORT`**，Railway 自己分配端口。

5. **Settings → Networking → Generate Domain**，得到 `https://xxx.up.railway.app`
  Generate Domain 之后，这个服务才有公网地址 https://xxx.up.railway.app。这就是下一步要交给 Vercel 的 ASKFOLIO_API_URL。
  new-project-production-b62a.up.railway.app

6. 等部署完成（Deployments 里状态变成 Active），验证：
  部署时 Railway 会反复请求 /health/ready。这个接口会 ping 一次 Atlas。返回 200 才把流量切到新版本；数据库地址写错就一直不通过，旧版本继续服务。

  ```bash
    API=https://xxx.up.railway.app
    curl $API/health/ready                                    # {"status":"ok"}
    curl -i $API/knowledge-bases -H "X-User-Id: demo-user"    # 401 —— 密钥生效了
    curl $API/knowledge-bases -H "X-User-Id: demo-user" -H "X-Internal-Key: <密钥>"   # {"items":[],"total":0}
  ```

   **第二条必须是 401。** 如果是 200，说明 `ASKFOLIO_INTERNAL_API_KEY` 没设上，这时 API 对公网完全敞开。

#### 第 3 步 · Vercel（前端）

这是展示层加传输层：Next.js（对应你本地的 localhost:3001）

1. 注册 [vercel.com](https://vercel.com)，用 GitHub 登录
2. **Add New → Project** → 导入同一个仓库
3. **Root Directory** 选 `apps/web`。Vercel 就只构建前端，并认出它是 Next.js
4. **Environment Variables**：

   ```
   ASKFOLIO_API_URL=https://xxx.up.railway.app  （第 2 步的域名，不要带结尾的 / - 让 Next.js 知道 FastAPI 在哪）
   ASKFOLIO_INTERNAL_API_KEY=<同一个密钥>  （Next.js 转发请求时放进 X-Internal-Key。必须和第 2 步那串相同）
   ```

5. **Deploy**，得到 `https://xxx.vercel.app`
这就是最终提供给用户访问的地址。

#### 第 4 步 · 端到端冒烟测试

打开 Vercel 地址，走一遍链路 A：

1. 建知识库：浏览器 → Vercel 上的 Next.js → Railway 上的 FastAPI → Atlas 里出现 knowledge_bases → 列表出现。
2. 点进去，上传一个 `.md` → 「排队中」→ 几秒后「已就绪」（说明 Railway 上的 worker 在跑）
FastAPI 把任务写进 jobs，同一个 Railway 进程里的 worker 领走并做完。页面一直停在「排队中」，就是 worker 没在跑。
3. 同一个文件再传一次 → 提示「已上传过」
4. 传一个 `.pdf` → 提示不支持的类型

再到 Atlas 的 **Browse Collections** 里看：`askfolio` 库下有 `knowledge_bases`、`documents`、`document_blobs`、`jobs` 四个集合，
`jobs` 里那条任务的 `status` 是 `succeeded`。**从页面一路追到了数据库。**

#### 第 5 步（可选）· Sentry

Sentry 不参与这条请求链路。它是 FastAPI 的报错收集器：未处理异常、worker 循环的错误，会发到 Sentry 的网页上。本地这些本来印在终端里，线上没有终端。

1. 注册 [sentry.io](https://sentry.io)，新建项目，平台选 **FastAPI**，复制 DSN
2. Railway 上添加 `ASKFOLIO_SENTRY_DSN=<DSN>`，等它自动重新部署
3. 验证：把 `ASKFOLIO_MONGO_URL` 临时改错一个字符，观察：
   - 新版本部署**失败**（readiness 一直不通过），**旧版本继续服务**，Vercel 页面照常能用 —— 2.5 节的零停机
   - Railway 的部署日志里有连接错误
   - 改回来，重新部署

前端的 Sentry 接入（`npx @sentry/wizard@latest -i nextjs`）会生成一批配置文件，今天先不做。

### 3.2 线上排查流程

本地出错看终端；线上出错，按**请求经过的顺序**从外往里查，每一步只回答一个问题：

| 顺序 | 查什么 | 怎么查 | 说明问题出在 |
|---|---|---|---|
| 1 | 页面报什么错？ | 浏览器页面 / 开发者工具 Network | 展示层 |
| 2 | Next.js 服务端报什么错？ | Vercel → 项目 → **Logs** | 传输层（地址、密钥） |
| 3 | 后端还活着吗？ | `curl $API/health` | 进程 |
| 4 | 后端能连上数据库吗？ | `curl $API/health/ready` | 存储层 / 网络 |
| 5 | 后端报什么错？ | Railway → 服务 → **Deploy Logs**；Sentry | 接口层 / 领域层 |
| 6 | 数据长什么样？ | Atlas → **Browse Collections** | 存储层 |

**常见故障对照**：

| 现象 | 最可能的原因 |
|---|---|
| 页面「取数失败 fetch failed」 | `ASKFOLIO_API_URL` 写错（漏了 `https://`、结尾多了 `/`、填成了 localhost） |
| 页面报 401 `invalid or missing X-Internal-Key` | 两边的密钥不一致，或者改完 Vercel 变量后没有 Redeploy |
| Railway 部署一直失败，健康检查超时 | `ASKFOLIO_MONGO_URL` 错误，或者 Atlas 没放行 `0.0.0.0/0` |
| Deploy Logs 里是 `SSL handshake failed ... TLSV1_ALERT_INTERNAL_ERROR` | **Atlas 没放行这个 IP**。看起来像证书问题，其实是 Atlas 对不在白名单里的 IP 直接在 TLS 握手阶段断开。本地能连是因为建集群时自动加了「你当前的 IP」 |
| 上传后一直「排队中」 | worker 没跑：看 Railway 日志有没有 `worker loop error`；确认没有误设 `ASKFOLIO_WORKER_ENABLED=false` |
| 上传稍大的文件失败，看不到原因 | Vercel 的 4.5MB 上限，见 2.8 |

### 3.3 成本（以各平台官网当前价格为准）

| 平台 | 方案 | 说明 |
|---|---|---|
| Vercel | Hobby | 个人非商业项目免费 |
| MongoDB Atlas | M0 | 免费，存储上限 512MB。注意文件原文也存在 Mongo 里（`document_blobs`），上传多了会先撞这个上限 |
| Railway | 试用额度 / Hobby | 没有永久免费档，按用量计费。一个空闲的小服务每月几美元 |
| Sentry | Developer | 免费档足够个人项目 |

---

## 自测（明天开始前回答，不许翻文档）

> 所有问题已汇总到 [`docs/interview/questions.md`](../interview/questions.md)。

1. 为什么要从 OpenAPI 生成 TS 客户端，而不是手写？后端字段改名，在什么阶段能发现？
2. `pnpm gen:api` 做了哪两件事？为什么导出 OpenAPI 不需要启动后端？
3. 为什么 404 / 415 一开始不在生成的类型里？怎么让它们进入契约？
4. 部署到公网后，`X-User-Id` 为什么不再安全？服务间密钥怎么解决它？它和真正的用户鉴权差在哪？
5. `/health` 和 `/health/ready` 各回答什么问题？Railway 用哪个决定切流量？
6. 线上 CORS 为什么可以设成空列表？「CORS 能防止别人调我的 API」错在哪？
7. 只有 1 个实例，为什么部署时仍然可能有 2 个 worker 同时运行？靠什么保证不出错？

---

## 我踩的坑

| 现象 | 原因 | 怎么定位的 | 结论 |
|---|---|---|---|
|  |  |  |  |
