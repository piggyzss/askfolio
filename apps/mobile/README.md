# Askfolio 手机 App（Expo：iOS + 安卓一套代码）

设计见 `docs/ideas/platform/multi-platform.md`，登录的原理见 `docs/log/day15.md`。

## 在自己的手机上跑起来

有两种跑法。先用 Expo Go 跑起来；要用下面表里「Expo Go 不行」的功能时，再打开发版。

| | Expo Go | 自己打的开发版（development build） |
|---|---|---|
| 要准备什么 | 手机上装 Expo Go | 付费的苹果开发者账号 + Expo 账号，用 EAS 在云端打包（或本机装 Xcode 自己编译） |
| 语音作答 / 语音提问（麦克风） | 不显示（用的 `expo-speech-recognition` 不在 Expo Go 里） | ✅ |
| 从别的 App 分享进来 / 用其他应用打开（微信、邮件、文件里的 PDF 等） | ✗（`expo-share-intent` 是分享扩展，Expo Go 里没有） | ✅ |
| 拍照上传：扫描页面（自动找边、拉正） | ✗（只能「从相册选」） | ✅ |
| 右上角扫码图标（扫码登录网页） | ✅（Expo Go 自带相机模块） | ✅ |
| 用 iPhone 自带相机扫网页二维码，直接打开 App | ✗（`askfolio://` 只认真正的 Askfolio App） | ✅ |
| Apple 登录 | ✗（苹果的凭证是签给 Expo Go 的，后端会拒绝） | ✅ |

开发版装一次就行；之后和 Expo Go 一样，连本机的打包服务、改代码自动刷新。**只有加了新的原生模块才要重新打**（改了 `app.json` 的 `plugins`，或者装了带原生代码的包）。现在要开发版才能用的原生模块：`expo-speech-recognition`（语音作答）、`expo-camera`（扫码登录、拍照上传的拍书页，2026-11-24 加的；没有它时拍照上传只能从相册选）、`expo-apple-authentication`、`expo-share-intent`（分享进来，2026-11-25 加的：iOS 多了一个分享扩展和 App Group `group.app.askfolio.mobile`，第一次用 `eas build` 打时用 Apple 账号登录，EAS 会自动注册，见 `docs/release/checklist.md`）。

### 每次开发

手机和电脑连**同一个 Wi-Fi**，开两个终端：

```bash
# 终端 1（仓库根）：MongoDB + 后端 + 网页，后端开放给局域网
./scripts/dev.sh --lan

# 终端 2：手机 App 的打包服务（Metro），会打出一个二维码
cd apps/mobile && pnpm start
```

1. 扫二维码：
   - 用 **Expo Go**：iPhone 用系统相机扫，选「在 Expo Go 中打开」；安卓在 Expo Go 里点「Scan QR code」。终端 2 里按 `s` 可以在「开发版 / Expo Go」两种模式之间切换。
   - 用**开发版**：用系统相机扫，选「在 Askfolio 中打开」；或者直接打开开发版，首页会列出同一个 Wi-Fi 里正在跑的打包服务（你电脑的局域网地址），点它就行。
2. 登录：先用**手机号**，验证码是 `000000`（开发环境不真的发短信，后端日志里也会打出来）。
3. 改了代码保存后，手机上会自动刷新；在终端 2 里按 `r` 手动重新加载。**手机上看不到新加的东西时，先按 `r`**。

两个终端分别是什么：

| | 终端 1：`./scripts/dev.sh --lan` | 终端 2：`pnpm start` |
|---|---|---|
| 跑的是 | 数据库、**后端**（:8000）、网页（:3001） | 手机 App 的**打包服务** Metro（:8081） |
| 手机找它做什么 | App 运行时的数据：登录、知识库、做题、提问，都是调后端的接口 | App 的代码：扫码后从这里下载打包好的 JS |
| 为什么要 `--lan` | 后端默认只让本机访问；手机是另一台设备，要开放给局域网才连得上 | 不需要，打包服务默认就开放给局域网 |

只开终端 2，App 能打开但登录不了（连不上后端）；只开终端 1，手机上没有 App 可打开。
`--lan` 只在自己的网络里用：开发环境不检查服务间密钥，同一个 Wi-Fi 里的任何人都能冒充任何用户调后端。

新的手机号账号没有知识库：可以在电脑浏览器打开 http://localhost:3001 ，用**同一个手机号**登录，建知识库、上传文档，手机上下拉刷新就看到了。

### 打开发版（EAS 云端打包，不用装 Xcode）

为什么要签名、两个账号各管什么、`eas init` 做了什么，见 [`docs/learning/mobile/app-release.md`](../../docs/learning/mobile/app-release.md)。下面是具体命令。

**前提**
- 付费的苹果开发者账号**已经开通**：登录 developer.apple.com/account，能看到 Membership 信息才算开通（报名后要等苹果审核，开通时会发「Welcome to the Apple Developer Program」邮件）。
- Expo 账号（expo.dev，免费）。

**一次性准备**（新电脑上第 1、2 步要重做，第 3 步看情况）：

```bash
npm install -g eas-cli      # 1. 装 eas 命令（报 command not found: eas 就是没装）
eas login                   # 2. 登录 Expo 账号；eas whoami 可以看登录的是谁
cd apps/mobile
eas init                    # 3. 把项目关联到 Expo（整个项目只做一次）
```

第 3 步会在 `app.json` 里写入项目 id（`extra.eas.projectId`），**要提交进 git**。以后换电脑、`app.json` 里已经有这个 id 了，就跳过 `eas init`。

**登记手机，然后打包**（在 `apps/mobile` 里）：

```bash
eas device:create                                  # 登记你的 iPhone：给一个链接，用手机打开、装描述文件
eas build --profile development --platform ios     # 云端打开发版
```

- 换了新手机才要重新 `eas device:create`，之后要再打一次包（开发版只能装在登记过的手机上）。
- `eas build` 会把整个仓库传到 EAS 云端再打包。仓库根目录的 `.easignore` 决定哪些不传：商店截图和宣传视频（`store/`，约 100 MB）不传。**有了 `.easignore`，EAS 就不再看任何 `.gitignore`**，所以里面抄了一遍所有 `.gitignore` 的规则（包括 `.env`）；改 `.gitignore` 时要一起改它。想看实际会传哪些文件：`CI=1 npx eas-cli build:inspect --platform ios --profile production --stage archive --output <空目录>`（只在本机生成，不会打包）。
- 打完会给一个链接或二维码，用手机打开安装；第一次打开要在「设置 → 隐私与安全性」里打开「开发者模式」。
- 免费的 Expo 账号每月有打包次数限制，排队可能要等十几分钟。
- 安卓：`eas build --profile development --platform android`，不用苹果账号，打出来的 APK 直接装。

**过程中会让你登录苹果账号**（证书和描述文件由 EAS 自动生成，不用手动建）：

1. 输入 Apple ID 和密码。密码只用来和苹果验证，存在本机的「钥匙串」里，不会传到 EAS。
2. **双重认证**，问验证码从哪里收：
   - 选 `device`：验证码应该弹到登录了同一个 Apple ID 的 iPhone / Mac 上。**常常不弹**：这时自己去生成一个 —— iPhone「设置 → 最上面你的名字 → 登录与安全 → 获取验证码」，Mac「系统设置 → 你的名字 → 登录与安全 → 获取验证码」，几分钟内填进去。
   - 选 `sms`：发短信到 Apple ID 绑定的手机号。
   - 提示 `Invalid code`：填了旧的码（每选一次就换一个新码）或者过期了，重新选一次，填最新的。
3. 选团队（Team）：选你的开发者账号。生成证书、描述文件的问题都选 Yes。
4. 选设备（ad hoc build）：列表里登记过的 iPhone 前面是实心的 ◉ 就是选中了（空心 ◯ 按空格选中），回车。
5. 分享扩展（`app.askfolio.mobile.share-extension`）也要签名：问「Reuse this distribution certificate?」选 Yes，和主 App 用同一张证书（个人账号能同时有效的分发证书只有两三张，不要多生成）。

**证书存在哪、换电脑有没有影响**（2026-11-26 第一次打包时生成）：

- 打包时选了「让 EAS 管理证书」：分发证书（含私钥）和描述文件**存在 Expo 账号下这个项目里**（`@doudou.look/askfolio`），不在本机。打包本身也在 EAS 云端。所以**换电脑不受影响**：装 eas-cli、`eas login` 同一个 Expo 账号，直接 `eas build`，EAS 会自动取证书，不用重新生成，也不用登录苹果账号。
- 只有要**改苹果那边的东西**时才要登录苹果账号（手边要有能收双重认证验证码的苹果设备）：登记新 iPhone（`eas device:create`，之后重新打开发版）、给 App 加新能力（比如推送）、证书到期续期（这张 2027-11-26 到期，Team ID `2UP5SDG6GB`）。
- 看 EAS 上存了哪些证书和描述文件：`eas credentials`。
- 换电脑真正要自己带过去的，是不在 git 里的配置文件（`services/api/.env`、`apps/web/.env.local`，见仓库根 README「本机才有的配置」），以及 Expo 账号（`doudou.look`）和 Apple ID 的登录方式。

**常见报错**
- `command not found: eas`：没装 eas-cli，见上面第 1 步。
- `You have no team associated with your Apple account`：这个 Apple ID 还没有开通的付费开发者账号。要么还在审核（等开通邮件），要么用错了 Apple ID（换成报名开发者时用的那个）。
- `xcode-select: error: tool 'xcodebuild' requires Xcode`：只有走「本机打」时才会遇到，见下面。

### 正式包发出去以后：热更新和最低版本

只改了 JS（界面、逻辑、文案）的修复不用重新提交审核：`eas update --channel production --message "修了什么"`，用户下次打开时后台下载、再下一次打开生效。改了原生部分（新的原生依赖、权限、`app.json` 的插件）要升 `version`、重新打包。接口改得旧版用不了时，后端设 `ASKFOLIO_MIN_APP_VERSION`，旧版一打开就提示更新。规矩和细节见 `docs/release/checklist.md` 的「五、手机 App 以后的更新」。

### 本机打（要装完整的 Xcode）

- iPhone：从 App Store 装 Xcode（只装「命令行工具」不够），然后 `sudo xcode-select -s /Applications/Xcode.app` 让命令行用它（`xcodebuild -version` 能打出版本号就对了）。手机用数据线连 Mac，手机上打开「开发者模式」，在 `apps/mobile` 里跑 `npx expo run:ios --device`，选你的手机。签名团队选你的开发者账号（App 用了「通过 Apple 登录」，免费的个人团队签不了）。
- 安卓：装 Android Studio，手机打开 USB 调试并连电脑，跑 `npx expo run:android`。
- 这一步会在 `apps/mobile` 下生成 `ios/` / `android/` 原生工程，已经在 `.gitignore` 里：配置只改 `app.json`。

## 连不上时

- **报「signed in to Expo Go as …, but not signed in to Expo CLI」**：Expo Go 里登录了 Expo 账号，电脑上也要登录同一个：`npx expo login`，然后重启 `pnpm start`。或者在 Expo Go 里退出账号。

- **一直转圈 / 提示连不上后端**：手机和电脑不在同一个 Wi-Fi；或者 macOS 防火墙拦了。第一次启动时 macOS 问「是否允许 Python / node 接受传入连接」，要点允许（系统设置 → 网络 → 防火墙里也能改）。
- **GitHub / Google 登录在开发时用不了**：手机打开的是电脑的局域网地址，GitHub / Google 那边登记的回调地址是 `localhost`，对不上。开发时用手机号登录；GitHub / Google 等网页上线后用线上地址测。
- **Apple 登录**：要开发版，并在后端配 `ASKFOLIO_APPLE_CLIENT_IDS=["app.askfolio.mobile"]`；在 Expo Go 里令牌是签给 Expo Go 的，后端会拒绝。
- **「我的」里没有新加的入口 / 看不到刚改的界面**：手机上还是旧代码。终端 2 里按 `r` 重新加载；装的是打包好的版本（不连本机）就要重新打包。
- **扫码页提示「这个版本的 App 还不能扫码」**：装的开发版是加相机模块之前打的，重新打一次开发版。

## 在电脑上预览（截图用）

```bash
cd apps/mobile && pnpm web    # http://localhost:8082
```

网页预览不是正式的端：没有安全存储（刷新令牌退回 localStorage），Apple 登录不显示。后端要允许这个来源：
`ASKFOLIO_CORS_ORIGINS='["http://localhost:3001","http://localhost:8082"]'`。

## 代码在哪

| 位置 | 做什么 |
|---|---|
| `app/` | 页面（Expo Router：文件名就是路由）。`_layout.tsx` 加载字体、显示开屏、按登录状态决定能进哪些页面；`(tabs)/` 是登录后的四个标签 |
| `src/api/error-text.ts` | 出错时给用户看的那句话：后端的错误按错误码翻译，别的用「出了点问题，请重试」（各页面都用它，不要自己挑兜底文案） |
| `src/api/client.ts` | 调后端的唯一出口：带访问令牌，过期了续一次再重发。**上传文件（文档、头像）走 `XMLHttpRequest`，不走 `fetch`**：Expo SDK 58 把全局 `fetch` 换成了 `expo/fetch`，它不认「表单里放 `{uri, name, type}`」这种 React Native 写法，真机上会在本地直接报错、请求发不出去（网页预览走浏览器的 File，测不出来） |
| `src/api/tokens.ts` | 令牌的管理：续期同一时间只有一个（并发续期会被后端当成令牌被偷） |
| `src/auth/` | 刷新令牌存在系统安全存储；GitHub / Google（借网页登录 + PKCE）；Apple |
| `src/ui/` | 按钮、输入框、文字、头像、麦克风（`mic.tsx`：语音作答，系统识别）；`blocks.tsx`（2026-11-20「彩色方块 + Folio 陪你学」的零件：彩色方块、紫色题卡、和网页一样的对话气泡、原文引用、文件图块）、`marks.tsx`（小文档图标、分段进度条、默认头像）、`round-button.tsx`（返回 / 关闭的圆形按钮）、`screen.tsx`（一整页的外壳）、`doc-row.tsx`（文档列表的一行）、`tab-icons.tsx`（标签栏图标）、`tab-header.tsx`（四个标签页统一的头部）、`library-picker.tsx`（三页共用的知识库切换）。视觉规则见样式规范的 12.5（`design/` 里是 11-19 的旧设计稿） |
| `src/art/` | 网页插画的数据（`web-art.json`，由 `scripts/gen-art.mjs` 从网页组件生成）+ `art.tsx` 照着画。**网页插画改了跑 `pnpm gen:art`**，不要手改 json |
| `src/features/` | 开屏、介绍页和登录（`welcome/`）、学习首页（`home/home-model.ts`：当前知识库下一步做什么）、提问（`ask/`：用 `expo/fetch` 读流，解析在 `@askfolio/core/sse`；`markdown.ts` 回答排版 + 单元测试）、知识库（`libraries/`：四个标签页共用的数据 `store.ts`、当前知识库、上传）、做题（`practice/`）、原文排版（`source/`） |
| `app/scan.tsx`、`app/qr/[id].tsx`、`src/features/qr/` | 扫码登录网页：扫码页（相机在 `features/qr/camera.tsx`，没有相机模块的旧开发版只提示更新）、确认页（用系统相机扫 `askfolio://qr/<id>` 也直接打开它）、二维码内容的解析 + 测试。流程见 `docs/ideas/account/app-unlock-qr-login.md` |
| `src/i18n.tsx` | 默认跟着系统语言，「我的」里改过就记在本机；文案和网页共用 `@askfolio/core/locales` |

检查：`pnpm typecheck` / `pnpm test`。不开模拟器也能确认能打包：`npx expo export --platform ios --platform android --output-dir /tmp/expo-export`。
