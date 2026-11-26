# 账号绑定：同一个人的几种登录方式算一个账号

> 状态：**网页版已做（2026-11-25）**，见最后「做了什么」；手机 App 里还没有这个入口。
> 现状：GitHub、Google、手机号各是各的账号（数据结构已经留了位置：`accounts` 集合里一条「登录方式 → 用户」，多挂几条就是绑定）。

## 用户看到的

设置页多一块「登录方式」：

- 列出已经能用的登录方式（手机号只显示尾号）；
- 「绑定手机号」「绑定 GitHub」「绑定 Google」；
- 「解绑」：至少要留一种，否则登录不了。

绑好以后，用哪种方式登录进来都是同一个人、同一批知识库。

## 要做的

- **后端**：列出登录方式、绑定手机号（复用发码和核对）、绑定第三方账号、解绑；绑定时如果这种方式已经属于别的账号：那个账号没有数据就挪过来，有数据就拒绝并说明。
- **前端（难点）**：已经登录时再走一次 GitHub 授权，Auth.js 默认会把当前登录换成那个账号。要在发起授权前留一个「我是在绑定」的标记（cookie，带有效期、只能用一次），回来时看到它，就只把这个第三方账号挂到当前用户名下。
- **安全**：这个标记必须是用户自己在设置页发起的，防止别人发来一个链接诱导你把他的账号绑到你名下；绑定、解绑记日志。
- **名字和头像**：一个人有几种登录方式时用哪一种的，先用最早那种，以后可以让用户选。

## 先不做

- **合并两个都有数据的账号**：要把知识库、作答记录等的 `owner_id` 全部改成同一个人，改错了数据就串了。等真有人需要再做。

## 工作量

约 1–1.5 天。

## 做了什么（2026-11-25）

**后端**（`services/api/app/modules/auth/services/methods.py`，接口在 `router_sessions.py`）：

- `GET /me/sign-in-methods`：列出登录方式，手机号只给尾号。
- `POST /me/sign-in-methods/phone/code` + `POST /me/sign-in-methods/phone`：绑定手机号，发码、核对和登录同一套（同样限次数；核对验证码那段从 `sign_in_phone` 抽成了 `verify_phone_code`）。
- `POST /me/sign-in-methods/oauth`：绑定 GitHub / Google。它相信调用方说的「这个 GitHub 账号是他的」，所以**只给网页**（Next.js 那条路），App 调会得到 403 `WEB_ONLY`。
- `DELETE /me/sign-in-methods/{provider}`：解绑，只剩一种时 409 `LAST_SIGN_IN_METHOD`。
- 规则：
  - **一种只绑一个**（再绑同一种：409 `SIGN_IN_METHOD_EXISTS`）。设置页一种一行，解绑按种类，简单。
  - **要绑的这种属于另一个账号**：那个账号没有任何内容（知识库、提问、作答、报告，`user_data.has_content`），而且只有这一种登录方式，就挪过来，并把那个空账号整个删掉（复用注销账号的删除）；否则 409 `SIGN_IN_METHOD_IN_USE`。「只有这一种」这个条件是后来加的：不然挪走一种以后删那个账号，会把它的另一种登录方式也一起删掉。
  - 绑定、解绑记日志（L0506 / L0507）。

**网页**（设置页「个人资料」里新加「登录方式」一块，`features/settings/components/sign-in-methods.tsx`）：

- 一种一行：已绑定的显示「已绑定」+ 解绑（确认弹窗）；没绑的显示「绑定」。只剩一种时不显示解绑。
- 手机号：就地展开一个小表单（号码 → 获取验证码 → 填码 → 绑定）。
- GitHub / Google：难点在于 Auth.js 授权回来时会换人。做法（`apps/web/src/lib/auth/bind.ts`）：
  - 点「绑定」时，Server Action 先写一个 5 分钟有效的 httpOnly cookie「这个用户要绑 GitHub」，用 `AUTH_SECRET` 签名（HMAC），再发起授权。
  - 授权回来时，`config.ts` 的 jwt 回调看到这个 cookie（签名对、没过期、是这一家），就请后端把这个 GitHub 账号挂到 cookie 里的用户名下。会话仍是原来的人，cookie 用一次就删。
  - 结果（绑上了 / 属于别人 / 已经有一个）写进一个只活 60 秒的 cookie，设置页显示一句话就删。
  - 签名用 Web Crypto，不用 `node:crypto`：`config.ts` 也会被打包进 middleware。
  - 安全：只有用户自己在设置页点「绑定」才会写这个 cookie（Server Action 有同源检查），别人发来的链接写不了；cookie 被改过的签名对不上，一律不认。
- Apple 只能在 iPhone App 里登录，网页上只显示、能解绑，不能绑。
- 桌面 App 的窗口里不能直接授权（Google 不允许在 App 内嵌的网页里登录），GitHub / Google 的「绑定」不显示，换成一句提示。

**名字和头像**：没改。绑了 GitHub 的用户以后用 GitHub 登录，GitHub 的名字和头像照常刷新到「第三方带来的」那两个字段，自己设的昵称和头像优先。

**测试**：`services/api/tests/test_account_linking.py`（绑定后两种方式登录是同一个人、属于有数据的账号被拒、空账号被并过来、一种只绑一个、最后一种不能解绑、App 不能代绑 GitHub、手机号要验证码），`apps/web/src/lib/auth/bind.test.ts`（cookie 的签名、过期、换人）。GitHub / Google 的授权跳转没有 e2e（测试里点不了第三方授权页），截图见回看清单。

**还没做**

- [ ] 手机 App「我的」里的登录方式入口（列出、绑定手机号、解绑；GitHub / Google 走网页交接）。
- [ ] 用真的 GitHub / Google 账号在本地走一遍绑定（要 `apps/web/.env.local` 里配了 OAuth 的 id 和密钥）。
- [ ] 合并两个都有数据的账号：仍然不做。
