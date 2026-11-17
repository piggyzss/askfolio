# 插曲 · 接入 GitHub / Google 登录

> 先读 [`docs/architecture.md`](../architecture.md)，再读这篇。
> 日期：2026-11-05 ｜ 插在 Day 4 和 Day 5 之间
> 开发内容：Auth.js（NextAuth v5）+ GitHub / Google 登录、登录页、顶栏用户菜单、数据迁移脚本
> 学习重点：分层做对了，「换掉认证替身」就是一次局部手术

---

## 第一部分 · 修改前后的流程差异

Day 1 起，用户身份就是 `X-User-Id` 请求头（「认证的替身」），值写死成 `demo-user`；
Day 3 又加了 `X-Internal-Key`，让 FastAPI 只信任 Next.js 发来的请求。

简单说：
X-Internal-Key 回答的是**是不是 Next.js 服务端在调我**
X-User-Id 回答的是**这次请求替哪个用户操作**。
FastAPI 只信任 Next.js，所以 Next.js 填的用户 id 它照单全收。

在接 NextAuth 之前，系统只有“服务认证”，没有“用户认证”：用户 id 是写死的 demo-user。接入 NextAuth 后，用户 id 换成了 OAuth 登录得到的真实身份。后端 FastAPI 的代码一行没改。

```js
之前：浏览器 → Next.js ──X-User-Id: demo-user──────► FastAPI
现在：浏览器 → Next.js ──X-User-Id: github:12345──► FastAPI
                 ↑
          Auth.js 在这里做登录，签发会话 cookie
```

FastAPI 照旧按 `X-User-Id` 隔离数据，它不知道、也不需要知道这个值是怎么来的。
真正改动的只有 Next.js 里「这个值从哪来」：从写死的常量，变成从登录会话里取。

这就是 `architecture.md` 那把尺子的第三条：「`X-User-Id` 换成真鉴权 → 所有接口一行不动」。

### 1、没有 NextAuth 时，两个请求头是怎么工作的

#### 1-1. 整体结构：浏览器从不直接调 FastAPI
项目用的是 BFF（Backend For Frontend，专为前端服务的后端层）结构：请求从浏览器到 Next.js 服务端（Server Component、Server Action、Route Handler），再从 Next.js 服务端到 FastAPI。

FastAPI 的调用方只有一个，就是 Next.js 服务端。这是整套机制成立的前提。

#### 1-2. X-User-Id：一个“身份声明”，不是身份证明
旧版 lib/api.ts（现在是 src/lib/api/client.ts） 把它写死成一个值：
```js
// 认证的替身。D1 不做登录，固定一个 demo 用户。
const DEMO_USER_ID = "demo-user";
...
headers: {
  "X-User-Id": DEMO_USER_ID,
  ...(INTERNAL_API_KEY ? { "X-Internal-Key": INTERNAL_API_KEY } : {}),
},
```
FastAPI 这边通过依赖注入读出这个头，作为 owner_id 交给所有业务接口：
```python
  async def get_current_user_id(
    x_user_id: Annotated[str | None, Header()] = None,
  ) -> str:
    """认证的替身。

    这一版不做注册登录，直接读请求头。但注意：**数据隔离的代码路径是真的**。
    等到需要真鉴权时，只要把这一个函数换成「解析 JWT → 查用户」，
    下游所有接口一行都不用改 —— 这就是依赖注入的价值。
    """
    if not x_user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="missing X-User-Id header",
        )
    return x_user_id
```

之后的增删改查都带着这个 owner_id 过滤，比如 repo.list_by_owner(db, owner_id)、repo.get(db, owner_id, kb_id)。所以“数据隔离”的代码一开始就是真的，缺的只是“确认这个 id 确实是本人”。

它本身毫无防伪能力，谁都能在 curl 里填 X-User-Id: 别人的id。

#### 1-3. X-Internal-Key：服务之间的共享密钥

他就是`openssl rand -hex 32`输的那行 64 位的随机字符，相当于 Next.js 和 FastAPI 之间的接头暗号
```python
expected = get_settings().internal_api_key
if expected is None:
    return  # 本地开发：未配置就不检查
if x_internal_key is None or not secrets.compare_digest(x_internal_key, expected):
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="invalid or missing X-Internal-Key",
    )
```

它被挂在所有业务路由上（main.py 的 _internal_only）。原理有三点：

- 共享密钥（pre-shared key）：同一个随机串同时放在 Vercel（ASKFOLIO_INTERNAL_API_KEY）和 Railway（internal_api_key）的环境变量里。变量名没有 NEXT_PUBLIC_ 前缀，所以它不会被打包进浏览器代码。
- 信任传递：只有持有密钥的一方能通过检查，而持有密钥的只有 Next.js 服务端。所以“请求带着正确的密钥”就等于“X-User-Id 是 Next.js 填的”，可以信。
- compare_digest：比较耗时恒定，防止有人靠响应时间的差异逐字符猜出密钥（时序攻击）。

但此时仍然不是真正的用户鉴权，因为访问网站的所有人都是 demo-user，密钥X-Internal-Key变成唯一的信任根，一旦泄露，攻击者可以冒充任何用户。

---

## 第二部分 · 常见的注册登录原理

### 1. 先分清四个概念
- 识别（Identification）：你声称自己是谁，比如填一个用户名，或者 X-User-Id。
- 认证（Authentication）：证明你确实是这个人，比如密码、OAuth、Passkey、短信验证码。
- 会话（Session）：认证一次以后，后续请求怎么记住“你已经登录”。
- 授权（Authorization）：你能访问哪些数据。在本项目里就是 owner_id 过滤。

按这四步看，旧方案只做了识别和授权，中间两步是空的。

### 2. 账号密码登录：先证明你是你

- 注册：提交邮箱和密码。服务端用 bcrypt 或 argon2 做慢哈希，加盐后存入用户表，绝不存明文。一般还会发邮件验证邮箱确实属于你。
- 登录：提交密码，服务端哈希后与库里的值比对，一致就算认证通过。

认证通过后，服务端要发给客户端一个**凭证**，让之后的请求不用再输密码。围绕这个凭证有两个**互相独立**的问题：

- 凭证里装什么、服务端怎么校验：见第 3 节「会话的两种存法」。
- 凭证每次请求怎么带过来：见第 4 节「凭证的两种带法」。

常见误解是「session id 一定放 cookie，JWT 一定走 Bearer」。其实两种存法和两种带法可以任意组合，比如本项目就是把 JWT 放进 cookie。

账号密码这条路要自己负责很多事：密码存储、找回密码、防暴力破解、多因素认证（MFA）、邮箱验证，任何一处出错都是安全事故。这也是第 5 节第三方登录的价值。

### 3. 会话的两种存法：查表 vs 验签

**存法 A：服务端会话（session id）**
- 登录成功：生成一个随机串当 session id，在服务端（Redis 或数据库）存一条记录：`sid → 用户 id、过期时间`。
- 校验：拿 sid 去查表，查到记录就知道是谁；查不到就是未登录。
- 退出或强制下线：删掉那条记录，立即生效。
- 本质：凭证本身不含任何信息，只是一把「查表的钥匙」。

**存法 B：无状态令牌（JWT）**
- 登录成功：把用户 id、过期时间写进 token，用服务端密钥签名（或加密）。服务端不存。
- 校验：用密钥验证签名没被篡改、也没过期，就直接信任里面的用户 id，不查库。
- 退出或强制下线：难。token 一旦发出去，过期前一直有效。常见补救是把有效期设短（如 15 分钟），再配一个长期的 refresh token 换新 token；refresh token 存在服务端，要踢人下线就作废它。另建黑名单也行，但那又回到了查表。
- 本质：凭证本身就是一张「盖了章的证明」，服务端只认章，不翻档案。

|   | 存法 A：session id | 存法 B：JWT |
|---|---|---|
| 凭证里装什么 | 一个随机串，本身没有含义 | 用户信息本身，经过签名或加密 |
| 服务端存不存 | 存（Redis 或数据库） | 不存 |
| 校验方式 | 每次查存储 | 只验签名或解密 |
| 撤销 | 删记录，立即生效 | 难，要等过期，或配 refresh token、黑名单 |
| 凭证被偷了 | 服务端删记录即可止损 | 过期前一直能用 |
| 适合 | 需要强制下线、权限变化要立即生效 | 无服务器（serverless）、多实例部署、多个服务共用一套身份 |

### 4. 凭证的两种带法：Cookie vs Bearer

**带法 A：Cookie**
- 服务端通过 `Set-Cookie` 响应头下发。之后浏览器每次访问这个域名，都会**自动**带上 `Cookie: ...` 请求头，前端代码什么都不用写。
- 风险是 CSRF：别的网站诱导你的浏览器向本站发请求时，cookie 也会被自动带上。防法是设 `SameSite=Lax`。
- 好处是可以设 `httpOnly`，JavaScript 读不到它，XSS 也偷不走。

**带法 B：Authorization: Bearer**
- 服务端把凭证放在响应 JSON 里返回。客户端代码自己保存（内存、localStorage 或 App 的安全存储），每次请求**手动**加上 `Authorization: Bearer <凭证>`。
- 它不会被自动带上，所以没有 CSRF 问题。
- 风险是 XSS：如果存在 localStorage 这类 JavaScript 读得到的地方，页面一旦被注入脚本，凭证就会被偷走。

|   | 带法 A：Cookie | 带法 B：Bearer |
|---|---|---|
| 谁来带 | 浏览器自动 | 代码手动 |
| 怎么下发 | `Set-Cookie` 响应头 | 响应 JSON，客户端自己存 |
| 主要风险 | CSRF，用 SameSite 防 | XSS，别存 localStorage，有效期设短 |
| 常见场景 | 同域名的网页 | 手机 App、开放 API、跨域调用 |

### 5. 第三方登录：OAuth 2.0 / OIDC

把认证这一步外包给 GitHub、Google。好处是：

- 不存密码：你的数据库被拖库也不会泄露密码。
- 省掉一整套功能：注册、邮箱验证、找回密码、MFA 都由 GitHub/Google 负责。
- 用户体验好：点一下就登录，没有新密码要记。
- 身份稳定：平台账号 id 永远不变，适合当数据的归属标识。

代价是依赖第三方：用户没有这两个账号就进不来；同一个人用两个平台登录，会被当成两个账号。

OAuth 登录到底怎么跳的？
先搞懂“重定向”：重定向不是服务器之间互相通知，而是服务器回给浏览器这样一个响应：
```js
HTTP/1.1 302 Found
Location: https://github.com/login/oauth/authorize?...
```
浏览器看到 302 和 Location，就自动去打开那个地址。

### 6. 关于 cookie 的通用安全做法

会话 cookie 一般会设 httpOnly（JavaScript 读不到，防 XSS 偷取）、Secure（只走 HTTPS）、SameSite=Lax（缓解 CSRF）。Auth.js 默认都设好了。

## 第三部分 · 接入 NextAuth（Auth.js v5）之后的完整流程

### 1. 登录：一次 OAuth 授权码流程

以 GitHub 为例：
1. 用户点击“用 GitHub 登录”，Next.js 回给浏览器（Auth.js 做）
```js
302 Location: https://github.com/login/oauth/authorize
    ?client_id=你的应用ID
    &redirect_uri=https://askfolio.app/api/auth/callback/github
    &state=随机串xyz
Set-Cookie: authjs.state=xyz
```
URL 的意思是：“GitHub，我是某个应用，请让这个用户登录，登录完把他送回 redirect_uri。”
state 是一个随机串，浏览器的 cookie 里也存了一份，用来在回来时核对。

2. GitHub 把浏览器送回来（GitHub 做）
用户在 github.com 的页面上登录并同意授权。你的网站全程看不到这个密码。然后 GitHub 回给浏览器：
```js
302 Location: https://askfolio.app/api/auth/callback/github?code=一次性码abc&state=xyz
```
GitHub 只会跳到你在 GitHub OAuth App 里登记过的回调地址（Redirect URIs）。
这就是配置时要填 callback URL 的原因：防止别人把 redirect_uri 改成自己的网站来截获 code。

3. 浏览器打开回调地址（Auth.js 做）
请求打到 /api/auth/callback/github，由 app/api/auth/[...nextauth]/route.ts 接住。[...nextauth] 是一个“全匹配”路由，/api/auth/ 下的登录、回调、退出、查询会话都由它处理。

4. 服务器之间换取用户资料（Auth.js 做，不经过浏览器）
这一步不是重定向，而是 Next.js 服务器直接调 GitHub 的接口：
```js
POST https://github.com/login/oauth/access_token
     client_id + client_secret + code=abc   →  返回 access_token

GET  https://api.github.com/user
     Authorization: Bearer access_token     →  返回 { id: 12345, ... }
```

关于“注册”：项目没有用户表，所以第一次登录就等于注册。新用户 github:12345 第一次创建知识库时，数据库里就有了以它为 owner_id 的数据。

### 2. 登录后的每次请求

1. 第一道防线是 src/middleware.ts。它调用 auth() 解密 cookie，再按 authorized 回调决定放不放行：
首页和 /login 对所有人开放；
已登录则放行；
未登录时，/api/* 返回 401，页面请求跳转到 `/login?callbackUrl=...`。
2. Server Component、Server Action 或 Route Handler 调用 src/lib/api/client.ts。
3. 第二道防线在 src/lib/api/client.ts。每个请求发出前都再取一次会话，没有会话就直接抛错，不发请求：
```js
client.use({
  async onRequest({ request }) {
    const session = await auth();
    if (!session?.user?.id) throw new ApiError(401, "Sign in required.");
    request.headers.set("X-User-Id", session.user.id);
    return request;
  },
});
```
4. FastAPI 照旧执行：require_internal_key 验证调用方是 Next.js，get_current_user_id 读出 X-User-Id，再用 owner_id 过滤数据。

## 第三部分 · 文件分工

鉴权代码按「关注点」收在一起：**身份相关的逻辑（含 Auth.js 配置 `config.ts`）都在 `src/lib/auth/`，登录界面都在 `src/components/auth/`**。
页面和 API 客户端只调 `src/lib/auth/session` 的函数，不直接调 `auth()` 读 session。

| 文件 | 职责 |
|---|---|
| `apps/web/src/lib/auth/config.ts` | Auth.js 配置：两个 provider、用户 id 怎么定、哪些请求放行（约定放在根目录，middleware 要 import 它） |
| `apps/web/src/middleware.ts` | 第一道防线：未登录的页面请求跳 `/login`，接口请求回 401（首页、登录页、静态文件放行；Next.js 要求放在根目录） |
| `apps/web/src/app/api/auth/[...nextauth]/route.ts` | Auth.js 的 HTTP 端点（登录跳转、OAuth 回调、会话查询） |
| `apps/web/src/lib/auth/session.ts` | **当前用户的唯一入口**：`getCurrentUser()` / `getUserId()` / `isOwner(资源)` |
| `apps/web/src/lib/auth/redirect.ts` | **唯一的开放重定向检查** `safeRedirect()`：登录页的 `callbackUrl` 和登录 action 的 `redirectTo` 都走它 |
| `apps/web/src/lib/auth/actions.ts` | 登录 / 退出的 Server Actions（不调 FastAPI，只和 Auth.js 打交道） |
| `apps/web/src/lib/api/client.ts` | 第二道防线 + 换值：每个请求用 `getUserId()` 取用户 id 放进 `X-User-Id`；没有就不发请求 |
| `apps/web/src/components/auth/` | 登录按钮、登录弹窗（登录页和「新建」时的弹窗共用） |
| `apps/web/src/app/login/page.tsx` | 登录页（直接打开需要登录的页面时被带到这里） |
| `apps/web/src/app/layout.tsx` | 顶栏：未登录显示 Sign in 入口；登录后显示头像、名字、Sign out |

**整理前**，这些逻辑散在 8 个地方：页面各自调 `auth()` 取 `session.user.id`；
开放重定向检查有两份、规则不一样 —— 其中 `startsWith("/")` 那份拦不住 `/\evil.com`
（浏览器会把它当成 `//evil.com`）。安全检查只能有一份实现，否则迟早会不一致。

### 首页不强制登录

进入首页不会被拦到登录页：未登录时首页只展示介绍和「New knowledge base」按钮（不去后端取列表），
右上角有 Sign in 入口；点「New knowledge base」时才弹出登录弹窗。
登录完带着 `?create=1` 回到首页，新建弹窗自动打开（`src/features/knowledge-base/components/new-knowledge-base.tsx`）。
知识库详情页仍然需要登录（数据是私有的）。

---

## 第三部分 · OAuth 登录走一遍

以 GitHub 为例：

1. 用户点「Continue with GitHub」→ Server Action 调 `signIn("github")`
2. Next.js 把浏览器重定向到 GitHub 授权页，URL 里带着 `client_id` 和**回调地址**
3. 用户在 GitHub 点「授权」→ GitHub 把浏览器重定向回 `/api/auth/callback/github?code=...`
4. Next.js 服务端拿这个一次性的 `code` + `client_secret` 去 GitHub 换 access token，再取用户信息
5. Auth.js 把用户 id 写进加密的 JWT，放进 httpOnly cookie，跳回用户原本想去的页面

为什么回调地址要在 GitHub / Google 提前登记：如果不限制，攻击者可以构造一个授权链接，
让 `code` 被送到他自己的网站。登记之后，平台只会把 `code` 送回你登记过的地址。

`client_secret` 只在第 4 步、只在服务端用，浏览器永远看不到。

---

## 第四部分 · 几个设计决定

### 4.1 用户 id = `provider:账号 id`

例如 `github:12345`。它在该平台上永远不变；邮箱和用户名都可以改，拿来当 `owner_id` 会出事。

### 4.2 不按邮箱合并账号

同一个人用 GitHub 和 Google 登录，是两个账号。按邮箱自动合并很方便，但如果某个平台允许
未验证的邮箱登录，攻击者注册一个和你同邮箱的账号，就能直接进入你的数据。Auth.js 默认也不合并。

### 4.3 JWT 会话，不建用户表

会话信息加密后存在 cookie 里，每次请求解密即可，不查数据库。代价：
- 没法在服务端「踢某个人下线」（cookie 过期前一直有效）
- 没有用户列表、资料页

需要这些时，再接 Auth.js 的 MongoDB 适配器，建 `users` / `accounts` 集合。

### 4.4 两道防线

middleware 拦住未登录请求；`src/lib/api/client.ts` 发请求前**再取一次会话**，取不到就抛 401、不发请求。
不能假设所有代码路径都经过 middleware（比如以后改了 matcher、或者有人在别处直接调了 API 函数）。
宁可报错，也不能带着空的用户 id 去后端。

### 4.5 开放重定向

登录完要跳回 `callbackUrl`，而这个值来自地址栏，任何人都能改成 `https://evil.example`。
如果照单全收，攻击者就能借我们的域名做钓鱼链接。登录页的 `safeRedirect` 只接受同一个 host 的地址，
其余一律回首页。

---

## 第五部分 · 配置和上线

### 5.1 创建 OAuth 应用（本地和线上各建一个）

**GitHub**：Settings → Developer settings → OAuth Apps → New OAuth App
- Homepage URL：`http://localhost:3001`（线上：Vercel 域名）
- Redirect URI（旧版界面叫 Authorization callback URL）：
`http://localhost:3001/api/auth/callback/github`（askfolio-local）
`https://askfolio-opal.vercel.app/api/auth/callback/github`（askfolio-prod）
- Allow wildcard matching、Enable Device Flow 都不勾；Expire user access tokens 勾不勾都行（只在登录时用 token 取一次用户资料）

新版 GitHub 一个 OAuth App 最多能登记 10 个 Redirect URI，但仍建议本地和线上各建一个，这样两边的 Client Secret 互相独立。

**Google**：console.cloud.google.com → Google Auth Platform（旧版叫 APIs & Services → OAuth consent screen）
1. Overview → Get started：填应用名和支持邮箱，Audience 一步选 External（Internal 只给 Workspace 组织用）
2. 左侧 Audience → Test users 里加上自己的 Gmail（应用处于 Testing 状态时，只有测试用户能登录）
3. 左侧 Clients → Create client → Web application
建两个 Client（更推荐）： 在同一个项目里建 askfolio-local 和 askfolio-prod 两个 Client，每个只填自己的回调地址。好处和 GitHub 那边一样：本地的 Secret 泄露了，或者需要重新生成，都不会影响线上。
Authorized JavaScript origins：留空
Authorized redirect URIs： 
`http://localhost:3001/api/auth/callback/google`（askfolio-local）
`https://askfolio-opal.vercel.app/api/auth/callback/google`（askfolio-prod）

4. Authorized redirect URIs 加两条：本地和线上的 `/api/auth/callback/google`（Google 可以登记多条，一个 client 就够）

### 5.2 环境变量

| 变量 | 本地（`apps/web/.env.local`） | 线上（Vercel） |
|---|---|---|
| `AUTH_SECRET` | 已生成 | 另外生成一个：`openssl rand -base64 33` |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | 本地那个 GitHub App | 线上那个 GitHub App |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | 同一个 Google client | 同一个 Google client |

Railway（FastAPI）不需要任何新变量。

### 5.3 旧数据：直接清除

接入登录前的数据都属于写死的 `demo-user`，登录后的账号（`github:12345` 这种）看不到它们。
项目还在开发测试阶段，这些数据不保留，直接删掉（本地库已于 2026-11-05 清除）：

```js
// mongosh 连上数据库后执行；线上库用 Atlas 连接串连接
for (const c of ["knowledge_bases", "documents", "document_blobs", "jobs"])
  printjson({ [c]: db[c].deleteMany({ owner_id: "demo-user" }).deletedCount })
```

---

## 自测

> 所有问题已汇总到 [`docs/interview/questions.md`](../interview/questions.md) 的「插曲 · 接入登录」部分。

1. 为什么接入登录时 FastAPI 一行都不用改？
2. OAuth 授权码流程：`code` 和 `client_secret` 分别在哪一步出现？为什么回调地址要提前登记？
3. 用户 id 为什么不用邮箱？为什么不按邮箱合并账号？
4. 有了 middleware，API 客户端（`src/lib/api/client.ts`）为什么还要再检查一次会话？
5. 什么是开放重定向？`callbackUrl` 怎么校验？

---

## 我踩的坑

| 现象 | 原因 | 怎么定位的 | 结论 |
|---|---|---|---|
| 登录后总是回到首页，而不是原本要去的页面 | Auth.js 传来的 `callbackUrl` 是完整 URL（`http://host/kb/1`），最初的校验只接受 `/` 开头的路径 | 未登录访问 `/kb/abc`，看 307 跳转的 Location | 校验改成「同一个 host 的完整 URL 或站内路径」 |
| 未登录时首页背景图不显示 | middleware 的 matcher 把 `public/` 下的静态文件也拦了，背景图被 307 到登录页 | `curl` 背景图地址看到 307 | matcher 排除所有带扩展名的路径 |
| 绕过 middleware 的路径（`/kb/abc.json`）返回 500 | 第二道防线（API 客户端）抛了 401，页面只处理了 404 | 故意构造带扩展名的路径 | 数据没有泄露（第二道防线生效）；页面遇到 401 改为跳转登录 |
|  |  |  |  |
