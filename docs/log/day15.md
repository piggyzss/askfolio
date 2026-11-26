# Day 15 · 给手机端铺路：后端令牌登录 + 共享包

> 先读 [`docs/architecture.md`](../architecture.md)，再读这篇。
> 日期：2026-11-18 ｜ 支撑设施 ｜ 加厚第 2、3、5 层
> 开发内容：后端自己发登录令牌（手机号、GitHub / Google 经网页交回、Apple 三种登录方式）、刷新令牌的轮换和被偷检测、前端改成 pnpm 工作区并抽出共享包（接口类型、错误文案、中英文案、Learn 规则、设计变量）
> 学习重点：访问令牌 + 刷新令牌的分工，以及为什么手机 App 不能像网页那样「只信任 Next.js」

---

## 第一部分 · 今天之前和之后

```
链路 A · 写入   建库 ✅ → 上传 ✅ → 解析 ✅ → 切分 ✅ → 嵌入 ✅ → 切节 ✅ → 存储 ✅
链路 B · 读取   提问 ✅ → 检索 ✅ → 重排 ✅ → 组装上下文 ✅ → LLM 生成 ✅ → 流式返回 ✅
横切            学习链路 ✅（界面 → LangGraph → 切节 + 评测 → 接界面）
多端            桌面端 ✅ → 【🟡令牌登录 + 共享包】 → 手机端 ❌
```

两条链路都没动。今天做的是手机 App 开工前必须有的两样东西：后端能自己认出用户（令牌登录），和三端能共用的那一层代码（共享包）。

---

## 第二部分 · 为什么手机 App 需要后端自己发令牌

网页的结构是 **BFF**（Backend for Frontend：前端自己的服务端，替浏览器去调后端）：

```
浏览器 ──cookie──► Next.js 服务端 ──X-Internal-Key + X-User-Id──► FastAPI
```

- 用户登录发生在 Next.js（Auth.js），登录状态在浏览器的 cookie 里。
- FastAPI 不管用户是谁怎么证明的，它只确认「请求来自 Next.js」（服务间密钥 `X-Internal-Key`），然后 Next.js 在 `X-User-Id` 里说是谁就是谁。

手机 App 没有 Next.js 这一层，它直接调 FastAPI。这时有两个问题：

1. **服务间密钥不能放进 App**。App 安装包能被拆开，密钥放进去等于公开。拿到密钥的人填任意 `X-User-Id`，就能冒充任何用户。
2. **FastAPI 得自己认出用户**。也就是登录完由后端发一个「凭证」，App 之后每个请求都带着它，后端验了凭证就知道是谁。这个凭证就叫**令牌**（token）。

桌面端不需要这些：桌面窗口里跑的就是网页，网页本来就有 Next.js 和 cookie（Day 14）。

---

## 第三部分 · 两个令牌，分工不同

只发一个令牌会遇到一个两难：

- 有效期**长**：用户不用老登录，但令牌被偷了，小偷也能用很久，而且收不回来。
- 有效期**短**：安全，但用户每 15 分钟就要重新登录一次。

所以发两个：

| | 访问令牌（access token） | 刷新令牌（refresh token） |
|---|---|---|
| 什么时候用 | **每个请求**都带：`Authorization: Bearer <它>` | 只在访问令牌过期时用一次，换一对新的 |
| 长什么样 | JWT：内容（用户 id、过期时间）+ 后端的签名 | 一串 32 字节的随机字符 |
| 后端怎么验 | 验签名，**不查库**（快） | **查库**（库里存它的哈希） |
| 能不能收回 | 不能（没有库里的记录可删） | 能（删掉库里那条） |
| 有效期 | 15 分钟 | 30 天，每续一次重新算 |

两者合起来：每个请求都快（不查库），被偷的损失有上限（访问令牌最多 15 分钟），用户一个月不打开 App 才要重新登录，退出登录也真的有效（刷新令牌删掉了，最多再等 15 分钟访问令牌自然过期）。

**JWT 的一个经典坑**：JWT 的头里写着签名算法，有个合法的值叫 `none`（不签名）。验证时如果不写死「只接受 HS256」，攻击者把头改成 `none`、去掉签名，就能伪造任意用户。所以 `read_access_token` 里 `algorithms=["HS256"]` 是写死的，测试里专门有一条造了一个 `alg=none` 的令牌，确认会被拒绝。

### 刷新令牌的轮换和被偷检测

刷新令牌每用一次就作废，换一个新的（**轮换**）。好处是能发现被偷：

```
正常：  App 用 R1 换到 R2（R1 作废）→ 用 R2 换到 R3 → …
被偷：  小偷偷到 R1 的副本。App 先用 R1 换到 R2；之后小偷再拿 R1 来换
        → 后端看到一个「已经用过的」令牌又来了：有人手里有副本
        → 分不清谁是用户谁是小偷，这次登录续出来的一整串（叫一个 family）全部作废，两边都要重新登录
```

所以用过的刷新令牌**不马上删**，只标上 `used_at`，等过期后由 TTL 索引自动删：留着它，才认得出「同一个令牌出现了第二次」。

「检查没用过」和「标成用过」必须是**一个原子操作**（`find_one_and_update` 带条件 `used_at: null`）。否则两个请求同时拿同一个令牌来续，都看到「没用过」，都成功，被偷检测就失效了。这和 Day 2 任务队列的 `claim`、Day 4 免费额度的扣减是同一个道理。

库里存的是令牌的 sha256，不是令牌本身：数据库被拖走，拿到的哈希也换不出新令牌。不用加盐或慢哈希：那是给密码这种「人能记住、容易猜」的输入用的，32 字节随机数本身就猜不到。

---

## 第四部分 · 三种登录方式，换成同一种结果

| 方式 | App 做什么 | 后端核实什么 |
|---|---|---|
| 手机号 | App 里填号码、收验证码 | 验证码（和网页共用同一套发送次数限制） |
| GitHub / Google | 系统浏览器打开网页登录，网页交回一个一次性登录码 | 登录码是自己发的、没过期、没用过，而且 PKCE 对得上 |
| Apple | iPhone 原生弹窗，拿到 Apple 签的身份令牌 | Apple 的签名、签给我们的 App、没过期、nonce 对得上 |

三种最后都调同一个 `_issue`，发一对令牌。用户的认定规则（「这个手机号 / 这个 GitHub 账号是我们的哪个用户」）和网页共用 `auth/services/auth.py`，**同一个人在网页和手机上用同一种方式登录，是同一个用户**（有测试）。

### GitHub / Google：借网页走完 OAuth，再交回 App

为什么不在 App 里直接做 GitHub 的 OAuth？那样要在 GitHub、Google 那边各登记一个给手机用的回调地址，后端还要自己实现一遍 OAuth。网页已经把这些都做好了，所以让 App 打开系统浏览器去网页登录，登录完网页把「这是哪个用户」交回 App（和桌面端同一个思路，交回的东西不同）：

```
App      生成随机的 code_verifier（留在手机上），算 code_challenge = sha256(verifier)
         → 系统浏览器打开 /mobile/sign-in?provider=github&code_challenge=…&redirect_uri=askfolio://auth
浏览器    GitHub 授权（和网页登录一模一样）
         → /mobile/handoff：已登录，网页服务端问后端要一个一次性登录码（和 code_challenge 绑在一起，60 秒有效）
         → 跳到 askfolio://auth?code=…   系统把这个地址交给 App
App      POST /session/code {code, code_verifier} → 令牌
```

**PKCE**（Proof Key for Code Exchange，读作 pixie）解决的问题：`askfolio://` 这种自定义协议，别的 App 也能注册。登录码在跳回 App 的路上可能被别的 App 截走。但换令牌要交出 `code_verifier` 原文，而它从没离开过手机，截走登录码的人换不出令牌。

两个细节：

- 登录码**先删再核对** verifier：核对失败，这个码也作废了。否则截到码的人可以拿它反复猜 verifier。
- `redirect_uri` 只认 `askfolio://`（开发时多认 Expo Go 的 `exp://`）：否则 `/mobile/handoff` 就成了「把登录码发到任何网站」的跳板。

### Apple：iOS 上架的硬性要求

App 里只要有第三方登录，就必须同时提供「通过 Apple 登录」（App Store 审核规定）。它在 iPhone 上原生弹出，结束后 App 拿到 Apple 签的一个 JWT，后端核对四件事：

1. **签名**：用 Apple 公开的公钥验（Apple 会换钥，按令牌头里的 `kid` 取对应的那把，取到的公钥缓存 24 小时）。
2. **aud**：令牌是签给**我们** App 的。不查的话，别的 App 里拿到的 Apple 令牌也能来登录我们。
3. **没过期**。
4. **nonce**：App 发起时生成一个随机串，只把它的 sha256 交给 Apple（写进令牌），原文交给我们。防「重放」：偷到一个旧令牌的人拿不出原文。

Apple 只在用户第一次授权时给名字，之后不再给。所以名字只在「还没有名字」时写入，之后登录不会被清掉。

现在没有 Apple 开发者账号（每年 99 美元），真机还试不了；测试里用自己生成的 RSA 密钥签令牌，把四项检查都覆盖了。没配 `apple_client_ids` 时 Apple 登录接口返回 503。

---

## 第五部分 · 后端的接口按「谁能调」分三组

原来所有业务接口挂在一个 `internal` 组上，组上的检查是服务间密钥。现在分成三组：

| 组 | 谁能调 | 检查 |
|---|---|---|
| `user_api`（知识库、文档、提问、学习、设置、`GET /me`） | Next.js 或手机 App | `deps.authenticate`：带了 `Authorization` 就验令牌，否则验服务间密钥 + 读 `X-User-Id` |
| `internal`（`/auth/*`，网页登录那一刻用） | 只有 Next.js | 服务间密钥 |
| `public`（`/session/*`，手机 App 的登录） | 任何人 | 不检查身份：每一种登录由后端自己核实 |

`/auth/oauth` 为什么必须只给 Next.js：它**相信调用方说的**「这个 GitHub 账号登录了」。要是 App 也能调，任何人都能声称自己是任何 GitHub 账号。而 `/session/*` 的每一种方式都由后端自己核实（验证码自己核对、登录码自己发的、Apple 的签名自己验），所以可以公开。

`authenticate` 里有一条规则：**带了 `Authorization` 就只按令牌认**，令牌不对直接 401，不会退回去读 `X-User-Id`。否则在没配服务间密钥的环境里，伪造一个坏令牌再加一个 `X-User-Id` 就能冒充别人。

下游的业务接口一行没改：它们拿到的还是一个用户 id（`CurrentUserId`）。Day 1 留下 `X-User-Id` 这个替身时说过「换成真鉴权只改 `deps.py` 一个函数」，今天兑现了。

---

## 第六部分 · 共享包：pnpm 工作区

三端（网页、桌面、手机）共用的是界面下面那一层。以前它们都在 `apps/web` 里，手机 App 用不到。今天搬进两个包：

```
packages/core     @askfolio/core     不依赖 React / Next / React Native
  api/            后端生成的类型（pnpm gen:api 现在写到这里）、常用的数据形状、ApiError、错误码 → 文案
  locales/        中英文案（en 是基准，zh 类型检查键一致）
  i18n.ts         语言列表、选语言
  format.ts       日期、大小、单复数
  learn/model.ts  Learn 的规则（软状态、Next up、状态的依据）+ 单元测试
packages/tokens   @askfolio/tokens   颜色（浅色 / 深色）、圆角、字体
```

几个决定：

- **包里放 TypeScript 源码，不先编译**。Next 用 `transpilePackages` 顺手编译，手机端的打包工具 Metro 本来就编译 TS。少一个「改了共享包要先 build」的步骤。
- **发请求的客户端不共享**，只共享类型和错误处理：网页经过 Next.js 服务端（带服务间密钥，`server-only`），手机直接调后端（带令牌、自动续期），两边的鉴权完全不同。
- **依赖装成平铺结构**（`pnpm-workspace.yaml` 的 `nodeLinker: hoisted`；不写在 `.npmrc`：npm 也读它，不认识这一项会报警告）。pnpm 默认用符号链接组织 `node_modules`，React Native 的 Metro 和 electron-builder 都按平铺结构找依赖，用默认结构会找不到。
- **设计变量不重写 `globals.css`**：网页的颜色仍然写在 CSS 里（带着大量说明注释），`@askfolio/tokens` 是同一组值的 TypeScript 版（React Native 没有 CSS 变量）。两边由一个测试（`apps/web/src/app/tokens.test.ts`）逐个比对，改了一边忘了另一边测试就失败，报出哪个颜色不一样（试过故意改一个值，确实会失败）。

教训：工作区改造后要**删掉各 app 里旧的 `node_modules` 再装**。pnpm 不会清理旧结构留下的目录，Node 找依赖时先找到 app 自己目录里的旧副本，看起来能跑，其实用的是两份依赖。还有一个坑：重装后 Electron 的程序文件没被下载（它的安装脚本被当成「已经跑过」跳过了），手动跑一次 `node node_modules/electron/install.js` 解决。

---

## 第七部分 · 测试

- 后端（`tests/test_sessions.py`，21 条）：访问令牌过期 / 签名不对 / `alg=none` 都被拒；PKCE 用 RFC 7636 附录里的例子核对；手机号登录拿到的令牌能调业务接口、数据按令牌里的用户隔离；网页和手机用同一个手机号是同一个用户；坏令牌不会退回去读 `X-User-Id`；线上配了服务间密钥时，令牌照样能调业务接口但调不了 `/auth/*`；轮换后旧令牌再用一次，整串作废，但另一台设备的登录不受影响；登录码只能用一次、要对得上 verifier、过期不能用；Apple 四项检查各有一条反例。后端全部 369 条通过，mypy 无报错。
- 网页 e2e（`e2e/mobile.spec.ts`）：已登录的浏览器打开 `/mobile/handoff` → 跳到 `askfolio://auth?code=…` → 「App」不带密钥、不带 cookie，拿登录码换到令牌 → 带令牌调 `/me` 是同一个用户；`redirect_uri` 是网站时 400。
- 工作区改造后：网页 e2e 43 条、桌面 e2e 3 条、单元测试（core 9 条 + 网页 33 条）全部通过，三个包类型检查通过。

---

## 第八部分 · 还没做的

1. **线上要配 `ASKFOLIO_TOKEN_SECRET`**：开发环境不配会用固定的开发密钥；线上不配，令牌登录整个关闭（503），不会带着开发密钥上线。
2. **Apple 登录要真机验证**：等有了 Apple 开发者账号，配 `ASKFOLIO_APPLE_CLIENT_IDS`（App 的 bundle id）。
3. **开发时在真手机上用 GitHub / Google 登录**：手机打开的是电脑的局域网地址，GitHub / Google 那边登记的回调地址是 `localhost`，对不上。开发时手机上先用手机号登录（验证码 000000）；GitHub / Google 等网页上线后用线上地址测。
4. **按 IP 限制发验证码**：`/session/phone/code` 用连接的来源地址。线上 uvicorn 开了 `--proxy-headers --forwarded-allow-ips='*'`，取的是 `X-Forwarded-For` 最左边那个，客户端可以伪造。号码维度和全平台的每日上限照样有效，所以短信费有兜底；要更严，得确认部署平台的代理是覆盖还是追加这个头。
