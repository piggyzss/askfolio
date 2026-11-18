# Askfolio 手机 App（Expo：iOS + 安卓一套代码）

设计见 `docs/ideas/multi-platform.md`，登录的原理见 `docs/log/day15.md`。

## 在自己的手机上跑起来

第一次准备：

1. 手机上装 **Expo Go**：iPhone 在 App Store 搜「Expo Go」；安卓在 https://expo.dev/go 下载安装包。
2. 手机和 Mac 连**同一个 Wi-Fi**。

每次开发：

```bash
# 终端 1（仓库根）：MongoDB + 后端 + 网页，后端开放给局域网
./scripts/dev.sh --lan

# 终端 2：手机 App 的打包服务，会打出一个二维码
cd apps/mobile && pnpm start
```

3. 扫二维码：iPhone 用系统相机扫，点弹出的「在 Expo Go 中打开」；安卓打开 Expo Go，点「Scan QR code」。
4. 登录：先用**手机号**，验证码是 `000000`（开发环境不真的发短信，后端日志里也会打出来）。

改了代码保存后，手机上会自动刷新。在终端 2 里按 `r` 可以手动重新加载。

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
| `src/api/client.ts` | 调后端的唯一出口：带访问令牌，过期了续一次再重发 |
| `src/api/tokens.ts` | 令牌的管理：续期同一时间只有一个（并发续期会被后端当成令牌被偷） |
| `src/auth/` | 刷新令牌存在系统安全存储；GitHub / Google（借网页登录 + PKCE）；Apple |
| `src/ui/` | 按钮、输入框、文字、两种背景（`AuraBackground` 开屏 / 欢迎页，`AppBackground` 其他页）、磨砂玻璃 `Frost` |
| `src/art/` | 网页插画的数据（`web-art.json`，由 `scripts/gen-art.mjs` 从网页组件生成）+ `art.tsx` 照着画。**网页插画改了跑 `pnpm gen:art`**，不要手改 json |
| `src/features/` | 开屏、欢迎页的三步动画、学习首页（插画、规则 `home-model.ts` + 单元测试、数据） |
| `src/i18n.tsx` | 跟着系统语言；文案和网页共用 `@askfolio/core/locales` |

检查：`pnpm typecheck` / `pnpm test`。不开模拟器也能确认能打包：`npx expo export --platform ios --platform android --output-dir /tmp/expo-export`。
