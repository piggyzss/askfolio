# Askfolio 手机 App（Expo：iOS + 安卓一套代码）

设计见 `docs/ideas/done/multi-platform.md`，登录的原理见 `docs/log/day15.md`。

## 在自己的手机上跑起来

App 用到了 Expo Go 里没有的原生模块（语音作答用的系统语音识别 `expo-speech-recognition`），所以要装一个**自己打的开发版 App**（development build）代替 Expo Go。开发版只要装一次；之后和 Expo Go 一样扫码打开、改代码自动刷新。只有加了新的原生模块（改了 `app.json` 的 `plugins` 或者装了带原生代码的包）才要重新打一次。

第一次准备（二选一）：

- **本机打（免费）**
  - iPhone：装 Xcode，手机用数据线连 Mac，手机上打开「开发者模式」，然后在 `apps/mobile` 里跑 `npx expo run:ios --device`，选你的手机。第一次会让你在 Xcode 里选签名团队：用你的 Apple ID（免费的个人团队就行）。装好后在手机「设置 → 通用 → VPN 与设备管理」里信任这个开发者。
  - 安卓：装 Android Studio，手机打开 USB 调试并连电脑，跑 `npx expo run:android`。
  - 这一步会在 `apps/mobile` 下生成 `ios/` / `android/` 原生工程，已经在 `.gitignore` 里：配置只改 `app.json`。
- **云端打（不用装 Xcode）**：`npx eas build --profile development --platform ios`（或 `android`），需要 Expo 账号；打完扫页面上的码安装。iPhone 要先把手机的 UDID 登记进去（命令会引导）。

手机和 Mac 还要连**同一个 Wi-Fi**。

每次开发：

```bash
# 终端 1（仓库根）：MongoDB + 后端 + 网页，后端开放给局域网
./scripts/dev.sh --lan

# 终端 2：手机 App 的打包服务，会打出一个二维码
cd apps/mobile && pnpm start
```

3. 扫二维码：用系统相机扫，点弹出的「在 Askfolio 中打开」（打开的是你装的开发版，不是 Expo Go）。
4. 登录：先用**手机号**，验证码是 `000000`（开发环境不真的发短信，后端日志里也会打出来）。

改了代码保存后，手机上会自动刷新。在终端 2 里按 `r` 可以手动重新加载。

还用 Expo Go 也能打开（终端 2 里按 `s` 切换），只是语音作答的麦克风不会出现，其余都一样。

## 连不上时

- **报「signed in to Expo Go as …, but not signed in to Expo CLI」**：Expo Go 里登录了 Expo 账号，电脑上也要登录同一个：`npx expo login`，然后重启 `pnpm start`。或者在 Expo Go 里退出账号。

- **一直转圈 / 提示连不上后端**：手机和电脑不在同一个 Wi-Fi；或者 macOS 防火墙拦了。第一次启动时 macOS 问「是否允许 Python / node 接受传入连接」，要点允许（系统设置 → 网络 → 防火墙里也能改）。
- **GitHub / Google 登录在开发时用不了**：手机打开的是电脑的局域网地址，GitHub / Google 那边登记的回调地址是 `localhost`，对不上。开发时用手机号登录；GitHub / Google 等网页上线后用线上地址测。
- **Apple 登录**：要 Apple 开发者账号，并在后端配 `ASKFOLIO_APPLE_CLIENT_IDS`；在 Expo Go 里令牌是签给 Expo Go 的，后端会拒绝。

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
| `src/i18n.tsx` | 默认跟着系统语言，「我的」里改过就记在本机；文案和网页共用 `@askfolio/core/locales` |

检查：`pnpm typecheck` / `pnpm test`。不开模拟器也能确认能打包：`npx expo export --platform ios --platform android --output-dir /tmp/expo-export`。
