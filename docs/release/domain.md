# 买域名、设邮箱、网站换域名（操作步骤）

> 为什么要：对外的联系邮箱不用私人 Gmail，网站有一个正式的地址（理由见 `marketing.md` 和 `../ideas/platform/landing-page.md`）。
> 花费：只有域名本身，每年约 10–20 美元；邮件转发、网站绑定域名都免费。
> 第一节用 `askfolio.app` 举例（当时还没买）；实际买的是 `askfolio.net`，后面都按它写。
>
> **进度（2026-11-28）**：✅ 在 Cloudflare 买了 **`askfolio.net`**（`.com`、`.app` 都已被注册）；✅ 邮件转发 `hello@askfolio.net` → 作者的 Gmail，网页的联系邮箱已换成它（`apps/web/src/lib/contact.ts`）；✅ 测试信能收到（2026-11-30：转发正常，但无主题的测试信被 Gmail 判成垃圾邮件；已建过滤器让发给 `hello@` 的信不进垃圾邮件，见第一节）；⬜ 第二节「发信」（可选）；✅ 第三节：Vercel 绑定 `askfolio.net`；✅ 第四节 1–3（Google、旧地址跳转已上线、GitHub 回调切到新域名）；✅ 第四节 4–6（三种登录都测过、App Store Connect、EAS 变量，2026-11-29）；⬜ 第七步对外链接（各平台主页建好后都用新域名）

**先后顺序**：一、买域名 → 二、设邮箱（收信 + 发信）→ 三、网站绑定新域名 → 四、改登录和各处配置 → 五、告诉我改代码里的邮箱

---

## 一、在 Cloudflare 买域名（约 15 分钟）

为什么选 Cloudflare：按成本价卖，**续费不涨价**（很多注册商第一年便宜、第二年翻倍）；免费送隐私保护（公开查询域名信息时看不到你的名字和地址）；邮件转发和 DNS 在同一个后台。

1. 打开 dash.cloudflare.com，注册一个账号（用你的 Gmail 就行），打开两步验证（右上角头像 → My Profile → Authentication）
2. 左边栏 **Domain Registration → Register Domains**
3. 搜 `askfolio`，看哪些后缀能买、多少钱：
   - 首选 **`askfolio.app`**（适合 App；`.app` 强制 https，Vercel 自动处理，不用管）或 **`askfolio.com`**（最通用，很可能已被注册）
   - 都被注册了：`getaskfolio.com`、`askfolio.study`、`useaskfolio.com` 这类
   - 不要买名字里带别人商标的
4. 选一个 → **Purchase**：
   - 年限：先买 1 年，打开 **Auto-renew（自动续费）**，免得忘了续费域名被别人抢走
   - 联系信息：要填真实的（注册局要求），Cloudflare 默认把它隐藏起来，别人查不到
   - 付款：Visa / Mastercard 信用卡，或 PayPal
5. 买完几分钟内，域名出现在 **Websites** 列表里，状态 Active

## 二、设邮箱

### 收信：`hello@askfolio.net` 转进你的 Gmail（免费）

1. Cloudflare → 点进你的域名 → 左边栏 **Email → Email Routing** → **Get started**
2. **Custom address** 填 `hello`，**Destination** 填你的 Gmail → **Create and continue**
3. 你的 Gmail 会收到一封 Cloudflare 的验证邮件，点里面的链接
4. 回到 Cloudflare，页面会提示要加几条 DNS 记录（MX、TXT）→ 点 **Add records and enable**（自动加好）
5. 测试：用另一个邮箱给 `hello@askfolio.net` 发一封信，几秒后应该出现在你的 Gmail 里。**收件箱里没有就先搜 `in:anywhere from:发件域名`**（QQ 邮箱的发件域名常常是 `foxmail.com`）：转发来的信，尤其是没写主题的，容易被 Gmail 分进垃圾邮件。Cloudflare 那边是否转出去了，看 Email Routing → 域名 → **Activity log**，结果是 `Forwarded` 就说明已经交给 Gmail
6. 在 Gmail 建一个过滤器，免得以后的验证码和用户来信进垃圾邮件：搜索框右边的筛选图标 → **To** 填 `hello@askfolio.net` → **Create filter** → 勾 **Never send it to Spam**（可以再勾 **Apply the label** 新建一个 `Askfolio` 标签）→ **Create filter**。以后加了 `support@`、`press@`，把 To 改成 `@askfolio.net` 就能一起管

可以再加几个地址，都转进同一个 Gmail：`support@`（App Store 的支持邮箱）、`press@`（媒体资料包里写这个）。

### 发信：在 Gmail 里用 `hello@askfolio.net` 回信（免费，步骤多一点）

不设也能用：收到的信用 Gmail 直接回，只是对方看到的是你的 Gmail 地址。想让回信也显示 `hello@`：

1. Google 账号要先开两步验证 → myaccount.google.com → 搜「应用专用密码」（App passwords）→ 新建一个，名字写 `askfolio mail`，记下 16 位密码
2. Gmail → 右上角齿轮 → **查看所有设置** → **账号和导入** → **用这个地址发送邮件** → **添加其他电子邮件地址**
3. 名称 `Askfolio`，地址 `hello@askfolio.net`，勾上「作为别名」→ 下一步
4. SMTP 服务器 `smtp.gmail.com`，端口 `587`，用户名是你的 Gmail 地址，密码是第 1 步的 16 位密码，选 TLS → 添加账号
5. Gmail 会往 `hello@askfolio.net` 发一封确认信（转回到你的 Gmail），点里面的链接
6. 回 Cloudflare → 域名 → **DNS → Records**，找到 Email Routing 加的那条 `TXT`（内容以 `v=spf1` 开头），在 `include:_spf.mx.cloudflare.net` 后面加一个 ` include:_spf.google.com`，保存。这样别人的邮箱不会把你的信当成冒充的
7. 以后写信时，「发件人」可以选 `hello@askfolio.net`

## 三、网站绑定新域名（约 15 分钟，加上生效等待）

**要先知道的**：手机 App 的 GitHub / Google 登录是**借网页完成的**（App 打开 `网页地址/mobile/sign-in`，见 `apps/mobile/src/auth/oauth.ts`），隐私政策、条款、支持页也是打开网页。已经打好的构建版本 3 里写死的是**旧地址** `askfolio-opal.vercel.app`，所以**旧地址上的登录在任何时候都不能断**（办法是第四节的整站跳转）。

1. Vercel → 网页项目 → **Settings → Domains** → **Add** → 填 `askfolio.net`；它会问要不要同时加 `www.askfolio.net` 并跳转到主域名，选是
2. Vercel 会显示要加的 DNS 记录（一般是根域名一条 `A`、`www` 一条 `CNAME`，**照它页面上显示的值填**）
3. Cloudflare → 域名 → **DNS → Records → Add record**，按 Vercel 给的类型、名字、值逐条添加。**代理状态（Proxy status）点成灰色云朵「DNS only」**：Vercel 自己管证书，橙色云朵会和它打架。邮件转发加的 MX、TXT 记录不要动，它们和网站的记录互不影响
4. 回到 Vercel，等几分钟到一小时，域名旁边变成绿色 **Valid Configuration**，打开 `https://askfolio.net` 能看到网站
5. **这一步只是「新域名也能打开」，旧地址照常能用**。登录相关的改动按第四节的顺序来

## 四、登录和各处配置（提交审核之前一次做完）

**要先知道的**：GitHub 的 OAuth App 回调地址按「换掉」处理（旧版界面只能填一个），GitHub 登录要么在旧地址、要么在新地址。办法是让旧地址**整站跳转**到新域名（跳转会带上路径和参数）：老的构建版本打开旧地址，也会被带到新域名，GitHub 登录照常。所以 GitHub 回调改到新域名，必须和旧地址跳转**同时上线**。

2026-11-28 App 还没提交审核，所以不分阶段，提交前一次切完，审核员看到的就是最终的样子。

1. **Google 登录**（✅ 2026-11-28）：Google Cloud 控制台（项目编号 229647716816）→ **Google Auth Platform → Clients** → 网页用的客户端 `askfolio-prod`：「Authorized redirect URIs」加 `https://askfolio.net/api/auth/callback/google`（**旧的不要删**；「Authorized JavaScript origins」不用填，登录是服务端跳转）。填了以后 `askfolio.net` 会自动加进 **Branding** 的「已获授权的网域」。Branding 页的主页、隐私政策、服务条款三个链接也换成 `https://askfolio.net`、`/privacy`、`/terms`
2. **旧地址跳转**（✅ 2026-11-28 上线，`apps/web/next.config.ts` 的 `redirects`）：访问 `askfolio-opal.vercel.app` 的所有请求（页面、`/api/auth`、图片都算）308 跳到 `askfolio.net` 的同一路径；只认这一个域名，Vercel 的预览地址不受影响。**推送部署后**打开旧地址，确认地址栏变成新域名
3. **GitHub**（✅ 2026-11-28）：GitHub → Settings → Developer settings → OAuth Apps → 网页用的那个 → Authorization callback URL 改成 `https://askfolio.net/api/auth/callback/github`，Homepage URL 改成 `https://askfolio.net`（新版界面如果能填好几个回调地址，就加一条、旧的留着）。第 2 步部署到这一步之间新域名上的 GitHub 登录会失败几分钟
4. **测试**（✅ 2026-11-29）：在新域名上用 Google、GitHub、手机号各登录一次；手机 App 再用 GitHub / Google 各登录一次（会经过旧地址 → 跳转 → 新域名）
5. **App Store Connect**（✅ 2026-11-29）：Support URL、Marketing URL、Privacy Policy URL 换成新域名（值见 `app-store-listing.md`；隐私政策网址在 App Privacy 页），审核联系邮箱换成 `hello@askfolio.net`
6. **手机 App 里的网页地址**（✅ 2026-11-29）：EAS 环境变量 `EXPO_PUBLIC_WEB_URL` 改成 `https://askfolio.net`，下一次打包时生效（有了跳转，构建版本 3 不改也能用，只是每次登录多一次跳转）
7. **对外的链接**（Product Hunt、各平台主页简介、博主邮件）：都用 `askfolio.net`

不用改的：
- 后端的 `ASKFOLIO_CORS_ORIGINS`：网页是在服务端调后端的（浏览器不直接访问后端），和网页的域名无关
- 网页登录（Auth.js）：没有写死网址，按访问的域名自动生成回调地址
- 扫码登录：二维码里是 `askfolio://qr/…`，App 通过后端确认，和网页域名无关

## 五、告诉我，我来改代码和文档

域名和邮箱弄好以后把它们告诉我，我改：
- ✅ 页脚和支持页的联系邮箱（`apps/web/src/lib/contact.ts`，2026-11-28 已换成 `hello@askfolio.net`）
- ✅ 旧地址跳转（`apps/web/next.config.ts`）
- ✅ 后端网页导入时自报的网址（`services/api/app/core/config.py` 的 `web_fetch_info_url`）
- ✅ 文档里的 `askfolio-opal.vercel.app`（商店文案、上架清单、登录笔记）

## 常见问题

- **买了以后多久能用？** 域名几分钟就生效；网站绑定一般几分钟到一小时；邮件转发几分钟
- **旧地址会一直留着吗？** 会：它是 Vercel 送的，删不掉也不用删，只是一直跳转到新域名
- **一年后会怎样？** 打开了自动续费就会按同样的价格扣款；卡过期了 Cloudflare 会发邮件提醒
- **以后想换注册商？** 买满 60 天后可以转出，域名和设置都不丢
